import math
from decimal import Decimal
from django.db.models import Count
from complaints.models import Complaint, SLAConfiguration


EARTH_RADIUS_METERS = 6371000.0


def haversine_distance_meters(
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
) -> float:
    """Compute great-circle distance in meters between two GPS coordinates using Haversine."""
    phi1 = math.radians(float(lat1))
    phi2 = math.radians(float(lat2))
    d_phi = math.radians(float(lat2) - float(lat1))
    d_lambda = math.radians(float(lon2) - float(lon1))

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(EARTH_RADIUS_METERS * c, 2)


def find_potential_duplicates(
    *,
    category_id: int,
    latitude: float,
    longitude: float,
    exclude_complaint_id: int | None = None,
    radius_meters: int | None = None,
) -> list[dict]:
    """
    Retrieve unresolved primary complaints in the same category within the configured radius.
    Never automatically merges complaints; returns candidate matches for citizen confirmation.
    """
    radius = radius_meters or SLAConfiguration.get_duplicate_radius_meters()

    # Coarse bounding box pre-filter (~1 degree lat ≈ 111 km)
    lat_delta = Decimal(str(max(0.01, (radius / 111000.0) * 1.5)))
    lon_delta = Decimal(str(max(0.01, (radius / 85000.0) * 1.5)))
    lat_dec = Decimal(str(latitude))
    lon_dec = Decimal(str(longitude))

    qs = (
        Complaint.objects.filter(
            category_id=category_id,
            duplicate_of__isnull=True,
            latitude__gte=lat_dec - lat_delta,
            latitude__lte=lat_dec + lat_delta,
            longitude__gte=lon_dec - lon_delta,
            longitude__lte=lon_dec + lon_delta,
        )
        .exclude(status=Complaint.Status.CLOSED)
        .select_related("category", "department")
        .annotate(
            linked_count=Count("linked_duplicates", distinct=True),
            verification_count=Count("verifications", distinct=True),
        )
    )

    if exclude_complaint_id:
        qs = qs.exclude(id=exclude_complaint_id)

    matches = []
    for item in qs:
        dist = haversine_distance_meters(
            float(latitude),
            float(longitude),
            float(item.latitude),
            float(item.longitude),
        )
        if dist <= radius:
            matches.append(
                {
                    "id": item.id,
                    "reference_id": item.reference_id,
                    "title": item.title,
                    "description": item.description[:180],
                    "status": item.status,
                    "priority_level": item.effective_priority_level,
                    "priority_score": item.priority_score,
                    "address": item.address,
                    "ward": item.ward,
                    "latitude": float(item.latitude),
                    "longitude": float(item.longitude),
                    "category_name": item.category.name,
                    "distance_meters": dist,
                    "linked_reports_count": item.linked_count,
                    "verifications_count": item.verification_count,
                    "created_at": item.created_at.isoformat(),
                }
            )

    matches.sort(key=lambda m: m["distance_meters"])
    return matches
