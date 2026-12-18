import numpy as np
from PIL import Image


def compute_dhash(image_file, hash_size: int = 8) -> str:
    """Compute a 64-bit perceptual difference hash (16 hex chars) for duplicate detection."""
    pos = image_file.tell()
    try:
        img = Image.open(image_file).convert('L').resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
        pixels = np.asarray(img, dtype=np.int16)
        diff = pixels[:, 1:] > pixels[:, :-1]
        bits = diff.flatten()
        value = 0
        for bit in bits:
            value = (value << 1) | int(bool(bit))
        return f'{value:0{hash_size * hash_size // 4}x}'
    finally:
        image_file.seek(pos)


def hash_similarity(hex_a: str, hex_b: str) -> float:
    """Return normalized similarity in [0.0, 1.0] between two 64-bit hex dHashes."""
    if not hex_a or not hex_b or len(hex_a) != len(hex_b):
        return 0.0
    xor_val = int(hex_a, 16) ^ int(hex_b, 16)
    distance = xor_val.bit_count()
    total_bits = len(hex_a) * 4
    return round(1.0 - (distance / total_bits), 2)
