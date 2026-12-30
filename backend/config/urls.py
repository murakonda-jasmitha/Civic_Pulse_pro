import os
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from finance.views import DepartmentWorkersView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("accounts.urls")),
    path(
        "api/departments/<int:department_id>/workers/",
        DepartmentWorkersView.as_view(),
        name="department-workers",
    ),
    path("api/", include("departments.urls")),
    path("api/", include("complaints.urls")),
    path("api/", include("analytics.urls")),
    path("api/", include("notifications.urls")),
    path("api/finance/", include("finance.urls")),
]

if settings.DEBUG or os.getenv("SERVE_MEDIA", "").lower() in ("true", "1", "yes"):
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
