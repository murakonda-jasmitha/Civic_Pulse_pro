import io
from datetime import timedelta
from decimal import Decimal
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from accounts.models import CustomUser
from complaints.models import (
    Complaint,
    ComplaintHistory,
    EscalationRecord,
    SLAConfiguration,
)
from complaints.services.geo_duplicate import haversine_distance_meters
from complaints.services.sla_service import check_and_escalate_overdue_complaints
from departments.models import Department, IssueCategory
from notifications.models import Notification


def make_test_png(name="evidence.png", size=(32, 32)):
    buf = io.BytesIO()
    img = Image.new("RGB", size, color=(29, 78, 216))
    img.save(buf, format="PNG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/png")


@pytest.fixture
def seed_base(db):
    SLAConfiguration.objects.create(priority_level="CRITICAL", resolution_hours=24, duplicate_radius_meters=100)
    SLAConfiguration.objects.create(priority_level="HIGH", resolution_hours=48, duplicate_radius_meters=100)
    SLAConfiguration.objects.create(priority_level="MEDIUM", resolution_hours=120, duplicate_radius_meters=100)
    SLAConfiguration.objects.create(priority_level="LOW", resolution_hours=168, duplicate_radius_meters=100)

    roads = Department.objects.create(name="Roads & Bridges", code="ROADS")
    drain = Department.objects.create(name="Stormwater & Drainage", code="DRAIN")

    pothole_cat = IssueCategory.objects.create(
        name="Potholes & Damaged Roads",
        department=roads,
        base_severity=65,
        base_safety_risk=60,
        keywords="pothole,road,asphalt,crater",
    )
    manhole_cat = IssueCategory.objects.create(
        name="Open Manholes",
        department=drain,
        base_severity=90,
        base_safety_risk=95,
        keywords="manhole,open,cover,pit",
    )

    admin = CustomUser.objects.create_user(
        username="admin_test",
        email="admin@test.gov",
        password="Password123!",
        role=CustomUser.Role.ADMIN,
        is_staff=True,
        is_superuser=True,
    )
    auth_roads = CustomUser.objects.create_user(
        username="auth_roads_test",
        email="roads@test.gov",
        password="Password123!",
        role=CustomUser.Role.AUTHORITY,
        department=roads,
        first_name="Vikram",
        last_name="Rao",
    )
    auth_drain = CustomUser.objects.create_user(
        username="auth_drain_test",
        email="drain@test.gov",
        password="Password123!",
        role=CustomUser.Role.AUTHORITY,
        department=drain,
        first_name="Meera",
        last_name="Nair",
    )
    citizen1 = CustomUser.objects.create_user(
        username="citizen_one",
        email="c1@test.in",
        password="Password123!",
        role=CustomUser.Role.CITIZEN,
        ward="Ward 12",
    )
    citizen2 = CustomUser.objects.create_user(
        username="citizen_two",
        email="c2@test.in",
        password="Password123!",
        role=CustomUser.Role.CITIZEN,
        ward="Ward 12",
    )

    return {
        "roads": roads,
        "drain": drain,
        "pothole_cat": pothole_cat,
        "manhole_cat": manhole_cat,
        "admin": admin,
        "auth_roads": auth_roads,
        "auth_drain": auth_drain,
        "citizen1": citizen1,
        "citizen2": citizen2,
    }


@pytest.mark.django_db
def test_auth_register_login_invalid_and_rbac(seed_base):
    client = APIClient()

    # 1. Citizen registration
    reg_res = client.post(
        "/api/auth/register/",
        {
            "username": "new_citizen",
            "email": "new@citizen.in",
            "password": "StrongPassword@2026",
            "confirm_password": "StrongPassword@2026",
            "first_name": "Asha",
            "last_name": "Verma",
            "ward": "Ward 04",
        },
        format="json",
    )
    assert reg_res.status_code == 201
    assert reg_res.data["user"]["role"] == "CITIZEN"
    assert "access" in reg_res.data

    # 3. Invalid login
    bad_login = client.post(
        "/api/auth/login/",
        {"identifier": "new_citizen", "password": "wrong"},
        format="json",
    )
    assert bad_login.status_code == 400

    # 2. Valid login via email & JWT profile check
    good_login = client.post(
        "/api/auth/login/",
        {"identifier": "new@citizen.in", "password": "StrongPassword@2026"},
        format="json",
    )
    assert good_login.status_code == 200
    token = good_login.data["access"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    prof = client.get("/api/auth/profile/")
    assert prof.status_code == 200
    assert prof.data["username"] == "new_citizen"

    # 4. Role-based access control: Citizen cannot access admin/authority endpoints
    assert client.get("/api/dashboard/admin/").status_code == 403
    assert client.get("/api/dashboard/authority/").status_code == 403
    assert client.get("/api/admin/users/").status_code == 403


@pytest.mark.django_db
def test_complaint_submission_image_validation_location_and_priority(seed_base):
    client = APIClient()
    client.force_authenticate(user=seed_base["citizen1"])

    # 7. Location validation (invalid latitude > 90)
    bad_loc = client.post(
        "/api/complaints/",
        {
            "title": "Invalid GPS issue",
            "description": "Testing bad latitude bounds",
            "category": seed_base["manhole_cat"].id,
            "latitude": "95.000000",
            "longitude": "77.600000",
            "address": "Test Road",
        },
        format="json",
    )
    assert bad_loc.status_code == 400

    # 6. Invalid image upload rejected
    bad_file = SimpleUploadedFile("malicious.txt", b"not an image", content_type="text/plain")
    bad_img = client.post(
        "/api/complaints/",
        {
            "title": "Bad file test",
            "description": "Uploading text file as image",
            "category": seed_base["manhole_cat"].id,
            "latitude": "12.971600",
            "longitude": "77.641200",
            "address": "100 Feet Road",
            "primary_image": bad_file,
        },
        format="multipart",
    )
    assert bad_img.status_code == 400

    # 5, 6, 8, 14. Valid submission with image, 5-factor priority score & SLA deadline
    valid_res = client.post(
        "/api/complaints/",
        {
            "title": "Open manhole outside school gate",
            "description": "Missing cover on open manhole creating emergency hazard for children.",
            "category": seed_base["manhole_cat"].id,
            "latitude": "12.971600",
            "longitude": "77.641200",
            "address": "100 Feet Road, Near City School",
            "ward": "Ward 12",
            "location_type": "SCHOOL_HOSPITAL",
            "near_sensitive_zone": "true",
            "primary_image": make_test_png(),
        },
        format="multipart",
    )
    assert valid_res.status_code == 201
    data = valid_res.data
    assert data["reference_id"].startswith("CP-")
    assert data["department"] == seed_base["drain"].id
    assert data["priority_score"] >= 70.0
    assert len(data["priority_explanation"]["factors"]) == 5
    assert "heuristic" in data["priority_explanation"]["disclaimer"].lower()
    assert data["sla_deadline"] is not None
    assert len(data["images"]) == 1


@pytest.mark.django_db
def test_ai_fallback_duplicate_detection_and_community_verification(seed_base):
    c1_client = APIClient()
    c1_client.force_authenticate(user=seed_base["citizen1"])

    # 20. AI/Rule fallback analysis when GEMINI_API_KEY is absent
    ai_res = c1_client.post(
        "/api/complaints/analyze/",
        {
            "title": "Deep pothole on main asphalt road",
            "description": "Huge crater near junction causing traffic hazard.",
        },
        format="json",
    )
    assert ai_res.status_code == 200
    assert ai_res.data["analysis_source"] == "RULE_ENGINE"
    assert ai_res.data["suggested_category_id"] == seed_base["pothole_cat"].id

    # Create primary complaint
    p_res = c1_client.post(
        "/api/complaints/",
        {
            "title": "Deep pothole near bus stop",
            "description": "Dangerous road crater blocking lane.",
            "category": seed_base["pothole_cat"].id,
            "latitude": "12.971600",
            "longitude": "77.594600",
            "address": "MG Road Bus Stop",
            "ward": "Ward 12",
        },
        format="json",
    )
    assert p_res.status_code == 201
    primary_id = p_res.data["id"]
    initial_score = p_res.data["priority_score"]

    # 9. Haversine duplicate detection within 100m
    assert haversine_distance_meters(12.971600, 77.594600, 12.971900, 77.594800) < 100
    c2_client = APIClient()
    c2_client.force_authenticate(user=seed_base["citizen2"])

    dup_check = c2_client.post(
        "/api/complaints/check-duplicates/",
        {
            "category": seed_base["pothole_cat"].id,
            "latitude": 12.971900,
            "longitude": 77.594800,
        },
        format="json",
    )
    assert dup_check.status_code == 200
    assert dup_check.data["matches_count"] == 1
    assert dup_check.data["matches"][0]["id"] == primary_id

    # Submit linked duplicate report
    dup_submit = c2_client.post(
        "/api/complaints/",
        {
            "title": "Same pothole near MG bus bay",
            "description": "Confirmed same pothole hazard.",
            "category": seed_base["pothole_cat"].id,
            "latitude": "12.971900",
            "longitude": "77.594800",
            "address": "MG Road",
            "duplicate_of": primary_id,
        },
        format="json",
    )
    assert dup_submit.status_code == 201
    assert dup_submit.data["duplicate_of"] == primary_id

    # 10 & 11. Community verification + duplicate vote prevention + self-verification block
    self_verify = c1_client.post(
        f"/api/complaints/{primary_id}/verify/",
        {"verification_type": "CONFIRMED", "comment": "My own issue"},
        format="json",
    )
    assert self_verify.status_code == 400

    valid_verify = c2_client.post(
        f"/api/complaints/{primary_id}/verify/",
        {"verification_type": "WORSENED", "comment": "Pothole widened after rain."},
        format="json",
    )
    assert valid_verify.status_code == 201
    assert valid_verify.data["complaint"]["priority_score"] > initial_score

    repeat_verify = c2_client.post(
        f"/api/complaints/{primary_id}/verify/",
        {"verification_type": "CONFIRMED"},
        format="json",
    )
    assert repeat_verify.status_code == 400


@pytest.mark.django_db
def test_authority_workflow_sla_escalation_resolution_and_reopen(seed_base):
    c_client = APIClient()
    c_client.force_authenticate(user=seed_base["citizen1"])

    comp_res = c_client.post(
        "/api/complaints/",
        {
            "title": "Major road cave-in",
            "description": "Asphalt collapsed on main junction.",
            "category": seed_base["pothole_cat"].id,
            "latitude": "12.975000",
            "longitude": "77.606000",
            "address": "Junction 4",
            "ward": "Ward 07",
            "location_type": "MAIN_ROAD",
        },
        format="json",
    )
    cid = comp_res.data["id"]

    # 13 & 19. Cross-department authority gets 403 Forbidden
    wrong_auth = APIClient()
    wrong_auth.force_authenticate(user=seed_base["auth_drain"])
    forbidden_res = wrong_auth.patch(
        f"/api/complaints/{cid}/status/",
        {"status": "IN_PROGRESS"},
        format="multipart",
    )
    assert forbidden_res.status_code == 403

    # 12. Correct department authority assigns & progresses
    roads_auth = APIClient()
    roads_auth.force_authenticate(user=seed_base["auth_roads"])
    assign_res = roads_auth.post(
        f"/api/complaints/{cid}/assign/",
        {"authority_id": seed_base["auth_roads"].id},
        format="json",
    )
    assert assign_res.status_code == 200
    assert assign_res.data["status"] == "ASSIGNED"

    # 15. SLA Overdue & Deduplicated Escalation Check
    Complaint.objects.filter(id=cid).update(
        sla_deadline=timezone.now() - timedelta(hours=26)
    )
    sla_summary_1 = check_and_escalate_overdue_complaints()
    assert sla_summary_1["overdue_count"] == 1
    assert sla_summary_1["escalations_created"] == 2  # Stage 1 & Stage 2 (>24h overdue)
    assert EscalationRecord.objects.filter(complaint_id=cid).count() == 2

    # Re-running SLA check must NOT create duplicate escalations for stages 1 & 2
    sla_summary_2 = check_and_escalate_overdue_complaints()
    assert sla_summary_2["escalations_created"] == 0

    # Marking resolved requires description >= 10 chars
    bad_resolve = roads_auth.patch(
        f"/api/complaints/{cid}/status/",
        {"status": "RESOLVED_PENDING_CONFIRMATION", "resolution_description": "short"},
        format="multipart",
    )
    assert bad_resolve.status_code == 400

    good_resolve = roads_auth.patch(
        f"/api/complaints/{cid}/status/",
        {
            "status": "RESOLVED_PENDING_CONFIRMATION",
            "resolution_description": "Filled crater with hot-mix asphalt and compacted.",
            "resolution_image": make_test_png("fixed.png"),
        },
        format="multipart",
    )
    assert good_resolve.status_code == 200
    assert good_resolve.data["status"] == "RESOLVED_PENDING_CONFIRMATION"
    assert good_resolve.data["is_overdue"] is False

    # 17. Citizen disputes & reopens
    reopen_res = c_client.post(
        f"/api/complaints/{cid}/reopen/",
        {"reason": "Patch washed out immediately after evening rain."},
        format="json",
    )
    assert reopen_res.status_code == 200
    assert reopen_res.data["status"] == "REOPENED"
    assert reopen_res.data["citizen_verification_status"] == "DISPUTED"

    # Authority resolves again -> 16. Citizen confirms resolution -> CLOSED
    roads_auth.patch(
        f"/api/complaints/{cid}/status/",
        {
            "status": "RESOLVED_PENDING_CONFIRMATION",
            "resolution_description": "Re-laid concrete slab and cured surface.",
        },
        format="multipart",
    )
    confirm_res = c_client.post(
        f"/api/complaints/{cid}/confirm-resolution/",
        {"feedback": "Road surface is completely restored."},
        format="json",
    )
    assert confirm_res.status_code == 200
    assert confirm_res.data["status"] == "CLOSED"
    assert confirm_res.data["citizen_verification_status"] == "CONFIRMED"

    # Closed complaints excluded from overdue counts
    assert roads_auth.get("/api/complaints/overdue/").data["count"] == 0

    # 18 & 19. Admin priority override & real DB analytics
    admin_client = APIClient()
    admin_client.force_authenticate(user=seed_base["admin"])
    override_res = admin_client.post(
        f"/api/complaints/{cid}/override-priority/",
        {
            "priority_level": "CRITICAL",
            "reason": "Main arterial corridor requiring audit trail priority record.",
        },
        format="json",
    )
    assert override_res.status_code == 200
    assert override_res.data["effective_priority_level"] == "CRITICAL"

    dash_admin = admin_client.get("/api/dashboard/admin/")
    assert dash_admin.status_code == 200
    assert dash_admin.data["summary"]["total_complaints"] == 1
    assert dash_admin.data["summary"]["closed_complaints"] == 1

    trends = admin_client.get("/api/analytics/trends/")
    assert trends.status_code == 200
    assert len(trends.data["results"]) == 1
    assert Notification.objects.filter(recipient=seed_base["citizen1"]).exists()
    assert ComplaintHistory.objects.filter(complaint_id=cid).count() >= 5
