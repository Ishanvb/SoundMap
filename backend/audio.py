import librosa
import numpy as np
import requests
import tempfile
import os


def extract_features(audio_url: str) -> dict:
    """
    Given a URL to an audio file (e.g. Spotify 30s preview),
    download it and extract musical features using Librosa.
    """

    # Download the audio file to a temporary location
    response = requests.get(audio_url, headers={"User-Agent": "Mozilla/5.0"})
    if response.status_code != 200:
        raise Exception(f"Failed to download audio: {response.status_code}")
    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as tmp:
        tmp.write(response.content)
        tmp_path = tmp.name

    # Load audio with librosa
    y, sr = librosa.load(tmp_path, duration=30)
    os.remove(tmp_path)

    # --- Extract Features ---

    # Tempo (BPM) — how fast the song is
    tempo, _ = librosa.beat.beat_track(y=y, sr=sr)

    # Energy — how loud/intense overall
    rms = float(np.mean(librosa.feature.rms(y=y)))

    # Spectral centroid — "brightness" of the sound
    centroid = float(np.mean(librosa.feature.spectral_centroid(y=y, sr=sr)))

    # Zero crossing rate — how "noisy" vs "tonal" the sound is
    zcr = float(np.mean(librosa.feature.zero_crossing_rate(y=y)))

    # MFCCs — capture timbre (the "texture" of the sound)
    # These 13 numbers together describe what the song "sounds like"
    mfccs = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13)
    mfcc_means = [float(np.mean(m)) for m in mfccs]

    return {
        "tempo": float(np.mean(tempo)),
        "energy": rms,
        "brightness": centroid,
        "noisiness": zcr,
        "mfccs": mfcc_means,
    }


def features_to_vector(features: dict) -> np.ndarray:
    """
    Flatten the feature dict into a single numpy vector.
    This is what we'll use for similarity math.
    """
    return np.array(
        [
            features["tempo"],
            features["energy"],
            features["brightness"],
            features["noisiness"],
            *features["mfccs"],
        ]
    )
