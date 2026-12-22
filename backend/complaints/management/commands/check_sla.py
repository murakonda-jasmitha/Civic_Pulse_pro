from django.core.management.base import BaseCommand
from complaints.services.sla_service import check_and_escalate_overdue_complaints


class Command(BaseCommand):
    help = "Check active complaints for SLA deadline breaches and create deduplicated escalations."

    def handle(self, *args, **options):
        summary = check_and_escalate_overdue_complaints()
        self.stdout.write(
            self.style.SUCCESS(
                f"SLA Check Complete: checked={summary['checked']}, "
                f"overdue={summary['overdue_count']}, "
                f"escalations_created={summary['escalations_created']}, "
                f"notifications_sent={summary['notifications_sent']}"
            )
        )
