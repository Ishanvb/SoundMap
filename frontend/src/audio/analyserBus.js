// Shared handle on the live AnalyserNode.
// NowPlaying owns the audio element and publishes its analyser here; visualizers
// read it inside their own rAF loop so per-frame spectrum data never touches
// React state (which would re-render the whole tree 60x a second).

let analyser = null

export function setAnalyser(node) {
	analyser = node
}

export function getAnalyser() {
	return analyser
}
