from functools import lru_cache
import numpy as np
from PIL import Image
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline

# Curated civic training corpus for baseline TF-IDF classification.
TRAINING_SAMPLES = [
    # Roads & Potholes
    ('deep pothole on main road breaking bikes and cars', 'roads'),
    ('cracked asphalt road damage near school gate', 'roads'),
    ('broken footpath pavement tiles unsafe for walking', 'roads'),
    ('huge crater in middle of street intersection', 'roads'),
    ('road cave in and gravel loose after rain', 'roads'),
    ('speed breaker damaged and uneven tarmac surface', 'roads'),
    ('sidewalk curb broken near bus stop', 'roads'),
    # Sanitation & Waste
    ('overflowing garbage bin smelling bad on street corner', 'sanitation'),
    ('pile of uncollected trash and plastic waste dumped', 'sanitation'),
    ('dead animal and rotting waste near market', 'sanitation'),
    ('illegal dumping of construction debris and rubbish', 'sanitation'),
    ('dustbin full no garbage truck pickup for days', 'sanitation'),
    ('dirty alley with littered food waste and flies', 'sanitation'),
    ('overflowing municipal waste container outside apartments', 'sanitation'),
    # Street Lighting
    ('streetlight not working dark road at night', 'lighting'),
    ('three consecutive street lamps out near park', 'lighting'),
    ('broken lamp post leaning with exposed wire', 'lighting'),
    ('flickering LED streetlight pole on avenue', 'lighting'),
    ('completely dark pedestrian crossing electric pole off', 'lighting'),
    ('sparking streetlight junction box danger', 'lighting'),
    ('street light bulb fused in residential lane', 'lighting'),
    # Water & Drainage
    ('water pipe burst leaking clean water on road', 'drainage'),
    ('clogged storm drain causing street flooding', 'drainage'),
    ('open manhole cover and sewage overflow smell', 'drainage'),
    ('waterlogging blocking traffic after heavy rain', 'drainage'),
    ('broken water supply valve flooding sidewalk', 'drainage'),
    ('blocked gutter and stagnant dirty water breeding mosquitoes', 'drainage'),
    ('sewer line leaking onto residential street', 'drainage'),
]

CATEGORY_METADATA = {
    'roads': {
        'match_terms': ['pothole', 'road', 'street', 'pavement', 'highway'],
        'default_title': 'Road Surface / Pothole Damage',
        'default_priority': 'HIGH',
    },
    'sanitation': {
        'match_terms': ['garbage', 'waste', 'sanitation', 'trash', 'dump'],
        'default_title': 'Garbage & Waste Overflow',
        'default_priority': 'MEDIUM',
    },
    'lighting': {
        'match_terms': ['streetlight', 'light', 'lighting', 'lamp'],
        'default_title': 'Streetlight Outage / Pole Issue',
        'default_priority': 'HIGH',
    },
    'drainage': {
        'match_terms': ['water', 'drain', 'drainage', 'flood', 'leak', 'sewer'],
        'default_title': 'Water Leak / Drain Blockage',
        'default_priority': 'HIGH',
    },
}

CRITICAL_TERMS = {
    'sparking', 'live wire', 'electrocution', 'flooding', 'burst', 'collapsed',
    'open manhole', 'sinkhole', 'accident', 'hospital', 'school', 'fire', 'emergency',
}
HIGH_TERMS = {
    'deep', 'urgent', 'blocked', 'overflowing', 'dark', 'broken', 'unsafe',
    'sewage', 'crater', 'major', 'traffic',
}
LOW_TERMS = {'minor', 'small', 'faded', 'cosmetic', 'paint'}


@lru_cache(maxsize=1)
def _get_text_model() -> Pipeline:
    texts = [t for t, _ in TRAINING_SAMPLES]
    labels = [lbl for _, lbl in TRAINING_SAMPLES]
    pipeline = Pipeline([
        ('tfidf', TfidfVectorizer(ngram_range=(1, 2), lowercase=True)),
        ('clf', MultinomialNB(alpha=0.35)),
    ])
    pipeline.fit(texts, labels)
    return pipeline


def _analyze_image_cues(image_file) -> dict:
    """Extract lightweight brightness/color/texture cues to assist image-first mobile reports."""
    pos = image_file.tell()
    try:
        img = Image.open(image_file).convert('RGB').resize((64, 64))
        arr = np.asarray(img, dtype=np.float32) / 255.0
        brightness = float(arr.mean())
        r_mean, g_mean, b_mean = arr[:, :, 0].mean(), arr[:, :, 1].mean(), arr[:, :, 2].mean()
        # High gradient variance often corresponds to cluttered waste/debris or rough craters
        gx = np.abs(np.diff(arr, axis=1)).mean()
        gy = np.abs(np.diff(arr, axis=0)).mean()
        texture = float(gx + gy)

        scores = {'roads': 0.25, 'sanitation': 0.25, 'lighting': 0.25, 'drainage': 0.25}
        if brightness < 0.26:
            scores = {'lighting': 0.58, 'roads': 0.18, 'drainage': 0.14, 'sanitation': 0.10}
            cue_reason = 'Low-light image suggests streetlight or night visibility issue'
        elif b_mean > r_mean + 0.04 and b_mean > g_mean + 0.02:
            scores = {'drainage': 0.52, 'roads': 0.22, 'sanitation': 0.16, 'lighting': 0.10}
            cue_reason = 'Surface water/reflection cues suggest drainage or leak'
        elif texture > 0.18:
            scores = {'sanitation': 0.46, 'roads': 0.34, 'drainage': 0.12, 'lighting': 0.08}
            cue_reason = 'High visual clutter cues suggest waste accumulation or road debris'
        else:
            scores = {'roads': 0.48, 'drainage': 0.22, 'sanitation': 0.18, 'lighting': 0.12}
            cue_reason = 'Pavement/surface texture cues suggest road infrastructure'

        return {'scores': scores, 'reason': cue_reason}
    finally:
        image_file.seek(pos)


def _score_priority(text: str, default_priority: str) -> str:
    lowered = text.lower()
    if any(term in lowered for term in CRITICAL_TERMS):
        return 'CRITICAL'
    if any(term in lowered for term in HIGH_TERMS):
        return 'HIGH'
    if any(term in lowered for term in LOW_TERMS):
        return 'LOW'
    return default_priority


def recommend_issue(*, text: str = '', image_file=None) -> dict:
    """Predict category bucket, priority, confidence, and mobile quick-title from text/image."""
    cleaned_text = (text or '').strip()
    model = _get_text_model()
    classes = list(model.classes_)

    if cleaned_text:
        probs = model.predict_proba([cleaned_text])[0]
        text_scores = {cls: float(prob) for cls, prob in zip(classes, probs)}
    else:
        text_scores = {cls: 0.25 for cls in classes}

    if image_file is not None:
        img_info = _analyze_image_cues(image_file)
        img_scores = img_info['scores']
        if cleaned_text:
            combined = {
                cls: 0.75 * text_scores.get(cls, 0.25) + 0.25 * img_scores.get(cls, 0.25)
                for cls in classes
            }
            reason = f'TF-IDF text classification + {img_info["reason"].lower()}'
        else:
            combined = img_scores
            reason = img_info['reason']
    else:
        combined = text_scores
        reason = 'Matched civic issue description with TF-IDF classifier'

    best_key = max(combined, key=combined.get)
    confidence = round(float(combined[best_key]), 2)
    meta = CATEGORY_METADATA[best_key]
    priority = _score_priority(cleaned_text, meta['default_priority'])

    suggested_title = (
        cleaned_text[:80].strip().rstrip('.')
        if 4 <= len(cleaned_text) <= 60
        else meta['default_title']
    )

    return {
        'category_key': best_key,
        'match_terms': meta['match_terms'],
        'recommended_priority': priority,
        'confidence': confidence,
        'suggested_title': suggested_title,
        'reason': reason,
        'model_version': 'tfidf-nb-v1',
    }
