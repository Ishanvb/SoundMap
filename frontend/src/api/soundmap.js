import axios from "axios"

const API = "http://localhost:8000"

export async function searchSongs(query) {
  const res = await axios.get(`${API}/search?q=${encodeURIComponent(query)}`)
  return res.data.results
}

export async function getCandidates(songId) {
  const res = await axios.get(`${API}/candidates/${songId}`)
  return res.data.candidates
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
