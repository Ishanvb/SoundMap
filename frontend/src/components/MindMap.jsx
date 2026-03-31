import useMapStore from "../store/mapStore"

export default function MindMap({ onReset }) {
  const seedSong = useMapStore(s => s.seedSong)
  const nodes = useMapStore(s => s.nodes)
  const edges = useMapStore(s => s.edges)
  const forkLoading = useMapStore(s => s.forkLoading)

  return (
    <div style={{ color: "white", padding: "40px" }}>
      <button onClick={onReset}>← Back</button>
      <h2>Map for: {seedSong.title}</h2>
    </div>
  )
}
