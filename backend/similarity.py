import numpy as np
from sklearn.preprocessing import normalize

# Approximate feature ranges for standardization
# [tempo, energy, brightness, noisiness, mfcc1-13]
# These ensure each dimension contributes equally to similarity
_FEATURE_MEANS = np.array([
    120.0, 0.08, 1800.0, 0.08,
    -200.0, 80.0, -10.0, 20.0, -5.0, 5.0, -5.0, 3.0, -3.0, 2.0, -2.0, 1.0, -1.0
])
_FEATURE_STDS = np.array([
    40.0, 0.06, 1000.0, 0.05,
    80.0, 40.0, 20.0, 15.0, 12.0, 10.0, 8.0, 7.0, 6.0, 5.0, 5.0, 4.0, 4.0
])


def standardize(vec: np.ndarray) -> np.ndarray:
    """Standardize features so each dimension contributes equally."""
    return (vec - _FEATURE_MEANS) / _FEATURE_STDS


def cosine_similarity(vec1: np.ndarray, vec2: np.ndarray) -> float:
    """
    Returns a score from 0 to 1.
    1.0 = identical, 0.0 = completely different.
    Standardizes features first so no single dimension dominates.
    """
    s1 = standardize(vec1).reshape(1, -1)
    s2 = standardize(vec2).reshape(1, -1)
    norm1 = normalize(s1)
    norm2 = normalize(s2)
    # Clamp to 0-1 range
    return float(max(0.0, min(1.0, np.dot(norm1, norm2.T).item())))


def find_fork_axis(vec1: np.ndarray, vec2: np.ndarray) -> dict:
    """
    Given two song vectors, find which feature they differ
    most on. This becomes the labeled edge in your mind map.
    """
    feature_names = [
        "tempo",
        "energy",
        "brightness",
        "noisiness",
        "mfcc_1",
        "mfcc_2",
        "mfcc_3",
        "mfcc_4",
        "mfcc_5",
        "mfcc_6",
        "mfcc_7",
        "mfcc_8",
        "mfcc_9",
        "mfcc_10",
        "mfcc_11",
        "mfcc_12",
        "mfcc_13",
    ]

    # Normalize both vectors first so scale doesn't skew results
    norm1 = normalize(vec1.reshape(1, -1))[0]
    norm2 = normalize(vec2.reshape(1, -1))[0]

    # Find the dimension with the biggest difference
    differences = np.abs(norm1 - norm2)
    dominant_axis = int(np.argmax(differences))

    return {
        "axis": feature_names[dominant_axis],
        "song1_value": float(vec1[dominant_axis]),
        "song2_value": float(vec2[dominant_axis]),
        "difference": float(differences[dominant_axis]),
    }


def similarity_on_dims(vec1: np.ndarray, vec2: np.ndarray, dims: list[int]) -> float:
    """Cosine similarity on a subset of dimensions, standardized."""
    s1 = standardize(vec1)
    s2 = standardize(vec2)
    sub1 = s1[dims]
    sub2 = s2[dims]
    n1 = np.linalg.norm(sub1)
    n2 = np.linalg.norm(sub2)
    if n1 == 0 or n2 == 0:
        return 0.0
    return float(max(0.0, min(1.0, np.dot(sub1, sub2) / (n1 * n2))))


def get_axis_similarities(seed_vec: np.ndarray, candidate_vec: np.ndarray) -> dict:
    """4-axis similarity breakdown between two songs."""
    return {
        "tempo": similarity_on_dims(seed_vec, candidate_vec, [0]),
        "energy": similarity_on_dims(seed_vec, candidate_vec, [1, 3]),
        "mood": similarity_on_dims(seed_vec, candidate_vec, [4, 5, 6, 7]),
        "texture": similarity_on_dims(seed_vec, candidate_vec, [2, 8, 9, 10, 11, 12, 13, 14, 15, 16]),
    }


def get_raw_axis_values(vec: np.ndarray) -> dict:
    """Extract raw (non-normalized) axis values from a feature vector."""
    return {
        "tempo": float(np.mean(vec[[0]])),
        "energy": float(np.mean(vec[[1, 3]])),
        "mood": float(np.mean(vec[[4, 5, 6, 7]])),
        "texture": float(np.mean(vec[[2, 8, 9, 10, 11, 12, 13, 14, 15, 16]])),
    }


def get_std_features(vec: np.ndarray) -> list[float]:
    """
    Standardized 17-dim feature vector (each dimension on a comparable
    scale). Used to plot a song's position on the full-variable web.
    """
    return [float(x) for x in standardize(vec)]


def compute_angle(axis_scores: dict) -> float:
    """
    Compute angle (0-360) from 4 axis scores.
    Tempo=180°, Energy=90°, Mood=0°, Texture=270°.
    """
    import math
    axis_angles = {"mood": 0, "energy": 90, "tempo": 180, "texture": 270}
    x = 0.0
    y = 0.0
    for axis, score in axis_scores.items():
        rad = math.radians(axis_angles[axis])
        x += score * math.cos(rad)
        y += score * math.sin(rad)
    return math.degrees(math.atan2(y, x)) % 360


def get_fork(candidate_vectors: list[np.ndarray]) -> dict:
    """
    Given a list of candidate song vectors, pick the two
    that are most DIFFERENT from each other.
    These become the two branches of your fork.
    """
    best_pair = (0, 1)
    max_diff = -1

    for i in range(len(candidate_vectors)):
        for j in range(i + 1, len(candidate_vectors)):
            sim = cosine_similarity(candidate_vectors[i], candidate_vectors[j])
            diff = 1 - sim  # lower similarity = higher difference
            if diff > max_diff:
                max_diff = diff
                best_pair = (i, j)

    i, j = best_pair
    axis = find_fork_axis(candidate_vectors[i], candidate_vectors[j])

    return {
        "song1_index": i,
        "song2_index": j,
        "axis": axis["axis"],
        "difference_score": max_diff,
    }
