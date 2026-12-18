import pytest
from django.urls import reverse
from rest_framework.test import APIClient
from apps.accounts.models import User
from apps.departments.models import Department


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def department(db):
    return Department.objects.create(name='Roads & Potholes', default_sla_hours=48)


@pytest.mark.django_db
def test_register_forces_citizen_role_and_login_works(api_client):
    resp = api_client.post(
        reverse('auth-register'),
        {
            'email': 'citizen1@example.com',
            'full_name': 'Citizen One',
            'phone': '9999999999',
            'password': 'StrongPassword123!',
            'role': 'ADMIN',
        },
        format='json',
    )
    assert resp.status_code == 201
    assert resp.data['role'] == User.Role.CITIZEN

    login_resp = api_client.post(
        reverse('auth-login'),
        {'email': 'citizen1@example.com', 'password': 'StrongPassword123!'},
        format='json',
    )
    assert login_resp.status_code == 200
    assert 'access' in login_resp.data
    assert 'refresh' in login_resp.data
    assert login_resp.data['user']['role'] == User.Role.CITIZEN


@pytest.mark.django_db
def test_non_admin_cannot_manage_users(api_client, department):
    citizen = User.objects.create_user(
        email='c@example.com',
        password='StrongPassword123!',
        full_name='Citizen',
    )
    api_client.force_authenticate(user=citizen)
    resp = api_client.get(reverse('user-list-create'))
    assert resp.status_code == 403

    staff = User.objects.create_user(
        email='s@example.com',
        password='StrongPassword123!',
        full_name='Staff',
        role=User.Role.STAFF,
        department=department,
    )
    api_client.force_authenticate(user=staff)
    resp = api_client.post(
        reverse('user-list-create'),
        {
            'email': 'new@example.com',
            'full_name': 'New Staff',
            'role': 'STAFF',
            'department': str(department.id),
            'password': 'StrongPassword123!',
        },
        format='json',
    )
    assert resp.status_code == 403


@pytest.mark.django_db
def test_admin_can_create_staff_and_requires_department(api_client, department):
    admin = User.objects.create_superuser(
        email='admin@example.com',
        password='StrongPassword123!',
        full_name='Admin',
    )
    api_client.force_authenticate(user=admin)

    bad_resp = api_client.post(
        reverse('user-list-create'),
        {
            'email': 'staff1@example.com',
            'full_name': 'Staff Without Dept',
            'role': 'STAFF',
            'password': 'StrongPassword123!',
        },
        format='json',
    )
    assert bad_resp.status_code == 400

    ok_resp = api_client.post(
        reverse('user-list-create'),
        {
            'email': 'staff1@example.com',
            'full_name': 'Staff With Dept',
            'role': 'STAFF',
            'department': str(department.id),
            'password': 'StrongPassword123!',
        },
        format='json',
    )
    assert ok_resp.status_code == 201
    assert ok_resp.data['department'] == department.id


@pytest.mark.django_db
def test_logout_blacklists_refresh_token(api_client):
    User.objects.create_user(
        email='user@example.com',
        password='StrongPassword123!',
        full_name='User',
    )
    login_resp = api_client.post(
        reverse('auth-login'),
        {'email': 'user@example.com', 'password': 'StrongPassword123!'},
        format='json',
    )
    access = login_resp.data['access']
    refresh = login_resp.data['refresh']

    api_client.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
    logout_resp = api_client.post(reverse('auth-logout'), {'refresh': refresh}, format='json')
    assert logout_resp.status_code == 200

    refresh_resp = api_client.post(reverse('auth-refresh'), {'refresh': refresh}, format='json')
    assert refresh_resp.status_code == 401


@pytest.mark.django_db
def test_only_admin_can_delete_user_and_cannot_self_delete(api_client):
    admin = User.objects.create_superuser(
        email='admin@example.com',
        password='StrongPassword123!',
        full_name='Admin',
    )
    citizen = User.objects.create_user(
        email='target@example.com',
        password='StrongPassword123!',
        full_name='Target Citizen',
    )

    api_client.force_authenticate(user=citizen)
    assert api_client.delete(reverse('user-detail', args=[citizen.id])).status_code == 403

    api_client.force_authenticate(user=admin)
    assert api_client.delete(reverse('user-detail', args=[admin.id])).status_code == 400
    assert api_client.delete(reverse('user-detail', args=[citizen.id])).status_code == 204


@pytest.mark.django_db
def test_admin_panel_separates_administrators_staff_and_citizens(client, department):
    from apps.accounts.models import AdministratorAccount, CitizenAccount, StaffAccount

    admin = User.objects.create_superuser(
        email='admin_panel@example.com',
        password='StrongPassword123!',
        full_name='Panel Admin',
    )
    staff = User.objects.create_user(
        email='staff_panel@example.com',
        password='StrongPassword123!',
        full_name='Panel Staff',
        role=User.Role.STAFF,
        department=department,
    )
    citizen = User.objects.create_user(
        email='citizen_panel@example.com',
        password='StrongPassword123!',
        full_name='Panel Citizen',
    )

    assert list(AdministratorAccount.objects.values_list('id', flat=True)) == [admin.id]
    assert list(StaffAccount.objects.values_list('id', flat=True)) == [staff.id]
    assert list(CitizenAccount.objects.values_list('id', flat=True)) == [citizen.id]

    assert client.login(email='admin_panel@example.com', password='StrongPassword123!')
    for path in (
        '/admin/',
        '/admin/accounts/administratoraccount/',
        '/admin/accounts/staffaccount/',
        '/admin/accounts/citizenaccount/',
        '/admin/complaints/complaint/',
        '/admin/departments/department/',
        '/admin/assignments/assignment/',
    ):
        assert client.get(path).status_code == 200
