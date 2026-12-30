import io
import json
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from unittest.mock import MagicMock, patch
import openpyxl
import pytest
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.db import connections
from django.test import override_settings
from rest_framework.test import APIClient

from accounts.models import CustomUser
from departments.models import Department
from finance.models import (
    DepartmentAccount,
    DistributionBatch,
    Donation,
    WalletTransaction,
    WithdrawalRequest,
    Worker,
    WorkerBankAccount,
    WorkerWallet,
)
from finance.services.distribution_service import (
    approve_and_execute_batch,
    evaluate_department_threshold,
)
from finance.services.gateway_service import (
    compute_payment_signature,
    compute_webhook_signature,
)
from notifications.models import Notification


@pytest.fixture
def finance_seed(db):
    eng = Department.objects.create(
        name="Engineering",
        code="ENG",
        description="Civil Engineering & Roads",
        distribution_threshold=Decimal("100000.00"),
        auto_distribute_enabled=True,
    )
    san = Department.objects.create(
        name="Sanitation",
        code="SAN",
        description="Waste & Sanitation",
        distribution_threshold=Decimal("50000.00"),
        auto_distribute_enabled=False,
    )
    empty_dept = Department.objects.create(
        name="Parks",
        code="PARK",
        description="Empty Department",
        distribution_threshold=Decimal("1000.00"),
        auto_distribute_enabled=True,
    )

    admin = CustomUser.objects.create_user(
        username="fin_admin",
        email="fin_admin@civic.gov",
        password="Password123!",
        role=CustomUser.Role.ADMIN,
        is_staff=True,
        is_superuser=True,
    )
    citizen = CustomUser.objects.create_user(
        username="fin_donor",
        email="donor@civic.in",
        password="Password123!",
        role=CustomUser.Role.CITIZEN,
        first_name="Aarav",
        last_name="Mehta",
    )
    return {
        "eng": eng,
        "san": san,
        "empty_dept": empty_dept,
        "admin": admin,
        "citizen": citizen,
    }


def _create_worker_via_api(client, dept_id, idx, active=True):
    res = client.post(
        "/api/finance/workers/",
        {
            "department": dept_id,
            "full_name": f"Worker {idx}",
            "mobile_number": f"98000000{idx:02d}",
            "email": f"worker{idx}@civic.in",
            "designation": "Technician",
            "upi_id": f"worker{idx}@okaxis",
            "bank_account_number": f"1234567890{idx:02d}",
            "ifsc_code": "SBIN0001234",
            "bank_name": "SBI",
            "is_active": active,
            "employment_status": "ACTIVE" if active else "INACTIVE",
        },
        format="json",
    )
    assert res.status_code == 201, res.data
    return res.data


@pytest.mark.django_db
def test_worker_crud_auto_wallet_encryption_and_bulk_upload(finance_seed):
    admin_client = APIClient()
    admin_client.force_authenticate(user=finance_seed["admin"])

    # Create individual worker -> auto-creates wallet & encrypts bank account
    w_data = _create_worker_via_api(admin_client, finance_seed["eng"].id, 1)
    assert w_data["worker_code"].startswith("WRK-ENG-")
    assert Decimal(w_data["wallet_balance"]) == Decimal("0.00")

    bank_obj = WorkerBankAccount.objects.get(worker_id=w_data["id"])
    assert "123456789001" not in bank_obj.encrypted_account_number
    assert bank_obj.get_account_number() == "123456789001"
    assert w_data["bank_accounts"][0]["masked_account_number"] == "********9001"

    # Bulk CSV upload
    csv_content = (
        "full_name,email,mobile_number,department_code,designation,upi_id\n"
        "CSV Worker One,csv1@civic.in,9811111101,ENG,Mason,csv1@ybl\n"
        "Bad Row,,9811111102,ENG,Mason,bad@ybl\n"
    ).encode("utf-8")
    csv_file = SimpleUploadedFile("workers.csv", csv_content, content_type="text/csv")
    csv_res = admin_client.post(
        "/api/finance/workers/bulk-upload/", {"file": csv_file}, format="multipart"
    )
    assert csv_res.status_code == 201
    assert csv_res.data["created_count"] == 1
    assert csv_res.data["skipped_count"] == 1

    # Bulk Excel (.xlsx) upload
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["full_name", "email", "mobile_number", "department_code", "designation"])
    ws.append(["Excel Worker One", "xlsx1@civic.in", "9822222201", "SAN", "Cleaner"])
    xlsx_buf = io.BytesIO()
    wb.save(xlsx_buf)
    xlsx_buf.seek(0)
    xlsx_file = SimpleUploadedFile(
        "workers.xlsx",
        xlsx_buf.read(),
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    xlsx_res = admin_client.post(
        "/api/finance/workers/bulk-upload/", {"file": xlsx_file}, format="multipart"
    )
    assert xlsx_res.status_code == 201
    assert xlsx_res.data["created_count"] == 1

    # Worker isolation check: worker cannot access admin worker list
    w1_user = Worker.objects.get(id=w_data["id"]).user
    w_client = APIClient()
    w_client.force_authenticate(user=w1_user)
    assert w_client.get("/api/finance/workers/").status_code == 403
    assert w_client.get("/api/finance/workers/me/").status_code == 200


@pytest.mark.django_db
def test_donation_verification_webhook_idempotency_and_department_isolation(finance_seed):
    donor_client = APIClient()
    donor_client.force_authenticate(user=finance_seed["citizen"])

    # Initiate donation to Engineering
    init_res = donor_client.post(
        "/api/finance/donations/initiate/",
        {
            "department": finance_seed["eng"].id,
            "donor_name": "Aarav Mehta",
            "donor_email": "donor@civic.in",
            "amount": "25000.00",
            "idempotency_key": "idem_test_001",
        },
        format="json",
    )
    assert init_res.status_code == 201
    order_id = init_res.data["gateway"]["order_id"]
    donation_id = init_res.data["donation"]["id"]

    # Department balance must STILL be 0.00 before verified payment
    eng_acc = DepartmentAccount.objects.get(department=finance_seed["eng"])
    assert eng_acc.available_balance == Decimal("0.00")

    # Invalid signature must fail & never credit
    bad_ver = donor_client.post(
        "/api/finance/donations/verify/",
        {"order_id": order_id, "payment_id": "pay_fake", "signature": "invalid_sig"},
        format="json",
    )
    assert bad_ver.status_code == 400
    eng_acc.refresh_from_db()
    assert eng_acc.available_balance == Decimal("0.00")

    # Valid signed webhook credits department ONCE
    webhook_payload = json.dumps(
        {
            "event": "payment.captured",
            "payload": {"payment": {"entity": {"order_id": order_id, "id": "pay_verified_101"}}},
        }
    ).encode("utf-8")
    valid_sig = compute_webhook_signature(webhook_payload, provider="SANDBOX_HMAC")

    # Reject forged webhook signature
    bad_wh = donor_client.post(
        "/api/finance/donations/webhook/",
        data=webhook_payload,
        content_type="application/json",
        HTTP_X_CIVICPULSE_SIGNATURE="forged",
    )
    assert bad_wh.status_code == 401

    wh1 = donor_client.post(
        "/api/finance/donations/webhook/",
        data=webhook_payload,
        content_type="application/json",
        HTTP_X_CIVICPULSE_SIGNATURE=valid_sig,
    )
    assert wh1.status_code == 200
    assert wh1.data["newly_credited"] is True

    # Duplicate webhook callback must be idempotent (no double credit!)
    wh2 = donor_client.post(
        "/api/finance/donations/webhook/",
        data=webhook_payload,
        content_type="application/json",
        HTTP_X_CIVICPULSE_SIGNATURE=valid_sig,
    )
    assert wh2.status_code == 200
    assert wh2.data["newly_credited"] is False

    eng_acc.refresh_from_db()
    san_acc = DepartmentAccount.objects.get(department=finance_seed["san"])
    assert eng_acc.available_balance == Decimal("25000.00")
    assert eng_acc.total_donations_collected == Decimal("25000.00")
    assert san_acc.available_balance == Decimal("0.00")  # Isolated!

    # Receipt endpoint works after verification
    rcpt = donor_client.get(f"/api/finance/donations/{donation_id}/receipt/")
    assert rcpt.status_code == 200
    assert rcpt.data["amount"] == "25000.00"


@pytest.mark.django_db
def test_threshold_distribution_remainder_no_workers_and_admin_approval(finance_seed):
    admin_client = APIClient()
    admin_client.force_authenticate(user=finance_seed["admin"])

    # 3 active workers + 1 inactive worker in Engineering
    w1 = _create_worker_via_api(admin_client, finance_seed["eng"].id, 10, active=True)
    w2 = _create_worker_via_api(admin_client, finance_seed["eng"].id, 11, active=True)
    w3 = _create_worker_via_api(admin_client, finance_seed["eng"].id, 12, active=True)
    w_inactive = _create_worker_via_api(admin_client, finance_seed["eng"].id, 13, active=False)

    # Donate ₹1,00,000 -> auto-triggers equal split: 100000 / 3 = 33333.33 each, 0.01 remainder!
    init = admin_client.post(
        "/api/finance/donations/initiate/",
        {
            "department": finance_seed["eng"].id,
            "donor_name": "Civic Trust",
            "donor_email": "trust@civic.in",
            "amount": "100000.00",
        },
        format="json",
    )
    order_id = init.data["gateway"]["order_id"]
    pay_id = "pay_eng_100k"
    sig = compute_payment_signature("SANDBOX_HMAC", order_id, pay_id)
    ver = admin_client.post(
        "/api/finance/donations/verify/",
        {"order_id": order_id, "payment_id": pay_id, "signature": sig},
        format="json",
    )
    assert ver.status_code == 200
    assert ver.data["distribution_triggered"] is True

    eng_acc = DepartmentAccount.objects.get(department=finance_seed["eng"])
    assert eng_acc.total_distributed == Decimal("99999.99")
    assert eng_acc.available_balance == Decimal("0.01")  # Remainder retained without loss!

    for wid in (w1["id"], w2["id"], w3["id"]):
        assert WorkerWallet.objects.get(worker_id=wid).available_balance == Decimal("33333.33")
    assert WorkerWallet.objects.get(worker_id=w_inactive["id"]).available_balance == Decimal("0.00")
    assert Notification.objects.filter(notification_type="WALLET_CREDITED").count() == 3

    # Empty department retains funds when threshold reached
    init_e = admin_client.post(
        "/api/finance/donations/initiate/",
        {
            "department": finance_seed["empty_dept"].id,
            "donor_name": "Park Patron",
            "donor_email": "park@civic.in",
            "amount": "2000.00",
        },
        format="json",
    )
    oid_e = init_e.data["gateway"]["order_id"]
    ver_e = admin_client.post(
        "/api/finance/donations/verify/",
        {
            "order_id": oid_e,
            "payment_id": "pay_park_2k",
            "signature": compute_payment_signature("SANDBOX_HMAC", oid_e, "pay_park_2k"),
        },
        format="json",
    )
    assert ver_e.data["distribution_triggered"] is False
    assert DepartmentAccount.objects.get(department=finance_seed["empty_dept"]).available_balance == Decimal("2000.00")

    # Sanitation (auto_distribute_enabled=False) stages PENDING_APPROVAL batch for Admin
    w_san = _create_worker_via_api(admin_client, finance_seed["san"].id, 20, active=True)
    init_s = admin_client.post(
        "/api/finance/donations/initiate/",
        {
            "department": finance_seed["san"].id,
            "donor_name": "Clean City",
            "donor_email": "clean@civic.in",
            "amount": "50000.00",
        },
        format="json",
    )
    oid_s = init_s.data["gateway"]["order_id"]
    admin_client.post(
        "/api/finance/donations/verify/",
        {
            "order_id": oid_s,
            "payment_id": "pay_san_50k",
            "signature": compute_payment_signature("SANDBOX_HMAC", oid_s, "pay_san_50k"),
        },
        format="json",
    )
    batch = DistributionBatch.objects.get(department=finance_seed["san"])
    assert batch.status == DistributionBatch.Status.PENDING_APPROVAL
    assert WorkerWallet.objects.get(worker_id=w_san["id"]).available_balance == Decimal("0.00")

    # Admin approves batch -> executes credit once (double-approve is idempotent)
    app1 = admin_client.post(f"/api/finance/distributions/{batch.id}/approve/")
    app2 = admin_client.post(f"/api/finance/distributions/{batch.id}/approve/")
    assert app1.status_code == 200
    assert app2.status_code == 200
    assert WorkerWallet.objects.get(worker_id=w_san["id"]).available_balance == Decimal("50000.00")


@pytest.mark.django_db
def test_withdrawal_upi_bank_payout_webhook_and_single_refund(finance_seed):
    admin_client = APIClient()
    admin_client.force_authenticate(user=finance_seed["admin"])

    w_data = _create_worker_via_api(admin_client, finance_seed["eng"].id, 30, active=True)
    worker = Worker.objects.get(id=w_data["id"])
    wallet = worker.wallet
    wallet.available_balance = Decimal("5000.00")
    wallet.total_received = Decimal("5000.00")
    wallet.save()

    w_client = APIClient()
    w_client.force_authenticate(user=worker.user)

    # Over-balance rejected
    bad_wdr = w_client.post(
        "/api/finance/withdrawals/",
        {"method": "UPI", "amount": "6000.00", "upi_id": "worker30@okaxis"},
        format="json",
    )
    assert bad_wdr.status_code == 400

    # 1. UPI Withdrawal -> Admin approves/dispatches -> Webhook confirms SUCCESSFUL
    upi_res = w_client.post(
        "/api/finance/withdrawals/",
        {"method": "UPI", "amount": "2000.00", "upi_id": "worker30@okaxis"},
        format="json",
    )
    assert upi_res.status_code == 201
    upi_id_req = upi_res.data["id"]

    wallet.refresh_from_db()
    assert wallet.available_balance == Decimal("3000.00")
    assert wallet.pending_withdrawal_balance == Decimal("2000.00")

    # Approve & dispatch to provider -> status PROCESSING
    disp = admin_client.post(f"/api/finance/withdrawals/{upi_id_req}/approve/")
    assert disp.status_code == 200
    assert disp.data["status"] == "PROCESSING"
    payout_ref = disp.data["payout_reference_id"]

    # Verified payout.processed webhook
    wh_ok = json.dumps(
        {"event": "payout.processed", "payload": {"payout": {"entity": {"id": payout_ref}}}}
    ).encode("utf-8")
    wh_ok_res = admin_client.post(
        "/api/finance/withdrawals/payout-webhook/",
        data=wh_ok,
        content_type="application/json",
        HTTP_X_CIVICPULSE_SIGNATURE=compute_webhook_signature(wh_ok),
    )
    assert wh_ok_res.status_code == 200
    wallet.refresh_from_db()
    assert wallet.pending_withdrawal_balance == Decimal("0.00")
    assert wallet.total_withdrawn == Decimal("2000.00")

    # 2. Bank Withdrawal -> Admin dispatches -> payout.failed webhook -> ONE-TIME refund!
    bank_id = worker.bank_accounts.first().id
    bank_res = w_client.post(
        "/api/finance/withdrawals/",
        {"method": "BANK", "amount": "1500.00", "bank_account_id": bank_id},
        format="json",
    )
    assert bank_res.status_code == 201
    bank_req_id = bank_res.data["id"]

    disp2 = admin_client.post(f"/api/finance/withdrawals/{bank_req_id}/approve/")
    payout_ref2 = disp2.data["payout_reference_id"]

    wh_fail = json.dumps(
        {
            "event": "payout.failed",
            "payload": {"payout": {"entity": {"id": payout_ref2, "failure_reason": "IFSC timeout"}}},
        }
    ).encode("utf-8")
    sig_fail = compute_webhook_signature(wh_fail)

    f1 = admin_client.post(
        "/api/finance/withdrawals/payout-webhook/",
        data=wh_fail,
        content_type="application/json",
        HTTP_X_CIVICPULSE_SIGNATURE=sig_fail,
    )
    f2 = admin_client.post(
        "/api/finance/withdrawals/payout-webhook/",
        data=wh_fail,
        content_type="application/json",
        HTTP_X_CIVICPULSE_SIGNATURE=sig_fail,
    )
    assert f1.status_code == 200
    assert f2.status_code == 200

    wallet.refresh_from_db()
    # 3000 - 1500 + 1500 (refunded ONCE!) = 3000.00
    assert wallet.available_balance == Decimal("3000.00")
    assert wallet.pending_withdrawal_balance == Decimal("0.00")
    assert WithdrawalRequest.objects.get(id=bank_req_id).refund_processed is True
    assert WalletTransaction.objects.filter(
        withdrawal_request_id=bank_req_id, transaction_type="WITHDRAWAL_REFUND"
    ).count() == 1

    # Worker dashboard & Admin dashboard both work
    assert w_client.get("/api/finance/dashboard/worker/").status_code == 200
    assert admin_client.get("/api/finance/dashboard/admin/").status_code == 200


@pytest.mark.django_db(transaction=True)
def test_concurrent_threshold_distribution_never_double_credits(finance_seed):
    admin_client = APIClient()
    admin_client.force_authenticate(user=finance_seed["admin"])
    w_data = _create_worker_via_api(admin_client, finance_seed["eng"].id, 40, active=True)

    acc = DepartmentAccount.objects.get(department=finance_seed["eng"])
    acc.available_balance = Decimal("100000.00")
    acc.total_donations_collected = Decimal("100000.00")
    acc.save()

    def run_eval():
        try:
            return evaluate_department_threshold(finance_seed["eng"].id)
        finally:
            connections.close_all()

    connections.close_all()
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(run_eval), pool.submit(run_eval)]
        results = [f.result() for f in futures]

    executed_count = sum(1 for r in results if r.get("triggered") and r.get("executed"))
    assert executed_count == 1
    assert WorkerWallet.objects.get(worker_id=w_data["id"]).available_balance == Decimal("100000.00")
    assert DepartmentAccount.objects.get(department=finance_seed["eng"]).available_balance == Decimal("0.00")


@pytest.mark.django_db
def test_department_wise_worker_isolation_and_filtering(finance_seed):
    admin_client = APIClient()
    admin_client.force_authenticate(user=finance_seed["admin"])

    eng = finance_seed["eng"]
    san = finance_seed["san"]

    # Create workers directly under /api/departments/{department_id}/workers/
    # Even if another department ID is passed in body, backend enforces URL department_id!
    eng_res = admin_client.post(
        f"/api/departments/{eng.id}/workers/",
        {
            "department": san.id,
            "full_name": "Eng Worker Alpha",
            "mobile_number": "9800112201",
            "email": "alpha@eng.in",
            "designation": "Civil Lead",
        },
        format="json",
    )
    assert eng_res.status_code == 201
    assert eng_res.data["department"] == eng.id

    san_res = admin_client.post(
        f"/api/departments/{san.id}/workers/",
        {
            "full_name": "San Worker Beta",
            "mobile_number": "9800112202",
            "email": "beta@san.in",
            "designation": "Sanitation Crew",
        },
        format="json",
    )
    assert san_res.status_code == 201
    assert san_res.data["department"] == san.id

    # Listing ENG workers returns ONLY ENG workers (never SAN workers!)
    eng_list = admin_client.get(f"/api/departments/{eng.id}/workers/")
    assert eng_list.status_code == 200
    assert eng_list.data["count"] == 1
    assert eng_list.data["results"][0]["email"] == "alpha@eng.in"

    # Listing SAN workers returns ONLY SAN workers
    san_list = admin_client.get(f"/api/departments/{san.id}/workers/")
    assert san_list.status_code == 200
    assert san_list.data["count"] == 1
    assert san_list.data["results"][0]["email"] == "beta@san.in"

    # Search within selected department
    search_miss = admin_client.get(f"/api/departments/{eng.id}/workers/?search=Beta")
    assert search_miss.status_code == 200
    assert search_miss.data["count"] == 0

    # Department counts endpoint reflects accurate worker counts
    depts_res = admin_client.get("/api/departments/")
    eng_dept_row = next(d for d in depts_res.data if d["id"] == eng.id)
    assert eng_dept_row["workers_count"] == 1
    assert eng_dept_row["active_workers_count"] == 1

    # Authority from ENG cannot access SAN's /api/departments/{san.id}/workers/
    eng_auth = CustomUser.objects.create_user(
        username="eng_auth_user",
        email="eng_auth@civic.gov",
        password="Password123!",
        role=CustomUser.Role.AUTHORITY,
        department=eng,
    )
    auth_client = APIClient()
    auth_client.force_authenticate(user=eng_auth)
    assert auth_client.get(f"/api/departments/{eng.id}/workers/").status_code == 200
    assert auth_client.get(f"/api/departments/{san.id}/workers/").status_code == 403

    # Bulk upload scoped to ENG rejects SAN rows & accepts omitted-dept rows into ENG
    csv_bytes = (
        "full_name,email,mobile_number,department_code,designation\n"
        "Eng Scoped One,scoped1@eng.in,9800112203,,Surveyor\n"
        "Wrong Dept Row,wrong@san.in,9800112204,SAN,Sweeper\n"
    ).encode("utf-8")
    csv_upload = SimpleUploadedFile("eng_workers.csv", csv_bytes, content_type="text/csv")
    bulk_res = admin_client.post(
        "/api/finance/workers/bulk-upload/",
        {"file": csv_upload, "department_id": eng.id},
        format="multipart",
    )
    assert bulk_res.status_code == 201
    assert bulk_res.data["created_count"] == 1
    assert bulk_res.data["skipped_count"] == 1
    assert Worker.objects.filter(department=eng).count() == 2
    assert Worker.objects.filter(department=san).count() == 1


@pytest.mark.django_db
def test_manual_wallet_credit_bulk_preview_distribute_and_worker_auth_flows(finance_seed):
    admin_client = APIClient()
    admin_client.force_authenticate(user=finance_seed["admin"])

    eng = finance_seed["eng"]
    san = finance_seed["san"]

    # Create ENG worker with holder name & setup token
    w_res = admin_client.post(
        f"/api/departments/{eng.id}/workers/",
        {
            "full_name": "Kiran Rao",
            "mobile_number": "9899001122",
            "email": "kiran@eng.in",
            "designation": "Road Inspector",
            "upi_id": "kiran@okaxis",
            "bank_account_holder_name": "Kiran Rao",
            "bank_account_number": "555566667777",
            "ifsc_code": "SBIN0001234",
            "bank_name": "SBI",
        },
        format="json",
    )
    assert w_res.status_code == 201
    worker_id = w_res.data["id"]
    worker_code = w_res.data["worker_code"]
    assert w_res.data["account_setup_token"]

    # Duplicate mobile number rejected
    dup_mob = admin_client.post(
        f"/api/departments/{eng.id}/workers/",
        {
            "full_name": "Other Person",
            "mobile_number": "9899001122",
            "email": "other@eng.in",
            "designation": "Helper",
        },
        format="json",
    )
    assert dup_mob.status_code == 400

    # Bulk preview detects duplicate mobile & duplicate email before import
    csv_preview = (
        "full_name,email,mobile_number,department_code,designation\n"
        "Valid New Worker,validnew@eng.in,9899001133,ENG,Technician\n"
        "Dup Mobile Worker,dupmob@eng.in,9899001122,ENG,Technician\n"
    ).encode("utf-8")
    prev_res = admin_client.post(
        "/api/finance/workers/bulk-preview/",
        {"file": SimpleUploadedFile("preview.csv", csv_preview, content_type="text/csv"), "department_id": eng.id},
        format="multipart",
    )
    assert prev_res.status_code == 200
    assert prev_res.data["valid_count"] == 1
    assert prev_res.data["invalid_count"] == 1

    # Manual wallet credit blocked when department balance is 0
    no_fund_res = admin_client.post(
        "/api/finance/wallets/manual-credit/",
        {"department": eng.id, "worker": worker_id, "amount": "500.00", "reason": "Field bonus"},
        format="json",
    )
    assert no_fund_res.status_code == 400

    # Fund SAN with ₹60,000 (exceeds ₹50,000 threshold) and create 2 SAN workers
    w_s1 = _create_worker_via_api(admin_client, san.id, 61, active=True)
    w_s2 = _create_worker_via_api(admin_client, san.id, 62, active=True)

    init_s = admin_client.post(
        "/api/finance/donations/initiate/",
        {"department": san.id, "donor_name": "Donor", "donor_email": "d@civic.in", "amount": "60000.00"},
        format="json",
    )
    oid = init_s.data["gateway"]["order_id"]
    admin_client.post(
        "/api/finance/donations/verify/",
        {
            "order_id": oid,
            "payment_id": "pay_san_60k",
            "signature": compute_payment_signature("SANDBOX_HMAC", oid, "pay_san_60k"),
        },
        format="json",
    )

    # Admin dashboard reports SAN as ready_for_distribution
    dash_res = admin_client.get("/api/finance/dashboard/admin/")
    ready_ids = [d["department_id"] for d in dash_res.data["ready_for_distribution_departments"]]
    assert san.id in ready_ids

    # Requires confirmed=true
    unconf = admin_client.post(
        "/api/finance/distributions/distribute-department/",
        {"department_id": san.id, "confirmed": False},
        format="json",
    )
    assert unconf.status_code == 400

    # Confirm distribution -> distributes ₹50,000 (₹25,000 each), retains ₹10,000 excess!
    dist_res = admin_client.post(
        "/api/finance/distributions/distribute-department/",
        {"department_id": san.id, "confirmed": True},
        format="json",
    )
    assert dist_res.status_code == 200
    assert dist_res.data["per_worker_amount"] == "25000.00"
    assert DepartmentAccount.objects.get(department=san).available_balance == Decimal("10000.00")

    # Manual wallet credit from remaining ₹10,000 SAN balance to w_s1
    # Cross-department mismatch (ENG worker with SAN dept) must fail!
    cross_res = admin_client.post(
        "/api/finance/wallets/manual-credit/",
        {"department": san.id, "worker": worker_id, "amount": "1000.00", "reason": "Mismatch"},
        format="json",
    )
    assert cross_res.status_code == 400

    man_res = admin_client.post(
        "/api/finance/wallets/manual-credit/",
        {
            "department": san.id,
            "worker": w_s1["id"],
            "amount": "1000.00",
            "reason": "Safety equipment bonus",
            "description": "Approved by admin",
        },
        format="json",
    )
    assert man_res.status_code == 201
    assert man_res.data["wallet_balance_after"] == "26000.00"
    assert man_res.data["department_balance_after"] == "9000.00"

    # Admin wallet transactions list filterable by department & worker
    tx_list = admin_client.get(f"/api/finance/wallets/transactions/?department={san.id}&worker={w_s1['id']}")
    assert tx_list.status_code == 200
    assert tx_list.data["count"] == 2  # 1 distribution + 1 manual credit

    # Worker Login using Worker ID + expected_role='WORKER', Forgot/Reset/Change password, and Self-Profile
    anon = APIClient()
    # Admin cannot log in via worker portal check
    bad_role_login = anon.post(
        "/api/auth/login/",
        {"identifier": "fin_admin", "password": "Password123!", "expected_role": "WORKER"},
        format="json",
    )
    assert bad_role_login.status_code == 400

    # Forgot & Reset password using Worker ID
    fp_res = anon.post("/api/auth/forgot-password/", {"identifier": worker_code}, format="json")
    assert fp_res.status_code == 200
    reset_token = fp_res.data["reset_token"]

    rp_res = anon.post(
        "/api/auth/reset-password/",
        {
            "token": reset_token,
            "new_password": "NewWorkerPass@2026",
            "confirm_password": "NewWorkerPass@2026",
        },
        format="json",
    )
    assert rp_res.status_code == 200

    w_login = anon.post(
        "/api/auth/login/",
        {"identifier": worker_code, "password": "NewWorkerPass@2026", "expected_role": "WORKER"},
        format="json",
    )
    assert w_login.status_code == 200
    w_client = APIClient()
    w_client.credentials(HTTP_AUTHORIZATION="Bearer " + w_login.data["access"])

    # Worker self-profile PATCH & department read, but Admin endpoints blocked (403)
    assert w_client.patch("/api/finance/workers/me/", {"address": "Depot 4"}, format="json").status_code == 200
    assert w_client.get("/api/finance/workers/me/department/").status_code == 200
    assert w_client.post(
        "/api/finance/wallets/manual-credit/",
        {"department": san.id, "worker": w_s1["id"], "amount": "100.00", "reason": "Self hack"},
        format="json",
    ).status_code == 403
    assert w_client.post(
        "/api/finance/distributions/distribute-department/",
        {"department_id": san.id, "confirmed": True},
        format="json",
    ).status_code == 403

    # Change password
    cp_res = w_client.post(
        "/api/auth/change-password/",
        {
            "current_password": "NewWorkerPass@2026",
            "new_password": "ChangedPass@2026",
            "confirm_password": "ChangedPass@2026",
        },
        format="json",
    )
    assert cp_res.status_code == 200


@pytest.mark.django_db(transaction=True)
def test_fifty_workers_exact_distribution_excess_retention_and_rounding_reconciliation(finance_seed):
    admin_client = APIClient()
    admin_client.force_authenticate(user=finance_seed["admin"])
    eng = finance_seed["eng"]  # threshold = 100,000.00
    san = finance_seed["san"]

    # Register 50 active eligible workers in ENG via bulk CSV
    csv_lines = ["full_name,email,mobile_number,department_code,designation"]
    for i in range(1, 51):
        csv_lines.append(f"ENG Crew {i},eng50_{i}@civic.in,970000{i:04d},ENG,Technician")
    csv_file = SimpleUploadedFile("fifty_workers.csv", "\n".join(csv_lines).encode("utf-8"), content_type="text/csv")
    bulk_res = admin_client.post(
        "/api/finance/workers/bulk-upload/",
        {"file": csv_file, "department_id": eng.id},
        format="multipart",
    )
    assert bulk_res.status_code == 201
    assert bulk_res.data["created_count"] == 50

    # Multiple donations totaling ₹1,50,000.00 (₹75,000 x 2) into ENG
    eng.auto_distribute_enabled = False
    eng.save(update_fields=["auto_distribute_enabled"])

    for idx in range(2):
        init = admin_client.post(
            "/api/finance/donations/initiate/",
            {"department": eng.id, "donor_name": f"Patron {idx}", "donor_email": f"p{idx}@donor.in", "amount": "75000.00"},
            format="json",
        )
        assert init.status_code == 201
        oid = init.data["gateway"]["order_id"]
        pid = f"pay_eng50_{idx}"
        ver = admin_client.post(
            "/api/finance/donations/verify/",
            {"order_id": oid, "payment_id": pid, "signature": compute_payment_signature("SANDBOX_HMAC", oid, pid)},
            format="json",
        )
        assert ver.status_code == 200

    assert DepartmentAccount.objects.get(department=eng).available_balance == Decimal("150000.00")

    # Preview confirms ₹1,00,000 pool / 50 workers = ₹2,000.00 each, ₹50,000.00 retained
    prev = admin_client.get(f"/api/finance/distributions/preview/?department_id={eng.id}")
    assert prev.status_code == 200
    assert prev.data["ready_for_distribution"] is True
    assert prev.data["eligible_workers_count"] == 50
    assert prev.data["per_worker_amount"] == "2000.00"
    assert prev.data["remaining_after_distribution"] == "50000.00"

    # Distribute with caller idempotency_key -> identical retry returns same batch without double-debiting
    idem_key = "dist_eng_50_workers_once"
    dist_1 = admin_client.post(
        "/api/finance/distributions/distribute-department/",
        {"department_id": eng.id, "confirmed": True, "idempotency_key": idem_key},
        format="json",
    )
    assert dist_1.status_code == 200
    assert dist_1.data["per_worker_amount"] == "2000.00"
    assert dist_1.data["total_allocated_amount"] == "100000.00"

    dist_dup = admin_client.post(
        "/api/finance/distributions/distribute-department/",
        {"department_id": eng.id, "confirmed": True, "idempotency_key": idem_key},
        format="json",
    )
    assert dist_dup.status_code == 200
    assert dist_dup.data["batch_code"] == dist_1.data["batch_code"]
    assert DepartmentAccount.objects.get(department=eng).available_balance == Decimal("50000.00")

    eng_wallets = WorkerWallet.objects.filter(worker__department=eng)
    assert eng_wallets.count() == 50
    assert all(w.available_balance == Decimal("2000.00") for w in eng_wallets)

    # Unequal rounding scenario on SAN: 3 workers sharing ₹100.00 -> ₹33.33 x 3 = ₹99.99, ₹0.01 retained
    san.distribution_threshold = Decimal("100.00")
    san.auto_distribute_enabled = False
    san.save(update_fields=["distribution_threshold", "auto_distribute_enabled"])
    for j in range(1, 4):
        _create_worker_via_api(admin_client, san.id, 800 + j, active=True)

    init_san = admin_client.post(
        "/api/finance/donations/initiate/",
        {"department": san.id, "donor_name": "Round Test", "donor_email": "round@test.in", "amount": "100.00"},
        format="json",
    )
    oid_s = init_san.data["gateway"]["order_id"]
    admin_client.post(
        "/api/finance/donations/verify/",
        {"order_id": oid_s, "payment_id": "pay_round_100", "signature": compute_payment_signature("SANDBOX_HMAC", oid_s, "pay_round_100")},
        format="json",
    )
    dist_san = admin_client.post(
        "/api/finance/distributions/distribute-department/",
        {"department_id": san.id, "confirmed": True, "idempotency_key": "dist_san_round"},
        format="json",
    )
    assert dist_san.status_code == 200
    assert dist_san.data["per_worker_amount"] == "33.33"
    assert dist_san.data["total_allocated_amount"] == "99.99"
    assert dist_san.data["remainder_retained"] == "0.01"
    assert DepartmentAccount.objects.get(department=san).available_balance == Decimal("0.01")

    # Ledger reconciliation check across all accounts & wallets must succeed with zero discrepancies
    call_command("reconcile_ledger")


@pytest.mark.django_db
@override_settings(
    RAZORPAY_KEY_ID="rzp_test_key123",
    RAZORPAY_KEY_SECRET="rzp_test_secret123",
    RAZORPAY_WEBHOOK_SECRET="rzp_wh_secret123",
    RAZORPAYX_ACCOUNT_NUMBER="2323230041234567",
    SANDBOX_RETURN_RESET_TOKEN=False,
    EMAIL_HOST="smtp.test.local",
)
def test_razorpay_order_webhook_amount_check_payout_mock_inactive_guard_and_emails(finance_seed):
    mail.outbox.clear()
    admin_client = APIClient()
    admin_client.force_authenticate(user=finance_seed["admin"])
    eng = finance_seed["eng"]

    # Worker creation sends activation email & hides reset token when SANDBOX_RETURN_RESET_TOKEN=False
    w_res = admin_client.post(
        f"/api/departments/{eng.id}/workers/",
        {
            "full_name": "Ramesh Security",
            "mobile_number": "9811223344",
            "email": "ramesh.sec@eng.in",
            "designation": "Foreman",
            "upi_id": "ramesh@okicici",
            "bank_account_holder_name": "Ramesh Security",
            "bank_account_number": "123456789012",
            "ifsc_code": "HDFC0000123",
            "bank_name": "HDFC Bank",
        },
        format="json",
    )
    assert w_res.status_code == 201
    assert w_res.data["account_setup_token"] is None
    assert len(mail.outbox) == 1
    assert w_res.data["worker_code"] in mail.outbox[0].body

    # Forgot password dispatches email cleanly without leaking token in public response
    anon = APIClient()
    fp_res = anon.post("/api/auth/forgot-password/", {"identifier": w_res.data["worker_code"]}, format="json")
    assert fp_res.status_code == 200
    assert "reset_token" not in fp_res.data
    assert len(mail.outbox) == 2

    # Mock Razorpay Order Creation API
    mock_order_resp = MagicMock()
    mock_order_resp.json.return_value = {"id": "order_RZP_999111", "amount": 500000, "currency": "INR"}
    mock_order_resp.raise_for_status.return_value = None

    with patch("finance.services.gateway_service.requests.post", return_value=mock_order_resp) as mock_post:
        init_res = anon.post(
            "/api/finance/donations/initiate/",
            {"department": eng.id, "donor_name": "Razorpay Donor", "donor_email": "rzp@civic.in", "amount": "5000.00"},
            format="json",
        )
        assert init_res.status_code == 201
        assert init_res.data["gateway"]["provider"] == "RAZORPAY"
        assert init_res.data["gateway"]["order_id"] == "order_RZP_999111"
        assert mock_post.called

    # Sandbox checkout must be forbidden (403) when Razorpay keys are configured
    assert anon.post("/api/finance/donations/sandbox-checkout/", {"order_id": "order_RZP_999111"}, format="json").status_code == 403

    # Webhook with tampered amount (100 paise vs 500000 paise) MUST be rejected!
    tampered_body = json.dumps({
        "event": "payment.captured",
        "payload": {"payment": {"entity": {"id": "pay_RZP_BADAMT", "order_id": "order_RZP_999111", "amount": 100, "currency": "INR"}}},
    }).encode("utf-8")
    assert anon.post(
        "/api/finance/donations/webhook/",
        data=tampered_body,
        content_type="application/json",
        HTTP_X_RAZORPAY_SIGNATURE=compute_webhook_signature(tampered_body, provider="RAZORPAY"),
    ).status_code == 400
    assert DepartmentAccount.objects.get(department=eng).available_balance == Decimal("0.00")

    # Valid Razorpay Signature verification credits ₹5,000
    sig = compute_payment_signature("RAZORPAY", "order_RZP_999111", "pay_RZP_VALID1")
    ver_res = anon.post(
        "/api/finance/donations/verify/",
        {"order_id": "order_RZP_999111", "payment_id": "pay_RZP_VALID1", "signature": sig},
        format="json",
    )
    assert ver_res.status_code == 200
    assert ver_res.data["newly_credited"] is True
    assert DepartmentAccount.objects.get(department=eng).available_balance == Decimal("5000.00")

    # Cancelled/failed donation order mark-failed blocks subsequent verify
    mock_fail_order = MagicMock()
    mock_fail_order.json.return_value = {"id": "order_RZP_CANCEL1", "amount": 200000, "currency": "INR"}
    mock_fail_order.raise_for_status.return_value = None
    with patch("finance.services.gateway_service.requests.post", return_value=mock_fail_order):
        init_cancel = anon.post(
            "/api/finance/donations/initiate/",
            {"department": eng.id, "donor_name": "Cancel Donor", "donor_email": "c@civic.in", "amount": "2000.00"},
            format="json",
        )
        assert init_cancel.status_code == 201
    mf_res = anon.post("/api/finance/donations/mark-failed/", {"order_id": "order_RZP_CANCEL1", "reason": "Dismissed"}, format="json")
    assert mf_res.status_code == 200
    assert mf_res.data["donation"]["status"] == "FAILED"

    # Manual credit ₹1,000 to worker wallet + Worker bank verification + RazorpayX composite payout
    credit_res = admin_client.post(
        "/api/finance/wallets/manual-credit/",
        {"department": eng.id, "worker": w_res.data["id"], "amount": "1000.00", "reason": "Allowance"},
        format="json",
    )
    assert credit_res.status_code == 201

    worker_user = CustomUser.objects.get(email="ramesh.sec@eng.in")
    w_client = APIClient()
    w_client.force_authenticate(user=worker_user)

    bank_id = w_res.data["bank_accounts"][0]["id"]
    b_ver = w_client.post(f"/api/finance/workers/me/bank-accounts/{bank_id}/verify/")
    assert b_ver.status_code == 200
    assert b_ver.data["beneficiary"]["is_verified"] is True

    # Submit bank withdrawal & approve with mocked RazorpayX composite payout API
    wdr_res = w_client.post(
        "/api/finance/withdrawals/",
        {"method": "BANK", "bank_account_id": bank_id, "amount": "400.00"},
        format="json",
    )
    assert wdr_res.status_code == 201
    wdr_id = wdr_res.data["id"]

    mock_payout_resp = MagicMock()
    mock_payout_resp.json.return_value = {"id": "pout_RZP_BANK_777"}
    mock_payout_resp.raise_for_status.return_value = None
    with patch("finance.services.gateway_service.requests.post", return_value=mock_payout_resp) as mock_payout_post:
        app_res = admin_client.post(f"/api/finance/withdrawals/{wdr_id}/approve/")
        assert app_res.status_code == 200
        assert app_res.data["payout_provider"] == "RAZORPAYX"
        sent_payload = mock_payout_post.call_args.kwargs["json"]
        assert sent_payload["fund_account"]["account_type"] == "bank_account"
        assert sent_payload["fund_account"]["bank_account"]["account_number"] == "123456789012"

    # Inactive worker cannot create new withdrawal
    worker_obj = Worker.objects.get(id=w_res.data["id"])
    worker_obj.is_active = False
    worker_obj.save(update_fields=["is_active"])
    inact_res = w_client.post(
        "/api/finance/withdrawals/",
        {"method": "UPI", "upi_id": "ramesh@okicici", "amount": "100.00"},
        format="json",
    )
    assert inact_res.status_code == 400
    assert "Inactive workers" in str(inact_res.data)

    # Settle payout via RazorpayX webhook (payout.processed) then reverse via payout.reversed
    settled_body = json.dumps({
        "event": "payout.processed",
        "payload": {"payout": {"entity": {"id": "pout_RZP_BANK_777", "amount": 40000}}},
    }).encode("utf-8")
    assert anon.post(
        "/api/finance/withdrawals/payout-webhook/",
        data=settled_body,
        content_type="application/json",
        HTTP_X_RAZORPAY_SIGNATURE=compute_webhook_signature(settled_body, provider="RAZORPAY"),
    ).status_code == 200
    assert WorkerWallet.objects.get(worker=worker_obj).total_withdrawn == Decimal("400.00")

    rev_body = json.dumps({
        "event": "payout.reversed",
        "payload": {"payout": {"entity": {"id": "pout_RZP_BANK_777", "amount": 40000, "failure_reason": "Account frozen"}}},
    }).encode("utf-8")
    rev_res = anon.post(
        "/api/finance/withdrawals/payout-webhook/",
        data=rev_body,
        content_type="application/json",
        HTTP_X_RAZORPAY_SIGNATURE=compute_webhook_signature(rev_body, provider="RAZORPAY"),
    )
    assert rev_res.status_code == 200
    assert rev_res.data["withdrawal_status"] == "REVERSED"
    w_after_rev = WorkerWallet.objects.get(worker=worker_obj)
    assert w_after_rev.total_withdrawn == Decimal("0.00")
    assert w_after_rev.available_balance == Decimal("1000.00")

    # Donation refund webhook debits remaining department balance (₹4,000 remaining from ₹5,000 - ₹1,000) cleanly or logs discrepancy
    refund_body = json.dumps({
        "event": "payment.refunded",
        "payload": {
            "payment": {"entity": {"id": "pay_RZP_VALID1", "order_id": "order_RZP_999111"}},
            "refund": {"entity": {"payment_id": "pay_RZP_VALID1", "amount": 500000}},
        },
    }).encode("utf-8")
    refund_res = anon.post(
        "/api/finance/donations/webhook/",
        data=refund_body,
        content_type="application/json",
        HTTP_X_RAZORPAY_SIGNATURE=compute_webhook_signature(refund_body, provider="RAZORPAY"),
    )
    # Available dept balance is 4000 < 5000 refund, so safely flags reconciliation discrepancy rather than going negative!
    assert refund_res.status_code == 200
    assert refund_res.data["status"] == "requires_admin_reconciliation"
    assert DepartmentAccount.objects.get(department=eng).available_balance == Decimal("4000.00")

    # Also verify full debited refund on another donation where department balance covers refund
    with patch("finance.services.gateway_service.requests.post", return_value=mock_order_resp):
        pass
    mock_o2 = MagicMock()
    mock_o2.json.return_value = {"id": "order_RZP_REF2", "amount": 100000, "currency": "INR"}
    mock_o2.raise_for_status.return_value = None
    with patch("finance.services.gateway_service.requests.post", return_value=mock_o2):
        init2 = anon.post(
            "/api/finance/donations/initiate/",
            {"department": eng.id, "donor_name": "Donor2", "donor_email": "d2@civic.in", "amount": "1000.00"},
            format="json",
        )
        assert init2.status_code == 201
    sig2 = compute_payment_signature("RAZORPAY", "order_RZP_REF2", "pay_RZP_REF2")
    assert anon.post(
        "/api/finance/donations/verify/",
        {"order_id": "order_RZP_REF2", "payment_id": "pay_RZP_REF2", "signature": sig2},
        format="json",
    ).status_code == 200
    assert DepartmentAccount.objects.get(department=eng).available_balance == Decimal("5000.00")

    ref2_body = json.dumps({
        "event": "refund.processed",
        "payload": {
            "payment": {"entity": {"id": "pay_RZP_REF2", "order_id": "order_RZP_REF2"}},
            "refund": {"entity": {"payment_id": "pay_RZP_REF2", "amount": 100000}},
        },
    }).encode("utf-8")
    ref2_res = anon.post(
        "/api/finance/donations/webhook/",
        data=ref2_body,
        content_type="application/json",
        HTTP_X_RAZORPAY_SIGNATURE=compute_webhook_signature(ref2_body, provider="RAZORPAY"),
    )
    assert ref2_res.status_code == 200
    assert ref2_res.data["status"] == "refunded_debited"
    assert ref2_res.data["donation_status"] == "REFUNDED"
    assert DepartmentAccount.objects.get(department=eng).available_balance == Decimal("4000.00")

    # Verify ledger reconciliation passes cleanly after reversals & refunds, and SMTP failures never crash user workflows
    call_command("reconcile_ledger")
    with patch("accounts.email_utils.send_mail", side_effect=RuntimeError("SMTP unreachable")):
        reg_res = anon.post(
            "/api/auth/register/",
            {
                "username": "smtp_resilient_citizen",
                "email": "resilient@civic.in",
                "password": "StrongPass@2026",
                "confirm_password": "StrongPass@2026",
                "first_name": "Resilient",
                "last_name": "Citizen",
            },
            format="json",
        )
        assert reg_res.status_code == 201


@pytest.mark.django_db
def test_production_settings_hardening_and_sla_command():
    import importlib
    import os
    from unittest.mock import patch as mock_patch
    from django.core.exceptions import ImproperlyConfigured

    valid_prod_env = {
        "SECRET_KEY": "prod-test-strong-secret-key-at-least-40-chars-long",
        "ALLOWED_HOSTS": "civicpulse-api.onrender.com",
        "DB_HOST": "gateway01.ap-northeast-1.prod.aws.tidbcloud.com",
        "DB_PASSWORD": "strong_tidb_password",
        "BANK_ENCRYPTION_KEY": "strong-fernet-seed-key-separate-from-django",
        "CORS_ALLOWED_ORIGINS": "https://civicpulse.vercel.app",
        "PAYMENT_MODE": "TEST",
        "ALLOW_LIVE_PAYMENTS": "False",
    }
    with mock_patch.dict(os.environ, valid_prod_env, clear=False):
        import config.settings.prod as prod_settings
        importlib.reload(prod_settings)
        assert prod_settings.DEBUG is False
        assert prod_settings.SANDBOX_RETURN_RESET_TOKEN is False
        assert prod_settings.CORS_ALLOW_ALL_ORIGINS is False
        assert "https://civicpulse.vercel.app" in prod_settings.CSRF_TRUSTED_ORIGINS
        assert prod_settings.X_FRAME_OPTIONS == "DENY"
        assert prod_settings.SECURE_CONTENT_TYPE_NOSNIFF is True
        assert prod_settings.DATABASES["default"]["ENGINE"] == "config.db_backends.tidb"

    # Reject insecure default SECRET_KEY in prod settings
    bad_secret_env = {**valid_prod_env, "SECRET_KEY": "dev-insecure-change-in-production-civicpulse"}
    with mock_patch.dict(os.environ, bad_secret_env, clear=False):
        with pytest.raises(ImproperlyConfigured, match="SECRET_KEY"):
            importlib.reload(prod_settings)

    # Reject unapproved rzp_live_ key when ALLOW_LIVE_PAYMENTS is False
    bad_live_env = {
        **valid_prod_env,
        "RAZORPAY_KEY_ID": "rzp_live_123456",
        "RAZORPAY_KEY_SECRET": "sec_live",
        "RAZORPAY_WEBHOOK_SECRET": "wh_live",
    }
    with mock_patch.dict(os.environ, bad_live_env, clear=False):
        with pytest.raises(ImproperlyConfigured, match="ALLOW_LIVE_PAYMENTS"):
            importlib.reload(prod_settings)

    call_command("check_sla")
    call_command("reconcile_ledger")


@pytest.mark.django_db
@override_settings(
    PAYMENT_MODE="SANDBOX",
    RAZORPAY_KEY_ID="",
    RAZORPAY_KEY_SECRET="",
    RAZORPAY_WEBHOOK_SECRET="",
    BANK_ENCRYPTION_KEY="",
    EMAIL_HOST="",
    EMAIL_HOST_USER="",
    EMAIL_HOST_PASSWORD="",
)
def test_admin_system_config_rbac_masking_validation_smtp_and_razorpay(tmp_path, finance_seed):
    import os
    from accounts.models import AdminAuditLog

    temp_env = tmp_path / ".env"
    temp_env.write_text("SECRET_KEY=existing_secret_do_not_touch\nDB_PASSWORD=top_secret_db\n", encoding="utf-8")

    admin_user = finance_seed["admin"]
    eng = finance_seed["eng"]

    citizen = CustomUser.objects.create_user(
        username="cfg_citizen", email="cfg_c@civic.in", password="Password123!", role=CustomUser.Role.CITIZEN
    )
    authority = CustomUser.objects.create_user(
        username="cfg_auth", email="cfg_a@civic.in", password="Password123!", role=CustomUser.Role.AUTHORITY, department=eng
    )
    anon = APIClient()
    cit_client = APIClient()
    cit_client.force_authenticate(user=citizen)
    auth_client = APIClient()
    auth_client.force_authenticate(user=authority)
    admin_client = APIClient()
    admin_client.force_authenticate(user=admin_user)

    with override_settings(ENV_FILE_PATH=temp_env), patch.dict(os.environ, {}, clear=False):
        # 1. RBAC: Unauthenticated (401), Citizen (403), Authority (403)
        assert anon.get("/api/admin/system-config/").status_code == 401
        assert cit_client.get("/api/admin/system-config/").status_code == 403
        assert auth_client.get("/api/admin/system-config/").status_code == 403
        assert cit_client.patch("/api/admin/system-config/", {"confirmed": True, "frontend_url": "http://x.com"}, format="json").status_code == 403
        assert auth_client.post("/api/admin/system-config/test-email/", {"recipient_email": "x@y.com"}, format="json").status_code == 403
        assert auth_client.post("/api/admin/system-config/test-razorpay/").status_code == 403

        # 2. Admin GET returns masked metadata only
        get_res = admin_client.get("/api/admin/system-config/")
        assert get_res.status_code == 200
        assert "audit_items" in get_res.data
        assert "top_secret_db" not in json.dumps(get_res.data)

        # 3. Validation guards: unconfirmed, LIVE mode, security keys, and BANK_ENCRYPTION_KEY protection
        assert admin_client.patch("/api/admin/system-config/", {"confirmed": False, "payment_mode": "TEST"}, format="json").status_code == 400
        assert admin_client.patch("/api/admin/system-config/", {"confirmed": True, "payment_mode": "LIVE"}, format="json").status_code == 400
        assert admin_client.patch("/api/admin/system-config/", {"confirmed": True, "SECRET_KEY": "hacked"}, format="json").status_code == 400
        assert admin_client.patch("/api/admin/system-config/", {"confirmed": True, "razorpay_key_id": "rzp_live_12345", "razorpay_key_secret": "s"}, format="json").status_code == 400

        # Create a worker with encrypted bank account -> BANK_ENCRYPTION_KEY becomes locked
        _create_worker_via_api(admin_client, eng.id, 955, active=True)
        wb = WorkerBankAccount.objects.create(
            worker=Worker.objects.get(department=eng),
            account_holder_name="Test Holder",
            ifsc_code="SBIN0001234",
            bank_name="SBI",
        )
        wb.set_account_number("999988887777")
        wb.save()
        lock_res = admin_client.patch(
            "/api/admin/system-config/",
            {"confirmed": True, "bank_encryption_key": "new_key_that_would_break_existing_records_32chars"},
            format="json",
        )
        assert lock_res.status_code == 400

        # 4. Valid Razorpay Test + SMTP configuration update (written to isolated temp_env, never real .env)
        upd_res = admin_client.patch(
            "/api/admin/system-config/",
            {
                "confirmed": True,
                "payment_mode": "TEST",
                "razorpay_key_id": "rzp_test_9988776655",
                "razorpay_key_secret": "super_secret_rzp_val",
                "razorpay_webhook_secret": "super_secret_wh_val",
                "email_host": "smtp.test.local",
                "email_port": 587,
                "email_use_tls": True,
                "email_host_user": "civic_mailer",
                "email_host_password": "super_secret_smtp_pw",
                "default_from_email": "CivicPulse <noreply@civic.test>",
                "frontend_url": "https://civic.vercel.app",
            },
            format="json",
        )
        assert upd_res.status_code == 200
        serialized = json.dumps(upd_res.data)
        assert "super_secret_rzp_val" not in serialized
        assert "super_secret_wh_val" not in serialized
        assert "super_secret_smtp_pw" not in serialized
        assert upd_res.data["config"]["payment"]["razorpay_key_id"] == "rzp_test_****6655"
        assert upd_res.data["config"]["payment"]["razorpay_key_secret_configured"] is True

        # Verify unrelated DB_PASSWORD preserved in env file & audit log records key names only
        env_text = temp_env.read_text(encoding="utf-8")
        assert "DB_PASSWORD=top_secret_db" in env_text
        assert "RAZORPAY_KEY_ID=rzp_test_9988776655" in env_text
        audit = AdminAuditLog.objects.filter(action="SYSTEM_CONFIG_UPDATED").first()
        assert audit is not None
        assert "super_secret_rzp_val" not in json.dumps(audit.details)
        assert "super_secret_smtp_pw" not in json.dumps(audit.details)

        # 5. Admin Test Email endpoint using configured locmem backend cleanly sends
        mail.outbox.clear()
        with override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend"):
            em_res = admin_client.post(
                "/api/admin/system-config/test-email/",
                {"recipient_email": "verify@civic.test"},
                format="json",
            )
            assert em_res.status_code == 200
            assert len(mail.outbox) == 1
            assert "SMTP Configuration Test" in mail.outbox[0].subject

        # 6. Admin Safe Razorpay Test Connection endpoint (read-only orders ping)
        mock_ping = MagicMock()
        mock_ping.status_code = 200
        with patch("accounts.env_config_service.requests.get", return_value=mock_ping) as mock_get:
            rzp_res = admin_client.post("/api/admin/system-config/test-razorpay/")
            assert rzp_res.status_code == 200
            assert rzp_res.data["connected"] is True
            assert rzp_res.data["mode"] == "TEST"
            assert mock_get.called
