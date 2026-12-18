from datetime import timedelta
from django.db import transaction
from django.utils import timezone
from PIL import Image, UnidentifiedImageError
from rest_framework.exceptions import PermissionDenied, ValidationError
from apps.accounts.models import User
from apps.assignments.models import Assignment
from .ai_service import log_complaint_ai_prediction, safe_compute_dhash
from .models import Complaint, ComplaintImage, StatusHistory

MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_FORMATS = {'JPEG', 'PNG', 'WEBP'}

ALLOWED_STAFF_TRANSITIONS = {
    Complaint.Status.SUBMITTED: {
        Complaint.Status.TRIAGED,
        Complaint.Status.DUPLICATE,
        Complaint.Status.REJECTED,
    },
    Complaint.Status.TRIAGED: {
        Complaint.Status.ASSIGNED,
        Complaint.Status.DUPLICATE,
        Complaint.Status.REJECTED,
    },
    Complaint.Status.ASSIGNED: {
        Complaint.Status.IN_PROGRESS,
        Complaint.Status.REJECTED,
    },
}


def validate_uploaded_image(uploaded_file):
    """Ensure uploaded file is a genuine JPEG/PNG/WEBP image under 5 MB."""
    if uploaded_file.size > MAX_IMAGE_BYTES:
        raise ValidationError('Image exceeds maximum allowed size of 5 MB.')

    pos = uploaded_file.tell()
    try:
        img = Image.open(uploaded_file)
        img.verify()
        if (img.format or '').upper() not in ALLOWED_IMAGE_FORMATS:
            raise ValidationError('Only JPEG, PNG, and WEBP images are supported.')
    except (UnidentifiedImageError, OSError):
        raise ValidationError('Uploaded file is not a valid image.')
    finally:
        uploaded_file.seek(pos)


def _assert_staff_department_access(actor, complaint):
    if actor.role == User.Role.ADMIN:
        return
    if actor.role == User.Role.STAFF and actor.department_id == complaint.department_id:
        return
    raise PermissionDenied('You do not have permission to act on complaints outside your department.')


@transaction.atomic
def create_complaint(*, citizen, category, title, description, latitude, longitude, address_text='', ward_or_zone='', images=None):
    """Create a complaint with initial SLA deadline, audit log, and optional intake photos."""
    now = timezone.now()
    sla_hours = category.sla_hours or category.default_department.default_sla_hours
    complaint = Complaint.objects.create(
        citizen=citizen,
        category=category,
        department=category.default_department,
        title=title,
        description=description,
        status=Complaint.Status.SUBMITTED,
        priority=category.default_priority,
        latitude=latitude,
        longitude=longitude,
        address_text=address_text,
        ward_or_zone=ward_or_zone,
        due_at=now + timedelta(hours=sla_hours),
    )
    StatusHistory.objects.create(
        complaint=complaint,
        changed_by=citizen,
        from_status='',
        to_status=Complaint.Status.SUBMITTED,
        note='Complaint submitted by citizen.',
    )

    first_image = None
    for idx, file_obj in enumerate(images or []):
        validate_uploaded_image(file_obj)
        if idx == 0:
            first_image = file_obj
        ComplaintImage.objects.create(
            complaint=complaint,
            uploaded_by=citizen,
            image=file_obj,
            image_type=ComplaintImage.ImageType.REPORT,
            phash=safe_compute_dhash(file_obj),
        )

    log_complaint_ai_prediction(complaint, first_image=first_image)

    return complaint


@transaction.atomic
def transition_complaint(*, complaint, actor, to_status, note='', duplicate_of=None, priority=None, department=None, images=None):
    """Apply a staff/admin status transition with state-machine and role validation."""
    _assert_staff_department_access(actor, complaint)

    allowed = ALLOWED_STAFF_TRANSITIONS.get(complaint.status, set())
    if to_status not in allowed:
        raise ValidationError(
            f'Invalid transition from {complaint.status} to {to_status}.'
        )

    if to_status == Complaint.Status.REJECTED and not note.strip():
        raise ValidationError('A rejection reason note is required.')

    if to_status == Complaint.Status.DUPLICATE:
        if not duplicate_of:
            raise ValidationError('duplicate_of is required when marking a complaint as DUPLICATE.')
        if duplicate_of.id == complaint.id:
            raise ValidationError('A complaint cannot be a duplicate of itself.')
        if duplicate_of.status == Complaint.Status.DUPLICATE:
            raise ValidationError('Cannot link to a complaint that is itself marked DUPLICATE.')
        complaint.duplicate_of = duplicate_of

    if priority:
        complaint.priority = priority

    if department:
        if actor.role != User.Role.ADMIN and department.id != complaint.department_id:
            raise PermissionDenied('Only administrators can transfer complaints to another department.')
        complaint.department = department

    for file_obj in (images or []):
        validate_uploaded_image(file_obj)
        ComplaintImage.objects.create(
            complaint=complaint,
            uploaded_by=actor,
            image=file_obj,
            image_type=ComplaintImage.ImageType.RESOLUTION,
        )

    from_status = complaint.status
    complaint.status = to_status
    complaint.save()

    StatusHistory.objects.create(
        complaint=complaint,
        changed_by=actor,
        from_status=from_status,
        to_status=to_status,
        note=note.strip(),
    )
    return complaint


@transaction.atomic
def assign_complaint(*, complaint, actor, department, assigned_to, due_at=None, note=''):
    """Assign or reassign a complaint to a staff member within a department."""
    if actor.role not in {User.Role.STAFF, User.Role.ADMIN}:
        raise PermissionDenied('Only municipal staff or administrators can assign complaints.')

    if actor.role == User.Role.STAFF and (
        actor.department_id != complaint.department_id or actor.department_id != department.id
    ):
        raise PermissionDenied('Department staff can only assign complaints within their own department.')

    if assigned_to.role != User.Role.STAFF or assigned_to.department_id != department.id:
        raise ValidationError('assigned_to must be an active staff member belonging to the target department.')

    if complaint.status not in {
        Complaint.Status.SUBMITTED,
        Complaint.Status.TRIAGED,
        Complaint.Status.ASSIGNED,
        Complaint.Status.IN_PROGRESS,
    }:
        raise ValidationError(f'Cannot assign a complaint in status {complaint.status}.')

    # Lock complaint row in MySQL InnoDB to ensure only one active assignment exists.
    complaint = Complaint.objects.select_for_update().get(pk=complaint.pk)
    Assignment.objects.filter(complaint=complaint, is_active=True).update(is_active=False)

    effective_due_at = due_at or complaint.due_at or (timezone.now() + timedelta(hours=department.default_sla_hours))
    assignment = Assignment.objects.create(
        complaint=complaint,
        department=department,
        assigned_to=assigned_to,
        assigned_by=actor,
        due_at=effective_due_at,
        is_active=True,
    )

    from_status = complaint.status
    new_status = (
        Complaint.Status.IN_PROGRESS
        if complaint.status == Complaint.Status.IN_PROGRESS
        else Complaint.Status.ASSIGNED
    )
    complaint.department = department
    complaint.due_at = effective_due_at
    complaint.status = new_status
    complaint.save()

    StatusHistory.objects.create(
        complaint=complaint,
        changed_by=actor,
        from_status=from_status,
        to_status=new_status,
        note=note.strip() or f'Assigned to {assigned_to.full_name} ({department.name}).',
    )
    return assignment


@transaction.atomic
def resolve_complaint(*, complaint, actor, resolution_note, images=None):
    """Resolve an active complaint with mandatory note and backup resolution proof photo."""
    _assert_staff_department_access(actor, complaint)

    if complaint.status not in {
        Complaint.Status.SUBMITTED,
        Complaint.Status.TRIAGED,
        Complaint.Status.ASSIGNED,
        Complaint.Status.IN_PROGRESS,
    }:
        raise ValidationError(f'Cannot resolve a complaint in status {complaint.status}.')

    if not resolution_note or not resolution_note.strip():
        raise ValidationError('A resolution note is required.')

    uploaded = images or []
    for file_obj in uploaded:
        validate_uploaded_image(file_obj)

    existing_resolution_photos = complaint.images.filter(
        image_type=ComplaintImage.ImageType.RESOLUTION
    ).exists()
    if not uploaded and not existing_resolution_photos:
        raise ValidationError('At least one resolution proof photo is required.')

    for file_obj in uploaded:
        ComplaintImage.objects.create(
            complaint=complaint,
            uploaded_by=actor,
            image=file_obj,
            image_type=ComplaintImage.ImageType.RESOLUTION,
        )

    now = timezone.now()
    from_status = complaint.status
    complaint.status = Complaint.Status.RESOLVED
    complaint.resolved_at = now
    complaint.save()

    active_assignment = complaint.assignments.filter(is_active=True).first()
    if active_assignment:
        active_assignment.resolution_note = resolution_note.strip()
        active_assignment.completed_at = now
        active_assignment.save()

    StatusHistory.objects.create(
        complaint=complaint,
        changed_by=actor,
        from_status=from_status,
        to_status=Complaint.Status.RESOLVED,
        note=resolution_note.strip(),
    )
    return complaint


@transaction.atomic
def verify_complaint(*, complaint, actor, note=''):
    """Confirm resolution (RESOLVED -> VERIFIED) by reporting citizen or admin."""
    if actor.role != User.Role.ADMIN and complaint.citizen_id != actor.id:
        raise PermissionDenied('Only the reporting citizen or an administrator can verify resolution.')

    if complaint.status != Complaint.Status.RESOLVED:
        raise ValidationError('Only RESOLVED complaints can be verified.')

    complaint.status = Complaint.Status.VERIFIED
    complaint.verified_at = timezone.now()
    complaint.save()

    StatusHistory.objects.create(
        complaint=complaint,
        changed_by=actor,
        from_status=Complaint.Status.RESOLVED,
        to_status=Complaint.Status.VERIFIED,
        note=note.strip() or 'Resolution confirmed.',
    )
    return complaint


@transaction.atomic
def reopen_complaint(*, complaint, actor, note):
    """Reopen a RESOLVED complaint (RESOLVED -> IN_PROGRESS) if work is incomplete."""
    if actor.role != User.Role.ADMIN and complaint.citizen_id != actor.id:
        raise PermissionDenied('Only the reporting citizen or an administrator can reopen a complaint.')

    if complaint.status != Complaint.Status.RESOLVED:
        raise ValidationError('Only RESOLVED complaints can be reopened.')

    if not note or not note.strip():
        raise ValidationError('A reason is required to reopen a resolved complaint.')

    complaint.status = Complaint.Status.IN_PROGRESS
    complaint.resolved_at = None
    complaint.save()

    StatusHistory.objects.create(
        complaint=complaint,
        changed_by=actor,
        from_status=Complaint.Status.RESOLVED,
        to_status=Complaint.Status.IN_PROGRESS,
        note=note.strip(),
    )
    return complaint
