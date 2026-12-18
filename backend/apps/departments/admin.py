from django.contrib import admin
from django.utils.html import format_html
from .models import Department


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ('name', 'default_sla_hours', 'staff_total', 'active_badge')
    list_filter = ('is_active',)
    search_fields = ('name',)
    prepopulated_fields = {'slug': ('name',)}

    @admin.display(description='Staff')
    def staff_total(self, obj):
        return obj.staff_members.filter(role='STAFF', is_active=True).count()

    @admin.display(description='Status')
    def active_badge(self, obj):
        color = '#16a34a' if obj.is_active else '#dc2626'
        label = 'Active' if obj.is_active else 'Disabled'
        return format_html(
            '<span style="padding:2px 8px;border-radius:10px;background:{};color:#fff;font-size:11px;font-weight:600;">{}</span>',
            color,
            label,
        )
