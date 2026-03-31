import numpy as np
from sklearn.preprocessing import normalize


def cosine_similarity(vec1: np.ndarray, vec2: np.ndarray) -> float:
    """
    Returns a score from 0 to 1.
    1.0 = identical, 0.0 = completely different.
    """
    vec1 = vec1.reshape(1, -1)
    vec2 = vec2.reshape(1, -1)
    norm1 = normalize(vec1)
    norm2 = normalize(vec2)
    return float(np.dot(norm1, norm2.T).item())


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
