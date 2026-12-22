from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import DepartmentViewSet, IssueCategoryViewSet

router = DefaultRouter()
router.register("departments", DepartmentViewSet, basename="departments")
router.register("categories", IssueCategoryViewSet, basename="categories")

urlpatterns = [
    path("", include(router.urls)),
]
