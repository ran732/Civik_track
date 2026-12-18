import math
from decimal import Decimal
from .models import Complaint

EARTH_RADIUS_METERS = 6371000.0
CLOSED_STATUSES = {
    Complaint.Status.VERIFIED,
    Complaint.Status.REJECTED,
    Complaint.Status.DUPLICATE,
}


def haversine_meters(lat1, lon1, lat2, lon2):
    """Compute great-circle distance in meters between two WGS84 points."""
    phi1 = math.radians(float(lat1))
    phi2 = math.radians(float(lat2))
    d_phi = math.radians(float(lat2) - float(lat1))
    d_lambda = math.radians(float(lon2) - float(lon1))

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(EARTH_RADIUS_METERS * c, 1)


def bounding_box(lat, lon, radius_meters):
    """Return (min_lat, max_lat, min_lon, max_lon) around (lat, lon) for fast SQL pre-filtering."""
    lat_f = float(lat)
    lon_f = float(lon)
    radius_km = float(radius_meters) / 1000.0

    delta_lat = radius_km / 111.32
    cos_lat = max(math.cos(math.radians(lat_f)), 0.01)
    delta_lon = radius_km / (111.32 * cos_lat)

    return (
        Decimal(f'{max(-90.0, lat_f - delta_lat):.6f}'),
        Decimal(f'{min(90.0, lat_f + delta_lat):.6f}'),
        Decimal(f'{max(-180.0, lon_f - delta_lon):.6f}'),
        Decimal(f'{min(180.0, lon_f + delta_lon):.6f}'),
    )


def find_nearby_complaints(
    lat,
    lon,
    radius_meters=500.0,
    category_id=None,
    exclude_id=None,
    open_only=True,
    limit=25,
):
    """Return nearby complaints annotated with `distance_meters`, sorted closest first."""
    min_lat, max_lat, min_lon, max_lon = bounding_box(lat, lon, radius_meters)
    qs = Complaint.objects.select_related('category', 'department', 'citizen').filter(
        latitude__gte=min_lat,
        latitude__lte=max_lat,
        longitude__gte=min_lon,
        longitude__lte=max_lon,
    )
    if open_only:
        qs = qs.exclude(status__in=CLOSED_STATUSES)
    if category_id:
        qs = qs.filter(category_id=category_id)
    if exclude_id:
        qs = qs.exclude(id=exclude_id)

    matches = []
    for complaint in qs:
        dist = haversine_meters(lat, lon, complaint.latitude, complaint.longitude)
        if dist <= float(radius_meters):
            complaint.distance_meters = dist
            matches.append(complaint)

    matches.sort(key=lambda c: c.distance_meters)
    return matches[:limit]
