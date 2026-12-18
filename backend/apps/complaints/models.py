import os
import secrets
import uuid
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from django.utils.text import slugify
from apps.common.models import TimeStampedUUIDModel


def generate_tracking_code():
    year = timezone.now().year
    token = secrets.token_hex(3).upper()
    return f'CT-{year}-{token}'


def complaint_image_upload_path(instance, filename):
    ext = os.path.splitext(filename)[1].lower() or '.jpg'
    return f'complaints/{instance.complaint_id}/{instance.image_type.lower()}_{uuid.uuid4().hex}{ext}'


class Category(TimeStampedUUIDModel):
    """Citizen-facing infrastructure issue category mapped to a default department and SLA."""

    class Priority(models.TextChoices):
        LOW = 'LOW', 'Low'
        MEDIUM = 'MEDIUM', 'Medium'
        HIGH = 'HIGH', 'High'
        CRITICAL = 'CRITICAL', 'Critical'

    name = models.CharField(max_length=120, unique=True)
    slug = models.SlugField(max_length=140, unique=True, blank=True)
    default_department = models.ForeignKey(
        'departments.Department',
        on_delete=models.PROTECT,
        related_name='categories',
    )
    default_priority = models.CharField(
        max_length=16,
        choices=Priority.choices,
        default=Priority.MEDIUM,
    )
    sla_hours = models.PositiveIntegerField(default=48, validators=[MinValueValidator(1)])
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name_plural = 'categories'
        ordering = ['name']

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Complaint(TimeStampedUUIDModel):
    """Core infrastructure issue report tracked from intake through verified resolution."""

    class Status(models.TextChoices):
        SUBMITTED = 'SUBMITTED', 'Submitted'
        TRIAGED = 'TRIAGED', 'Triaged'
        ASSIGNED = 'ASSIGNED', 'Assigned'
        IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
        RESOLVED = 'RESOLVED', 'Resolved'
        VERIFIED = 'VERIFIED', 'Verified'
        REJECTED = 'REJECTED', 'Rejected'
        DUPLICATE = 'DUPLICATE', 'Duplicate'

    class Priority(models.TextChoices):
        LOW = 'LOW', 'Low'
        MEDIUM = 'MEDIUM', 'Medium'
        HIGH = 'HIGH', 'High'
        CRITICAL = 'CRITICAL', 'Critical'

    tracking_code = models.CharField(
        max_length=24,
        unique=True,
        default=generate_tracking_code,
        editable=False,
    )
    citizen = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name='submitted_complaints',
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name='complaints',
    )
    department = models.ForeignKey(
        'departments.Department',
        on_delete=models.PROTECT,
        related_name='complaints',
    )
    duplicate_of = models.ForeignKey(
        'self',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='duplicates',
    )

    title = models.CharField(max_length=200)
    description = models.TextField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.SUBMITTED,
    )
    priority = models.CharField(
        max_length=16,
        choices=Priority.choices,
        default=Priority.MEDIUM,
    )

    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        validators=[MinValueValidator(-90), MaxValueValidator(90)],
    )
    longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        validators=[MinValueValidator(-180), MaxValueValidator(180)],
    )
    address_text = models.CharField(max_length=255, blank=True)
    ward_or_zone = models.CharField(max_length=100, blank=True)

    due_at = models.DateTimeField(null=True, blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'priority', 'created_at']),
            models.Index(fields=['department', 'status']),
            models.Index(fields=['latitude', 'longitude']),
            models.Index(fields=['citizen', 'created_at']),
        ]

    def clean(self):
        super().clean()
        if self.duplicate_of_id and self.duplicate_of_id == self.id:
            raise ValidationError('A complaint cannot be marked as a duplicate of itself.')

    def __str__(self):
        return f'{self.tracking_code} - {self.title}'


class ComplaintImage(TimeStampedUUIDModel):
    """Photo attached at citizen intake (REPORT) or staff completion (RESOLUTION)."""

    class ImageType(models.TextChoices):
        REPORT = 'REPORT', 'Report Photo'
        RESOLUTION = 'RESOLUTION', 'Resolution Proof'

    complaint = models.ForeignKey(
        Complaint,
        on_delete=models.CASCADE,
        related_name='images',
    )
    uploaded_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name='uploaded_images',
    )
    image = models.ImageField(upload_to=complaint_image_upload_path)
    image_type = models.CharField(
        max_length=16,
        choices=ImageType.choices,
        default=ImageType.REPORT,
    )
    phash = models.CharField(max_length=32, blank=True)

    class Meta:
        ordering = ['created_at']


class AIPredictionLog(TimeStampedUUIDModel):
    """Advisory AI/ML prediction record with human review decision and audit trail."""

    class Decision(models.TextChoices):
        PENDING = 'PENDING', 'Pending Review'
        ACCEPTED = 'ACCEPTED', 'Accepted'
        OVERRIDDEN = 'OVERRIDDEN', 'Overridden'

    complaint = models.OneToOneField(
        Complaint,
        on_delete=models.CASCADE,
        related_name='ai_prediction',
    )
    model_version = models.CharField(max_length=64)
    predicted_category = models.ForeignKey(
        Category,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='ai_predictions',
    )
    predicted_priority = models.CharField(max_length=16, choices=Complaint.Priority.choices)
    confidence = models.FloatField()
    reason = models.CharField(max_length=255, blank=True)
    staff_decision = models.CharField(
        max_length=16,
        choices=Decision.choices,
        default=Decision.PENDING,
    )
    reviewed_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_ai_predictions',
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']


class StatusHistory(TimeStampedUUIDModel):
    """Immutable audit log of every complaint status transition."""

    complaint = models.ForeignKey(
        Complaint,
        on_delete=models.CASCADE,
        related_name='history',
    )
    changed_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name='status_changes',
    )
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20)
    note = models.TextField(blank=True)
    is_ai_assisted = models.BooleanField(default=False)

    class Meta:
        ordering = ['created_at']
        verbose_name_plural = 'status histories'
