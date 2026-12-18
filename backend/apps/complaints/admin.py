from django.contrib import admin
from django.utils.html import format_html
from .models import AIPredictionLog, Category, Complaint, ComplaintImage, StatusHistory

STATUS_COLORS = {
    'SUBMITTED': '#64748b',
    'TRIAGED': '#0891b2',
    'ASSIGNED': '#2563eb',
    'IN_PROGRESS': '#d97706',
    'RESOLVED': '#16a34a',
    'VERIFIED': '#0f766e',
    'REJECTED': '#dc2626',
    'DUPLICATE': '#7c3aed',
}

PRIORITY_COLORS = {
    'LOW': '#64748b',
    'MEDIUM': '#0284c7',
    'HIGH': '#ea580c',
    'CRITICAL': '#dc2626',
}


class ComplaintImageInline(admin.TabularInline):
    model = ComplaintImage
    extra = 0
    readonly_fields = ('preview', 'image_type', 'uploaded_by', 'phash', 'created_at')
    fields = ('preview', 'image_type', 'image', 'uploaded_by', 'created_at')

    @admin.display(description='Preview')
    def preview(self, obj):
        if obj.image:
            return format_html(
                '<img src="{}" style="height:56px;width:84px;object-fit:cover;border-radius:6px;" />',
                obj.image.url,
            )
        return '—'


class StatusHistoryInline(admin.TabularInline):
    model = StatusHistory
    extra = 0
    can_delete = False
    readonly_fields = ('from_status', 'to_status', 'changed_by', 'note', 'is_ai_assisted', 'created_at')

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ('name', 'default_department', 'default_priority', 'sla_hours', 'is_active')
    list_filter = ('is_active', 'default_department', 'default_priority')
    search_fields = ('name',)
    prepopulated_fields = {'slug': ('name',)}


@admin.register(Complaint)
class ComplaintAdmin(admin.ModelAdmin):
    list_display = (
        'tracking_code',
        'title',
        'category',
        'department',
        'status_badge',
        'priority_badge',
        'created_at',
    )
    list_filter = ('status', 'priority', 'department', 'category')
    search_fields = ('tracking_code', 'title', 'address_text', 'citizen__email')
    date_hierarchy = 'created_at'
    list_per_page = 25
    readonly_fields = ('tracking_code', 'created_at', 'updated_at', 'resolved_at', 'verified_at')
    inlines = [ComplaintImageInline, StatusHistoryInline]

    fieldsets = (
        ('Complaint Overview', {'fields': ('tracking_code', 'citizen', 'title', 'description')}),
        ('Routing & Priority', {'fields': ('category', 'department', 'status', 'priority', 'duplicate_of', 'due_at')}),
        ('Location', {'fields': ('latitude', 'longitude', 'address_text', 'ward_or_zone')}),
        ('Timeline Timestamps', {'fields': ('resolved_at', 'verified_at', 'created_at', 'updated_at')}),
    )

    @admin.display(description='Status')
    def status_badge(self, obj):
        color = STATUS_COLORS.get(obj.status, '#64748b')
        return format_html(
            '<span style="padding:2px 8px;border-radius:10px;background:{};color:#fff;font-size:11px;font-weight:600;">{}</span>',
            color,
            obj.status,
        )

    @admin.display(description='Priority')
    def priority_badge(self, obj):
        color = PRIORITY_COLORS.get(obj.priority, '#64748b')
        return format_html(
            '<span style="padding:2px 8px;border-radius:10px;background:{};color:#fff;font-size:11px;font-weight:600;">{}</span>',
            color,
            obj.priority,
        )


@admin.register(AIPredictionLog)
class AIPredictionLogAdmin(admin.ModelAdmin):
    list_display = (
        'complaint',
        'predicted_category',
        'predicted_priority',
        'confidence',
        'staff_decision',
        'reviewed_by',
        'created_at',
    )
    list_filter = ('staff_decision', 'predicted_priority', 'model_version')
    readonly_fields = ('complaint', 'model_version', 'predicted_category', 'predicted_priority', 'confidence', 'reason', 'created_at')
