import faiss
import numpy as np
import json
from pathlib import Path
from db import get_all_songs

INDEX_PATH = Path(__file__).parent / "data" / "songs.index"
IDS_PATH = Path(__file__).parent / "data" / "songs_ids.json"

DIMENSION = 17


class SongIndex:
    def __init__(self):
        self.index = faiss.IndexFlatIP(DIMENSION)
        self.id_list: list[str] = []
        self.id_to_pos: dict[str, int] = {}

    def build_from_db(self) -> None:
        songs = get_all_songs()
        if not songs:
            return
        self.index = faiss.IndexFlatIP(DIMENSION)
        self.id_list = []
        self.id_to_pos = {}
        for song in songs:
            self._add(song["song_id"], song["vector"])
        self.save()

    def load(self) -> bool:
        if not INDEX_PATH.exists() or not IDS_PATH.exists():
            return False
        self.index = faiss.read_index(str(INDEX_PATH))
        with open(IDS_PATH) as f:
            self.id_list = json.load(f)
        self.id_to_pos = {sid: i for i, sid in enumerate(self.id_list)}
        return True

    def save(self) -> None:
        INDEX_PATH.parent.mkdir(parents=True, exist_ok=True)
        faiss.write_index(self.index, str(INDEX_PATH))
        with open(IDS_PATH, "w") as f:
            json.dump(self.id_list, f)

    def _add(self, song_id: str, vector: np.ndarray) -> None:
        vec = vector.astype(np.float32).reshape(1, -1).copy()
        faiss.normalize_L2(vec)
        self.index.add(vec)
        self.id_to_pos[song_id] = len(self.id_list)
        self.id_list.append(song_id)

    def add_song(self, song_id: str, vector: np.ndarray) -> None:
        if song_id in self.id_to_pos:
            return
        self._add(song_id, vector)

    def query(self, vector: np.ndarray, k: int = 20, exclude_ids: set[str] = None) -> list[tuple[str, float]]:
        if self.index.ntotal == 0:
            return []
        if exclude_ids is None:
            exclude_ids = set()

        vec = vector.astype(np.float32).reshape(1, -1).copy()
        faiss.normalize_L2(vec)

        # Over-fetch to compensate for exclusions
        fetch_k = min(k * 3, self.index.ntotal)
        scores, indices = self.index.search(vec, fetch_k)

        results = []
        for score, idx in zip(scores[0], indices[0]):
            if idx < 0 or idx >= len(self.id_list):
                continue
            sid = self.id_list[idx]
            if sid in exclude_ids:
                continue
            results.append((sid, float(score)))
            if len(results) >= k:
                break

        return results

    def __len__(self) -> int:
        return len(self.id_list)
