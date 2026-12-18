from django.db import models
from apps.common.models import TimeStampedUUIDModel


class Assignment(TimeStampedUUIDModel):
    """Tracks department and staff ownership of a complaint with SLA deadline."""

    complaint = models.ForeignKey(
        'complaints.Complaint',
        on_delete=models.CASCADE,
        related_name='assignments',
    )
    department = models.ForeignKey(
        'departments.Department',
        on_delete=models.PROTECT,
        related_name='assignments',
    )
    assigned_to = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name='assigned_tasks',
    )
    assigned_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name='delegated_tasks',
    )
    due_at = models.DateTimeField()
    resolution_note = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['complaint', 'is_active']),
            models.Index(fields=['assigned_to', 'is_active']),
        ]

    def __str__(self):
        return f'{self.complaint.tracking_code} -> {self.assigned_to.full_name}'
