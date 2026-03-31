# SoundMap — Claude Project Context

## What This Project Is
SoundMap is a music discovery tool that lets users navigate songs by feel rather than search.
The core mechanic: a user picks a seed song, a spider web renders around it with 5-8 songs
placed at angles based on which audio dimensions they match on. The user picks a node, it
becomes the new center, the web redraws. No popularity bias, no label deals — similarity is
computed purely from audio analysis of 30s previews.

**The problem it solves:** Musical taste is non-verbal. You recognize the right vibe when you
hear it, not when you describe it. This treats discovery as navigation, not search.

**What makes it different:**
- Spider web layout where song position (angle) reflects which audio dimension it matches on
- Songs between two axes means they match on both — position is meaningful, not decorative
- Drift from seed stat shows how far the user has traveled from their starting point
- No popularity bias — purely content-based audio similarity, not listening history
- Waveform UI shows full song shape but only a portion is playable (WaveSurfer.js regions)

---

## Core Product Decisions

### Navigation Model — Spider Web, Not Binary Fork
One song in the center. 5-8 songs arranged in a 360° web around it. Each song's angle
reflects which combination of the 4 axes it matches on. Songs between two axes match on both.

```
         ENERGY (90°)
              |
        •     |    •
     [A]      |       [B]
              |
TEMPO --------[Seed]-------- MOOD
(180°)        |              (0°)
        •     |      •
     [C]      |         [D]
              |
          TEXTURE (270°)
```

User clicks a node → it becomes the new center → web redraws. Old nodes stay visible
and faded showing the trail.

### The 4 Human-Readable Axes
Raw features are grouped into 4 axes users can understand:

| Axis | Raw Features Used | What It Means |
|------|------------------|---------------|
| Tempo | tempo [0] | Speed — fast vs slow |
| Energy | rms energy [1], noisiness [3] | Intensity — hard vs soft |
| Mood | mfcc 1-4 [4-7] | Feeling — dark vs bright |
| Texture | brightness [2], mfcc 5-13 [8-16] | Character — smooth vs rough |

### Audio Playback
WaveSurfer.js renders the full 30s waveform. A highlighted region (Regions plugin) shows
the playable portion — maybe 10-15s. Rest is visible but dimmed. "Open in Deezer →" link
on each node for full song. 30s is enough to judge vibe — this is a product decision, not
just a technical constraint.

### Stats Shown Per Node
On the node card (always visible):
- Overall similarity % to previous song
- Dominant axis it matched on ("Similar energy")
- Drift from seed % — how far from the starting song

On expand/click:
- Full 4-axis radar chart breakdown
- BPM comparison (e.g. 117 → 94 BPM)
- Release year
- "Why similar" — one sentence from Claude API explaining the connection

The drift from seed stat is unique to this product — no other app shows this.

---

## Project Structure

```
soundmap/
├── CLAUDE.md
├── backend/                        # Python + FastAPI
│   ├── main.py                     # All API routes
│   ├── audio.py                    # Librosa feature extraction
│   ├── similarity.py               # Cosine similarity, axis similarity, web logic
│   ├── spotify.py                  # Deezer API (named spotify.py historically)
│   ├── requirements.txt
│   └── .env
│
└── frontend/                       # React + Vite
    └── src/
        ├── api/
        │   └── soundmap.js         # ALL backend calls live here, nowhere else
        ├── components/
        │   ├── SearchBar.jsx       # Song search + result selection
        │   ├── MindMap.jsx         # React Flow canvas
        │   ├── SongNode.jsx        # Node UI, WaveSurfer waveform, audio preview
        │   └── EdgeLabel.jsx       # Axis label on edges
        ├── hooks/
        │   ├── useSearch.js        # Search logic separated from UI
        │   └── useMindMap.js       # Node/edge state, web fetching logic
        ├── store/
        │   └── mapStore.js         # Zustand global state
        ├── utils/
        │   └── axisLabels.js       # Maps "mfcc_1" → "texture" etc.
        ├── App.jsx
        └── main.jsx
```

---

## Running The Project

### Backend
```bash
cd backend
source venv/bin/activate
python3 -m uvicorn main:app --reload
# Runs on http://localhost:8000
```

### Frontend
```bash
cd frontend
npm run dev
# Runs on http://localhost:5173
```

### Mac Gotchas
- Always use `python3` not `python`
- Always use `python3 -m pip install` not `pip`
- Always use `python3 -m uvicorn` not `uvicorn`
- Always activate venv first: `source venv/bin/activate`
- venv deactivates when you open a new terminal tab — reactivate every time

---

## Backend API

### GET /search?q={query}
Search Deezer for songs. No auth required. Returns only songs with preview URLs.
```json
{
  "results": [
    {
      "song_id": "908604612",
      "title": "Blinding Lights",
      "artist": "The Weeknd",
      "preview_url": "https://...",
      "album_art": "https://..."
    }
  ]
}
```

### GET /candidates/{song_id}
Returns 5 candidate songs from the same artist area for web generation.

### POST /web/{song_id} (TO BUILD)
The main new endpoint. Returns 5-8 songs each with 4 axis similarity scores.
These scores determine each song's angle on the spider web.
```json
{
  "web": [
    {
      "song_id": "...",
      "title": "...",
      "artist": "...",
      "preview_url": "...",
      "album_art": "...",
      "axis_scores": {
        "tempo": 0.92,
        "energy": 0.45,
        "mood": 0.31,
        "texture": 0.67
      },
      "overall_similarity": 0.84,
      "dominant_axis": "tempo",
      "angle": 134.5
    }
  ]
}
```

### POST /features
Extract 17-dimension feature vector from a preview URL.
```json
{ "preview_url": "...", "song_id": "...", "title": "..." }
```

### POST /similarity
Returns 0-1 similarity score between exactly 2 songs.

### POST /fork (DEPRECATED — replaced by /web)
Old binary fork endpoint. No longer the core mechanic.

---

## How The Audio Analysis Works

Every song becomes a 17-dimension feature vector:

| Index | Feature | What It Captures |
|-------|---------|-----------------|
| 0 | tempo | BPM |
| 1 | energy | RMS amplitude — intensity |
| 2 | brightness | Spectral centroid — trebley vs bassy |
| 3 | noisiness | Zero crossing rate — percussive vs tonal |
| 4-16 | mfcc_1–13 | Timbre fingerprint — texture of the sound |

**Overall similarity** — cosine similarity across all 17 dimensions (normalized).

**Axis similarity** — cosine similarity on a subset of dimensions per axis:
```python
def get_axis_similarities(seed_vec, candidate_vec):
    return {
        "tempo":   similarity_on_dims(seed_vec, candidate_vec, [0]),
        "energy":  similarity_on_dims(seed_vec, candidate_vec, [1, 3]),
        "mood":    similarity_on_dims(seed_vec, candidate_vec, [4, 5, 6, 7]),
        "texture": similarity_on_dims(seed_vec, candidate_vec, [2, 8, 9, 10, 11, 12, 13, 14, 15, 16])
    }
```

**Angle calculation** — each song's position on the web (0-360°) is computed from its
4 axis scores. Tempo=180°, Energy=90°, Mood=0°, Texture=270°. A song scoring high on
both tempo and energy sits at ~135°.

Audio source: Deezer 30s preview MP3s via Librosa.

---

## Frontend Architecture

### Rule 1 — API calls only in api/soundmap.js
```js
const API = "http://localhost:8000"
export const searchSongs = (query) => axios.get(`${API}/search?q=${encodeURIComponent(query)}`)
export const getCandidates = (songId) => axios.get(`${API}/candidates/${songId}`)
export const getWeb = (songId) => axios.post(`${API}/web/${songId}`)
export const getSimilarity = (songs) => axios.post(`${API}/similarity`, { songs })
```

### Rule 2 — Logic in hooks, rendering in components
```
SongNode.jsx    → renders the card, waveform, stats
useMindMap.js   → fetches web data, computes positions, manages expand/collapse
MindMap.jsx     → renders React Flow canvas with whatever the hook gives it
```

### Rule 3 — Global state in Zustand
```js
{
  nodes: [],          // React Flow nodes
  edges: [],          // React Flow edges
  seedSong: null,     // The very first song selected
  currentSong: null,  // Currently centered song
  trail: [],          // Every song the user has visited in order
  seedVector: null,   // Feature vector of seed — used for drift calculation
}
```

### Data Flow
```
User searches → SearchBar → api/searchSongs
User picks song → mapStore.setSeedSong + mapStore.setSeedVector
               → api/getWeb(song_id)
               → compute angles from axis_scores
               → mapStore.setNodes + mapStore.setEdges
               → MindMap renders web

User clicks node → mapStore.setCurrentSong
                 → mapStore.addToTrail
                 → api/getWeb(node.song_id)
                 → compute angles
                 → mapStore.addNodes + mapStore.addEdges
                 → old nodes fade, new web renders
```

### Each Node Must Carry
```js
{
  song_id, title, artist, preview_url, album_art,
  axis_scores: { tempo, energy, mood, texture },
  overall_similarity,   // to previous song
  drift_from_seed,      // cosine similarity to seedVector
  dominant_axis,        // "tempo" | "energy" | "mood" | "texture"
  angle,                // position on the web in degrees
}
```

---

## Tech Stack

| Layer | Tech |
|-------|------|
| Backend framework | FastAPI |
| Audio analysis | Librosa |
| ML / math | NumPy, scikit-learn |
| Music data | Deezer API (no auth required) |
| Frontend framework | React + Vite |
| Mind map rendering | React Flow |
| Waveform UI | WaveSurfer.js + Regions plugin |
| Global state | Zustand |
| HTTP client | Axios |
| JS formatting | Biome |
| Python formatting | Ruff |
| Hosting (planned) | Vercel (frontend), Railway (backend) |

---

## Key ML Concepts In This Project

**Cosine similarity** — measures angle between vectors, not magnitude. Normalized so
scale differences (tempo=117 vs energy=0.3) don't skew results. Returns 0-1.

**Axis similarity** — cosine similarity computed on a subset of the 17 dimensions.
Lets you ask "how similar are these songs specifically in tempo?" independently.

**MFCCs** — 13 numbers capturing the timbral texture of a sound. Why piano and guitar
sound different on the same note. Most important features for music similarity.

**Popularity bias** — the rich-get-richer problem in collaborative filtering. This
project avoids it entirely — no listening history, purely acoustic content-based analysis.

**Dimensionality reduction** — the angle placement on the web is a simplified 2D
projection of the 17D feature space. Related to UMAP and t-SNE conceptually.

**Drift from seed** — cosine similarity between the current song and the original seed.
Unique stat that shows how far the user has traveled through musical space.

---

## What Is Built vs What Is Left

### Done
- [x] Audio feature extraction (audio.py)
- [x] Cosine similarity + basic fork logic (similarity.py)
- [x] Deezer search integration (spotify.py)
- [x] FastAPI routes: /search, /features, /fork, /similarity, /candidates
- [x] React app scaffolded
- [x] SearchBar component with live results

### To Build — Backend
- [ ] similarity_on_dims() in similarity.py
- [ ] get_axis_similarities() in similarity.py
- [ ] angle calculation from axis scores
- [ ] /web/{song_id} endpoint in main.py

### To Build — Frontend
- [ ] api/soundmap.js
- [ ] store/mapStore.js (Zustand)
- [ ] hooks/useMindMap.js
- [ ] utils/axisLabels.js
- [ ] SongNode.jsx with WaveSurfer waveform
- [ ] MindMap.jsx spider web layout
- [ ] EdgeLabel.jsx
- [ ] Stats panel (similarity %, drift, radar chart, BPM diff)
- [ ] "Why similar" Claude API call

### Planned / Stretch
- [ ] Deploy frontend to Vercel
- [ ] Deploy backend to Railway
- [ ] Mood/text entry point ("songs for 3am driving")
- [ ] User trail visualization as a saved map
