from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from config.validators import validate_uploaded_image
from departments.models import IssueCategory
from .models import (
    Complaint,
    ComplaintHistory,
    ComplaintImage,
    ComplaintVerification,
    EscalationRecord,
    SLAConfiguration,
)
from .services.ai_service import analyze_complaint_text
from .services.priority_engine import recalculate_and_save_priority
from .services.sla_service import assign_sla_deadline


class SLAConfigurationSerializer(serializers.ModelSerializer):
    updated_by_username = serializers.CharField(
        source="updated_by.username", read_only=True
    )

    class Meta:
        model = SLAConfiguration
        fields = [
            "id",
            "priority_level",
            "resolution_hours",
            "warning_threshold_percent",
            "duplicate_radius_meters",
            "auto_escalate",
            "is_active",
            "updated_by_username",
            "updated_at",
        ]
        read_only_fields = ["id", "priority_level", "updated_by_username", "updated_at"]


class ComplaintImageSerializer(serializers.ModelSerializer):
    uploaded_by_username = serializers.CharField(
        source="uploaded_by.username", read_only=True
    )

    class Meta:
        model = ComplaintImage
        fields = [
            "id",
            "image",
            "image_type",
            "caption",
            "uploaded_by_username",
            "created_at",
        ]


class ComplaintVerificationSerializer(serializers.ModelSerializer):
    citizen_name = serializers.CharField(source="citizen.full_name", read_only=True)
    citizen_username = serializers.CharField(source="citizen.username", read_only=True)

    class Meta:
        model = ComplaintVerification
        fields = [
            "id",
            "citizen",
            "citizen_name",
            "citizen_username",
            "verification_type",
            "comment",
            "evidence_image",
            "created_at",
        ]
        read_only_fields = ["id", "citizen", "created_at"]


class ComplaintHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(
        source="changed_by.full_name", read_only=True
    )
    changed_by_role = serializers.CharField(source="changed_by.role", read_only=True)

    class Meta:
        model = ComplaintHistory
        fields = [
            "id",
            "previous_status",
            "new_status",
            "action_type",
            "note",
            "metadata",
            "changed_by_name",
            "changed_by_role",
            "created_at",
        ]


class EscalationRecordSerializer(serializers.ModelSerializer):
    escalated_to_name = serializers.CharField(
        source="escalated_to.full_name", read_only=True
    )

    class Meta:
        model = EscalationRecord
        fields = [
            "id",
            "stage",
            "reason",
            "escalated_to",
            "escalated_to_name",
            "resolved",
            "created_at",
        ]


class ComplaintListSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    citizen_name = serializers.CharField(source="citizen.full_name", read_only=True)
    assigned_authority_name = serializers.CharField(
        source="assigned_authority.full_name", read_only=True
    )
    effective_priority_level = serializers.CharField(read_only=True)
    linked_reports_count = serializers.IntegerField(read_only=True)
    verifications_count = serializers.IntegerField(read_only=True)
    duplicate_of_reference = serializers.CharField(
        source="duplicate_of.reference_id", read_only=True
    )
    is_overdue = serializers.SerializerMethodField()

    class Meta:
        model = Complaint
        fields = [
            "id",
            "reference_id",
            "title",
            "description",
            "category",
            "category_name",
            "department",
            "department_name",
            "citizen",
            "citizen_name",
            "assigned_authority",
            "assigned_authority_name",
            "latitude",
            "longitude",
            "address",
            "ward",
            "location_type",
            "near_sensitive_zone",
            "primary_image",
            "priority_score",
            "priority_level",
            "effective_priority_level",
            "is_priority_overridden",
            "override_priority_level",
            "status",
            "sla_deadline",
            "is_overdue",
            "duplicate_of",
            "duplicate_of_reference",
            "linked_reports_count",
            "verifications_count",
            "citizen_verification_status",
            "ai_analysis_source",
            "created_at",
            "updated_at",
        ]

    def get_is_overdue(self, obj):
        return obj.compute_is_overdue()


class ComplaintDetailSerializer(ComplaintListSerializer):
    images = ComplaintImageSerializer(many=True, read_only=True)
    verifications = ComplaintVerificationSerializer(many=True, read_only=True)
    history = ComplaintHistorySerializer(many=True, read_only=True)
    escalations = EscalationRecordSerializer(many=True, read_only=True)
    user_has_verified = serializers.SerializerMethodField()
    linked_duplicates_list = serializers.SerializerMethodField()

    class Meta(ComplaintListSerializer.Meta):
        fields = ComplaintListSerializer.Meta.fields + [
            "severity_score",
            "safety_risk_score",
            "exposure_score",
            "community_score",
            "age_score",
            "priority_explanation",
            "override_reason",
            "overridden_at",
            "ai_summary",
            "ai_raw_recommendation",
            "resolution_description",
            "resolution_image",
            "resolved_at",
            "closed_at",
            "citizen_feedback",
            "authority_response",
            "images",
            "verifications",
            "history",
            "escalations",
            "user_has_verified",
            "linked_duplicates_list",
        ]

    def get_user_has_verified(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        return obj.verifications.filter(citizen=request.user).exists()

    def get_linked_duplicates_list(self, obj):
        return [
            {
                "id": dup.id,
                "reference_id": dup.reference_id,
                "title": dup.title,
                "citizen_name": dup.citizen.full_name,
                "created_at": dup.created_at.isoformat(),
            }
            for dup in obj.linked_duplicates.select_related("citizen").all()[:20]
        ]


class ComplaintCreateSerializer(serializers.ModelSerializer):
    uploaded_images = serializers.ListField(
        child=serializers.ImageField(validators=[validate_uploaded_image]),
        required=False,
        write_only=True,
    )

    class Meta:
        model = Complaint
        fields = [
            "id",
            "reference_id",
            "title",
            "description",
            "category",
            "latitude",
            "longitude",
            "address",
            "ward",
            "location_type",
            "near_sensitive_zone",
            "primary_image",
            "uploaded_images",
            "duplicate_of",
        ]
        read_only_fields = ["id", "reference_id"]

    def validate_latitude(self, value):
        if value < Decimal("-90") or value > Decimal("90"):
            raise serializers.ValidationError("Latitude must be between -90 and 90.")
        return value

    def validate_longitude(self, value):
        if value < Decimal("-180") or value > Decimal("180"):
            raise serializers.ValidationError("Longitude must be between -180 and 180.")
        return value

    def validate_category(self, value):
        if not value.is_active:
            raise serializers.ValidationError("Selected category is inactive.")
        return value

    def validate_duplicate_of(self, value):
        if value and value.status == Complaint.Status.CLOSED:
            raise serializers.ValidationError("Cannot link to an already closed complaint.")
        if value and value.duplicate_of_id:
            return value.duplicate_of
        return value

    def _generate_reference_id(self) -> str:
        year = timezone.now().year
        last = Complaint.objects.order_by("-id").first()
        next_num = (last.id + 1) if last else 1
        candidate = f"CP-{year}-{next_num:05d}"
        while Complaint.objects.filter(reference_id=candidate).exists():
            next_num += 1
            candidate = f"CP-{year}-{next_num:05d}"
        return candidate

    @transaction.atomic
    def create(self, validated_data):
        uploaded_images = validated_data.pop("uploaded_images", [])
        request = self.context["request"]
        category: IssueCategory = validated_data["category"]

        complaint = Complaint(
            **validated_data,
            citizen=request.user,
            department=category.department,
            reference_id=self._generate_reference_id(),
            status=Complaint.Status.REPORTED,
        )

        # AI / rule-engine summary & metadata
        analysis = analyze_complaint_text(complaint.title, complaint.description)
        complaint.ai_summary = analysis["summary"]
        complaint.ai_analysis_source = analysis["analysis_source"]
        complaint.ai_raw_recommendation = analysis

        # Compute 5-factor explainable priority
        recalculate_and_save_priority(complaint)
        complaint.save()

        # Assign SLA deadline using created_at & effective priority
        assign_sla_deadline(complaint)
        complaint.save(update_fields=["sla_deadline", "is_overdue"])

        # Attach primary and gallery images
        if complaint.primary_image:
            ComplaintImage.objects.create(
                complaint=complaint,
                image=complaint.primary_image,
                image_type=ComplaintImage.ImageType.REPORT,
                uploaded_by=request.user,
                caption="Primary report image",
            )
        for idx, img in enumerate(uploaded_images):
            if not complaint.primary_image and idx == 0:
                complaint.primary_image = img
                complaint.save(update_fields=["primary_image"])
            ComplaintImage.objects.create(
                complaint=complaint,
                image=img,
                image_type=ComplaintImage.ImageType.REPORT,
                uploaded_by=request.user,
                caption=f"Supporting evidence {idx + 1}",
            )

        # Initial lifecycle history entry
        ComplaintHistory.objects.create(
            complaint=complaint,
            changed_by=request.user,
            previous_status="",
            new_status=complaint.status,
            action_type="CREATED",
            note=(
                f"Complaint submitted under '{category.name}' "
                f"(Priority: {complaint.effective_priority_level}, Score: {complaint.priority_score})."
            ),
            metadata={"priority_score": complaint.priority_score},
        )

        # If linked as duplicate of an existing complaint, update parent priority & log
        if complaint.duplicate_of:
            parent = complaint.duplicate_of
            recalculate_and_save_priority(parent)
            parent.save(
                update_fields=[
                    "priority_score",
                    "priority_level",
                    "exposure_score",
                    "community_score",
                    "priority_explanation",
                    "updated_at",
                ]
            )
            ComplaintHistory.objects.create(
                complaint=parent,
                changed_by=request.user,
                previous_status=parent.status,
                new_status=parent.status,
                action_type="DUPLICATE_LINKED",
                note=f"Linked duplicate report {complaint.reference_id} submitted by {request.user.username}.",
            )

        return complaint


class ComplaintStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Complaint.Status.choices)
    note = serializers.CharField(required=False, allow_blank=True, default="")
    resolution_description = serializers.CharField(required=False, allow_blank=True, default="")
    resolution_image = serializers.ImageField(
        required=False,
        allow_null=True,
        validators=[validate_uploaded_image],
    )

    ALLOWED_TRANSITIONS = {
        Complaint.Status.REPORTED: {
            Complaint.Status.UNDER_REVIEW,
            Complaint.Status.ASSIGNED,
            Complaint.Status.IN_PROGRESS,
        },
        Complaint.Status.UNDER_REVIEW: {
            Complaint.Status.ASSIGNED,
            Complaint.Status.IN_PROGRESS,
            Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
        },
        Complaint.Status.ASSIGNED: {
            Complaint.Status.IN_PROGRESS,
            Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
        },
        Complaint.Status.IN_PROGRESS: {
            Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
        },
        Complaint.Status.REOPENED: {
            Complaint.Status.UNDER_REVIEW,
            Complaint.Status.ASSIGNED,
            Complaint.Status.IN_PROGRESS,
            Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
        },
    }

    def validate(self, attrs):
        complaint: Complaint = self.context["complaint"]
        new_status = attrs["status"]

        if new_status == Complaint.Status.CLOSED:
            raise serializers.ValidationError(
                {"status": "Complaints can only be closed after citizen resolution confirmation."}
            )
        if new_status == complaint.status:
            raise serializers.ValidationError({"status": "Complaint is already in this status."})

        allowed = self.ALLOWED_TRANSITIONS.get(complaint.status, set())
        if new_status not in allowed:
            raise serializers.ValidationError(
                {"status": f"Cannot transition from {complaint.status} to {new_status}."}
            )

        if new_status == Complaint.Status.RESOLVED_PENDING_CONFIRMATION:
            desc = (attrs.get("resolution_description") or "").strip()
            if len(desc) < 10:
                raise serializers.ValidationError(
                    {
                        "resolution_description": (
                            "A detailed resolution description (at least 10 characters) "
                            "is required when marking an issue resolved."
                        )
                    }
                )
        return attrs


class ComplaintAssignSerializer(serializers.Serializer):
    authority_id = serializers.IntegerField()
    note = serializers.CharField(required=False, allow_blank=True, default="")


class ComplaintVerifySerializer(serializers.Serializer):
    verification_type = serializers.ChoiceField(
        choices=ComplaintVerification.VerificationType.choices
    )
    comment = serializers.CharField(required=False, allow_blank=True, default="")
    evidence_image = serializers.ImageField(
        required=False,
        allow_null=True,
        validators=[validate_uploaded_image],
    )


class ResolutionConfirmSerializer(serializers.Serializer):
    feedback = serializers.CharField(required=False, allow_blank=True, default="")


class ResolutionReopenSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=10)


class PriorityOverrideSerializer(serializers.Serializer):
    priority_level = serializers.ChoiceField(choices=Complaint.PriorityLevel.choices)
    reason = serializers.CharField(min_length=10)


class AuthorityResponseSerializer(serializers.Serializer):
    response = serializers.CharField(min_length=5)
