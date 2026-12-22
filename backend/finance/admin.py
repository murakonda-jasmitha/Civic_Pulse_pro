from django.contrib import admin
from .models import (
    DepartmentAccount,
    DepartmentAccountTransaction,
    DistributionBatch,
    DistributionDetail,
    Donation,
    WalletTransaction,
    WithdrawalRequest,
    Worker,
    WorkerBankAccount,
    WorkerWallet,
)

admin.site.register(DepartmentAccount)
admin.site.register(DepartmentAccountTransaction)
admin.site.register(Worker)
admin.site.register(WorkerBankAccount)
admin.site.register(Donation)
admin.site.register(WorkerWallet)
admin.site.register(WalletTransaction)
admin.site.register(DistributionBatch)
admin.site.register(DistributionDetail)
admin.site.register(WithdrawalRequest)
