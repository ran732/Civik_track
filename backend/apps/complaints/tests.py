import io
import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from PIL import Image
from rest_framework.test import APIClient
from apps.accounts.models import User
from apps.complaints.models import Category, Complaint
from apps.departments.models import Department


def make_test_image(name='test.jpg'):
    buf = io.BytesIO()
    img = Image.new('RGB', (16, 16), color=(20, 90, 180))
    img.save(buf, format='JPEG')
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type='image/jpeg')


@pytest.fixture
def seed_env(db, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    roads = Department.objects.create(name='Roads & Potholes', default_sla_hours=48)
    water = Department.objects.create(name='Water & Drainage', default_sla_hours=24)
    pothole_cat = Category.objects.create(
        name='Pothole',
        default_department=roads,
        default_priority='HIGH',
        sla_hours=48,
    )
    citizen = User.objects.create_user(
        email='citizen@example.com',
        password='StrongPassword123!',
        full_name='Citizen A',
    )
    other_citizen = User.objects.create_user(
        email='citizen2@example.com',
        password='StrongPassword123!',
        full_name='Citizen B',
    )
    roads_staff = User.objects.create_user(
        email='roads@example.com',
        password='StrongPassword123!',
        full_name='Roads Staff',
        role=User.Role.STAFF,
        department=roads,
    )
    water_staff = User.objects.create_user(
        email='water@example.com',
        password='StrongPassword123!',
        full_name='Water Staff',
        role=User.Role.STAFF,
        department=water,
    )
    admin = User.objects.create_superuser(
        email='admin@example.com',
        password='StrongPassword123!',
        full_name='City Admin',
    )
    return {
        'roads': roads,
        'water': water,
        'category': pothole_cat,
        'citizen': citizen,
        'other_citizen': other_citizen,
        'roads_staff': roads_staff,
        'water_staff': water_staff,
        'admin': admin,
    }


@pytest.mark.django_db
def test_create_complaint_with_photo_and_reject_invalid_upload(seed_env):
    client = APIClient()
    client.force_authenticate(user=seed_env['citizen'])

    bad_file = SimpleUploadedFile('evil.txt', b'not an image', content_type='text/plain')
    bad_resp = client.post(
        reverse('complaint-list-create'),
        {
            'title': 'Broken road',
            'description': 'Deep crater',
            'category': str(seed_env['category'].id),
            'latitude': '28.613939',
            'longitude': '77.209021',
            'images': [bad_file],
        },
        format='multipart',
    )
    assert bad_resp.status_code == 400

    ok_resp = client.post(
        reverse('complaint-list-create'),
        {
            'title': 'Broken road',
            'description': 'Deep crater near school gate',
            'category': str(seed_env['category'].id),
            'latitude': '28.613939',
            'longitude': '77.209021',
            'address_text': 'Main Street',
            'images': [make_test_image('pothole.jpg')],
        },
        format='multipart',
    )
    assert ok_resp.status_code == 201
    assert ok_resp.data['status'] == Complaint.Status.SUBMITTED
    assert ok_resp.data['department'] == seed_env['roads'].id
    assert len(ok_resp.data['images']) == 1
    assert len(ok_resp.data['history']) == 1


@pytest.mark.django_db
def test_nearby_filtering_and_duplicate_candidates(seed_env):
    client = APIClient()
    client.force_authenticate(user=seed_env['citizen'])

    c1 = client.post(
        reverse('complaint-list-create'),
        {
            'title': 'Pothole A',
            'description': 'Near park',
            'category': str(seed_env['category'].id),
            'latitude': '28.613939',
            'longitude': '77.209021',
        },
        format='json',
    ).data
    # ~111m north
    client.post(
        reverse('complaint-list-create'),
        {
            'title': 'Pothole B',
            'description': '110m north',
            'category': str(seed_env['category'].id),
            'latitude': '28.614939',
            'longitude': '77.209021',
        },
        format='json',
    )
    # ~5km away
    client.post(
        reverse('complaint-list-create'),
        {
            'title': 'Pothole Far',
            'description': 'Far away',
            'category': str(seed_env['category'].id),
            'latitude': '28.660000',
            'longitude': '77.209021',
        },
        format='json',
    )

    nearby_resp = client.get(
        reverse('complaint-nearby'),
        {'lat': '28.613939', 'lng': '77.209021', 'radius_m': '500'},
    )
    assert nearby_resp.status_code == 200
    titles = [item['title'] for item in nearby_resp.data]
    assert titles == ['Pothole A', 'Pothole B']

    # Citizen cannot call staff-only duplicate candidates endpoint
    dup_forbidden = client.get(reverse('complaint-duplicate-candidates', args=[c1['id']]))
    assert dup_forbidden.status_code == 403

    client.force_authenticate(user=seed_env['roads_staff'])
    dup_resp = client.get(reverse('complaint-duplicate-candidates', args=[c1['id']]))
    assert dup_resp.status_code == 200
    assert len(dup_resp.data) == 1
    assert dup_resp.data[0]['title'] == 'Pothole B'


@pytest.mark.django_db
def test_full_resolution_workflow_and_rbac_guards(seed_env):
    client = APIClient()
    client.force_authenticate(user=seed_env['citizen'])

    created = client.post(
        reverse('complaint-list-create'),
        {
            'title': 'Large pothole',
            'description': 'Blocking left lane',
            'category': str(seed_env['category'].id),
            'latitude': '28.613939',
            'longitude': '77.209021',
        },
        format='json',
    ).data
    cid = created['id']

    # Water staff (different department) is blocked from assigning Roads complaint
    client.force_authenticate(user=seed_env['water_staff'])
    forbidden_assign = client.post(
        reverse('complaint-assign', args=[cid]),
        {
            'department': str(seed_env['roads'].id),
            'assigned_to': str(seed_env['roads_staff'].id),
        },
        format='json',
    )
    assert forbidden_assign.status_code == 403

    # Roads staff assigns to themselves
    client.force_authenticate(user=seed_env['roads_staff'])
    assign_resp = client.post(
        reverse('complaint-assign', args=[cid]),
        {
            'department': str(seed_env['roads'].id),
            'assigned_to': str(seed_env['roads_staff'].id),
        },
        format='json',
    )
    assert assign_resp.status_code == 200
    assert assign_resp.data['status'] == Complaint.Status.ASSIGNED

    # Transition ASSIGNED -> IN_PROGRESS
    prog_resp = client.post(
        reverse('complaint-transition', args=[cid]),
        {'to_status': Complaint.Status.IN_PROGRESS, 'note': 'Crew dispatched'},
        format='json',
    )
    assert prog_resp.status_code == 200
    assert prog_resp.data['status'] == Complaint.Status.IN_PROGRESS

    # Resolving without photo fails
    no_photo_resolve = client.post(
        reverse('complaint-resolve', args=[cid]),
        {'resolution_note': 'Filled pothole'},
        format='multipart',
    )
    assert no_photo_resolve.status_code == 400

    # Resolving with proof photo succeeds
    resolve_resp = client.post(
        reverse('complaint-resolve', args=[cid]),
        {
            'resolution_note': 'Filled with hot-mix asphalt',
            'images': [make_test_image('after.jpg')],
        },
        format='multipart',
    )
    assert resolve_resp.status_code == 200
    assert resolve_resp.data['status'] == Complaint.Status.RESOLVED

    # Other citizen cannot verify or reopen
    client.force_authenticate(user=seed_env['other_citizen'])
    assert client.post(reverse('complaint-verify', args=[cid]), {}, format='json').status_code == 403

    # Reporting citizen reopens with reason, then verifies after re-resolve
    client.force_authenticate(user=seed_env['citizen'])
    reopen_resp = client.post(
        reverse('complaint-reopen', args=[cid]),
        {'note': 'Edge is still crumbling'},
        format='json',
    )
    assert reopen_resp.status_code == 200
    assert reopen_resp.data['status'] == Complaint.Status.IN_PROGRESS

    client.force_authenticate(user=seed_env['roads_staff'])
    re_resolve = client.post(
        reverse('complaint-resolve', args=[cid]),
        {'resolution_note': 'Re-compacted edges'},
        format='multipart',
    )
    assert re_resolve.status_code == 200

    client.force_authenticate(user=seed_env['citizen'])
    verify_resp = client.post(
        reverse('complaint-verify', args=[cid]),
        {'note': 'Looks solid now'},
        format='json',
    )
    assert verify_resp.status_code == 200
    assert verify_resp.data['status'] == Complaint.Status.VERIFIED


@pytest.mark.django_db
def test_anonymous_can_browse_public_complaints_but_cannot_mutate(seed_env):
    citizen_client = APIClient()
    citizen_client.force_authenticate(user=seed_env['citizen'])
    created = citizen_client.post(
        reverse('complaint-list-create'),
        {
            'title': 'Public streetlight issue',
            'description': 'Pole #12 flickering',
            'category': str(seed_env['category'].id),
            'latitude': '28.613939',
            'longitude': '77.209021',
        },
        format='json',
    ).data

    anon_client = APIClient()
    assert anon_client.get(reverse('public-summary')).status_code == 200
    assert anon_client.get(reverse('complaint-list-create')).status_code == 200
    assert anon_client.get(reverse('complaint-detail', args=[created['id']])).status_code == 200
    assert (
        anon_client.get(
            reverse('complaint-nearby'),
            {'lat': '28.613939', 'lng': '77.209021'},
        ).status_code
        == 200
    )

    create_resp = anon_client.post(
        reverse('complaint-list-create'),
        {
            'title': 'Blocked anon report',
            'description': 'Should require auth',
            'category': str(seed_env['category'].id),
            'latitude': '28.613939',
            'longitude': '77.209021',
        },
        format='json',
    )
    assert create_resp.status_code == 401


@pytest.mark.django_db
def test_admin_can_send_backup_photo_and_resolve_directly_for_user(seed_env):
    client = APIClient()
    client.force_authenticate(user=seed_env['citizen'])
    created = client.post(
        reverse('complaint-list-create'),
        {
            'title': 'Damaged culvert',
            'description': 'Needs urgent repair',
            'category': str(seed_env['category'].id),
            'latitude': '28.613939',
            'longitude': '77.209021',
            'images': [make_test_image('before.jpg')],
        },
        format='multipart',
    ).data

    client.force_authenticate(user=seed_env['admin'])
    resolved = client.post(
        reverse('complaint-resolve', args=[created['id']]),
        {
            'resolution_note': 'Culvert repaired and verified by field team.',
            'images': [make_test_image('backup_proof.jpg')],
        },
        format='multipart',
    )
    assert resolved.status_code == 200
    assert resolved.data['status'] == Complaint.Status.RESOLVED
    image_types = [img['image_type'] for img in resolved.data['images']]
    assert image_types == ['REPORT', 'RESOLUTION']

    # Citizen can immediately see both intake and backup resolution photos
    client.force_authenticate(user=seed_env['citizen'])
    detail = client.get(reverse('complaint-detail', args=[created['id']]))
    assert detail.status_code == 200
    assert len(detail.data['images']) == 2
    assert len(detail.data['history']) == 2


@pytest.mark.django_db
def test_ai_recommendation_and_staff_review_audit(seed_env):
    water_cat = Category.objects.create(
        name='Water Leak',
        default_department=seed_env['water'],
        default_priority='CRITICAL',
        sla_hours=12,
    )
    client = APIClient()
    rec_resp = client.post(
        reverse('ai-recommend'),
        {'text': 'Water pipe burst flooding the entire street'},
        format='json',
    )
    assert rec_resp.status_code == 200
    assert rec_resp.data['recommended_category'] == str(water_cat.id)
    assert rec_resp.data['recommended_priority'] == 'CRITICAL'
    assert rec_resp.data['confidence'] > 0

    # Citizen submits with wrong category; AI logs advisory prediction; admin reviews and accepts
    client.force_authenticate(user=seed_env['citizen'])
    created = client.post(
        reverse('complaint-list-create'),
        {
            'title': 'Burst water main',
            'description': 'Water pipe burst flooding main intersection',
            'category': str(seed_env['category'].id),
            'latitude': '28.613939',
            'longitude': '77.209021',
            'images': [make_test_image('leak.jpg')],
        },
        format='multipart',
    ).data
    assert created['ai_prediction']['predicted_category'] == water_cat.id
    assert created['ai_prediction']['staff_decision'] == 'PENDING'

    client.force_authenticate(user=seed_env['admin'])
    review_resp = client.post(
        reverse('ai-prediction-review', args=[created['ai_prediction']['id']]),
        {'decision': 'ACCEPTED'},
        format='json',
    )
    assert review_resp.status_code == 200
    assert review_resp.data['category'] == water_cat.id
    assert review_resp.data['priority'] == 'CRITICAL'
    assert review_resp.data['ai_prediction']['staff_decision'] == 'ACCEPTED'
