from django.urls import include, path
from rest_framework.routers import DefaultRouter
from finance.views import (
    AdminFinanceDashboardView,
    AdminWalletTransactionListView,
    DepartmentFundViewSet,
    DistributionBatchViewSet,
    DonationViewSet,
    ManualWalletCreditView,
    WithdrawalRequestViewSet,
    WorkerBankAccountViewSet,
    WorkerDashboardView,
    WorkerViewSet,
    WorkerWalletMeView,
    WorkerWalletTransactionsView,
)

router = DefaultRouter()
router.register("workers/me/bank-accounts", WorkerBankAccountViewSet, basename="worker-bank-accounts")
router.register("workers", WorkerViewSet, basename="workers")
router.register("departments", DepartmentFundViewSet, basename="finance-departments")
router.register("donations", DonationViewSet, basename="donations")
router.register("distributions", DistributionBatchViewSet, basename="distributions")
router.register("withdrawals", WithdrawalRequestViewSet, basename="withdrawals")

urlpatterns = [
    path("wallets/me/", WorkerWalletMeView.as_view(), name="wallet-me"),
    path("wallets/me/transactions/", WorkerWalletTransactionsView.as_view(), name="wallet-me-transactions"),
    path("wallets/manual-credit/", ManualWalletCreditView.as_view(), name="wallet-manual-credit"),
    path("wallets/transactions/", AdminWalletTransactionListView.as_view(), name="wallet-admin-transactions"),
    path("dashboard/admin/", AdminFinanceDashboardView.as_view(), name="finance-dashboard-admin"),
    path("dashboard/worker/", WorkerDashboardView.as_view(), name="finance-dashboard-worker"),
    path("", include(router.urls)),
]
