import axios from "axios"

const API = import.meta.env.VITE_API_URL || "/api"

export async function searchSongs(query) {
  const res = await axios.get(`${API}/search?q=${encodeURIComponent(query)}`)
  return res.data.results
}

export async function getWeb(songId, excludeIds = [], seedId = null) {
  const res = await axios.post(`${API}/web/${songId}`, { exclude_ids: excludeIds, seed_id: seedId })
  return { web: res.data.web, seedRawAxes: res.data.seed_raw_axes, seedStdFeatures: res.data.seed_std_features }
}

export async function getFork(songs) {
  const res = await axios.post(`${API}/fork`, { songs })
  return res.data
}

export async function getSimilarity(songs) {
  const res = await axios.post(`${API}/similarity`, { songs })
  return res.data.similarity
}

export async function getFeatures(song) {
  const res = await axios.post(`${API}/features`, song)
  return res.data.features
}
