from django.core.validators import MinValueValidator
from django.db import models
from django.utils.text import slugify
from apps.common.models import TimeStampedUUIDModel


class Department(TimeStampedUUIDModel):
    """Municipal department responsible for resolving specific infrastructure categories."""

    name = models.CharField(max_length=120, unique=True)
    slug = models.SlugField(max_length=140, unique=True, blank=True)
    description = models.TextField(blank=True)
    default_sla_hours = models.PositiveIntegerField(
        default=48,
        validators=[MinValueValidator(1)],
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ['name']

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name
