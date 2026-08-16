"""
Seed the SoundMap database with diverse songs from Deezer.
Crawls deep into the artist graph to surface smaller artists.

Usage:
  python3 crawl.py --limit 50000 --workers 6
  python3 crawl.py --limit 1000 --workers 2   # quick test run
"""
import requests
import time
import argparse
import threading
from queue import Queue, Empty
from collections import deque
from audio import extract_features, features_to_vector
from db import upsert_song, get_song, song_count
from index import SongIndex

DEEZER = "https://api.deezer.com"

# Rate limiter — Deezer allows ~50 req/5s unauthenticated
_rate_lock = threading.Lock()
_last_request = 0.0


def deezer_get(url, params=None):
    global _last_request
    with _rate_lock:
        now = time.time()
        wait = 0.25 - (now - _last_request)
        if wait > 0:
            time.sleep(wait)
        _last_request = time.time()
    try:
        resp = requests.get(url, params=params, timeout=10, headers={"User-Agent": "Mozilla/5.0"})
        # Check for rate limiting (HTML response)
        if not resp.headers.get("content-type", "").startswith("application/json"):
            print("  Rate limited by Deezer, waiting 30s...")
            time.sleep(30)
            resp = requests.get(url, params=params, timeout=10, headers={"User-Agent": "Mozilla/5.0"})
        return resp.json()
    except Exception:
        return {}


# ─── Discovery sources ───────────────────────────────────────────

def discover_genre_artists() -> list[int]:
    """Get artist IDs from all Deezer genres."""
    data = deezer_get(f"{DEEZER}/genre")
    genres = data.get("data", [])
    artist_ids = []
    for g in genres:
        if g["id"] == 0:
            continue
        artists = deezer_get(f"{DEEZER}/genre/{g['id']}/artists", {"limit": 50})
        for a in artists.get("data", []):
            artist_ids.append(a["id"])
        print(f"  Genre '{g['name']}': {len(artists.get('data', []))} artists")
    return artist_ids


def discover_chart_artists() -> list[int]:
    """Get artist IDs from Deezer charts."""
    data = deezer_get(f"{DEEZER}/chart/0/tracks", {"limit": 100})
    seen = set()
    for t in data.get("data", []):
        seen.add(t["artist"]["id"])
    return list(seen)


def discover_editorial_playlists() -> list[dict]:
    """Get tracks directly from Deezer editorial playlists."""
    tracks = []
    # Deezer editorial playlist IDs for various moods/genres
    editorial_ids = []
    data = deezer_get(f"{DEEZER}/chart/0/playlists", {"limit": 50})
    for p in data.get("data", []):
        editorial_ids.append(p["id"])

    for pid in editorial_ids[:30]:
        pl = deezer_get(f"{DEEZER}/playlist/{pid}/tracks", {"limit": 50})
        for t in pl.get("data", []):
            if t.get("preview"):
                tracks.append(t)
    return tracks


# ─── Artist graph crawler ────────────────────────────────────────

def crawl_artist_graph(seed_artist_ids: list[int], max_artists: int = 5000) -> list[int]:
    """
    BFS through the related-artists graph starting from seed artists.
    Each hop goes deeper into less mainstream territory.
    """
    visited = set()
    queue = deque(seed_artist_ids)
    all_artists = []

    print(f"Crawling artist graph from {len(seed_artist_ids)} seeds...")

    while queue and len(all_artists) < max_artists:
        artist_id = queue.popleft()
        if artist_id in visited:
            continue
        visited.add(artist_id)
        all_artists.append(artist_id)

        if len(all_artists) % 100 == 0:
            print(f"  Artists discovered: {len(all_artists)}")

        # Get related artists — each hop = less mainstream
        related = deezer_get(f"{DEEZER}/artist/{artist_id}/related", {"limit": 25})
        for a in related.get("data", []):
            if a["id"] not in visited:
                queue.append(a["id"])

    print(f"  Total artists discovered: {len(all_artists)}")
    return all_artists


# ─── Track collector ─────────────────────────────────────────────

def collect_tracks_from_artists(artist_ids: list[int], tracks_per_artist: int = 5) -> list[dict]:
    """Fetch top tracks for each artist."""
    tracks = []
    for i, aid in enumerate(artist_ids):
        top = deezer_get(f"{DEEZER}/artist/{aid}/top", {"limit": tracks_per_artist})
        for t in top.get("data", []):
            if t.get("preview"):
                tracks.append(t)
        if (i + 1) % 100 == 0:
            print(f"  Collected tracks from {i + 1}/{len(artist_ids)} artists ({len(tracks)} tracks)")
    return tracks


# ─── Parallel feature extraction ────────────────────────────────

def extraction_worker(track_queue: Queue, idx: SongIndex, stats: dict, stats_lock: threading.Lock):
    """Worker thread that pulls tracks from queue and extracts features."""
    while True:
        try:
            track = track_queue.get(timeout=2)
        except Empty:
            return

        song_id = str(track["id"])

        try:
            if get_song(song_id):
                with stats_lock:
                    stats["skipped"] += 1
                track_queue.task_done()
                continue

            # Fetch fresh preview URL
            fresh = deezer_get(f"{DEEZER}/track/{song_id}")
            fresh_url = fresh.get("preview")
            if not fresh_url:
                track_queue.task_done()
                continue

            features = extract_features(fresh_url)
            vector = features_to_vector(features)
            upsert_song(
                song_id=song_id,
                title=track["title"],
                artist=track["artist"]["name"],
                album_art=track["album"]["cover_medium"],
                full_duration=track.get("duration", 0),
                vector=vector,
            )
            idx.add_song(song_id, vector)

            with stats_lock:
                stats["processed"] += 1
                total = stats["processed"]
                if total % 25 == 0:
                    idx.save()
                    print(f"  [{total} indexed, {stats['skipped']} skipped, {stats['failed']} failed] "
                          f"{track['artist']['name']} - {track['title']}")

        except Exception as e:
            with stats_lock:
                stats["failed"] += 1
                if stats["failed"] % 10 == 0:
                    print(f"  Failed ({stats['failed']}): {e}")

        track_queue.task_done()


def extract_parallel(tracks: list[dict], idx: SongIndex, num_workers: int = 4, limit: int = 50000):
    """Run feature extraction on multiple threads."""
    # Deduplicate tracks
    seen = set()
    unique = []
    for t in tracks:
        sid = str(t["id"])
        if sid not in seen:
            seen.add(sid)
            unique.append(t)

    current = song_count()
    remaining = limit - current
    if remaining <= 0:
        print(f"Already at {current} songs (limit {limit}). Done.")
        return

    unique = unique[:remaining + 500]  # buffer for failures
    print(f"\nExtracting features for up to {len(unique)} tracks using {num_workers} workers...")

    track_queue = Queue()
    for t in unique:
        track_queue.put(t)

    stats = {"processed": 0, "skipped": 0, "failed": 0}
    stats_lock = threading.Lock()

    workers = []
    for _ in range(num_workers):
        w = threading.Thread(target=extraction_worker, args=(track_queue, idx, stats, stats_lock))
        w.daemon = True
        w.start()
        workers.append(w)

    # Wait for completion or limit reached
    while any(w.is_alive() for w in workers):
        time.sleep(2)
        if song_count() >= limit:
            print(f"\nReached target of {limit} songs.")
            # Drain queue to stop workers
            while not track_queue.empty():
                try:
                    track_queue.get_nowait()
                    track_queue.task_done()
                except Empty:
                    break
            break

    for w in workers:
        w.join(timeout=5)

    idx.save()
    print(f"\nExtraction complete. {stats['processed']} new, {stats['skipped']} skipped, {stats['failed']} failed.")
    print(f"Total songs in database: {song_count()}")


# ─── Main ────────────────────────────────────────────────────────

def crawl(target_count: int = 50000, num_workers: int = 4):
    idx = SongIndex()
    if not idx.load():
        idx.build_from_db()

    current = song_count()
    print(f"=== SoundMap Crawler ===")
    print(f"Current: {current} songs | Target: {target_count} | Workers: {num_workers}")

    if current >= target_count:
        print("Already at target. Done.")
        return

    # Phase 1: Discover seed artists from genres + charts
    print("\n--- Phase 1: Discovering seed artists ---")
    seed_artists = discover_genre_artists()
    seed_artists += discover_chart_artists()
    seed_artists = list(set(seed_artists))
    print(f"Found {len(seed_artists)} seed artists")

    # Phase 2: Crawl the artist graph (BFS) to find smaller artists
    print("\n--- Phase 2: Crawling artist graph ---")
    max_artists = min(target_count, 15000)  # explore deep — overnight runs need a wide artist graph
    all_artists = crawl_artist_graph(seed_artists, max_artists=max_artists)

    # Phase 3: Collect tracks
    print("\n--- Phase 3: Collecting tracks ---")
    tracks = collect_tracks_from_artists(all_artists, tracks_per_artist=5)

    # Also add editorial playlist tracks
    print("  Adding editorial playlist tracks...")
    playlist_tracks = discover_editorial_playlists()
    tracks.extend(playlist_tracks)
    print(f"  Total tracks collected: {len(tracks)}")

    # Phase 4: Parallel feature extraction
    print("\n--- Phase 4: Feature extraction ---")
    extract_parallel(tracks, idx, num_workers=num_workers, limit=target_count)

    print(f"\n=== Done! {song_count()} songs indexed ===")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed SoundMap database")
    parser.add_argument("--limit", type=int, default=50000, help="Target number of songs")
    parser.add_argument("--workers", type=int, default=6, help="Parallel extraction threads")
    args = parser.parse_args()
    crawl(args.limit, args.workers)
