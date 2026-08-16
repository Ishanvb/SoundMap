import requests


def search_songs(query: str, limit: int = 10) -> list[dict]:
    """
    Search Deezer for songs. No auth required.
    Returns songs with 30s preview URLs.
    """
    response = requests.get(
        "https://api.deezer.com/search", params={"q": query, "limit": limit}
    )

    tracks = response.json().get("data", [])

    results = []
    for track in tracks:
        if track.get("preview"):
            results.append(
                {
                    "song_id": str(track["id"]),
                    "title": track["title"],
                    "artist": track["artist"]["name"],
                    "preview_url": track["preview"],
                    "album_art": track["album"]["cover_medium"],
                    "full_duration": track.get("duration", 0),
                }
            )

    return results


def _format_track(t: dict) -> dict:
    return {
        "song_id": str(t["id"]),
        "title": t["title"],
        "artist": t["artist"]["name"],
        "preview_url": t["preview"],
        "album_art": t["album"]["cover_medium"],
        "full_duration": t.get("duration", 0),
    }


def get_candidate_pool(seed_song_id: str, limit: int = 30, exclude_ids: list[str] = None) -> list[dict]:
    """
    Build a broad pool of candidate songs from Deezer.
    Limits same-artist songs to 3, prioritizes variety across related artists.
    """
    if exclude_ids is None:
        exclude_ids = []
    seen = set(exclude_ids)
    seen.add(seed_song_id)
    artist_counts = {}
    results = []

    def add_tracks(tracks, max_per_artist=3):
        for t in tracks:
            sid = str(t["id"])
            artist_name = t["artist"]["name"]
            if t.get("preview") and sid not in seen:
                # Limit songs per artist for variety
                if artist_counts.get(artist_name, 0) >= max_per_artist:
                    continue
                seen.add(sid)
                artist_counts[artist_name] = artist_counts.get(artist_name, 0) + 1
                results.append(_format_track(t))

    try:
        track = requests.get(f"https://api.deezer.com/track/{seed_song_id}").json()
        artist_id = track["artist"]["id"]

        # A few from the same artist (max 3)
        top = requests.get(
            f"https://api.deezer.com/artist/{artist_id}/top",
            params={"limit": 20}
        ).json()
        add_tracks(top.get("data", []), max_per_artist=3)

        # Related artists — get more variety
        related = requests.get(
            f"https://api.deezer.com/artist/{artist_id}/related",
            params={"limit": 20}
        ).json()
        for rel_artist in related.get("data", []):
            if len(results) >= limit:
                break
            rel_top = requests.get(
                f"https://api.deezer.com/artist/{rel_artist['id']}/top",
                params={"limit": 5}
            ).json()
            add_tracks(rel_top.get("data", []), max_per_artist=3)
    except Exception:
        pass

    return results[:limit]
