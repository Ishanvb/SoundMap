import useMapStore from "../store/mapStore"

export default function SearchBar() {
  const query = useMapStore(s => s.query)
  const setQuery = useMapStore(s => s.setQuery)
  const search = useMapStore(s => s.search)
  const searchResults = useMapStore(s => s.searchResults)
  const searchLoading = useMapStore(s => s.searchLoading)
  const setSeedSong = useMapStore(s => s.setSeedSong)

  function handleSearch(e) {
    e.preventDefault()
    search(query)
  }

  return (
    <div style={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      height: "100vh",
      gap: "24px",
      fontFamily: "sans-serif",
      color: "white"
    }}>
      <h1 style={{ fontSize: "2.5rem", fontWeight: 700, letterSpacing: "-1px" }}>
        SoundMap
      </h1>
      <p style={{ color: "#888", marginTop: "-16px" }}>
        Search a song. Navigate by feel.
      </p>

      <form onSubmit={handleSearch} style={{ display: "flex", gap: "8px" }}>
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search a song..."
          style={{
            padding: "12px 16px",
            borderRadius: "8px",
            border: "1px solid #333",
            background: "#1a1a1a",
            color: "white",
            fontSize: "1rem",
            width: "300px",
            outline: "none"
          }}
        />
        <button
          type="submit"
          style={{
            padding: "12px 20px",
            borderRadius: "8px",
            border: "none",
            background: "#7c3aed",
            color: "white",
            fontSize: "1rem",
            cursor: "pointer"
          }}
        >
          {searchLoading ? "..." : "Search"}
        </button>
      </form>

      {searchResults.length > 0 && (
        <div style={{
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          width: "400px",
          maxHeight: "400px",
          overflowY: "auto"
        }}>
          {searchResults.map(song => (
            <div
              key={song.song_id}
              onClick={() => setSeedSong(song)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                padding: "10px 12px",
                borderRadius: "8px",
                background: "#1a1a1a",
                cursor: "pointer",
                border: "1px solid #222",
                transition: "border-color 0.2s"
              }}
              onMouseEnter={e => e.currentTarget.style.borderColor = "#7c3aed"}
              onMouseLeave={e => e.currentTarget.style.borderColor = "#222"}
            >
              <img
                src={song.album_art}
                alt={song.title}
                style={{ width: 40, height: 40, borderRadius: 4 }}
              />
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>{song.title}</div>
                <div style={{ color: "#888", fontSize: "0.8rem" }}>{song.artist}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
