from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.models import User
from apps.accounts.permissions import IsAdminRole, IsStaffOrAdmin
from apps.departments.models import Department
from ml.image_hash import hash_similarity
from .ai_service import get_ai_recommendation, review_ai_prediction
from .geo import find_nearby_complaints
from .models import AIPredictionLog, Category, Complaint, ComplaintImage
from .serializers import (
    AIPredictionReviewSerializer,
    CategorySerializer,
    ComplaintAssignSerializer,
    ComplaintCreateSerializer,
    ComplaintDetailSerializer,
    ComplaintImageSerializer,
    ComplaintImageUploadSerializer,
    ComplaintListSerializer,
    ComplaintReopenSerializer,
    ComplaintResolveSerializer,
    ComplaintTransitionSerializer,
    ComplaintVerifySerializer,
    StatusHistorySerializer,
)
from .services import (
    assign_complaint,
    create_complaint,
    reopen_complaint,
    resolve_complaint,
    transition_complaint,
    verify_complaint,
)


class CategoryListCreateView(generics.ListCreateAPIView):
    serializer_class = CategorySerializer
    queryset = Category.objects.select_related('default_department').all()

    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAdminRole()]
        return [permissions.AllowAny()]

    def get_queryset(self):
        qs = super().get_queryset()
        if not (self.request.user.is_authenticated and self.request.user.role == User.Role.ADMIN):
            qs = qs.filter(is_active=True)
        return qs


class CategoryDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = CategorySerializer
    queryset = Category.objects.select_related('default_department').all()

    def get_permissions(self):
        if self.request.method in ('PUT', 'PATCH'):
            return [IsAdminRole()]
        return [permissions.AllowAny()]


class ComplaintListCreateView(generics.ListCreateAPIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        if self.request.method == 'GET':
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return ComplaintCreateSerializer
        return ComplaintListSerializer

    def get_queryset(self):
        user = self.request.user
        qs = Complaint.objects.select_related(
            'category', 'department', 'citizen', 'duplicate_of'
        ).prefetch_related('assignments')

        scope = self.request.query_params.get('scope')
        if not user.is_authenticated:
            qs = qs.exclude(status=Complaint.Status.REJECTED)
        elif user.role == User.Role.CITIZEN and scope != 'public':
            qs = qs.filter(citizen=user)
        elif user.role == User.Role.STAFF and scope != 'public':
            qs = qs.filter(department=user.department)

        status_filter = self.request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)

        priority_filter = self.request.query_params.get('priority')
        if priority_filter:
            qs = qs.filter(priority=priority_filter)

        category_filter = self.request.query_params.get('category')
        if category_filter:
            qs = qs.filter(category_id=category_filter)

        department_filter = self.request.query_params.get('department')
        if department_filter:
            qs = qs.filter(department_id=department_filter)

        search = self.request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(tracking_code__icontains=search)
                | Q(address_text__icontains=search)
            )

        return qs

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        images = request.FILES.getlist('images')
        if len(images) > 5:
            raise ValidationError('You can upload at most 5 photos per complaint.')

        complaint = create_complaint(
            citizen=request.user,
            images=images,
            **serializer.validated_data,
        )
        return Response(
            ComplaintDetailSerializer(complaint, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class ComplaintDetailView(generics.RetrieveAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = ComplaintDetailSerializer
    queryset = Complaint.objects.select_related(
        'category', 'department', 'citizen', 'duplicate_of'
    ).prefetch_related('images__uploaded_by', 'history__changed_by', 'assignments')


class PublicSummaryView(APIView):
    """Publicly readable live city metrics for the unauthenticated portal overview."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request):
        base_qs = Complaint.objects.exclude(status=Complaint.Status.REJECTED)
        active_statuses = [
            Complaint.Status.SUBMITTED,
            Complaint.Status.TRIAGED,
            Complaint.Status.ASSIGNED,
            Complaint.Status.IN_PROGRESS,
        ]
        resolved_statuses = [
            Complaint.Status.RESOLVED,
            Complaint.Status.VERIFIED,
        ]
        return Response({
            'total_reports': base_qs.count(),
            'active_reports': base_qs.filter(status__in=active_statuses).count(),
            'resolved_reports': base_qs.filter(status__in=resolved_statuses).count(),
            'departments_count': Department.objects.filter(is_active=True).count(),
            'categories_count': Category.objects.filter(is_active=True).count(),
        })


class ComplaintNearbyView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        try:
            lat = float(request.query_params['lat'])
            lng = float(request.query_params['lng'])
        except (KeyError, TypeError, ValueError):
            raise ValidationError('Valid numeric lat and lng query parameters are required.')

        if not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
            raise ValidationError('Coordinates are out of valid WGS84 bounds.')

        try:
            radius_m = float(request.query_params.get('radius_m', 500))
        except ValueError:
            raise ValidationError('radius_m must be numeric.')

        radius_m = max(50.0, min(radius_m, 10000.0))
        category_id = request.query_params.get('category') or None
        open_only = request.query_params.get('open_only', 'true').lower() != 'false'

        matches = find_nearby_complaints(
            lat=lat,
            lon=lng,
            radius_meters=radius_m,
            category_id=category_id,
            open_only=open_only,
        )
        serializer = ComplaintListSerializer(matches, many=True, context={'request': request})
        return Response(serializer.data)


class ComplaintDuplicateCandidatesView(APIView):
    permission_classes = [IsStaffOrAdmin]

    def get(self, request, pk):
        complaint = get_object_or_404(Complaint, pk=pk)
        matches = find_nearby_complaints(
            lat=complaint.latitude,
            lon=complaint.longitude,
            radius_meters=250.0,
            category_id=complaint.category_id,
            exclude_id=complaint.id,
            open_only=True,
        )
        base_hash = (
            complaint.images.filter(image_type=ComplaintImage.ImageType.REPORT)
            .exclude(phash='')
            .values_list('phash', flat=True)
            .first()
        )
        if base_hash:
            for item in matches:
                cand_hash = (
                    item.images.filter(image_type=ComplaintImage.ImageType.REPORT)
                    .exclude(phash='')
                    .values_list('phash', flat=True)
                    .first()
                )
                if cand_hash:
                    item.visual_similarity = hash_similarity(base_hash, cand_hash)

        serializer = ComplaintListSerializer(matches, many=True, context={'request': request})
        return Response(serializer.data)


class AIRecommendView(APIView):
    """Advisory ML classification & priority recommendation from text and/or photo."""

    permission_classes = [permissions.AllowAny]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        text = request.data.get('text', '') or ''
        image = request.FILES.get('image')
        if image is not None:
            from .services import validate_uploaded_image
            validate_uploaded_image(image)
        if not text.strip() and image is None:
            raise ValidationError('Provide problem text or a photo to generate an AI recommendation.')
        return Response(get_ai_recommendation(text=text, image_file=image))


class AIPredictionReviewView(APIView):
    """Allow authorized staff or admin to accept or override an AI prediction."""

    permission_classes = [IsStaffOrAdmin]

    def post(self, request, pk):
        prediction = get_object_or_404(AIPredictionLog, pk=pk)
        serializer = AIPredictionReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        review_ai_prediction(
            prediction=prediction,
            actor=request.user,
            **serializer.validated_data,
        )
        prediction.complaint.refresh_from_db()
        return Response(
            ComplaintDetailSerializer(prediction.complaint, context={'request': request}).data
        )


class ComplaintImageUploadView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, pk):
        complaint = get_object_or_404(Complaint, pk=pk)
        serializer = ComplaintImageUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        image_type = serializer.validated_data['image_type']
        user = request.user
        if image_type == ComplaintImage.ImageType.RESOLUTION:
            if user.role not in {User.Role.STAFF, User.Role.ADMIN}:
                raise PermissionDenied('Only municipal staff or admins can upload resolution proof.')
            if user.role == User.Role.STAFF and user.department_id != complaint.department_id:
                raise PermissionDenied('Staff cannot upload resolution photos outside their department.')
        else:
            if user.role == User.Role.CITIZEN and complaint.citizen_id != user.id:
                raise PermissionDenied('You can only add report photos to your own complaints.')

        img_obj = ComplaintImage.objects.create(
            complaint=complaint,
            uploaded_by=user,
            image=serializer.validated_data['image'],
            image_type=image_type,
        )
        return Response(
            ComplaintImageSerializer(img_obj, context={'request': request}).data,
            status=status.HTTP_201_CREATED,
        )


class ComplaintHistoryView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = StatusHistorySerializer

    def get_queryset(self):
        complaint = get_object_or_404(Complaint, pk=self.kwargs['pk'])
        return complaint.history.select_related('changed_by').all()


class ComplaintTransitionView(APIView):
    permission_classes = [IsStaffOrAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, pk):
        complaint = get_object_or_404(Complaint, pk=pk)
        serializer = ComplaintTransitionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        images = request.FILES.getlist('images')

        updated = transition_complaint(
            complaint=complaint,
            actor=request.user,
            images=images,
            **serializer.validated_data,
        )
        return Response(ComplaintDetailSerializer(updated, context={'request': request}).data)


class ComplaintAssignView(APIView):
    permission_classes = [IsStaffOrAdmin]

    def post(self, request, pk):
        complaint = get_object_or_404(Complaint, pk=pk)
        serializer = ComplaintAssignSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        assign_complaint(
            complaint=complaint,
            actor=request.user,
            **serializer.validated_data,
        )
        complaint.refresh_from_db()
        return Response(ComplaintDetailSerializer(complaint, context={'request': request}).data)


class ComplaintResolveView(APIView):
    permission_classes = [IsStaffOrAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, pk):
        complaint = get_object_or_404(Complaint, pk=pk)
        serializer = ComplaintResolveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        images = request.FILES.getlist('images')

        updated = resolve_complaint(
            complaint=complaint,
            actor=request.user,
            resolution_note=serializer.validated_data['resolution_note'],
            images=images,
        )
        return Response(ComplaintDetailSerializer(updated, context={'request': request}).data)


class ComplaintVerifyView(APIView):
    def post(self, request, pk):
        complaint = get_object_or_404(Complaint, pk=pk)
        serializer = ComplaintVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = verify_complaint(
            complaint=complaint,
            actor=request.user,
            note=serializer.validated_data.get('note', ''),
        )
        return Response(ComplaintDetailSerializer(updated, context={'request': request}).data)


class ComplaintReopenView(APIView):
    def post(self, request, pk):
        complaint = get_object_or_404(Complaint, pk=pk)
        serializer = ComplaintReopenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        updated = reopen_complaint(
            complaint=complaint,
            actor=request.user,
            note=serializer.validated_data['note'],
        )
        return Response(ComplaintDetailSerializer(updated, context={'request': request}).data)
