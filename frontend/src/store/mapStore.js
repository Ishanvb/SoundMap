import { create } from "zustand"
import { searchSongs, getWeb } from "../api/soundmap"

async function fetchSurrounding(song, seenIds, seedId = null) {
	const excludeIds = [...seenIds]
	const { web, seedRawAxes, seedStdFeatures } = await getWeb(song.song_id, excludeIds, seedId)
	const nodes = web.map((c) => ({
		id: `node-${c.song_id}`,
		data: c,
		type: "songNode",
	}))
	return { nodes, seedRawAxes, seedStdFeatures }
}

const useMapStore = create((set, get) => ({
	// Search state
	query: "",
	searchResults: [],
	searchLoading: false,

	// Map state
	seedSong: null,
	currentSong: null,
	nodes: [],
	edges: [],

	// All songs that have been shown — never repeat
	seenSongIds: new Set(),

	// Currently hovered song (for playback)
	hoveredSong: null,

	// Navigation history
	history: [],
	historyIndex: -1,

	// Recent searches (persisted across resets)
	recentSearches: JSON.parse(localStorage.getItem("recentSearches") || "[]"),

	// Playback state (shared for AxisGraph + MindMap glows)
	playbackTime: 0,
	playbackDuration: 0,
	audioLevel: 0,
	setPlaybackTime: (t) => set({ playbackTime: t }),
	setPlaybackDuration: (d) => set({ playbackDuration: d }),
	setAudioLevel: (l) => set({ audioLevel: l }),

	// Loading state
	webLoading: false,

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

	// Hover playback
	setHoveredSong: (song) => set({ hoveredSong: song }),
	clearHoveredSong: () => set({ hoveredSong: null }),

	// Seed song selection — first song, starts history
	setSeedSong: async (song) => {
		const { recentSearches } = get()
		const filtered = recentSearches.filter(
			(s) => s.song_id !== song.song_id,
		)
		const updated = [song, ...filtered].slice(0, 5)
		localStorage.setItem("recentSearches", JSON.stringify(updated))

		const seenSongIds = new Set([song.song_id])

		// Seed song is the reference point — 1.0 on all axes
		const seedWithScores = {
			...song,
			axis_scores: { tempo: 1, energy: 1, mood: 1, texture: 1 },
			overall_similarity: 1,
			dominant_axis: "tempo",
		}

		set({
			seedSong: seedWithScores,
			currentSong: seedWithScores,
			searchResults: [],
			query: "",
			nodes: [],
			edges: [],
			history: [seedWithScores],
			historyIndex: 0,
			seenSongIds,
			hoveredSong: null,
			webLoading: true,
			recentSearches: updated,
		})

		try {
			const { nodes: surroundingNodes, seedRawAxes, seedStdFeatures } = await fetchSurrounding(song, seenSongIds)
			for (const n of surroundingNodes) seenSongIds.add(n.data.song_id)
			// Update seed song with raw axis values
			const updatedSeed = { ...seedWithScores, raw_axes: seedRawAxes, std_features: seedStdFeatures }
			set({
				nodes: surroundingNodes,
				seenSongIds,
				seedSong: updatedSeed,
				currentSong: updatedSeed,
				history: [updatedSeed],
				webLoading: false,
			})
		} catch (err) {
			console.error("Failed to load candidates:", err)
			set({ webLoading: false })
		}
	},

	// Navigate to a surrounding song — becomes new center
	navigateToSong: async (song) => {
		const { history, historyIndex, seenSongIds, seedSong } = get()
		const newHistory = [...history.slice(0, historyIndex + 1), song]
		seenSongIds.add(song.song_id)

		set({
			currentSong: song,
			nodes: [],
			history: newHistory,
			historyIndex: newHistory.length - 1,
			seenSongIds,
			hoveredSong: null,
			webLoading: true,
		})

		try {
			const { nodes: surroundingNodes } = await fetchSurrounding(song, seenSongIds, seedSong?.song_id)
			for (const n of surroundingNodes) seenSongIds.add(n.data.song_id)
			set({ nodes: surroundingNodes, seenSongIds, webLoading: false })
		} catch (err) {
			console.error("Failed to load candidates:", err)
			set({ webLoading: false })
		}
	},

	// Go back in history
	goBack: async () => {
		const { history, historyIndex, seenSongIds, seedSong } = get()
		if (historyIndex <= 0) return

		const newIndex = historyIndex - 1
		const song = history[newIndex]

		set({
			currentSong: song,
			nodes: [],
			historyIndex: newIndex,
			hoveredSong: null,
			webLoading: true,
		})

		try {
			const { nodes: surroundingNodes } = await fetchSurrounding(song, seenSongIds, seedSong?.song_id)
			for (const n of surroundingNodes) seenSongIds.add(n.data.song_id)
			set({ nodes: surroundingNodes, seenSongIds, webLoading: false })
		} catch (err) {
			console.error("Failed to load candidates:", err)
			set({ webLoading: false })
		}
	},

	// Go forward in history
	goForward: async () => {
		const { history, historyIndex, seenSongIds, seedSong } = get()
		if (historyIndex >= history.length - 1) return

		const newIndex = historyIndex + 1
		const song = history[newIndex]

		set({
			currentSong: song,
			nodes: [],
			historyIndex: newIndex,
			hoveredSong: null,
			webLoading: true,
		})

		try {
			const { nodes: surroundingNodes } = await fetchSurrounding(song, seenSongIds, seedSong?.song_id)
			for (const n of surroundingNodes) seenSongIds.add(n.data.song_id)
			set({ nodes: surroundingNodes, seenSongIds, webLoading: false })
		} catch (err) {
			console.error("Failed to load candidates:", err)
			set({ webLoading: false })
		}
	},

	// Reset everything
	reset: () =>
		set({
			seedSong: null,
			currentSong: null,
			query: "",
			searchResults: [],
			searchLoading: false,
			nodes: [],
			edges: [],
			history: [],
			historyIndex: -1,
			seenSongIds: new Set(),
			hoveredSong: null,
			webLoading: false,
		}),
}))

export default useMapStore
