from datetime import timedelta
from django.db import transaction
from django.utils import timezone
from accounts.email_utils import send_complaint_notification_email
from accounts.models import CustomUser
from complaints.models import (
    Complaint,
    ComplaintHistory,
    EscalationRecord,
    SLAConfiguration,
)
from notifications.models import Notification


def assign_sla_deadline(complaint: Complaint) -> None:
    """Set SLA deadline based on effective priority level and active SLAConfiguration."""
    base_time = complaint.created_at or timezone.now()
    hours = SLAConfiguration.get_default_hours(complaint.effective_priority_level)
    complaint.sla_deadline = base_time + timedelta(hours=hours)
    complaint.is_overdue = complaint.compute_is_overdue()


def check_and_escalate_overdue_complaints() -> dict:
    """
    Evaluate all active complaints for SLA breaches, flag overdue complaints,
    create stage-deduplicated EscalationRecord entries, and notify responsible users.
    Excludes CLOSED and RESOLVED_PENDING_CONFIRMATION complaints.
    """
    now = timezone.now()
    active_qs = (
        Complaint.objects.exclude(
            status__in=[
                Complaint.Status.CLOSED,
                Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
            ]
        )
        .select_related("department", "assigned_authority", "category")
    )

    sla_configs = {
        cfg.priority_level: cfg for cfg in SLAConfiguration.objects.filter(is_active=True)
    }
    admins = list(CustomUser.objects.filter(role=CustomUser.Role.ADMIN, is_active=True))

    checked = 0
    marked_overdue = 0
    escalations_created = 0
    notifications_sent = 0

    for complaint in active_qs:
        checked += 1
        if not complaint.sla_deadline:
            continue

        currently_overdue = now > complaint.sla_deadline
        if complaint.is_overdue != currently_overdue:
            complaint.is_overdue = currently_overdue
            complaint.save(update_fields=["is_overdue", "updated_at"])

        if not currently_overdue:
            continue

        marked_overdue += 1
        cfg = sla_configs.get(complaint.effective_priority_level)
        if cfg and not cfg.auto_escalate:
            continue

        hours_overdue = (now - complaint.sla_deadline).total_seconds() / 3600.0
        stages_to_trigger = [1]
        if hours_overdue >= 24:
            stages_to_trigger.append(2)
        if hours_overdue >= 72:
            stages_to_trigger.append(3)

        existing_stages = set(
            complaint.escalations.values_list("stage", flat=True)
        )

        for stage in stages_to_trigger:
            if stage in existing_stages:
                continue

            with transaction.atomic():
                if stage == 1:
                    escalated_to = complaint.assigned_authority
                    reason = (
                        f"SLA deadline breached by {hours_overdue:.1f}h "
                        f"(Priority: {complaint.effective_priority_level}). Stage 1 authority alert."
                    )
                    recipients = (
                        [complaint.assigned_authority]
                        if complaint.assigned_authority
                        else list(
                            CustomUser.objects.filter(
                                role=CustomUser.Role.AUTHORITY,
                                department=complaint.department,
                                is_active=True,
                            )
                        )
                    )
                elif stage == 2:
                    escalated_to = admins[0] if admins else complaint.assigned_authority
                    reason = (
                        f"Unresolved {hours_overdue:.1f}h past SLA deadline. "
                        "Stage 2 escalation to department & municipal administration."
                    )
                    dept_auths = list(
                        CustomUser.objects.filter(
                            role=CustomUser.Role.AUTHORITY,
                            department=complaint.department,
                            is_active=True,
                        )
                    )
                    recipients = list({u.id: u for u in (dept_auths + admins)}.values())
                else:
                    escalated_to = admins[0] if admins else None
                    reason = (
                        f"Critical persistent SLA breach ({hours_overdue:.1f}h overdue). "
                        "Stage 3 executive escalation."
                    )
                    recipients = admins

                EscalationRecord.objects.create(
                    complaint=complaint,
                    stage=stage,
                    reason=reason,
                    escalated_to=escalated_to,
                )
                ComplaintHistory.objects.create(
                    complaint=complaint,
                    previous_status=complaint.status,
                    new_status=complaint.status,
                    action_type="ESCALATED",
                    note=reason,
                    metadata={"stage": stage, "hours_overdue": round(hours_overdue, 2)},
                )
                for user in recipients:
                    title = f"SLA Escalation (Stage {stage}): {complaint.reference_id}"
                    msg = f"{complaint.title} is overdue by {hours_overdue:.1f} hours."
                    Notification.objects.create(
                        recipient=user,
                        complaint=complaint,
                        notification_type=Notification.NotificationType.SLA_ESCALATION,
                        title=title,
                        message=msg,
                    )
                    send_complaint_notification_email(user, complaint, title, msg)
                    notifications_sent += 1

                escalations_created += 1
                existing_stages.add(stage)

    # Ensure properly closed complaints are never marked overdue
    Complaint.objects.filter(
        status__in=[
            Complaint.Status.CLOSED,
            Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
        ],
        is_overdue=True,
    ).update(is_overdue=False)

    return {
        "checked": checked,
        "overdue_count": marked_overdue,
        "escalations_created": escalations_created,
        "notifications_sent": notifications_sent,
    }
