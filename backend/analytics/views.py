from collections import defaultdict
from django.db.models import Count, Q
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import CustomUser
from accounts.permissions import IsAuthorityOrAdmin, IsSuperAdmin
from complaints.models import Complaint, EscalationRecord
from departments.models import Department, IssueCategory


def _apply_analytics_filters(qs, request):
    start_date = request.query_params.get("start_date")
    end_date = request.query_params.get("end_date")
    category_id = request.query_params.get("category")
    department_id = request.query_params.get("department")

    if start_date:
        parsed = parse_date(start_date)
        if parsed:
            qs = qs.filter(created_at__date__gte=parsed)
    if end_date:
        parsed = parse_date(end_date)
        if parsed:
            qs = qs.filter(created_at__date__lte=parsed)
    if category_id:
        qs = qs.filter(category_id=category_id)
    if department_id:
        qs = qs.filter(department_id=department_id)
    return qs


def _avg_resolution_hours(qs) -> float:
    resolved = qs.filter(resolved_at__isnull=False).only("created_at", "resolved_at")
    durations = [
        max(0.0, (c.resolved_at - c.created_at).total_seconds() / 3600.0)
        for c in resolved
    ]
    if not durations:
        return 0.0
    return round(sum(durations) / len(durations), 1)


def _priority_distribution(qs) -> list[dict]:
    counts = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0}
    for c in qs.only("priority_level", "is_priority_overridden", "override_priority_level"):
        level = c.effective_priority_level
        counts[level] = counts.get(level, 0) + 1
    return [{"priority": k, "count": v} for k, v in counts.items()]


def _summary_metrics(qs) -> dict:
    now = timezone.now()
    total = qs.count()
    closed = qs.filter(status=Complaint.Status.CLOSED).count()
    pending_confirm = qs.filter(status=Complaint.Status.RESOLVED_PENDING_CONFIRMATION).count()
    resolved = closed + pending_confirm
    open_count = qs.exclude(status=Complaint.Status.CLOSED).count()
    overdue = (
        qs.filter(sla_deadline__lt=now)
        .exclude(
            status__in=[
                Complaint.Status.CLOSED,
                Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
            ]
        )
        .count()
    )
    critical = qs.filter(
        Q(is_priority_overridden=True, override_priority_level="CRITICAL")
        | Q(is_priority_overridden=False, priority_level="CRITICAL")
    ).count()
    disputed = qs.filter(
        citizen_verification_status=Complaint.VerificationStatus.DISPUTED
    ).count()
    avg_hours = _avg_resolution_hours(qs)
    resolution_rate = round((resolved / total) * 100.0, 1) if total else 0.0

    return {
        "total_complaints": total,
        "open_complaints": open_count,
        "resolved_complaints": resolved,
        "closed_complaints": closed,
        "pending_confirmation": pending_confirm,
        "critical_complaints": critical,
        "overdue_complaints": overdue,
        "disputed_complaints": disputed,
        "average_resolution_hours": avg_hours,
        "resolution_rate_percent": resolution_rate,
    }


class CitizenDashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        my_qs = Complaint.objects.filter(citizen=request.user)
        summary = _summary_metrics(my_qs)
        recent = list(
            my_qs.select_related("category", "department")
            .order_by("-created_at")[:5]
            .values(
                "id",
                "reference_id",
                "title",
                "status",
                "priority_level",
                "priority_score",
                "category__name",
                "created_at",
                "sla_deadline",
            )
        )
        awaiting_confirmation = my_qs.filter(
            status=Complaint.Status.RESOLVED_PENDING_CONFIRMATION
        ).count()
        community_verifications_given = request.user.verifications.count()

        return Response(
            {
                "summary": summary,
                "awaiting_confirmation": awaiting_confirmation,
                "community_verifications_given": community_verifications_given,
                "priority_distribution": _priority_distribution(my_qs),
                "recent_complaints": recent,
            }
        )


class AuthorityDashboardView(APIView):
    permission_classes = [IsAuthorityOrAdmin]

    def get(self, request):
        user = request.user
        qs = Complaint.objects.all()
        if user.role == CustomUser.Role.AUTHORITY:
            if user.department_id:
                qs = qs.filter(Q(department_id=user.department_id) | Q(assigned_authority=user))
            else:
                qs = qs.filter(assigned_authority=user)

        summary = _summary_metrics(qs)
        assigned_to_me = qs.filter(assigned_authority=user).exclude(
            status=Complaint.Status.CLOSED
        ).count()
        escalations_count = EscalationRecord.objects.filter(
            complaint__in=qs, resolved=False
        ).count()

        status_breakdown = list(
            qs.values("status").annotate(count=Count("id")).order_by("status")
        )

        return Response(
            {
                "summary": summary,
                "assigned_to_me": assigned_to_me,
                "active_escalations": escalations_count,
                "priority_distribution": _priority_distribution(qs),
                "status_breakdown": status_breakdown,
            }
        )


class AdminDashboardView(APIView):
    permission_classes = [IsSuperAdmin]

    def get(self, request):
        qs = _apply_analytics_filters(Complaint.objects.all(), request)
        summary = _summary_metrics(qs)

        users_summary = {
            "total_users": CustomUser.objects.count(),
            "citizens": CustomUser.objects.filter(role=CustomUser.Role.CITIZEN).count(),
            "authorities": CustomUser.objects.filter(role=CustomUser.Role.AUTHORITY).count(),
            "departments": Department.objects.filter(is_active=True).count(),
            "categories": IssueCategory.objects.filter(is_active=True).count(),
        }

        authority_perf = []
        authorities = CustomUser.objects.filter(
            role=CustomUser.Role.AUTHORITY, is_active=True
        ).select_related("department")
        now = timezone.now()
        for auth in authorities:
            a_qs = qs.filter(assigned_authority=auth)
            total_assigned = a_qs.count()
            resolved_cnt = a_qs.filter(
                status__in=[
                    Complaint.Status.CLOSED,
                    Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
                ]
            ).count()
            overdue_cnt = (
                a_qs.filter(sla_deadline__lt=now)
                .exclude(
                    status__in=[
                        Complaint.Status.CLOSED,
                        Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
                    ]
                )
                .count()
            )
            authority_perf.append(
                {
                    "id": auth.id,
                    "name": auth.full_name,
                    "department": auth.department.name if auth.department else "Unassigned",
                    "assigned_count": total_assigned,
                    "resolved_count": resolved_cnt,
                    "overdue_count": overdue_cnt,
                    "avg_resolution_hours": _avg_resolution_hours(a_qs),
                }
            )

        return Response(
            {
                "summary": summary,
                "users_summary": users_summary,
                "priority_distribution": _priority_distribution(qs),
                "authority_performance": authority_perf,
            }
        )


class CategoryAnalyticsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = _apply_analytics_filters(Complaint.objects.all(), request)
        rows = (
            qs.values("category__id", "category__name")
            .annotate(
                total=Count("id"),
                open=Count("id", filter=~Q(status=Complaint.Status.CLOSED)),
                resolved=Count(
                    "id",
                    filter=Q(
                        status__in=[
                            Complaint.Status.CLOSED,
                            Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
                        ]
                    ),
                ),
            )
            .order_by("-total")
        )
        data = [
            {
                "category_id": r["category__id"],
                "category": r["category__name"] or "Uncategorized",
                "total": r["total"],
                "open": r["open"],
                "resolved": r["resolved"],
            }
            for r in rows
        ]
        return Response({"results": data})


class DepartmentAnalyticsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = _apply_analytics_filters(Complaint.objects.all(), request)
        now = timezone.now()
        depts = Department.objects.filter(is_active=True)
        results = []
        for dept in depts:
            d_qs = qs.filter(department=dept)
            total = d_qs.count()
            resolved = d_qs.filter(
                status__in=[
                    Complaint.Status.CLOSED,
                    Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
                ]
            ).count()
            overdue = (
                d_qs.filter(sla_deadline__lt=now)
                .exclude(
                    status__in=[
                        Complaint.Status.CLOSED,
                        Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
                    ]
                )
                .count()
            )
            results.append(
                {
                    "department_id": dept.id,
                    "department": dept.name,
                    "code": dept.code,
                    "total": total,
                    "open": d_qs.exclude(status=Complaint.Status.CLOSED).count(),
                    "resolved": resolved,
                    "overdue": overdue,
                    "avg_resolution_hours": _avg_resolution_hours(d_qs),
                }
            )
        results.sort(key=lambda x: x["total"], reverse=True)
        return Response({"results": results})


class MonthlyTrendsAnalyticsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = _apply_analytics_filters(Complaint.objects.all(), request)
        buckets = defaultdict(lambda: {"reported": 0, "resolved": 0, "critical": 0})
        for c in qs.only(
            "created_at",
            "status",
            "priority_level",
            "is_priority_overridden",
            "override_priority_level",
        ):
            month_key = c.created_at.strftime("%Y-%m")
            buckets[month_key]["reported"] += 1
            if c.status in (
                Complaint.Status.CLOSED,
                Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
            ):
                buckets[month_key]["resolved"] += 1
            if c.effective_priority_level == "CRITICAL":
                buckets[month_key]["critical"] += 1

        results = [
            {
                "month": month,
                "reported": counts["reported"],
                "resolved": counts["resolved"],
                "critical": counts["critical"],
            }
            for month, counts in sorted(buckets.items())
        ]
        return Response({"results": results})


class WardAnalyticsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = _apply_analytics_filters(Complaint.objects.all(), request)
        now = timezone.now()
        ward_map = defaultdict(lambda: {"total": 0, "open": 0, "resolved": 0, "overdue": 0, "critical": 0})
        for c in qs.only(
            "ward",
            "status",
            "sla_deadline",
            "priority_level",
            "is_priority_overridden",
            "override_priority_level",
        ):
            ward_name = (c.ward or "Unspecified Ward").strip()
            ward_map[ward_name]["total"] += 1
            if c.status != Complaint.Status.CLOSED:
                ward_map[ward_name]["open"] += 1
            if c.status in (
                Complaint.Status.CLOSED,
                Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
            ):
                ward_map[ward_name]["resolved"] += 1
            if (
                c.sla_deadline
                and c.sla_deadline < now
                and c.status
                not in (
                    Complaint.Status.CLOSED,
                    Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
                )
            ):
                ward_map[ward_name]["overdue"] += 1
            if c.effective_priority_level == "CRITICAL":
                ward_map[ward_name]["critical"] += 1

        results = [
            {"ward": w, **vals}
            for w, vals in sorted(ward_map.items(), key=lambda item: item[1]["total"], reverse=True)
        ]
        return Response({"results": results})
