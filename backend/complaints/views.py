from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.email_utils import send_complaint_notification_email
from accounts.models import AdminAuditLog, CustomUser
from accounts.permissions import IsAuthorityOrAdmin, IsCitizen, IsSuperAdmin
from notifications.models import Notification

from .models import (
    Complaint,
    ComplaintHistory,
    ComplaintImage,
    ComplaintVerification,
    SLAConfiguration,
)
from .serializers import (
    AuthorityResponseSerializer,
    ComplaintAssignSerializer,
    ComplaintCreateSerializer,
    ComplaintDetailSerializer,
    ComplaintListSerializer,
    ComplaintStatusUpdateSerializer,
    ComplaintVerificationSerializer,
    ComplaintVerifySerializer,
    PriorityOverrideSerializer,
    ResolutionConfirmSerializer,
    ResolutionReopenSerializer,
    SLAConfigurationSerializer,
)
from .services.ai_service import analyze_complaint_text
from .services.geo_duplicate import find_potential_duplicates, haversine_distance_meters
from .services.priority_engine import recalculate_and_save_priority
from .services.sla_service import assign_sla_deadline, check_and_escalate_overdue_complaints


def _notify_department_authorities(complaint: Complaint, title: str, message: str, notif_type: str):
    if complaint.assigned_authority:
        Notification.objects.create(
            recipient=complaint.assigned_authority,
            complaint=complaint,
            notification_type=notif_type,
            title=title,
            message=message,
        )
        return

    if complaint.department:
        authorities = CustomUser.objects.filter(
            role=CustomUser.Role.AUTHORITY,
            department=complaint.department,
            is_active=True,
        )
        for auth_user in authorities:
            Notification.objects.create(
                recipient=auth_user,
                complaint=complaint,
                notification_type=notif_type,
                title=title,
                message=message,
            )


class ComplaintViewSet(viewsets.ModelViewSet):
    """
    Full lifecycle CivicPulse complaint API with role-based visibility,
    explainable priority sorting, duplicate detection, community verification,
    and citizen-confirmed resolution.
    """

    filterset_fields = ["status", "category", "department", "priority_level", "ward", "is_overdue"]
    search_fields = ["reference_id", "title", "description", "address", "ward"]
    ordering_fields = ["priority_score", "created_at", "sla_deadline", "updated_at"]
    ordering = ["-priority_score", "-created_at"]

    def get_permissions(self):
        if self.action in ("nearby", "analyze", "check_duplicates"):
            return [IsAuthenticated()] if self.action != "nearby" else [AllowAny()]
        if self.action == "create":
            return [IsAuthenticated()]
        if self.action in ("update_status", "assign", "respond", "overdue", "run_sla_check"):
            return [IsAuthorityOrAdmin()]
        if self.action == "override_priority":
            return [IsSuperAdmin()]
        if self.action in ("verify", "confirm_resolution", "reopen"):
            return [IsAuthenticated()]
        return [IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        qs = (
            Complaint.objects.select_related(
                "category",
                "department",
                "citizen",
                "assigned_authority",
                "duplicate_of",
            )
            .annotate(
                linked_reports_count=Count("linked_duplicates", distinct=True),
                verifications_count=Count("verifications", distinct=True),
            )
        )

        # Role-based scoping on list view
        if self.action == "list":
            scope = self.request.query_params.get("scope", "").lower()
            if user.role == CustomUser.Role.CITIZEN:
                if scope != "community":
                    qs = qs.filter(citizen=user)
            elif user.role == CustomUser.Role.AUTHORITY:
                if user.department_id:
                    qs = qs.filter(
                        Q(department_id=user.department_id) | Q(assigned_authority=user)
                    )
                else:
                    qs = qs.filter(assigned_authority=user)

        effective_priority = self.request.query_params.get("effective_priority")
        if effective_priority:
            qs = qs.filter(
                Q(is_priority_overridden=True, override_priority_level=effective_priority)
                | Q(is_priority_overridden=False, priority_level=effective_priority)
            )

        assigned_to_me = self.request.query_params.get("assigned_to_me")
        if assigned_to_me == "true" and user.is_authenticated:
            qs = qs.filter(assigned_authority=user)

        return qs

    def get_serializer_class(self):
        if self.action == "create":
            return ComplaintCreateSerializer
        if self.action == "retrieve":
            return ComplaintDetailSerializer
        return ComplaintListSerializer

    def _assert_authority_can_manage(self, user: CustomUser, complaint: Complaint):
        if user.is_admin_role:
            return None
        if user.role == CustomUser.Role.AUTHORITY:
            if complaint.department_id == user.department_id or complaint.assigned_authority_id == user.id:
                return None
        return Response(
            {"detail": "You are not authorized to manage complaints outside your department."},
            status=status.HTTP_403_FORBIDDEN,
        )

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        complaint = serializer.save()
        _notify_department_authorities(
            complaint,
            title=f"New {complaint.effective_priority_level} Priority Issue: {complaint.reference_id}",
            message=f"{complaint.title} reported at {complaint.address}.",
            notif_type=Notification.NotificationType.SYSTEM,
        )
        detail = ComplaintDetailSerializer(complaint, context={"request": request}).data
        return Response(detail, status=status.HTTP_201_CREATED)

    def destroy(self, request, *args, **kwargs):
        if not request.user.is_admin_role:
            return Response(
                {"detail": "Only Super Administrators can delete complaint records."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=["post"], url_path="analyze")
    def analyze(self, request):
        """AI/rule-assisted category, severity, department, and summary recommendation."""
        title = (request.data.get("title") or "").strip()
        description = (request.data.get("description") or "").strip()
        if not title and not description:
            return Response(
                {"detail": "Provide a complaint title or description for analysis."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        result = analyze_complaint_text(title or description[:80], description)
        return Response(result)

    @action(detail=False, methods=["get", "post"], url_path="check-duplicates")
    def check_duplicates(self, request):
        """Check Haversine potential duplicate complaints before submission."""
        data = request.data if request.method == "POST" else request.query_params
        try:
            category_id = int(data.get("category"))
            latitude = float(data.get("latitude"))
            longitude = float(data.get("longitude"))
        except (TypeError, ValueError):
            return Response(
                {"detail": "Valid category, latitude, and longitude are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        radius = data.get("radius_meters")
        radius_int = int(radius) if radius else None
        matches = find_potential_duplicates(
            category_id=category_id,
            latitude=latitude,
            longitude=longitude,
            radius_meters=radius_int,
        )
        return Response(
            {
                "radius_meters": radius_int or SLAConfiguration.get_duplicate_radius_meters(),
                "matches_count": len(matches),
                "matches": matches,
            }
        )

    @action(detail=False, methods=["get"], url_path="nearby")
    def nearby(self, request):
        """Return complaints for the interactive civic map, optionally filtered by radius from lat/lng."""
        qs = (
            Complaint.objects.filter(duplicate_of__isnull=True)
            .select_related("category", "department", "citizen", "assigned_authority")
            .annotate(
                linked_reports_count=Count("linked_duplicates", distinct=True),
                verifications_count=Count("verifications", distinct=True),
            )
        )

        status_param = request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param)
        else:
            include_closed = request.query_params.get("include_closed", "true").lower() == "true"
            if not include_closed:
                qs = qs.exclude(status=Complaint.Status.CLOSED)

        category_id = request.query_params.get("category")
        if category_id:
            qs = qs.filter(category_id=category_id)

        priority_param = request.query_params.get("priority_level")
        if priority_param:
            qs = qs.filter(
                Q(is_priority_overridden=True, override_priority_level=priority_param)
                | Q(is_priority_overridden=False, priority_level=priority_param)
            )

        lat = request.query_params.get("lat")
        lng = request.query_params.get("lng")
        radius_m = float(request.query_params.get("radius", 5000))

        items = []
        for comp in qs[:300]:
            dist = None
            if lat is not None and lng is not None:
                try:
                    dist = haversine_distance_meters(
                        float(lat), float(lng), float(comp.latitude), float(comp.longitude)
                    )
                    if dist > radius_m:
                        continue
                except ValueError:
                    pass
            serialized = ComplaintListSerializer(comp).data
            serialized["distance_meters"] = dist
            items.append(serialized)

        if lat is not None and lng is not None:
            items.sort(key=lambda x: x["distance_meters"] if x["distance_meters"] is not None else 999999)

        return Response({"count": len(items), "results": items})

    @action(detail=False, methods=["get"], url_path="overdue")
    def overdue(self, request):
        """List active overdue complaints excluding closed/pending-confirmation records."""
        now = timezone.now()
        qs = (
            Complaint.objects.filter(sla_deadline__lt=now)
            .exclude(
                status__in=[
                    Complaint.Status.CLOSED,
                    Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
                ]
            )
            .select_related("category", "department", "citizen", "assigned_authority")
            .annotate(
                linked_reports_count=Count("linked_duplicates", distinct=True),
                verifications_count=Count("verifications", distinct=True),
            )
        )
        if request.user.role == CustomUser.Role.AUTHORITY:
            if request.user.department_id:
                qs = qs.filter(
                    Q(department_id=request.user.department_id) | Q(assigned_authority=request.user)
                )
            else:
                qs = qs.filter(assigned_authority=request.user)

        serializer = ComplaintListSerializer(qs, many=True)
        return Response({"count": len(serializer.data), "results": serializer.data})

    @action(detail=False, methods=["post"], url_path="run-sla-check")
    def run_sla_check(self, request):
        """Manually trigger SLA overdue check & escalation engine (Authority/Admin)."""
        summary = check_and_escalate_overdue_complaints()
        return Response(summary, status=status.HTTP_200_OK)

    @action(detail=True, methods=["patch"], url_path="status")
    @transaction.atomic
    def update_status(self, request, pk=None):
        complaint = get_object_or_404(Complaint, pk=pk)
        forbidden = self._assert_authority_can_manage(request.user, complaint)
        if forbidden:
            return forbidden

        serializer = ComplaintStatusUpdateSerializer(
            data=request.data,
            context={"complaint": complaint},
        )
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        prev_status = complaint.status
        new_status = data["status"]
        note = data.get("note", "").strip()

        complaint.status = new_status
        if new_status == Complaint.Status.ASSIGNED and not complaint.assigned_authority:
            complaint.assigned_authority = request.user

        if new_status == Complaint.Status.RESOLVED_PENDING_CONFIRMATION:
            complaint.resolution_description = data["resolution_description"].strip()
            if data.get("resolution_image"):
                complaint.resolution_image = data["resolution_image"]
                ComplaintImage.objects.create(
                    complaint=complaint,
                    image=complaint.resolution_image,
                    image_type=ComplaintImage.ImageType.RESOLUTION,
                    uploaded_by=request.user,
                    caption="Resolution evidence",
                )
            complaint.resolved_at = timezone.now()
            complaint.citizen_verification_status = Complaint.VerificationStatus.PENDING
            complaint.is_overdue = False
            complaint.escalations.filter(resolved=False).update(resolved=True)
            action_type = "RESOLUTION_SUBMITTED"
            notif_type = Notification.NotificationType.RESOLUTION_PENDING
            notif_title = f"Resolution Ready for Confirmation: {complaint.reference_id}"
            notif_msg = (
                f"Authority marked '{complaint.title}' as resolved. "
                "Please review the evidence and confirm or reopen."
            )
        else:
            complaint.is_overdue = complaint.compute_is_overdue()
            action_type = "STATUS_CHANGE"
            notif_type = Notification.NotificationType.STATUS_UPDATE
            notif_title = f"Status Updated: {complaint.reference_id}"
            notif_msg = f"'{complaint.title}' moved from {prev_status} to {new_status}."

        recalculate_and_save_priority(complaint)
        complaint.save()

        ComplaintHistory.objects.create(
            complaint=complaint,
            changed_by=request.user,
            previous_status=prev_status,
            new_status=new_status,
            action_type=action_type,
            note=note or complaint.resolution_description or f"Status changed to {new_status}.",
        )

        Notification.objects.create(
            recipient=complaint.citizen,
            complaint=complaint,
            notification_type=notif_type,
            title=notif_title,
            message=notif_msg,
        )
        send_complaint_notification_email(complaint.citizen, complaint, notif_title, notif_msg)

        return Response(
            ComplaintDetailSerializer(complaint, context={"request": request}).data
        )

    @action(detail=True, methods=["post"], url_path="assign")
    @transaction.atomic
    def assign(self, request, pk=None):
        complaint = get_object_or_404(Complaint, pk=pk)
        forbidden = self._assert_authority_can_manage(request.user, complaint)
        if forbidden:
            return forbidden

        serializer = ComplaintAssignSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        authority = CustomUser.objects.filter(
            id=serializer.validated_data["authority_id"],
            role=CustomUser.Role.AUTHORITY,
            is_active=True,
        ).first()
        if not authority:
            return Response(
                {"detail": "Target municipal authority account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if complaint.department_id and authority.department_id != complaint.department_id and not request.user.is_admin_role:
            return Response(
                {"detail": "Authority must belong to the complaint's assigned department."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        prev_status = complaint.status
        complaint.assigned_authority = authority
        if authority.department:
            complaint.department = authority.department
        if complaint.status in (
            Complaint.Status.REPORTED,
            Complaint.Status.UNDER_REVIEW,
            Complaint.Status.REOPENED,
        ):
            complaint.status = Complaint.Status.ASSIGNED
        complaint.save()

        note = serializer.validated_data.get("note") or f"Assigned to {authority.full_name}."
        ComplaintHistory.objects.create(
            complaint=complaint,
            changed_by=request.user,
            previous_status=prev_status,
            new_status=complaint.status,
            action_type="ASSIGNED",
            note=note,
            metadata={"authority_id": authority.id, "authority_name": authority.full_name},
        )
        Notification.objects.create(
            recipient=authority,
            complaint=complaint,
            notification_type=Notification.NotificationType.ASSIGNMENT,
            title=f"Complaint Assigned: {complaint.reference_id}",
            message=f"You have been assigned '{complaint.title}' ({complaint.effective_priority_level}).",
        )
        send_complaint_notification_email(
            authority,
            complaint,
            f"Complaint Assigned: {complaint.reference_id}",
            f"You have been assigned '{complaint.title}' ({complaint.effective_priority_level}).",
        )
        Notification.objects.create(
            recipient=complaint.citizen,
            complaint=complaint,
            notification_type=Notification.NotificationType.STATUS_UPDATE,
            title=f"Authority Assigned: {complaint.reference_id}",
            message=f"Your complaint '{complaint.title}' was assigned to {authority.full_name}.",
        )
        send_complaint_notification_email(
            complaint.citizen,
            complaint,
            f"Authority Assigned: {complaint.reference_id}",
            f"Your complaint '{complaint.title}' was assigned to {authority.full_name}.",
        )
        return Response(
            ComplaintDetailSerializer(complaint, context={"request": request}).data
        )

    @action(detail=True, methods=["post"], url_path="verify")
    @transaction.atomic
    def verify(self, request, pk=None):
        complaint = get_object_or_404(Complaint, pk=pk)

        if request.user.role != CustomUser.Role.CITIZEN:
            return Response(
                {"detail": "Only citizens can submit community verifications."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if complaint.citizen_id == request.user.id:
            return Response(
                {"detail": "You cannot verify your own complaint."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if complaint.status == Complaint.Status.CLOSED:
            return Response(
                {"detail": "Cannot verify a closed complaint."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ComplaintVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            verification = ComplaintVerification.objects.create(
                complaint=complaint,
                citizen=request.user,
                verification_type=data["verification_type"],
                comment=data.get("comment", ""),
                evidence_image=data.get("evidence_image"),
            )
        except IntegrityError:
            return Response(
                {"detail": "You have already verified this complaint."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if verification.evidence_image:
            ComplaintImage.objects.create(
                complaint=complaint,
                image=verification.evidence_image,
                image_type=ComplaintImage.ImageType.VERIFICATION,
                uploaded_by=request.user,
                caption=f"Community verification ({verification.get_verification_type_display()})",
            )

        recalculate_and_save_priority(complaint)
        complaint.save()

        ComplaintHistory.objects.create(
            complaint=complaint,
            changed_by=request.user,
            previous_status=complaint.status,
            new_status=complaint.status,
            action_type="VERIFICATION",
            note=(
                f"Community verification '{verification.get_verification_type_display()}' "
                f"by {request.user.username}. {data.get('comment', '')}".strip()
            ),
            metadata={"verification_type": verification.verification_type},
        )
        Notification.objects.create(
            recipient=complaint.citizen,
            complaint=complaint,
            notification_type=Notification.NotificationType.COMMUNITY_VERIFICATION,
            title=f"Community Verification on {complaint.reference_id}",
            message=(
                f"{request.user.full_name} marked '{complaint.title}' as "
                f"'{verification.get_verification_type_display()}'."
            ),
        )
        return Response(
            {
                "verification": ComplaintVerificationSerializer(verification).data,
                "complaint": ComplaintDetailSerializer(complaint, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"], url_path="confirm-resolution")
    @transaction.atomic
    def confirm_resolution(self, request, pk=None):
        complaint = get_object_or_404(Complaint, pk=pk)
        if complaint.citizen_id != request.user.id:
            return Response(
                {"detail": "Only the reporting citizen can confirm complaint resolution."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if complaint.status != Complaint.Status.RESOLVED_PENDING_CONFIRMATION:
            return Response(
                {"detail": "This complaint is not awaiting citizen resolution confirmation."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ResolutionConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        prev_status = complaint.status
        complaint.status = Complaint.Status.CLOSED
        complaint.citizen_verification_status = Complaint.VerificationStatus.CONFIRMED
        complaint.citizen_feedback = serializer.validated_data.get("feedback", "")
        complaint.closed_at = timezone.now()
        complaint.is_overdue = False
        recalculate_and_save_priority(complaint)
        complaint.save()

        ComplaintHistory.objects.create(
            complaint=complaint,
            changed_by=request.user,
            previous_status=prev_status,
            new_status=Complaint.Status.CLOSED,
            action_type="RESOLUTION_CONFIRMED",
            note=complaint.citizen_feedback or "Citizen confirmed issue resolution and closed complaint.",
        )

        _notify_department_authorities(
            complaint,
            title=f"Resolution Confirmed: {complaint.reference_id}",
            message=f"Citizen confirmed resolution of '{complaint.title}'. Complaint is now CLOSED.",
            notif_type=Notification.NotificationType.STATUS_UPDATE,
        )
        return Response(
            ComplaintDetailSerializer(complaint, context={"request": request}).data
        )

    @action(detail=True, methods=["post"], url_path="reopen")
    @transaction.atomic
    def reopen(self, request, pk=None):
        complaint = get_object_or_404(Complaint, pk=pk)
        if complaint.citizen_id != request.user.id:
            return Response(
                {"detail": "Only the reporting citizen can dispute and reopen this complaint."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if complaint.status != Complaint.Status.RESOLVED_PENDING_CONFIRMATION:
            return Response(
                {"detail": "Only complaints pending confirmation can be disputed/reopened."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = ResolutionReopenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data["reason"].strip()

        prev_status = complaint.status
        complaint.status = Complaint.Status.REOPENED
        complaint.citizen_verification_status = Complaint.VerificationStatus.DISPUTED
        complaint.citizen_feedback = reason
        recalculate_and_save_priority(complaint)
        assign_sla_deadline(complaint)
        complaint.save()

        ComplaintHistory.objects.create(
            complaint=complaint,
            changed_by=request.user,
            previous_status=prev_status,
            new_status=Complaint.Status.REOPENED,
            action_type="REOPENED",
            note=f"Citizen disputed resolution and reopened: {reason}",
        )

        _notify_department_authorities(
            complaint,
            title=f"Resolution Disputed & Reopened: {complaint.reference_id}",
            message=f"Citizen reopened '{complaint.title}': {reason}",
            notif_type=Notification.NotificationType.RESOLUTION_DISPUTED,
        )
        return Response(
            ComplaintDetailSerializer(complaint, context={"request": request}).data
        )

    @action(detail=True, methods=["post"], url_path="respond")
    def respond(self, request, pk=None):
        complaint = get_object_or_404(Complaint, pk=pk)
        forbidden = self._assert_authority_can_manage(request.user, complaint)
        if forbidden:
            return forbidden

        serializer = AuthorityResponseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reply = serializer.validated_data["response"].strip()

        complaint.authority_response = reply
        complaint.save(update_fields=["authority_response", "updated_at"])

        ComplaintHistory.objects.create(
            complaint=complaint,
            changed_by=request.user,
            previous_status=complaint.status,
            new_status=complaint.status,
            action_type="AUTHORITY_RESPONSE",
            note=f"Authority response: {reply}",
        )
        Notification.objects.create(
            recipient=complaint.citizen,
            complaint=complaint,
            notification_type=Notification.NotificationType.STATUS_UPDATE,
            title=f"Authority Responded: {complaint.reference_id}",
            message=reply,
        )
        return Response(
            ComplaintDetailSerializer(complaint, context={"request": request}).data
        )

    @action(detail=True, methods=["post"], url_path="override-priority")
    @transaction.atomic
    def override_priority(self, request, pk=None):
        complaint = get_object_or_404(Complaint, pk=pk)
        serializer = PriorityOverrideSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_level = serializer.validated_data["priority_level"]
        reason = serializer.validated_data["reason"].strip()

        complaint.is_priority_overridden = True
        complaint.override_priority_level = new_level
        complaint.override_reason = reason
        complaint.overridden_by = request.user
        complaint.overridden_at = timezone.now()
        assign_sla_deadline(complaint)
        complaint.save()

        ComplaintHistory.objects.create(
            complaint=complaint,
            changed_by=request.user,
            previous_status=complaint.status,
            new_status=complaint.status,
            action_type="PRIORITY_OVERRIDE",
            note=f"Admin overrode priority to {new_level}. Reason: {reason}",
            metadata={"override_priority_level": new_level, "reason": reason},
        )
        AdminAuditLog.objects.create(
            actor=request.user,
            action="PRIORITY_OVERRIDE",
            target_type="Complaint",
            target_id=complaint.reference_id,
            details={"new_level": new_level, "reason": reason},
        )
        _notify_department_authorities(
            complaint,
            title=f"Priority Overridden to {new_level}: {complaint.reference_id}",
            message=f"Administrator overrode priority for '{complaint.title}': {reason}",
            notif_type=Notification.NotificationType.SYSTEM,
        )
        return Response(
            ComplaintDetailSerializer(complaint, context={"request": request}).data
        )


class SLAConfigurationListUpdateView(generics.ListAPIView):
    """List SLA configurations for Authority/Admin."""

    permission_classes = [IsAuthorityOrAdmin]
    serializer_class = SLAConfigurationSerializer
    pagination_class = None
    queryset = SLAConfiguration.objects.all()


class SLAConfigurationDetailView(generics.RetrieveUpdateAPIView):
    """Super Admin endpoint to update SLA hours, warning thresholds, and duplicate radius."""

    permission_classes = [IsSuperAdmin]
    serializer_class = SLAConfigurationSerializer
    queryset = SLAConfiguration.objects.all()

    def perform_update(self, serializer):
        instance = serializer.save(updated_by=self.request.user)
        # Keep duplicate_radius_meters synchronized across SLA policies for consistency
        if "duplicate_radius_meters" in serializer.validated_data:
            SLAConfiguration.objects.exclude(id=instance.id).update(
                duplicate_radius_meters=instance.duplicate_radius_meters
            )
        AdminAuditLog.objects.create(
            actor=self.request.user,
            action="SLA_CONFIG_UPDATED",
            target_type="SLAConfiguration",
            target_id=instance.priority_level,
            details={
                "resolution_hours": instance.resolution_hours,
                "duplicate_radius_meters": instance.duplicate_radius_meters,
                "auto_escalate": instance.auto_escalate,
            },
        )


class HealthCheckView(APIView):
    """Deployment readiness and DB health check endpoint."""

    permission_classes = [AllowAny]

    def get(self, request):
        from django.db import connection

        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return Response({"status": "ok", "service": "CivicPulse 2.0 API", "database": "connected"})
