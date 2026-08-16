from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import numpy as np
import requests as http_requests
from audio import extract_features, features_to_vector
from similarity import cosine_similarity, get_fork, get_axis_similarities, compute_angle, get_raw_axis_values, get_std_features
from spotify import search_songs, get_candidate_pool
from db import upsert_song, get_song, get_vector, song_count
from index import SongIndex
import traceback

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- FAISS index ---
song_index = SongIndex()


@app.on_event("startup")
def startup():
    if not song_index.load():
        song_index.build_from_db()
        if len(song_index) > 0:
            song_index.save()
    print(f"SoundMap started. {song_count()} songs in DB, {len(song_index)} in index.")


@app.on_event("shutdown")
def shutdown():
    song_index.save()


# --- Request Models ---

class SongRequest(BaseModel):
    preview_url: str
    song_id: str
    title: str


class ForkRequest(BaseModel):
    songs: list[SongRequest]


class WebRequest(BaseModel):
    exclude_ids: list[str] = []
    seed_id: str | None = None


# --- In-memory cache (hot L1, DB is persistent L2) ---
feature_cache: dict = {}


# --- Helpers ---

def ensure_song_indexed(song_id: str, preview_url: str = None,
                        title: str = "", artist: str = "",
                        album_art: str = "", full_duration: int = 0) -> np.ndarray:
    """
    Ensure a song is in the DB and FAISS index. Returns its vector.
    Checks DB first, then extracts features if needed.
    """
    # Check DB
    vec = get_vector(song_id)
    if vec is not None:
        song_index.add_song(song_id, vec)
        return vec

    # Need to extract — get fresh preview URL if not provided
    if not preview_url:
        track = http_requests.get(f"https://api.deezer.com/track/{song_id}").json()
        preview_url = track.get("preview")
        title = title or track.get("title", "")
        artist = artist or track.get("artist", {}).get("name", "")
        album_art = album_art or track.get("album", {}).get("cover_medium", "")
        full_duration = full_duration or track.get("duration", 0)

    if not preview_url:
        raise ValueError(f"No preview URL for song {song_id}")

    features = extract_features(preview_url)
    vector = features_to_vector(features)

    # Persist to DB + FAISS
    upsert_song(song_id, title, artist, album_art, full_duration, vector)
    song_index.add_song(song_id, vector)

    # Also keep in memory cache for /features, /fork, /similarity compat
    feature_cache[song_id] = {"raw": features, "vector": vector.tolist()}

    return vector


def _background_index(song_id, preview_url, title, artist, album_art, duration):
    """Background task to extract features and persist a song."""
    try:
        # Fetch fresh URL since the one from search may expire
        track = http_requests.get(f"https://api.deezer.com/track/{song_id}").json()
        fresh_url = track.get("preview")
        if fresh_url:
            ensure_song_indexed(song_id, fresh_url, title, artist, album_art, duration)
    except Exception as e:
        print(f"Background index failed for {song_id}: {e}")


# --- Routes ---

@app.get("/")
def root():
    return {"status": "SoundMap backend running", "songs_indexed": song_count()}


@app.post("/features")
def get_features(song: SongRequest):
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
    if len(request.songs) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 songs to fork")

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
def search(q: str, background_tasks: BackgroundTasks):
    """Search for songs. Auto-indexes results in background."""
    try:
        results = search_songs(q)
        # Queue background feature extraction for search results
        for song in results:
            if not get_vector(song["song_id"]):
                background_tasks.add_task(
                    _background_index,
                    song["song_id"], song["preview_url"],
                    song["title"], song["artist"],
                    song["album_art"], song.get("full_duration", 0),
                )
        return {"results": results}
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/web/{song_id}")
def get_web(song_id: str, request: WebRequest = None):
    """
    Main endpoint. Returns 8 similar songs using FAISS if the DB has
    enough songs, otherwise falls back to live analysis from Deezer pool.
    """
    if request is None:
        request = WebRequest()

    try:
        # Ensure seed song is indexed
        seed_vec = ensure_song_indexed(song_id)

        exclude = set(request.exclude_ids)
        exclude.add(song_id)

        seed_raw_axes = get_raw_axis_values(seed_vec)
        seed_std_features = get_std_features(seed_vec)

        # If a seed_id is provided (multi-hop), get the original seed vector
        original_seed_vec = None
        if request.seed_id and request.seed_id != song_id:
            original_seed_vec = get_vector(request.seed_id)
            if original_seed_vec is None:
                try:
                    original_seed_vec = ensure_song_indexed(request.seed_id)
                except Exception:
                    pass

        # Try FAISS first if we have enough songs
        if len(song_index) >= 20:
            neighbors = song_index.query(seed_vec, k=8, exclude_ids=exclude)

            scored = []
            for neighbor_id, _ in neighbors:
                song_data = get_song(neighbor_id)
                if not song_data:
                    continue

                cand_vec = song_data["vector"]
                overall = cosine_similarity(seed_vec, cand_vec)
                axis_scores = get_axis_similarities(seed_vec, cand_vec)
                angle = compute_angle(axis_scores)
                dominant = max(axis_scores, key=axis_scores.get)

                raw_axes = get_raw_axis_values(cand_vec)
                seed_sim = round(cosine_similarity(original_seed_vec, cand_vec), 4) if original_seed_vec is not None else round(overall, 4)
                scored.append({
                    "song_id": neighbor_id,
                    "title": song_data["title"],
                    "artist": song_data["artist"],
                    "album_art": song_data["album_art"],
                    "full_duration": song_data["full_duration"],
                    "axis_scores": axis_scores,
                    "raw_axes": raw_axes,
                    "std_features": get_std_features(cand_vec),
                    "overall_similarity": round(overall, 4),
                    "seed_similarity": seed_sim,
                    "dominant_axis": dominant,
                    "angle": round(angle, 1),
                })

            scored.sort(key=lambda s: s["overall_similarity"], reverse=True)
            if len(scored) >= 8:
                return {"web": scored[:8], "seed_raw_axes": seed_raw_axes, "seed_std_features": seed_std_features}
            # If FAISS didn't return enough, fall through to live method

        # Fallback: live analysis from Deezer candidate pool
        return _get_web_live(song_id, seed_vec, request, exclude)

    except HTTPException:
        raise
    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


def _get_web_live(song_id: str, seed_vec: np.ndarray, request: WebRequest, exclude: set):
    """Fallback: fetch candidates from Deezer and analyze live."""
    pool = get_candidate_pool(song_id, limit=30, exclude_ids=list(exclude))

    scored = []
    for song in pool:
        try:
            sid = song["song_id"]
            # Use ensure_song_indexed to persist to DB + FAISS
            cand_vec = ensure_song_indexed(
                sid, None,
                song["title"], song["artist"],
                song["album_art"], song.get("full_duration", 0),
            )

            overall = cosine_similarity(seed_vec, cand_vec)
            axis_scores = get_axis_similarities(seed_vec, cand_vec)
            angle = compute_angle(axis_scores)
            dominant = max(axis_scores, key=axis_scores.get)

            raw_axes = get_raw_axis_values(cand_vec)
            # Compute seed similarity if we have the original seed
            original_seed_vec = None
            if request.seed_id and request.seed_id != song_id:
                original_seed_vec = get_vector(request.seed_id)
            seed_sim = round(cosine_similarity(original_seed_vec, cand_vec), 4) if original_seed_vec is not None else round(overall, 4)
            scored.append({
                **song,
                "axis_scores": axis_scores,
                "raw_axes": raw_axes,
                "std_features": get_std_features(cand_vec),
                "overall_similarity": round(overall, 4),
                "seed_similarity": seed_sim,
                "dominant_axis": dominant,
                "angle": round(angle, 1),
            })
        except Exception as e:
            print(f"Skipping {song.get('title', '?')}: {e}")
            continue

        if len(scored) >= 8:
            break

    # Save index after adding new songs
    song_index.save()

    seed_raw_axes = get_raw_axis_values(seed_vec)
    seed_std_features = get_std_features(seed_vec)
    scored.sort(key=lambda s: s["overall_similarity"], reverse=True)
    return {"web": scored[:8], "seed_raw_axes": seed_raw_axes, "seed_std_features": seed_std_features}


@app.get("/preview/{song_id}")
def preview_audio(song_id: str):
    """Fetch a fresh Deezer preview URL and stream the audio."""
    import time
    try:
        # Retry up to 3 times in case of rate limiting
        preview_url = None
        for attempt in range(3):
            resp = http_requests.get(
                f"https://api.deezer.com/track/{song_id}",
                headers={"User-Agent": "Mozilla/5.0"},
            )
            if resp.headers.get("content-type", "").startswith("application/json"):
                track = resp.json()
                preview_url = track.get("preview")
                if preview_url:
                    break
            # Rate limited — wait and retry
            time.sleep(1 + attempt)

        if not preview_url:
            raise HTTPException(status_code=404, detail="No preview available")

        r = http_requests.get(preview_url, stream=True, headers={
            "User-Agent": "Mozilla/5.0",
        })
        if r.status_code != 200:
            raise HTTPException(status_code=r.status_code, detail="Preview fetch failed")
        return StreamingResponse(
            r.iter_content(chunk_size=8192),
            media_type="audio/mpeg",
            headers={"Accept-Ranges": "bytes"},
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
