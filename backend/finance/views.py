import json
import uuid
from decimal import Decimal
from django.conf import settings
from django.db.models import Count, Q, Sum
from django.shortcuts import get_object_or_404
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.models import AdminAuditLog, CustomUser
from accounts.permissions import IsAuthorityOrAdmin, IsSuperAdmin, IsWorker
from departments.models import Department
from notifications.models import Notification

from finance.models import (
    DepartmentAccount,
    DepartmentAccountTransaction,
    DistributionBatch,
    Donation,
    WalletTransaction,
    WithdrawalRequest,
    Worker,
    WorkerBankAccount,
    WorkerWallet,
)
from finance.serializers import (
    DepartmentAccountTransactionSerializer,
    DepartmentFundSerializer,
    DepartmentThresholdUpdateSerializer,
    DistributionBatchSerializer,
    DonationInitiateSerializer,
    DonationSerializer,
    DonationVerifySerializer,
    ManualWalletCreditSerializer,
    WalletTransactionSerializer,
    WithdrawalCreateSerializer,
    WithdrawalRequestSerializer,
    WorkerBankAccountSerializer,
    WorkerSelfProfileUpdateSerializer,
    WorkerSerializer,
    WorkerWalletSerializer,
)
from finance.services.distribution_service import (
    admin_distribute_department_funds,
    approve_and_execute_batch,
    evaluate_department_threshold,
    preview_department_distribution,
)
from finance.services.wallet_service import manual_credit_worker_wallet
from finance.services.donation_service import (
    initiate_department_donation,
    mark_donation_failed,
    refund_donation_from_webhook,
    verify_and_credit_donation,
)
from finance.services.gateway_service import (
    compute_payment_signature,
    compute_webhook_signature,
    is_razorpay_configured,
    is_razorpayx_configured,
    verify_amount_paise,
    verify_beneficiary_account,
    verify_webhook_signature,
)
from finance.services.withdrawal_service import (
    approve_and_dispatch_withdrawal,
    create_withdrawal_request,
    finalize_withdrawal_outcome,
)
from finance.services.worker_import_service import (
    bulk_import_workers_file,
    preview_bulk_import_workers_file,
)


class WorkerViewSet(viewsets.ModelViewSet):
    """
    Worker registry management for Admins & Department Authorities.
    Supports CSV/Excel bulk upload, activation toggle, search, and department filtering.
    """

    serializer_class = WorkerSerializer
    filterset_fields = ["department", "is_active", "employment_status"]
    search_fields = ["worker_code", "full_name", "email", "mobile_number", "designation"]
    ordering_fields = ["created_at", "full_name", "joining_date"]

    def get_permissions(self):
        if self.action in ("me", "me_department"):
            return [IsWorker()]
        return [IsAuthorityOrAdmin()]

    def get_queryset(self):
        user = self.request.user
        qs = (
            Worker.objects.select_related("department", "user", "wallet")
            .prefetch_related("bank_accounts")
            .all()
        )
        if user.role == CustomUser.Role.AUTHORITY:
            if user.department_id:
                qs = qs.filter(department_id=user.department_id)
            else:
                qs = qs.none()
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        dept = serializer.validated_data.get("department")
        if user.role == CustomUser.Role.AUTHORITY and dept and dept.id != user.department_id:
            raise PermissionDenied("Authorities can only register workers in their own department.")
        worker = serializer.save()
        AdminAuditLog.objects.create(
            actor=self.request.user,
            action="WORKER_CREATED",
            target_type="Worker",
            target_id=worker.worker_code,
            details={"full_name": worker.full_name, "department": worker.department.name},
        )

    def perform_update(self, serializer):
        user = self.request.user
        dept = serializer.validated_data.get("department")
        if user.role == CustomUser.Role.AUTHORITY and dept and dept.id != user.department_id:
            raise PermissionDenied("Authorities cannot transfer workers to another department.")
        worker = serializer.save()
        AdminAuditLog.objects.create(
            actor=self.request.user,
            action="WORKER_UPDATED",
            target_type="Worker",
            target_id=worker.worker_code,
            details={"full_name": worker.full_name, "department": worker.department.name},
        )

    def perform_destroy(self, instance):
        if not self.request.user.is_admin_role:
            raise PermissionError("Only Super Administrators can delete worker records.")
        user = instance.user
        code = instance.worker_code
        instance.delete()
        user.is_active = False
        user.save(update_fields=["is_active"])
        AdminAuditLog.objects.create(
            actor=self.request.user,
            action="WORKER_DELETED",
            target_type="Worker",
            target_id=code,
            details={},
        )

    @action(detail=False, methods=["get", "patch"], url_path="me")
    def me(self, request):
        worker = get_object_or_404(
            Worker.objects.select_related("department", "user", "wallet").prefetch_related(
                "bank_accounts"
            ),
            user=request.user,
        )
        if request.method == "PATCH":
            ser = WorkerSelfProfileUpdateSerializer(worker, data=request.data, partial=True)
            ser.is_valid(raise_exception=True)
            ser.save()
            worker.refresh_from_db()
        return Response(WorkerSerializer(worker).data)

    @action(detail=False, methods=["get"], url_path="me/department")
    def me_department(self, request):
        worker = get_object_or_404(
            Worker.objects.select_related("department"),
            user=request.user,
        )
        dept = worker.department
        return Response(
            {
                "department_id": dept.id,
                "name": dept.name,
                "code": dept.code,
                "description": dept.description,
                "contact_email": dept.contact_email,
                "contact_phone": dept.contact_phone,
                "worker_designation": worker.designation,
                "joining_date": worker.joining_date,
                "active_workers_count": Worker.objects.filter(
                    department=dept,
                    is_active=True,
                    employment_status=Worker.EmploymentStatus.ACTIVE,
                ).count(),
            }
        )

    @action(detail=True, methods=["post"], url_path="toggle-status")
    def toggle_status(self, request, pk=None):
        worker = self.get_object()
        worker.is_active = not worker.is_active
        worker.employment_status = (
            Worker.EmploymentStatus.ACTIVE
            if worker.is_active
            else Worker.EmploymentStatus.INACTIVE
        )
        worker.save(update_fields=["is_active", "employment_status", "updated_at"])
        worker.user.is_active = worker.is_active
        worker.user.save(update_fields=["is_active"])

        if worker.is_active:
            Notification.objects.create(
                recipient=worker.user,
                notification_type=Notification.NotificationType.ACCOUNT_ACTIVATED,
                title="Worker Account Activated",
                message=f"Your worker account ({worker.worker_code}) is active and eligible for distributions.",
            )

        AdminAuditLog.objects.create(
            actor=request.user,
            action="WORKER_STATUS_TOGGLED",
            target_type="Worker",
            target_id=worker.worker_code,
            details={"is_active": worker.is_active},
        )
        return Response(WorkerSerializer(worker).data)

    @action(detail=False, methods=["post"], url_path="bulk-preview")
    def bulk_preview(self, request):
        upload = request.FILES.get("file")
        if not upload:
            return Response(
                {"detail": "Upload a .csv or .xlsx file in the 'file' field."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        dept_id = request.data.get("department_id") or request.query_params.get("department_id")
        default_dept = None
        if dept_id:
            default_dept = get_object_or_404(Department, id=dept_id)
            if (
                request.user.role == CustomUser.Role.AUTHORITY
                and request.user.department_id != default_dept.id
            ):
                raise PermissionDenied("Not authorized to preview workers for another department.")
        elif request.user.role == CustomUser.Role.AUTHORITY:
            default_dept = request.user.department

        try:
            preview = preview_bulk_import_workers_file(upload, default_department=default_dept)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(preview)

    @action(detail=False, methods=["post"], url_path="bulk-upload")
    def bulk_upload(self, request):
        upload = request.FILES.get("file")
        if not upload:
            return Response(
                {"detail": "Upload a .csv or .xlsx file in the 'file' field."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        dept_id = request.data.get("department_id") or request.query_params.get("department_id")
        default_dept = None
        if dept_id:
            default_dept = get_object_or_404(Department, id=dept_id)
            if (
                request.user.role == CustomUser.Role.AUTHORITY
                and request.user.department_id != default_dept.id
            ):
                raise PermissionDenied("Not authorized to import workers into another department.")
        elif request.user.role == CustomUser.Role.AUTHORITY:
            if not request.user.department_id:
                raise PermissionDenied("No department assigned to your authority account.")
            default_dept = request.user.department

        try:
            summary = bulk_import_workers_file(upload, default_department=default_dept)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        AdminAuditLog.objects.create(
            actor=request.user,
            action="WORKERS_BULK_IMPORTED",
            target_type="Worker",
            target_id=default_dept.code if default_dept else "BULK",
            details={
                "created_count": summary["created_count"],
                "skipped_count": summary["skipped_count"],
                "department_id": default_dept.id if default_dept else None,
            },
        )
        return Response(summary, status=status.HTTP_201_CREATED)


class DepartmentWorkersView(generics.ListCreateAPIView):
    """
    Department-isolated Worker Management endpoint:
    GET  /api/departments/<department_id>/workers/
    POST /api/departments/<department_id>/workers/
    """

    permission_classes = [IsAuthorityOrAdmin]
    serializer_class = WorkerSerializer
    filterset_fields = ["is_active", "employment_status"]
    search_fields = ["worker_code", "full_name", "email", "mobile_number", "designation"]
    ordering_fields = ["created_at", "full_name", "joining_date"]

    def _get_authorized_department(self) -> Department:
        dept = get_object_or_404(Department, id=self.kwargs["department_id"])
        user = self.request.user
        if user.role == CustomUser.Role.AUTHORITY and user.department_id != dept.id:
            raise PermissionDenied(
                "You are not authorized to access workers belonging to another department."
            )
        return dept

    def get_queryset(self):
        dept = self._get_authorized_department()
        return (
            Worker.objects.filter(department_id=dept.id)
            .select_related("department", "user", "wallet")
            .prefetch_related("bank_accounts")
            .order_by("-created_at")
        )

    def create(self, request, *args, **kwargs):
        dept = self._get_authorized_department()
        payload = request.data.copy()
        payload["department"] = dept.id
        serializer = self.get_serializer(data=payload)
        serializer.is_valid(raise_exception=True)
        worker = serializer.save()
        AdminAuditLog.objects.create(
            actor=request.user,
            action="WORKER_CREATED",
            target_type="Worker",
            target_id=worker.worker_code,
            details={"full_name": worker.full_name, "department": dept.name, "department_id": dept.id},
        )
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        dept = self._get_authorized_department()
        if isinstance(response.data, dict):
            response.data["department"] = {
                "id": dept.id,
                "name": dept.name,
                "code": dept.code,
                "active_workers_count": Worker.objects.filter(
                    department_id=dept.id,
                    is_active=True,
                    employment_status=Worker.EmploymentStatus.ACTIVE,
                ).count(),
                "total_workers_count": Worker.objects.filter(department_id=dept.id).count(),
            }
        return response


class WorkerBankAccountViewSet(viewsets.ModelViewSet):
    """Worker-private bank account management; strict ownership isolation."""

    permission_classes = [IsWorker]
    serializer_class = WorkerBankAccountSerializer
    pagination_class = None

    def get_queryset(self):
        return WorkerBankAccount.objects.filter(worker__user=self.request.user)

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["worker"] = get_object_or_404(Worker, user=self.request.user)
        return ctx

    def perform_create(self, serializer):
        worker = get_object_or_404(Worker, user=self.request.user)
        if not worker.is_active or worker.employment_status != Worker.EmploymentStatus.ACTIVE:
            raise PermissionDenied("Inactive workers cannot register beneficiary accounts.")
        instance = serializer.save()
        res = verify_beneficiary_account(instance)
        if res.get("verified"):
            instance.is_verified = True
            instance.save(update_fields=["is_verified", "updated_at"])

    @action(detail=True, methods=["post"], url_path="verify")
    def verify_beneficiary(self, request, pk=None):
        bank = self.get_object()
        try:
            res = verify_beneficiary_account(bank)
        except Exception as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        bank.is_verified = bool(res.get("verified"))
        bank.save(update_fields=["is_verified", "updated_at"])
        return Response({"beneficiary": WorkerBankAccountSerializer(bank).data, "verification": res})


class DepartmentFundViewSet(viewsets.ReadOnlyModelViewSet):
    """Department fund balances, threshold configuration, and department account ledgers."""

    serializer_class = DepartmentFundSerializer
    pagination_class = None

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [AllowAny()]
        if self.action == "update_threshold":
            return [IsSuperAdmin()]
        return [IsAuthorityOrAdmin()]

    def get_queryset(self):
        depts = Department.objects.filter(is_active=True)
        # Ensure every active department has a DepartmentAccount row
        for d in depts:
            DepartmentAccount.objects.get_or_create(department=d)

        return (
            Department.objects.filter(is_active=True)
            .select_related("financial_account")
            .annotate(
                assigned_workers_count=Count("workers", distinct=True),
                active_workers_count=Count(
                    "workers",
                    filter=Q(
                        workers__is_active=True,
                        workers__employment_status=Worker.EmploymentStatus.ACTIVE,
                    ),
                    distinct=True,
                ),
            )
            .order_by("name")
        )

    @action(detail=True, methods=["patch"], url_path="threshold")
    def update_threshold(self, request, pk=None):
        dept = get_object_or_404(Department, pk=pk)
        serializer = DepartmentThresholdUpdateSerializer(dept, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        AdminAuditLog.objects.create(
            actor=request.user,
            action="DEPARTMENT_THRESHOLD_UPDATED",
            target_type="Department",
            target_id=str(dept.id),
            details={
                "distribution_threshold": str(dept.distribution_threshold),
                "distribution_policy": dept.distribution_policy,
                "auto_distribute_enabled": dept.auto_distribute_enabled,
            },
        )
        refreshed = self.get_queryset().get(pk=dept.pk)
        return Response(DepartmentFundSerializer(refreshed).data)

    @action(detail=True, methods=["get"], url_path="transactions")
    def transactions(self, request, pk=None):
        dept = get_object_or_404(Department, pk=pk)
        if request.user.role == CustomUser.Role.AUTHORITY and request.user.department_id != dept.id:
            return Response(
                {"detail": "Not authorized for another department's ledger."},
                status=status.HTTP_403_FORBIDDEN,
            )
        account, _ = DepartmentAccount.objects.get_or_create(department=dept)
        qs = account.transactions.all()
        page = self.paginate_queryset(qs)
        if page is not None:
            ser = DepartmentAccountTransactionSerializer(page, many=True)
            return self.get_paginated_response(ser.data)
        return Response(DepartmentAccountTransactionSerializer(qs, many=True).data)


class DonationViewSet(viewsets.ReadOnlyModelViewSet):
    """Department-wise donation initiation, backend signature verification, webhooks, and receipts."""

    serializer_class = DonationSerializer
    filterset_fields = ["department", "status"]
    search_fields = ["transaction_id", "donor_name", "donor_email", "receipt_number"]

    def get_throttles(self):
        if self.action in ("initiate", "verify", "sandbox_checkout"):
            self.throttle_scope = "donation_burst"
            return [ScopedRateThrottle()]
        if self.action == "webhook":
            self.throttle_scope = "webhook_burst"
            return [ScopedRateThrottle()]
        return super().get_throttles()

    def get_permissions(self):
        if self.action in ("initiate", "verify", "mark_failed", "webhook", "sandbox_checkout"):
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        qs = Donation.objects.select_related("department").all()
        if not user.is_authenticated:
            return qs.none()
        if user.is_admin_role:
            return qs
        if user.role == CustomUser.Role.AUTHORITY:
            return qs.filter(department_id=user.department_id) if user.department_id else qs.none()
        return qs.filter(donor_user=user)

    @action(detail=False, methods=["post"], url_path="initiate")
    def initiate(self, request):
        serializer = DonationInitiateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        try:
            donation, order_info = initiate_department_donation(
                department=d["department"],
                donor_user=request.user,
                donor_name=d["donor_name"],
                donor_email=d["donor_email"],
                donor_phone=d.get("donor_phone", ""),
                amount=d["amount"],
                note=d.get("note", ""),
                idempotency_key=d.get("idempotency_key"),
            )
        except Exception as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                "donation": DonationSerializer(donation).data,
                "gateway": order_info,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=["post"], url_path="verify")
    def verify(self, request):
        serializer = DonationVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        v = serializer.validated_data

        try:
            donation, newly_credited, dist_result = verify_and_credit_donation(
                order_id=v["order_id"],
                payment_id=v["payment_id"],
                signature=v["signature"],
            )
        except Donation.DoesNotExist:
            return Response(
                {"detail": "Donation order not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                "verified": True,
                "newly_credited": newly_credited,
                "donation": DonationSerializer(donation).data,
                "distribution_triggered": bool(dist_result and dist_result.get("triggered")),
            }
        )

    @action(detail=False, methods=["post"], url_path="mark-failed")
    def mark_failed(self, request):
        order_id = (request.data.get("order_id") or "").strip()
        reason = (request.data.get("reason") or "Payment cancelled or failed at checkout.").strip()
        if not order_id:
            return Response({"detail": "order_id is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            donation = mark_donation_failed(order_id=order_id, reason=reason)
        except Donation.DoesNotExist:
            return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"donation": DonationSerializer(donation).data})

    @action(detail=False, methods=["post"], url_path="sandbox-checkout")
    def sandbox_checkout(self, request):
        """
        Simulates the Razorpay Sandbox Gateway checkout callback when live Razorpay keys
        are not configured. Generates a real server-side HMAC signature and forwards
        through the identical verify_and_credit_donation() signature check.
        """
        if is_razorpay_configured():
            return Response(
                {"detail": "Sandbox checkout shortcut is disabled when Razorpay keys are active."},
                status=status.HTTP_403_FORBIDDEN,
            )
        order_id = (request.data.get("order_id") or "").strip()
        if not order_id:
            return Response({"detail": "order_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        payment_id = f"sbx_pay_{uuid.uuid4().hex[:14]}"
        sig = compute_payment_signature("SANDBOX_HMAC", order_id, payment_id)
        try:
            donation, newly_credited, dist_result = verify_and_credit_donation(
                order_id=order_id,
                payment_id=payment_id,
                signature=sig,
            )
        except Donation.DoesNotExist:
            return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(
            {
                "verified": True,
                "newly_credited": newly_credited,
                "donation": DonationSerializer(donation).data,
                "distribution_triggered": bool(dist_result and dist_result.get("triggered")),
            }
        )

    @action(detail=False, methods=["post"], url_path="mark-failed")
    def mark_failed(self, request):
        order_id = (request.data.get("order_id") or "").strip()
        reason = (request.data.get("reason") or "Payment cancelled or failed at checkout.").strip()
        if not order_id:
            return Response({"detail": "order_id is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            donation = mark_donation_failed(order_id=order_id, reason=reason)
        except Donation.DoesNotExist:
            return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"donation": DonationSerializer(donation).data})

    @action(detail=False, methods=["post"], url_path="webhook")
    def webhook(self, request):
        """Signature-verified gateway webhook endpoint for Razorpay / Sandbox HMAC callbacks."""
        raw_body = request.body
        rzp_sig = request.headers.get("X-Razorpay-Signature", "")
        sbx_sig = request.headers.get("X-CivicPulse-Signature", "")
        provider = "RAZORPAY" if rzp_sig else "SANDBOX_HMAC"
        sig_header = rzp_sig or sbx_sig

        if not verify_webhook_signature(
            raw_body=raw_body,
            signature_header=sig_header,
            provider=provider,
        ):
            return Response(
                {"detail": "Invalid webhook signature."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        try:
            payload = json.loads(raw_body.decode("utf-8"))
            event = payload.get("event", "")
            p_block = payload.get("payload", {})
            if event in ("payment.refunded", "refund.processed", "refund.created"):
                refund_entity = (p_block.get("refund") or {}).get("entity") or {}
                pay_entity = (p_block.get("payment") or {}).get("entity") or {}
                order_id = pay_entity.get("order_id") or refund_entity.get("order_id") or ""
                payment_id = refund_entity.get("payment_id") or pay_entity.get("id") or ""
                refund_amt = refund_entity.get("amount") or pay_entity.get("amount_refunded")
                if not payment_id and not order_id:
                    raise ValueError("Missing payment_id or order_id in refund webhook.")
                donation, outcome = refund_donation_from_webhook(
                    order_id=order_id,
                    payment_id=payment_id,
                    refund_amount_paise=refund_amt,
                    reason=event,
                )
                return Response(
                    {
                        "status": outcome.lower(),
                        "transaction_id": donation.transaction_id,
                        "donation_status": donation.status,
                    }
                )

            entity = (p_block.get("payment") or {}).get("entity") or {}
            order_id = entity.get("order_id") or ((p_block.get("order") or {}).get("entity") or {}).get("id")
            payment_id = entity.get("id") or ""
            if not order_id:
                raise ValueError("Missing order_id")
        except Donation.DoesNotExist:
            return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)
        except Exception:
            return Response(
                {"detail": "Malformed webhook payload."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if event in ("payment.captured", "order.paid"):
            paid_amount = entity.get("amount")
            paid_currency = (entity.get("currency") or "INR").upper()
            if paid_currency != "INR":
                return Response({"detail": "Unsupported payment currency."}, status=status.HTTP_400_BAD_REQUEST)
            try:
                donation, newly_credited, _ = verify_and_credit_donation(
                    order_id=order_id,
                    payment_id=payment_id,
                    signature="",
                    skip_signature_check_for_webhook=True,
                    expected_amount_paise=paid_amount,
                )
            except Donation.DoesNotExist:
                return Response(
                    {"detail": "Order not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )
            except ValueError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

            return Response(
                {
                    "status": "processed",
                    "newly_credited": newly_credited,
                    "transaction_id": donation.transaction_id,
                }
            )

        if event == "payment.failed":
            Donation.objects.filter(
                gateway_order_id=order_id, credited_to_department=False
            ).update(status=Donation.Status.FAILED)
            return Response({"status": "marked_failed"})

        return Response({"status": "ignored"})

    @action(detail=True, methods=["get"], url_path="receipt")
    def receipt(self, request, pk=None):
        donation = self.get_object()
        if donation.status != Donation.Status.SUCCESS or not donation.credited_to_department:
            return Response(
                {"detail": "Receipt is available only after payment verification succeeds."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {
                "receipt_number": donation.receipt_number,
                "transaction_id": donation.transaction_id,
                "department_name": donation.department.name,
                "department_code": donation.department.code,
                "donor_name": donation.donor_name,
                "donor_email": donation.donor_email,
                "amount": str(donation.amount),
                "currency": donation.currency,
                "gateway_provider": donation.gateway_provider,
                "gateway_payment_id": donation.gateway_payment_id,
                "verified_at": donation.verified_at,
                "status": donation.status,
            }
        )


class DistributionBatchViewSet(viewsets.ReadOnlyModelViewSet):
    """View department fund distributions, trigger threshold evaluation, and approve pending batches."""

    serializer_class = DistributionBatchSerializer
    filterset_fields = ["department", "status", "triggered_by"]

    def get_permissions(self):
        if self.action in ("evaluate", "approve", "preview_department", "distribute_department"):
            return [IsSuperAdmin()]
        return [IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        qs = (
            DistributionBatch.objects.select_related("department", "approved_by")
            .prefetch_related("details__worker")
            .all()
        )
        if user.is_admin_role:
            return qs
        if user.role == CustomUser.Role.AUTHORITY:
            return qs.filter(department_id=user.department_id) if user.department_id else qs.none()
        if user.role == CustomUser.Role.WORKER:
            return qs.filter(details__worker__user=user).distinct()
        return qs.none()

    @action(detail=False, methods=["post"], url_path="evaluate")
    def evaluate(self, request):
        dept_id = request.data.get("department")
        force_manual = bool(request.data.get("force_manual", False))
        target_depts = (
            Department.objects.filter(id=dept_id, is_active=True)
            if dept_id
            else Department.objects.filter(is_active=True)
        )
        outcomes = []
        for dept in target_depts:
            res = evaluate_department_threshold(
                dept.id,
                trigger_source=DistributionBatch.TriggerSource.MANUAL_ADMIN,
                actor=request.user,
                force_manual=force_manual,
            )
            item = {
                "department_id": dept.id,
                "department": dept.name,
                "triggered": res["triggered"],
                "reason": res.get("reason", "BATCH_CREATED"),
                "executed": res.get("executed", False),
            }
            if res.get("batch"):
                item["batch"] = DistributionBatchSerializer(res["batch"]).data
            outcomes.append(item)
        return Response({"results": outcomes})

    @action(detail=True, methods=["post"], url_path="approve")
    def approve(self, request, pk=None):
        try:
            batch = approve_and_execute_batch(int(pk), request.user)
        except DistributionBatch.DoesNotExist:
            return Response({"detail": "Batch not found."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(DistributionBatchSerializer(batch).data)

    @action(detail=False, methods=["get"], url_path="preview")
    def preview_department(self, request):
        dept_id = request.query_params.get("department_id")
        if not dept_id:
            return Response({"detail": "department_id is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            preview = preview_department_distribution(int(dept_id))
        except Department.DoesNotExist:
            return Response({"detail": "Department not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(preview)

    @action(detail=False, methods=["post"], url_path="distribute-department")
    def distribute_department(self, request):
        dept_id = request.data.get("department_id")
        confirmed = bool(request.data.get("confirmed", False))
        if not dept_id:
            return Response({"detail": "department_id is required."}, status=status.HTTP_400_BAD_REQUEST)
        if not confirmed:
            return Response(
                {"detail": "Administrator confirmation (confirmed=true) is required to execute distribution."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            batch = admin_distribute_department_funds(
                int(dept_id),
                request.user,
                idempotency_key=request.data.get("idempotency_key"),
            )
        except Department.DoesNotExist:
            return Response({"detail": "Department not found."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(DistributionBatchSerializer(batch).data, status=status.HTTP_200_OK)


class ManualWalletCreditView(APIView):
    """Super Admin manual credit to a worker wallet funded strictly from their department balance."""

    permission_classes = [IsSuperAdmin]

    def post(self, request):
        serializer = ManualWalletCreditSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        try:
            result = manual_credit_worker_wallet(
                department_id=d["department"],
                worker_id=d["worker"],
                amount=d["amount"],
                description=d.get("description", ""),
                reason=d["reason"],
                admin_user=request.user,
            )
        except (Department.DoesNotExist, Worker.DoesNotExist):
            return Response({"detail": "Department or Worker not found."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(result, status=status.HTTP_201_CREATED)


class AdminWalletTransactionListView(generics.ListAPIView):
    """Super Admin global wallet transaction history with department and worker filters."""

    permission_classes = [IsSuperAdmin]
    serializer_class = WalletTransactionSerializer
    filterset_fields = ["transaction_type", "transaction_source", "status"]
    search_fields = [
        "reference_id",
        "wallet__worker__worker_code",
        "wallet__worker__full_name",
        "reason",
        "description",
    ]

    def get_queryset(self):
        qs = WalletTransaction.objects.select_related(
            "wallet__worker",
            "wallet__worker__department",
            "performed_by",
        ).all()
        dept_id = self.request.query_params.get("department")
        worker_id = self.request.query_params.get("worker")
        if dept_id:
            qs = qs.filter(wallet__worker__department_id=dept_id)
        if worker_id:
            qs = qs.filter(wallet__worker_id=worker_id)
        return qs


class WorkerWalletMeView(APIView):
    """Worker-exclusive access to their own wallet balance and metrics."""

    permission_classes = [IsWorker]

    def get(self, request):
        worker = get_object_or_404(Worker, user=request.user)
        wallet, _ = WorkerWallet.objects.get_or_create(worker=worker)
        recent_tx = WalletTransaction.objects.filter(wallet=wallet)[:10]
        return Response(
            {
                "wallet": WorkerWalletSerializer(wallet).data,
                "recent_transactions": WalletTransactionSerializer(recent_tx, many=True).data,
            }
        )


class WorkerWalletTransactionsView(generics.ListAPIView):
    """Paginated immutable ledger for the authenticated worker's wallet."""

    permission_classes = [IsWorker]
    serializer_class = WalletTransactionSerializer

    def get_queryset(self):
        worker = get_object_or_404(Worker, user=self.request.user)
        return WalletTransaction.objects.filter(wallet__worker=worker)


class WithdrawalRequestViewSet(viewsets.ModelViewSet):
    """
    Worker payout requests (UPI & Bank Account) with fund reservation,
    admin approval/payout dispatch, webhook verification, and one-time refunds.
    """

    serializer_class = WithdrawalRequestSerializer
    filterset_fields = ["status", "method", "worker__department"]
    http_method_names = ["get", "post", "head", "options"]

    def get_throttles(self):
        if self.action == "create":
            self.throttle_scope = "withdrawal_burst"
            return [ScopedRateThrottle()]
        if self.action == "payout_webhook":
            self.throttle_scope = "webhook_burst"
            return [ScopedRateThrottle()]
        return super().get_throttles()

    def get_permissions(self):
        if self.action == "create":
            return [IsWorker()]
        if self.action in ("approve", "confirm_sandbox_payout", "reject"):
            return [IsSuperAdmin()]
        if self.action == "payout_webhook":
            return [AllowAny()]
        return [IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        qs = WithdrawalRequest.objects.select_related(
            "worker", "worker__department", "wallet", "bank_account"
        ).all()
        if user.is_admin_role:
            return qs
        if user.role == CustomUser.Role.WORKER:
            return qs.filter(worker__user=user)
        if user.role == CustomUser.Role.AUTHORITY:
            return qs.filter(worker__department_id=user.department_id) if user.department_id else qs.none()
        return qs.none()

    def create(self, request, *args, **kwargs):
        worker = get_object_or_404(Worker, user=request.user)
        serializer = WithdrawalCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        try:
            wdr = create_withdrawal_request(
                worker=worker,
                method=d["method"],
                amount=d["amount"],
                upi_id=d.get("upi_id", ""),
                bank_account_id=d.get("bank_account_id"),
            )
        except Exception as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response(WithdrawalRequestSerializer(wdr).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="approve")
    def approve(self, request, pk=None):
        try:
            wdr = approve_and_dispatch_withdrawal(int(pk), request.user)
        except WithdrawalRequest.DoesNotExist:
            return Response({"detail": "Withdrawal not found."}, status=status.HTTP_404_NOT_FOUND)
        except Exception as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(WithdrawalRequestSerializer(wdr).data)

    @action(detail=True, methods=["post"], url_path="confirm-sandbox-payout")
    def confirm_sandbox_payout(self, request, pk=None):
        """
        Simulates payout gateway webhook settlement for SANDBOX_PAYOUT transfers
        when live RazorpayX is not configured. Requires PROCESSING state & payout_reference_id.
        """
        if is_razorpayx_configured():
            return Response(
                {"detail": "Sandbox payout settlement is disabled when RazorpayX is active."},
                status=status.HTTP_403_FORBIDDEN,
            )
        outcome = (request.data.get("outcome") or "SUCCESSFUL").upper()
        reason = request.data.get("failure_reason", "")
        if outcome not in ("SUCCESSFUL", "FAILED"):
            return Response(
                {"detail": "outcome must be SUCCESSFUL or FAILED."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            wdr = finalize_withdrawal_outcome(
                withdrawal_id=int(pk),
                outcome=outcome,
                failure_reason=reason,
                actor=request.user,
            )
        except WithdrawalRequest.DoesNotExist:
            return Response({"detail": "Withdrawal not found."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(WithdrawalRequestSerializer(wdr).data)

    @action(detail=False, methods=["post"], url_path="payout-webhook")
    def payout_webhook(self, request):
        """Signature-verified payout settlement webhook."""
        raw_body = request.body
        rzp_sig = request.headers.get("X-Razorpay-Signature", "")
        sbx_sig = request.headers.get("X-CivicPulse-Signature", "")
        provider = "RAZORPAY" if rzp_sig else "SANDBOX_HMAC"
        sig_header = rzp_sig or sbx_sig

        if not verify_webhook_signature(
            raw_body=raw_body,
            signature_header=sig_header,
            provider=provider,
        ):
            return Response(
                {"detail": "Invalid payout webhook signature."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        try:
            payload = json.loads(raw_body.decode("utf-8"))
            event = payload.get("event", "")
            entity = payload["payload"]["payout"]["entity"]
            payout_ref = entity["id"]
            failure_reason = entity.get("failure_reason", "")
        except Exception:
            return Response(
                {"detail": "Malformed payout webhook payload."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if event == "payout.processed":
            outcome = WithdrawalRequest.Status.SUCCESSFUL
        elif event == "payout.reversed":
            outcome = WithdrawalRequest.Status.REVERSED
        elif event in ("payout.failed", "payout.rejected"):
            outcome = WithdrawalRequest.Status.FAILED
        else:
            return Response({"status": "ignored"})

        try:
            payout_amount_paise = entity.get("amount")
            if payout_amount_paise is not None:
                target_wdr = WithdrawalRequest.objects.filter(payout_reference_id=payout_ref).first()
                if target_wdr and not verify_amount_paise(target_wdr.amount, payout_amount_paise):
                    return Response({"detail": "Payout webhook amount mismatch."}, status=status.HTTP_400_BAD_REQUEST)

            wdr = finalize_withdrawal_outcome(
                payout_reference_id=payout_ref,
                outcome=outcome,
                failure_reason=failure_reason,
            )
        except WithdrawalRequest.DoesNotExist:
            return Response({"detail": "Payout reference not found."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        return Response({"status": "processed", "withdrawal_status": wdr.status})

    @action(detail=True, methods=["post"], url_path="reject")
    def reject(self, request, pk=None):
        reason = (request.data.get("reason") or "Rejected by administrator.").strip()
        try:
            wdr = finalize_withdrawal_outcome(
                withdrawal_id=int(pk),
                outcome=WithdrawalRequest.Status.REJECTED,
                failure_reason=reason,
                actor=request.user,
            )
        except WithdrawalRequest.DoesNotExist:
            return Response({"detail": "Withdrawal not found."}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(WithdrawalRequestSerializer(wdr).data)


class AdminFinanceDashboardView(APIView):
    """Comprehensive Admin Financial & Distribution Dashboard metrics."""

    permission_classes = [IsSuperAdmin]

    def get(self, request):
        dept_id = request.query_params.get("department")
        depts_qs = Department.objects.filter(is_active=True).select_related("financial_account")
        workers_qs = Worker.objects.all()
        wallets_qs = WorkerWallet.objects.all()
        wdr_qs = WithdrawalRequest.objects.all()
        dist_qs = DistributionBatch.objects.all()

        if dept_id:
            depts_qs = depts_qs.filter(id=dept_id)
            workers_qs = workers_qs.filter(department_id=dept_id)
            wallets_qs = wallets_qs.filter(worker__department_id=dept_id)
            wdr_qs = wdr_qs.filter(worker__department_id=dept_id)
            dist_qs = dist_qs.filter(department_id=dept_id)

        acc_qs = DepartmentAccount.objects.filter(department__in=depts_qs)
        acc_agg = acc_qs.aggregate(
            collected=Sum("total_donations_collected"),
            available=Sum("available_balance"),
            distributed=Sum("total_distributed"),
        )
        wallet_agg = wallets_qs.aggregate(total=Sum("available_balance"))
        pending_wdr = wdr_qs.filter(
            status__in=[
                WithdrawalRequest.Status.PENDING,
                WithdrawalRequest.Status.APPROVED,
                WithdrawalRequest.Status.PROCESSING,
            ]
        ).aggregate(cnt=Count("id"), amt=Sum("amount"))
        success_wdr = wdr_qs.filter(
            status=WithdrawalRequest.Status.SUCCESSFUL
        ).aggregate(cnt=Count("id"), amt=Sum("amount"))

        dept_analytics = []
        ready_departments = []
        for d in depts_qs:
            acc = getattr(d, "financial_account", None) or DepartmentAccount.objects.create(department=d)
            active_cnt = d.workers.filter(
                is_active=True, employment_status=Worker.EmploymentStatus.ACTIVE
            ).count()
            dept_analytics.append(
                {
                    "id": d.id,
                    "name": d.name,
                    "code": d.code,
                    "workers_count": active_cnt,
                    "collected": float(acc.total_donations_collected),
                    "available": float(acc.available_balance),
                    "distributed": float(acc.total_distributed),
                    "threshold": float(d.distribution_threshold),
                }
            )
            if acc.available_balance >= d.distribution_threshold:
                ready_departments.append(preview_department_distribution(d.id))

        return Response(
            {
                "summary": {
                    "total_workers": workers_qs.count(),
                    "active_workers": workers_qs.filter(
                        is_active=True, employment_status=Worker.EmploymentStatus.ACTIVE
                    ).count(),
                    "total_departments": depts_qs.count(),
                    "total_donations_collected": str(acc_agg["collected"] or Decimal("0.00")),
                    "total_available_department_funds": str(acc_agg["available"] or Decimal("0.00")),
                    "total_amount_distributed": str(acc_agg["distributed"] or Decimal("0.00")),
                    "total_worker_wallet_balances": str(wallet_agg["total"] or Decimal("0.00")),
                    "pending_withdrawals_count": pending_wdr["cnt"] or 0,
                    "pending_withdrawals_amount": str(pending_wdr["amt"] or Decimal("0.00")),
                    "successful_withdrawals_count": success_wdr["cnt"] or 0,
                    "successful_withdrawals_amount": str(success_wdr["amt"] or Decimal("0.00")),
                },
                "department_analytics": dept_analytics,
                "ready_for_distribution_departments": ready_departments,
                "recent_distributions": DistributionBatchSerializer(
                    dist_qs.select_related("department", "approved_by")[:10], many=True
                ).data,
            }
        )


class WorkerDashboardView(APIView):
    """Worker-exclusive dashboard combining profile, department, wallet, transactions, withdrawals, and notifications."""

    permission_classes = [IsWorker]

    def get(self, request):
        worker = get_object_or_404(
            Worker.objects.select_related("department", "wallet").prefetch_related(
                "bank_accounts"
            ),
            user=request.user,
        )
        wallet, _ = WorkerWallet.objects.get_or_create(worker=worker)
        transactions = WalletTransaction.objects.filter(wallet=wallet)[:15]
        withdrawals = WithdrawalRequest.objects.filter(worker=worker)[:10]
        notifications = Notification.objects.filter(recipient=request.user)[:10]

        return Response(
            {
                "worker": WorkerSerializer(worker).data,
                "wallet": WorkerWalletSerializer(wallet).data,
                "transactions": WalletTransactionSerializer(transactions, many=True).data,
                "withdrawals": WithdrawalRequestSerializer(withdrawals, many=True).data,
                "notifications_count": Notification.objects.filter(
                    recipient=request.user, is_read=False
                ).count(),
                "recent_notifications": [
                    {
                        "id": n.id,
                        "title": n.title,
                        "message": n.message,
                        "is_read": n.is_read,
                        "created_at": n.created_at,
                    }
                    for n in notifications
                ],
            }
        )
