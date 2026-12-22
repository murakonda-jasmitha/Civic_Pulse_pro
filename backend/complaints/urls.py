from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    ComplaintViewSet,
    HealthCheckView,
    SLAConfigurationDetailView,
    SLAConfigurationListUpdateView,
)

router = DefaultRouter()
router.register("complaints", ComplaintViewSet, basename="complaints")

urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("sla/", SLAConfigurationListUpdateView.as_view(), name="sla-list"),
    path("sla/<int:pk>/", SLAConfigurationDetailView.as_view(), name="sla-detail"),
    path("", include(router.urls)),
]
