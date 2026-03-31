from audio import extract_features, features_to_vector
from similarity import cosine_similarity, find_fork_axis, get_fork
import numpy as np

# This is a real Spotify preview URL — 30 second MP3
test_url = "https://p.scdn.co/mp3-preview/3eb16018c2a700240e9dfb8817b6f2d041f15eb1"

features = extract_features(test_url)
print("Features:", features)

vector = features_to_vector(features)
print("Vector shape:", vector.shape)
print("Vector:", vector)

# Simulate two songs with slightly different vectors
vec1 = vector
vec2 = vector * np.array([1.2, 0.8, 1.1, 0.9, *[1.0] * 13])  # fake second song

sim = cosine_similarity(vec1, vec2)
print(f"\nSimilarity score: {sim:.4f}")

axis = find_fork_axis(vec1, vec2)
print(f"Biggest difference on: {axis['axis']}")

fork = get_fork([vec1, vec2])
print(f"Fork result: {fork}")
