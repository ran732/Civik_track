from rest_framework import serializers
from apps.complaints.serializers import ComplaintListSerializer
from .models import Assignment


class AssignmentSerializer(serializers.ModelSerializer):
    complaint = ComplaintListSerializer(read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True)
    assigned_to_name = serializers.CharField(source='assigned_to.full_name', read_only=True)
    assigned_by_name = serializers.CharField(source='assigned_by.full_name', read_only=True)

    class Meta:
        model = Assignment
        fields = [
            'id',
            'complaint',
            'department',
            'department_name',
            'assigned_to',
            'assigned_to_name',
            'assigned_by',
            'assigned_by_name',
            'due_at',
            'resolution_note',
            'is_active',
            'completed_at',
            'created_at',
        ]
