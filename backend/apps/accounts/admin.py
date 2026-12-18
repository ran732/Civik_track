from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.models import Group
from django.utils.html import format_html
from .models import AdministratorAccount, CitizenAccount, StaffAccount, User

admin.site.site_header = 'CivicTrack Administration'
admin.site.site_title = 'CivicTrack Admin'
admin.site.index_title = 'Municipal Operations & Account Control'

try:
    admin.site.unregister(Group)
except admin.sites.NotRegistered:
    pass


class BaseScopedUserAdmin(BaseUserAdmin):
    ordering = ('-date_joined',)
    search_fields = ('email', 'full_name', 'phone')
    readonly_fields = ('last_login', 'date_joined', 'updated_at')
    filter_horizontal = ()

    @admin.display(description='Status')
    def active_badge(self, obj):
        color = '#16a34a' if obj.is_active else '#dc2626'
        label = 'Active' if obj.is_active else 'Disabled'
        return format_html(
            '<span style="padding:2px 8px;border-radius:10px;background:{};color:#fff;font-size:11px;font-weight:600;">{}</span>',
            color,
            label,
        )


@admin.register(AdministratorAccount)
class AdministratorAdmin(BaseScopedUserAdmin):
    list_display = ('email', 'full_name', 'active_badge', 'is_superuser', 'last_login')
    list_filter = ('is_active', 'is_superuser')
    fieldsets = (
        ('Account Credentials', {'fields': ('email', 'password')}),
        ('Administrator Profile', {'fields': ('full_name', 'phone')}),
        ('Access Control', {'fields': ('is_active', 'is_staff', 'is_superuser')}),
        ('Audit Dates', {'fields': ('last_login', 'date_joined', 'updated_at')}),
    )
    add_fieldsets = (
        (
            None,
            {
                'classes': ('wide',),
                'fields': ('email', 'full_name', 'phone', 'password1', 'password2'),
            },
        ),
    )

    def save_model(self, request, obj, form, change):
        obj.role = User.Role.ADMIN
        obj.department = None
        obj.is_staff = True
        if not change:
            obj.is_superuser = True
        super().save_model(request, obj, form, change)


@admin.register(StaffAccount)
class StaffAdmin(BaseScopedUserAdmin):
    list_display = ('email', 'full_name', 'department', 'active_badge', 'date_joined')
    list_filter = ('department', 'is_active')
    fieldsets = (
        ('Account Credentials', {'fields': ('email', 'password')}),
        ('Staff Assignment', {'fields': ('full_name', 'phone', 'department')}),
        ('Status', {'fields': ('is_active',)}),
        ('Audit Dates', {'fields': ('last_login', 'date_joined', 'updated_at')}),
    )
    add_fieldsets = (
        (
            None,
            {
                'classes': ('wide',),
                'fields': ('email', 'full_name', 'department', 'phone', 'password1', 'password2'),
            },
        ),
    )

    def save_model(self, request, obj, form, change):
        obj.role = User.Role.STAFF
        obj.is_staff = False
        obj.is_superuser = False
        super().save_model(request, obj, form, change)


@admin.register(CitizenAccount)
class CitizenAdmin(BaseScopedUserAdmin):
    list_display = ('email', 'full_name', 'phone', 'active_badge', 'date_joined')
    list_filter = ('is_active', 'date_joined')
    fieldsets = (
        ('Citizen Credentials', {'fields': ('email', 'password')}),
        ('Citizen Profile', {'fields': ('full_name', 'phone')}),
        ('Status', {'fields': ('is_active',)}),
        ('Dates', {'fields': ('last_login', 'date_joined', 'updated_at')}),
    )
    add_fieldsets = (
        (
            None,
            {
                'classes': ('wide',),
                'fields': ('email', 'full_name', 'phone', 'password1', 'password2'),
            },
        ),
    )

    def save_model(self, request, obj, form, change):
        obj.role = User.Role.CITIZEN
        obj.department = None
        obj.is_staff = False
        obj.is_superuser = False
        super().save_model(request, obj, form, change)
