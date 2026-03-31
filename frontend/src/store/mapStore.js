import { create } from "zustand"
import { searchSongs, getCandidates, getFork } from "../api/soundmap"

const useMapStore = create((set, get) => ({
  // Search state
  query: "",
  searchResults: [],
  searchLoading: false,

  // Map state
  seedSong: null,
  nodes: [],
  edges: [],
  trail: [],

  // Loading state for fork operations
  forkLoading: false,

  // Search actions
  setQuery: (query) => set({ query }),

  search: async (query) => {
    if (!query.trim()) return
    set({ searchLoading: true })
    try {
      const results = await searchSongs(query)
      set({ searchResults: results, searchLoading: false })
    } catch (err) {
      console.error("Search failed:", err)
      set({ searchLoading: false })
    }
  },

  // Seed song selection
  setSeedSong: (song) => set({
    seedSong: song,
    searchResults: [],
    query: "",
    nodes: [],
    edges: [],
    trail: [],
  }),

  // Fork action: get candidates for a song, then fork into two branches
  forkFromSong: async (song) => {
    set({ forkLoading: true })
    try {
      const candidates = await getCandidates(song.song_id)
      if (candidates.length < 2) {
        console.error("Not enough candidates to fork")
        set({ forkLoading: false })
        return null
      }
      const fork = await getFork(candidates)
      const { nodes, edges, trail } = get()

      const parentId = `node-${song.song_id}`
      const branchAId = `node-${fork.branch_a.song_id}`
      const branchBId = `node-${fork.branch_b.song_id}`

      // Find full song data from candidates
      const branchASong = candidates.find(c => c.song_id === fork.branch_a.song_id) || fork.branch_a
      const branchBSong = candidates.find(c => c.song_id === fork.branch_b.song_id) || fork.branch_b

      const newNodes = [
        ...nodes,
        { id: branchAId, data: branchASong, type: "songNode" },
        { id: branchBId, data: branchBSong, type: "songNode" },
      ]

      const newEdges = [
        ...edges,
        { id: `edge-${parentId}-${branchAId}`, source: parentId, target: branchAId, label: fork.axis },
        { id: `edge-${parentId}-${branchBId}`, source: parentId, target: branchBId, label: fork.axis },
      ]

      set({
        nodes: newNodes,
        edges: newEdges,
        trail: [...trail, song.song_id],
        forkLoading: false,
      })

      return fork
    } catch (err) {
      console.error("Fork failed:", err)
      set({ forkLoading: false })
      return null
    }
  },

  // Add the seed song as the first node
  initSeedNode: (song) => {
    set({
      nodes: [{ id: `node-${song.song_id}`, data: song, type: "songNode" }],
      edges: [],
      trail: [song.song_id],
    })
  },

  // Reset everything
  reset: () => set({
    seedSong: null,
    query: "",
    searchResults: [],
    searchLoading: false,
    nodes: [],
    edges: [],
    trail: [],
    forkLoading: false,
  }),
}))

export default useMapStore
