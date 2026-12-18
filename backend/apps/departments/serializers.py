from rest_framework import serializers
from .models import Department


class DepartmentSerializer(serializers.ModelSerializer):
    staff_count = serializers.IntegerField(source='staff_members.count', read_only=True)

    class Meta:
        model = Department
        fields = [
            'id',
            'name',
            'slug',
            'description',
            'default_sla_hours',
            'is_active',
            'staff_count',
            'created_at',
        ]
        read_only_fields = ['id', 'slug', 'created_at']
