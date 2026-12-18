from django.urls import path
from .views import MyAssignmentQueueView

urlpatterns = [
    path('assignments/my-queue/', MyAssignmentQueueView.as_view(), name='assignment-my-queue'),
]
