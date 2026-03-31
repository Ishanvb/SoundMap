import useMapStore from "./store/mapStore"
import SearchBar from "./components/SearchBar"
import MindMap from "./components/MindMap"

export default function App() {
  const seedSong = useMapStore(s => s.seedSong)
  const reset = useMapStore(s => s.reset)

  return (
    <div style={{ width: "100vw", height: "100vh", background: "#0a0a0a" }}>
      {!seedSong ? (
        <SearchBar />
      ) : (
        <MindMap onReset={reset} />
      )}
    </div>
  )
}
