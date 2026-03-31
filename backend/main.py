from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import numpy as np
from audio import extract_features, features_to_vector
from similarity import cosine_similarity, get_fork
from spotify import search_songs, get_candidate_songs
import traceback

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Request Models ---
# These define the shape of data your frontend sends to the backend


class SongRequest(BaseModel):
    preview_url: str
    song_id: str
    title: str


class ForkRequest(BaseModel):
    songs: list[SongRequest]


# --- In-memory cache ---
# Avoids re-processing the same song twice in a session
feature_cache: dict = {}

# --- Routes ---


@app.get("/")
def root():
    return {"status": "SoundMap backend running"}


@app.post("/features")
def get_features(song: SongRequest):
    """
    Given a song's preview URL, return its feature vector.
    Caches results so the same song isn't processed twice.
    """
    if song.song_id in feature_cache:
        return {"song_id": song.song_id, "features": feature_cache[song.song_id]}

    try:
        features = extract_features(song.preview_url)
        vector = features_to_vector(features).tolist()
        feature_cache[song.song_id] = {"raw": features, "vector": vector}
        return {"song_id": song.song_id, "features": feature_cache[song.song_id]}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/fork")
def get_fork_route(request: ForkRequest):
    """
    Given a list of candidate songs, return the two most
    different songs to present as fork branches, and the
    axis they differ most on.
    """
    if len(request.songs) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 songs to fork")

    try:
        # Extract or retrieve cached features for each song
        vectors = []
        for song in request.songs:
            if song.song_id not in feature_cache:
                features = extract_features(song.preview_url)
                vector = features_to_vector(features)
                feature_cache[song.song_id] = {
                    "raw": features,
                    "vector": vector.tolist(),
                }
            vectors.append(np.array(feature_cache[song.song_id]["vector"]))

        # Find the best fork pair
        fork = get_fork(vectors)

        return {
            "branch_a": {
                "song_id": request.songs[fork["song1_index"]].song_id,
                "title": request.songs[fork["song1_index"]].title,
            },
            "branch_b": {
                "song_id": request.songs[fork["song2_index"]].song_id,
                "title": request.songs[fork["song2_index"]].title,
            },
            "axis": fork["axis"],
            "difference_score": fork["difference_score"],
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/similarity")
def get_similarity(request: ForkRequest):
    """
    Given exactly 2 songs, return their similarity score.
    """
    if len(request.songs) != 2:
        raise HTTPException(status_code=400, detail="Exactly 2 songs required")

    try:
        vectors = []
        for song in request.songs:
            if song.song_id not in feature_cache:
                features = extract_features(song.preview_url)
                vector = features_to_vector(features)
                feature_cache[song.song_id] = {
                    "raw": features,
                    "vector": vector.tolist(),
                }
            vectors.append(np.array(feature_cache[song.song_id]["vector"]))

        score = cosine_similarity(vectors[0], vectors[1])
        return {"similarity": score}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/search")
def search(q: str):
    """
    Search for songs by name. Returns songs with preview URLs.
    """
    try:
        results = search_songs(q)
        return {"results": results}
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/candidates/{song_id}")
def candidates(song_id: str):
    """
    Given a seed song, return candidate songs to fork from.
    These will be analyzed and the two most different ones
    become the fork branches.
    """
    try:
        songs = get_candidate_songs(song_id)
        return {"candidates": songs}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
