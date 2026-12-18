from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from ml.image_hash import compute_dhash
from ml.recommender import recommend_issue
from .models import AIPredictionLog, Category, StatusHistory


def match_active_category(match_terms):
    """Find the best matching active Category row for ML category keywords."""
    categories = list(Category.objects.select_related('default_department').filter(is_active=True))
    for term in match_terms:
        for cat in categories:
            if term in cat.name.lower() or term in cat.slug.lower():
                return cat
    return categories[0] if categories else None


def get_ai_recommendation(*, text='', image_file=None):
    """Run isolated ML recommendation and map predicted bucket to an active DB Category."""
    prediction = recommend_issue(text=text, image_file=image_file)
    matched_category = match_active_category(prediction['match_terms'])
    return {
        'recommended_category': str(matched_category.id) if matched_category else None,
        'recommended_category_name': matched_category.name if matched_category else None,
        'recommended_department_name': (
            matched_category.default_department.name if matched_category else None
        ),
        'recommended_priority': prediction['recommended_priority'],
        'confidence': prediction['confidence'],
        'suggested_title': prediction['suggested_title'],
        'reason': prediction['reason'],
        'model_version': prediction['model_version'],
    }


def safe_compute_dhash(image_file):
    try:
        return compute_dhash(image_file)
    except Exception:
        return ''


def log_complaint_ai_prediction(complaint, first_image=None):
    """Store non-blocking advisory AI prediction for staff/admin review."""
    text = f'{complaint.title} {complaint.description}'.strip()
    rec = get_ai_recommendation(text=text, image_file=first_image)
    cat_obj = None
    if rec['recommended_category']:
        cat_obj = Category.objects.filter(pk=rec['recommended_category']).first()

    return AIPredictionLog.objects.create(
        complaint=complaint,
        model_version=rec['model_version'],
        predicted_category=cat_obj,
        predicted_priority=rec['recommended_priority'],
        confidence=rec['confidence'],
        reason=rec['reason'][:255],
    )


@transaction.atomic
def review_ai_prediction(*, prediction, actor, decision, priority=None, category=None):
    """Record human staff/admin decision on an AI advisory prediction."""
    if decision not in {AIPredictionLog.Decision.ACCEPTED, AIPredictionLog.Decision.OVERRIDDEN}:
        raise ValidationError('Decision must be ACCEPTED or OVERRIDDEN.')

    complaint = prediction.complaint
    changes = []

    if decision == AIPredictionLog.Decision.ACCEPTED:
        if prediction.predicted_priority and complaint.priority != prediction.predicted_priority:
            complaint.priority = prediction.predicted_priority
            changes.append(f'priority -> {prediction.predicted_priority}')
        if prediction.predicted_category and complaint.category_id != prediction.predicted_category_id:
            complaint.category = prediction.predicted_category
            complaint.department = prediction.predicted_category.default_department
            changes.append(f'category -> {prediction.predicted_category.name}')
    else:
        if priority and complaint.priority != priority:
            complaint.priority = priority
            changes.append(f'priority -> {priority}')
        if category and complaint.category_id != category.id:
            complaint.category = category
            complaint.department = category.default_department
            changes.append(f'category -> {category.name}')

    if changes:
        complaint.save()

    prediction.staff_decision = decision
    prediction.reviewed_by = actor
    prediction.reviewed_at = timezone.now()
    prediction.save()

    StatusHistory.objects.create(
        complaint=complaint,
        changed_by=actor,
        from_status=complaint.status,
        to_status=complaint.status,
        is_ai_assisted=True,
        note=(
            f'AI suggestion {decision.lower()}'
            + (f' ({", ".join(changes)})' if changes else '')
            + '.'
        ),
    )
    return prediction
