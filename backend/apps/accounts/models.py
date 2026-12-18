import uuid
from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone
from .managers import UserManager


class User(AbstractBaseUser, PermissionsMixin):
    """CivicTrack user supporting Citizen, Municipal Staff, and Admin roles."""

    class Role(models.TextChoices):
        CITIZEN = 'CITIZEN', 'Citizen'
        STAFF = 'STAFF', 'Municipal Staff'
        ADMIN = 'ADMIN', 'Administrator'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=20, blank=True)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.CITIZEN)
    department = models.ForeignKey(
        'departments.Department',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='staff_members',
    )

    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['full_name']

    class Meta:
        ordering = ['-date_joined']
        indexes = [
            models.Index(fields=['role', 'department']),
        ]

    def clean(self):
        super().clean()
        if self.role == self.Role.CITIZEN and self.department is not None:
            raise ValidationError('Citizens cannot belong to a municipal department.')
        if self.role == self.Role.STAFF and self.department is None:
            raise ValidationError('Municipal staff users must be assigned to a department.')

    def __str__(self):
        return f'{self.full_name} ({self.role})'


class _RoleFilterManager(UserManager):
    """Manager scoping proxy user models to a single CivicTrack role."""

    target_role = None

    def get_queryset(self):
        return super().get_queryset().filter(role=self.target_role)


class CitizenManager(_RoleFilterManager):
    target_role = User.Role.CITIZEN


class StaffManager(_RoleFilterManager):
    target_role = User.Role.STAFF


class AdministratorManager(_RoleFilterManager):
    target_role = User.Role.ADMIN


class CitizenAccount(User):
    objects = CitizenManager()

    class Meta:
        proxy = True
        verbose_name = 'Citizen'
        verbose_name_plural = 'Citizens'


class StaffAccount(User):
    objects = StaffManager()

    class Meta:
        proxy = True
        verbose_name = 'Municipal Staff'
        verbose_name_plural = 'Municipal Staff'


class AdministratorAccount(User):
    objects = AdministratorManager()

    class Meta:
        proxy = True
        verbose_name = 'Administrator'
        verbose_name_plural = 'Administrators'
