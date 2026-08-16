import useMapStore from "./store/mapStore"
import SearchBar from "./components/SearchBar"
import MindMap from "./components/MindMap"
import NowPlaying from "./components/NowPlaying"
import AxisGraph from "./components/AxisGraph"
import SoundPaper from "./components/SoundPaper"

export default function App() {
  const seedSong = useMapStore(s => s.seedSong)
  const currentSong = useMapStore(s => s.currentSong)
  const playbackTime = useMapStore(s => s.playbackTime)
  const playbackDuration = useMapStore(s => s.playbackDuration)

  return (
    <div style={{ width: "100vw", height: "100vh", background: "#FFFAE1", overflow: "hidden", position: "relative" }}>
      <SearchBar />
      {seedSong && <MindMap />}
      <SoundPaper />
      <AxisGraph currentTime={playbackTime} previewDuration={playbackDuration} />
      <NowPlaying song={currentSong} />
    </div>
  )
}
