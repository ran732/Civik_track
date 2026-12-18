from rest_framework import serializers
from apps.accounts.models import User
from apps.departments.models import Department
from .models import AIPredictionLog, Category, Complaint, ComplaintImage, StatusHistory
from .services import validate_uploaded_image


class CategorySerializer(serializers.ModelSerializer):
    default_department_name = serializers.CharField(
        source='default_department.name',
        read_only=True,
    )

    class Meta:
        model = Category
        fields = [
            'id',
            'name',
            'slug',
            'default_department',
            'default_department_name',
            'default_priority',
            'sla_hours',
            'is_active',
        ]
        read_only_fields = ['id', 'slug']


class ComplaintImageSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.CharField(source='uploaded_by.full_name', read_only=True)
    image = serializers.SerializerMethodField()

    class Meta:
        model = ComplaintImage
        fields = ['id', 'image', 'image_type', 'uploaded_by', 'uploaded_by_name', 'created_at']
        read_only_fields = ['id', 'uploaded_by', 'uploaded_by_name', 'created_at']

    def get_image(self, obj):
        return obj.image.url if obj.image else None


class StatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source='changed_by.full_name', read_only=True)
    changed_by_role = serializers.CharField(source='changed_by.role', read_only=True)

    class Meta:
        model = StatusHistory
        fields = [
            'id',
            'from_status',
            'to_status',
            'changed_by',
            'changed_by_name',
            'changed_by_role',
            'note',
            'is_ai_assisted',
            'created_at',
        ]


class ActiveAssignmentSummarySerializer(serializers.Serializer):
    id = serializers.UUIDField()
    department = serializers.UUIDField(source='department_id')
    department_name = serializers.CharField(source='department.name')
    assigned_to = serializers.UUIDField(source='assigned_to_id')
    assigned_to_name = serializers.CharField(source='assigned_to.full_name')
    assigned_by_name = serializers.CharField(source='assigned_by.full_name')
    due_at = serializers.DateTimeField()
    resolution_note = serializers.CharField()
    completed_at = serializers.DateTimeField(allow_null=True)
    created_at = serializers.DateTimeField()


class AIPredictionSerializer(serializers.ModelSerializer):
    predicted_category_name = serializers.CharField(
        source='predicted_category.name',
        read_only=True,
        default=None,
    )
    reviewed_by_name = serializers.CharField(
        source='reviewed_by.full_name',
        read_only=True,
        default=None,
    )

    class Meta:
        model = AIPredictionLog
        fields = [
            'id',
            'model_version',
            'predicted_category',
            'predicted_category_name',
            'predicted_priority',
            'confidence',
            'reason',
            'staff_decision',
            'reviewed_by_name',
            'reviewed_at',
            'created_at',
        ]


class ComplaintListSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True)
    citizen_name = serializers.CharField(source='citizen.full_name', read_only=True)
    distance_meters = serializers.FloatField(read_only=True, required=False)
    visual_similarity = serializers.FloatField(read_only=True, required=False)
    active_assignment = serializers.SerializerMethodField()

    class Meta:
        model = Complaint
        fields = [
            'id',
            'tracking_code',
            'title',
            'description',
            'status',
            'priority',
            'category',
            'category_name',
            'department',
            'department_name',
            'citizen',
            'citizen_name',
            'latitude',
            'longitude',
            'address_text',
            'ward_or_zone',
            'duplicate_of',
            'due_at',
            'resolved_at',
            'verified_at',
            'created_at',
            'updated_at',
            'distance_meters',
            'visual_similarity',
            'active_assignment',
        ]

    def get_active_assignment(self, obj):
        assignment = obj.assignments.filter(is_active=True).select_related(
            'department', 'assigned_to', 'assigned_by'
        ).first()
        if not assignment:
            return None
        return ActiveAssignmentSummarySerializer(assignment).data


class ComplaintDetailSerializer(ComplaintListSerializer):
    images = ComplaintImageSerializer(many=True, read_only=True)
    history = StatusHistorySerializer(many=True, read_only=True)
    ai_prediction = serializers.SerializerMethodField()
    duplicate_of_tracking_code = serializers.CharField(
        source='duplicate_of.tracking_code',
        read_only=True,
        default=None,
    )

    class Meta(ComplaintListSerializer.Meta):
        fields = ComplaintListSerializer.Meta.fields + [
            'images',
            'history',
            'ai_prediction',
            'duplicate_of_tracking_code',
        ]

    def get_ai_prediction(self, obj):
        pred = getattr(obj, 'ai_prediction', None)
        if not pred:
            return None
        return AIPredictionSerializer(pred).data


class ComplaintCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    description = serializers.CharField()
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.filter(is_active=True))
    latitude = serializers.DecimalField(max_digits=9, decimal_places=6, min_value=-90, max_value=90)
    longitude = serializers.DecimalField(max_digits=9, decimal_places=6, min_value=-180, max_value=180)
    address_text = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')
    ward_or_zone = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')


class ComplaintImageUploadSerializer(serializers.Serializer):
    image = serializers.ImageField()
    image_type = serializers.ChoiceField(
        choices=ComplaintImage.ImageType.choices,
        default=ComplaintImage.ImageType.REPORT,
    )

    def validate_image(self, value):
        validate_uploaded_image(value)
        return value


class ComplaintTransitionSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=Complaint.Status.choices)
    note = serializers.CharField(required=False, allow_blank=True, default='')
    duplicate_of = serializers.PrimaryKeyRelatedField(
        queryset=Complaint.objects.all(),
        required=False,
        allow_null=True,
    )
    priority = serializers.ChoiceField(choices=Complaint.Priority.choices, required=False)
    department = serializers.PrimaryKeyRelatedField(
        queryset=Department.objects.filter(is_active=True),
        required=False,
    )


class ComplaintAssignSerializer(serializers.Serializer):
    department = serializers.PrimaryKeyRelatedField(queryset=Department.objects.filter(is_active=True))
    assigned_to = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(role=User.Role.STAFF, is_active=True)
    )
    due_at = serializers.DateTimeField(required=False, allow_null=True)
    note = serializers.CharField(required=False, allow_blank=True, default='')


class ComplaintResolveSerializer(serializers.Serializer):
    resolution_note = serializers.CharField()


class ComplaintVerifySerializer(serializers.Serializer):
    note = serializers.CharField(required=False, allow_blank=True, default='')


class ComplaintReopenSerializer(serializers.Serializer):
    note = serializers.CharField()


class AIPredictionReviewSerializer(serializers.Serializer):
    decision = serializers.ChoiceField(choices=AIPredictionLog.Decision.choices)
    priority = serializers.ChoiceField(choices=Complaint.Priority.choices, required=False)
    category = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.filter(is_active=True),
        required=False,
    )
