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
                }
            )

    return results


def get_candidate_songs(seed_song_id: str, limit: int = 5) -> list[dict]:
    """
    Given a seed song id, fetch the artist's other tracks
    as candidates for the fork.
    """
    # First get the seed track to find the artist
    track = requests.get(f"https://api.deezer.com/track/{seed_song_id}").json()

    artist_id = track["artist"]["id"]

    # Get that artist's top tracks
    response = requests.get(
        f"https://api.deezer.com/artist/{artist_id}/top", params={"limit": limit * 3}
    ).json()

    tracks = response.get("data", [])

    results = []
    for t in tracks:
        if t.get("preview") and str(t["id"]) != seed_song_id:
            results.append(
                {
                    "song_id": str(t["id"]),
                    "title": t["title"],
                    "artist": t["artist"]["name"],
                    "preview_url": t["preview"],
                    "album_art": t["album"]["cover_medium"],
                }
            )
        if len(results) >= limit:
            break

    return results
