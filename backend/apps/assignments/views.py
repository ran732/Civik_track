from rest_framework import generics
from apps.accounts.permissions import IsStaffOrAdmin
from .models import Assignment
from .serializers import AssignmentSerializer


class MyAssignmentQueueView(generics.ListAPIView):
    permission_classes = [IsStaffOrAdmin]
    serializer_class = AssignmentSerializer

    def get_queryset(self):
        return Assignment.objects.select_related(
            'complaint__category',
            'complaint__department',
            'complaint__citizen',
            'department',
            'assigned_to',
            'assigned_by',
        ).filter(
            assigned_to=self.request.user,
            is_active=True,
        )
