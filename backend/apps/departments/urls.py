from django.urls import path
from .views import DepartmentDetailView, DepartmentListCreateView, DepartmentStaffListView

urlpatterns = [
    path('departments/', DepartmentListCreateView.as_view(), name='department-list-create'),
    path('departments/<uuid:pk>/', DepartmentDetailView.as_view(), name='department-detail'),
    path('departments/<uuid:pk>/staff/', DepartmentStaffListView.as_view(), name='department-staff'),
]
