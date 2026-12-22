from django.db.models.signals import post_save
from django.dispatch import receiver
from departments.models import Department
from finance.models import DepartmentAccount, Worker, WorkerWallet


@receiver(post_save, sender=Department)
def ensure_department_account(sender, instance, created, **kwargs):
    if created:
        DepartmentAccount.objects.get_or_create(department=instance)


@receiver(post_save, sender=Worker)
def ensure_worker_wallet(sender, instance, created, **kwargs):
    if created:
        WorkerWallet.objects.get_or_create(worker=instance)
