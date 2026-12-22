import csv
import io
import uuid
from datetime import date, datetime
from django.core import signing
from django.db import transaction
from django.utils.text import slugify
import openpyxl
from accounts.email_utils import send_worker_activation_email
from accounts.models import CustomUser
from departments.models import Department
from finance.models import Worker, WorkerBankAccount
from finance.utils.crypto import (
    validate_bank_account_number,
    validate_ifsc_code,
    validate_upi_id,
)
from notifications.models import Notification


def generate_worker_code(dept_code: str) -> str:
    clean_dept = (dept_code or "GEN").upper()[:6]
    suffix = uuid.uuid4().hex[:6].upper()
    candidate = f"WRK-{clean_dept}-{suffix}"
    while Worker.objects.filter(worker_code=candidate).exists():
        candidate = f"WRK-{clean_dept}-{uuid.uuid4().hex[:6].upper()}"
    return candidate


def _parse_joining_date(raw_val) -> date:
    if isinstance(raw_val, datetime):
        return raw_val.date()
    if isinstance(raw_val, date):
        return raw_val
    text = str(raw_val or "").strip()
    if not text:
        return date.today()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return date.today()


def _parse_rows_from_file(file_obj) -> list[dict]:
    filename = (file_obj.name or "").lower()
    rows: list[dict] = []

    if filename.endswith(".csv"):
        decoded = file_obj.read().decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(decoded))
        for r in reader:
            rows.append({(k or "").strip().lower(): v for k, v in r.items()})
    elif filename.endswith(".xlsx"):
        wb = openpyxl.load_workbook(file_obj, read_only=True, data_only=True)
        ws = wb.active
        all_rows = list(ws.iter_rows(values_only=True))
        if not all_rows:
            return []
        headers = [str(h or "").strip().lower() for h in all_rows[0]]
        for vals in all_rows[1:]:
            if not any(vals):
                continue
            rows.append({headers[i]: vals[i] for i in range(min(len(headers), len(vals)))})
    else:
        raise ValueError("Unsupported file format. Please upload a .csv or .xlsx file.")
    return rows


def _validate_worker_row(
    row: dict,
    departments_by_key: dict,
    default_department: Department | None = None,
    seen_emails: set | None = None,
    seen_mobiles: set | None = None,
    seen_codes: set | None = None,
) -> tuple[dict, Department]:
    full_name = str(row.get("full_name") or "").strip()
    email = str(row.get("email") or "").strip().lower()
    mobile = str(row.get("mobile_number") or "").strip()
    requested_code = str(row.get("worker_id") or row.get("worker_code") or "").strip().upper()
    dept_key = str(row.get("department") or row.get("department_code") or "").strip().lower()
    designation = str(row.get("designation") or "Field Worker").strip()

    if not full_name or not email or not mobile:
        raise ValueError("full_name, email, and mobile_number are required.")

    if default_department is not None:
        if dept_key and departments_by_key.get(dept_key) != default_department:
            raise ValueError(
                f"Row department '{dept_key}' does not match selected department '{default_department.code}'."
            )
        dept = default_department
    else:
        if not dept_key:
            raise ValueError("department or department_code is required.")
        dept = departments_by_key.get(dept_key)
        if not dept:
            raise ValueError(f"Unknown department '{dept_key}'.")

    if Worker.objects.filter(email__iexact=email).exists() or CustomUser.objects.filter(email__iexact=email).exists():
        raise ValueError(f"Email '{email}' is already registered.")
    if seen_emails is not None and email in seen_emails:
        raise ValueError(f"Duplicate email '{email}' within uploaded file.")

    if Worker.objects.filter(mobile_number=mobile).exists():
        raise ValueError(f"Mobile number '{mobile}' is already registered.")
    if seen_mobiles is not None and mobile in seen_mobiles:
        raise ValueError(f"Duplicate mobile number '{mobile}' within uploaded file.")

    if requested_code:
        if Worker.objects.filter(worker_code__iexact=requested_code).exists():
            raise ValueError(f"Worker ID '{requested_code}' already exists.")
        if seen_codes is not None and requested_code in seen_codes:
            raise ValueError(f"Duplicate Worker ID '{requested_code}' within uploaded file.")

    upi_id = validate_upi_id(str(row.get("upi_id") or ""))
    bank_acc_num = str(row.get("bank_account_number") or "").strip()
    ifsc = str(row.get("ifsc_code") or "").strip()
    bank_name = str(row.get("bank_name") or "").strip()
    holder_name = str(row.get("bank_account_holder_name") or full_name).strip()

    if bank_acc_num:
        validate_bank_account_number(bank_acc_num)
        ifsc = validate_ifsc_code(ifsc)

    emp_status = str(row.get("employment_status") or "ACTIVE").upper()
    if emp_status not in ("ACTIVE", "INACTIVE", "ON_LEAVE", "TERMINATED"):
        raise ValueError(f"Invalid employment_status '{emp_status}'.")

    if seen_emails is not None:
        seen_emails.add(email)
    if seen_mobiles is not None:
        seen_mobiles.add(mobile)
    if seen_codes is not None and requested_code:
        seen_codes.add(requested_code)

    return {
        "worker_code": requested_code,
        "full_name": full_name,
        "email": email,
        "mobile_number": mobile,
        "designation": designation,
        "address": str(row.get("address") or "").strip(),
        "joining_date": _parse_joining_date(row.get("joining_date")).isoformat(),
        "employment_status": emp_status,
        "upi_id": upi_id,
        "bank_account_number": bank_acc_num,
        "ifsc_code": ifsc,
        "bank_name": bank_name,
        "bank_account_holder_name": holder_name,
        "password": str(row.get("password") or "Worker@2026").strip(),
    }, dept


def preview_bulk_import_workers_file(file_obj, default_department: Department | None = None) -> dict:
    """Parse and validate CSV/XLSX worker upload before committing records to TiDB."""
    rows = _parse_rows_from_file(file_obj)
    departments_by_key = {}
    for d in Department.objects.all():
        departments_by_key[d.code.lower()] = d
        departments_by_key[d.name.lower()] = d
        departments_by_key[str(d.id)] = d

    seen_emails, seen_mobiles, seen_codes = set(), set(), set()
    valid_rows = []
    invalid_rows = []

    for idx, row in enumerate(rows, start=2):
        try:
            cleaned, dept = _validate_worker_row(
                row,
                departments_by_key,
                default_department=default_department,
                seen_emails=seen_emails,
                seen_mobiles=seen_mobiles,
                seen_codes=seen_codes,
            )
            valid_rows.append(
                {
                    "row": idx,
                    "worker_code": cleaned["worker_code"] or f"AUTO ({dept.code})",
                    "full_name": cleaned["full_name"],
                    "email": cleaned["email"],
                    "mobile_number": cleaned["mobile_number"],
                    "department": dept.name,
                    "department_code": dept.code,
                    "designation": cleaned["designation"],
                    "employment_status": cleaned["employment_status"],
                    "upi_id": cleaned["upi_id"],
                }
            )
        except Exception as exc:
            invalid_rows.append(
                {
                    "row": idx,
                    "full_name": str(row.get("full_name") or ""),
                    "email": str(row.get("email") or ""),
                    "mobile_number": str(row.get("mobile_number") or ""),
                    "error": str(exc),
                }
            )

    return {
        "total_rows": len(rows),
        "valid_count": len(valid_rows),
        "invalid_count": len(invalid_rows),
        "valid_rows": valid_rows,
        "invalid_rows": invalid_rows,
    }


def _create_single_worker_row(
    row: dict,
    departments_by_key: dict,
    default_department: Department | None = None,
) -> Worker:
    cleaned, dept = _validate_worker_row(
        row,
        departments_by_key,
        default_department=default_department,
    )

    base_username = slugify(cleaned["email"].split("@")[0]).replace("-", "_") or "worker"
    username = base_username
    while CustomUser.objects.filter(username=username).exists():
        username = f"{base_username}_{uuid.uuid4().hex[:4]}"

    parts = cleaned["full_name"].split(" ", 1)
    first_name = parts[0]
    last_name = parts[1] if len(parts) > 1 else ""

    user = CustomUser(
        username=username,
        email=cleaned["email"],
        first_name=first_name,
        last_name=last_name,
        phone=cleaned["mobile_number"],
        department=dept,
        designation=cleaned["designation"],
        address=cleaned["address"],
        role=CustomUser.Role.WORKER,
        is_active=(cleaned["employment_status"] == "ACTIVE"),
    )
    user.set_password(cleaned["password"])
    user.save()

    worker = Worker.objects.create(
        worker_code=cleaned["worker_code"] or generate_worker_code(dept.code),
        user=user,
        department=dept,
        full_name=cleaned["full_name"],
        mobile_number=cleaned["mobile_number"],
        email=cleaned["email"],
        designation=cleaned["designation"],
        address=cleaned["address"],
        joining_date=_parse_joining_date(cleaned["joining_date"]),
        employment_status=cleaned["employment_status"],
        is_active=(cleaned["employment_status"] == "ACTIVE"),
        upi_id=cleaned["upi_id"],
    )

    if cleaned["bank_account_number"]:
        bank_record = WorkerBankAccount(
            worker=worker,
            account_holder_name=cleaned["bank_account_holder_name"],
            ifsc_code=cleaned["ifsc_code"],
            bank_name=cleaned["bank_name"] or "Registered Bank",
            upi_id=cleaned["upi_id"],
            is_primary=True,
        )
        bank_record.set_account_number(cleaned["bank_account_number"])
        bank_record.save()

    Notification.objects.create(
        recipient=user,
        notification_type=Notification.NotificationType.ACCOUNT_CREATED,
        title=f"Worker Account Created: {worker.worker_code}",
        message=f"Welcome to {dept.name}. Your Worker ID is {worker.worker_code} and your wallet is active.",
    )
    if worker.is_active:
        signer = signing.TimestampSigner(salt="civicpulse-password-reset-v1")
        send_worker_activation_email(worker, signer.sign(str(user.id)))
    return worker


def bulk_import_workers_file(file_obj, default_department: Department | None = None) -> dict:
    """Import worker records from uploaded CSV or XLSX file with row-level validation."""
    rows = _parse_rows_from_file(file_obj)
    if not rows:
        return {"created_count": 0, "skipped_count": 0, "errors": ["Uploaded file has no data rows."], "workers": []}

    departments_by_key = {}
    for d in Department.objects.all():
        departments_by_key[d.code.lower()] = d
        departments_by_key[d.name.lower()] = d
        departments_by_key[str(d.id)] = d

    created_workers = []
    errors = []

    for idx, row in enumerate(rows, start=2):
        try:
            with transaction.atomic():
                w = _create_single_worker_row(
                    row,
                    departments_by_key,
                    default_department=default_department,
                )
                created_workers.append(
                    {
                        "id": w.id,
                        "worker_code": w.worker_code,
                        "full_name": w.full_name,
                        "email": w.email,
                        "department": w.department.name,
                    }
                )
        except Exception as exc:
            errors.append(f"Row {idx}: {exc}")

    return {
        "created_count": len(created_workers),
        "skipped_count": len(errors),
        "errors": errors,
        "workers": created_workers,
    }
