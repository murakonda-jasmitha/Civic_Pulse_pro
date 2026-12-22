from django.urls import path
from .views import (
    AdminDashboardView,
    AuthorityDashboardView,
    CategoryAnalyticsView,
    CitizenDashboardView,
    DepartmentAnalyticsView,
    MonthlyTrendsAnalyticsView,
    WardAnalyticsView,
)

urlpatterns = [
    path("dashboard/citizen/", CitizenDashboardView.as_view(), name="dashboard-citizen"),
    path("dashboard/authority/", AuthorityDashboardView.as_view(), name="dashboard-authority"),
    path("dashboard/admin/", AdminDashboardView.as_view(), name="dashboard-admin"),
    path("analytics/categories/", CategoryAnalyticsView.as_view(), name="analytics-categories"),
    path("analytics/departments/", DepartmentAnalyticsView.as_view(), name="analytics-departments"),
    path("analytics/trends/", MonthlyTrendsAnalyticsView.as_view(), name="analytics-trends"),
    path("analytics/wards/", WardAnalyticsView.as_view(), name="analytics-wards"),
]
