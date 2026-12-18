from rest_framework import generics, permissions
from apps.accounts.models import User
from apps.accounts.permissions import IsAdminRole, IsStaffOrAdmin
from apps.accounts.serializers import UserSummarySerializer
from .models import Department
from .serializers import DepartmentSerializer


class DepartmentListCreateView(generics.ListCreateAPIView):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAdminRole()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        qs = super().get_queryset()
        if not (self.request.user.is_authenticated and self.request.user.role == User.Role.ADMIN):
            qs = qs.filter(is_active=True)
        return qs


class DepartmentDetailView(generics.RetrieveUpdateAPIView):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer

    def get_permissions(self):
        if self.request.method in ('PUT', 'PATCH'):
            return [IsAdminRole()]
        return [permissions.AllowAny()]


class DepartmentStaffListView(generics.ListAPIView):
    permission_classes = [IsStaffOrAdmin]
    serializer_class = UserSummarySerializer

    def get_queryset(self):
        return User.objects.filter(
            department_id=self.kwargs['pk'],
            role=User.Role.STAFF,
            is_active=True,
        ).order_by('full_name')
