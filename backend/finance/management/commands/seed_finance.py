from datetime import date
from decimal import Decimal
from django.core.management.base import BaseCommand
from accounts.models import CustomUser
from departments.models import Department
from finance.models import DepartmentAccount, Worker, WorkerBankAccount, WorkerWallet


class Command(BaseCommand):
    help = "Seed department financial accounts and demonstration worker accounts."

    def handle(self, *args, **options):
        for dept in Department.objects.all():
            DepartmentAccount.objects.get_or_create(department=dept)

        dept_map = {d.code: d for d in Department.objects.all()}
        workers_spec = [
            ("worker_roads_1", "ramesh.roads@civicpulse.in", "Ramesh Kumar", "+91-9845011101", "ROADS", "Senior Road Technician", "ramesh.roads@okaxis", "329011223344", "SBIN0001234", "State Bank of India"),
            ("worker_roads_2", "suresh.roads@civicpulse.in", "Suresh Gowda", "+91-9845011102", "ROADS", "Asphalt Crew Lead", "suresh.roads@okicici", "449011223355", "ICIC0000456", "ICICI Bank"),
            ("worker_drain_1", "lakshmi.drain@civicpulse.in", "Lakshmi Devi", "+91-9845011103", "DRAIN", "Drainage Maintenance Specialist", "lakshmi.drain@ybl", "559011223366", "HDFC0000789", "HDFC Bank"),
            ("worker_light_1", "imran.light@civicpulse.in", "Imran Ali", "+91-9845011104", "LIGHT", "Electrical Lineman", "imran.light@okhdfcbank", "", "", ""),
        ]

        created_count = 0
        for uname, email, full_name, mobile, dcode, desig, upi, acc_num, ifsc, bname in workers_spec:
            dept = dept_map.get(dcode)
            if not dept:
                continue
            parts = full_name.split(" ", 1)
            user, u_created = CustomUser.objects.get_or_create(
                username=uname,
                defaults={
                    "email": email,
                    "first_name": parts[0],
                    "last_name": parts[1] if len(parts) > 1 else "",
                    "phone": mobile,
                    "department": dept,
                    "designation": desig,
                    "role": CustomUser.Role.WORKER,
                },
            )
            if u_created:
                user.set_password("Worker@2026")
                user.save()

            worker, w_created = Worker.objects.get_or_create(
                user=user,
                defaults={
                    "worker_code": f"WRK-{dcode}-000{created_count + 1}",
                    "department": dept,
                    "full_name": full_name,
                    "mobile_number": mobile,
                    "email": email,
                    "designation": desig,
                    "address": f"{dept.name} Field Depot",
                    "joining_date": date(2025, 4, 1),
                    "employment_status": Worker.EmploymentStatus.ACTIVE,
                    "is_active": True,
                    "upi_id": upi,
                },
            )
            WorkerWallet.objects.get_or_create(worker=worker)
            if acc_num and not worker.bank_accounts.exists():
                bank = WorkerBankAccount(
                    worker=worker,
                    account_holder_name=full_name,
                    ifsc_code=ifsc,
                    bank_name=bname,
                    upi_id=upi,
                    is_primary=True,
                )
                bank.set_account_number(acc_num)
                bank.save()
            if w_created:
                created_count += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Finance seed complete: {DepartmentAccount.objects.count()} dept accounts, {Worker.objects.count()} workers."
            )
        )
