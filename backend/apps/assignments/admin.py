from django.contrib import admin
from .models import Assignment


@admin.register(Assignment)
class AssignmentAdmin(admin.ModelAdmin):
    list_display = ('complaint', 'department', 'assigned_to', 'is_active', 'due_at', 'completed_at')
    list_filter = ('is_active', 'department')
    search_fields = ('complaint__tracking_code', 'assigned_to__email', 'assigned_to__full_name')
    readonly_fields = ('created_at', 'updated_at', 'completed_at')
