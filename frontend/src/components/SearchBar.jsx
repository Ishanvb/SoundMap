import { useRef, useEffect, useState, useMemo } from "react"
import SearchIcon from "@mui/icons-material/Search"
import useMapStore from "../store/mapStore"

export default function SearchBar() {
	const query = useMapStore((s) => s.query)
	const setQuery = useMapStore((s) => s.setQuery)
	const search = useMapStore((s) => s.search)
	const searchResults = useMapStore((s) => s.searchResults)
	const setSeedSong = useMapStore((s) => s.setSeedSong)
	const recentSearches = useMapStore((s) => s.recentSearches)

	const inputRef = useRef(null)
	const rowRef = useRef(null)
	const debounceRef = useRef(null)
	const [focused, setFocused] = useState(false)
	const [rowWidth, setRowWidth] = useState(null)
	const [expanded, setExpanded] = useState(false)
	const [visibleResults, setVisibleResults] = useState([])

	const showResults = searchResults.length > 0 && query.trim().length > 0
	const showRecent =
		focused && !query.trim() && recentSearches.length > 0 && !showResults

	// Collapse and re-expand on every new set of results or recent searches
	useEffect(() => {
		if (showResults || showRecent) {
			const items = showResults
				? searchResults.slice(0, 5)
				: recentSearches.slice(0, 5)
			setExpanded(false)
			const timer = setTimeout(() => {
				setVisibleResults(items)
				requestAnimationFrame(() => {
					setExpanded(true)
				})
			}, 50)
			return () => clearTimeout(timer)
		} else {
			setExpanded(false)
			const timer = setTimeout(() => {
				setVisibleResults([])
			}, 500)
			return () => clearTimeout(timer)
		}
	}, [showResults, showRecent, searchResults, recentSearches])

	// Random tilt direction per song
	const tiltDirs = useMemo(
		() => visibleResults.map(() => (Math.random() < 0.5 ? -20 : 20)),
		[visibleResults],
	)

	function handleChange(e) {
		const val = e.target.value
		setQuery(val)

		clearTimeout(debounceRef.current)
		if (val.trim().length > 0) {
			debounceRef.current = setTimeout(() => {
				search(val)
			}, 300)
		}
	}

	function handleSelect(song) {
		setSeedSong(song)
	}

	function handleLabelClick() {
		inputRef.current?.focus()
	}

	useEffect(() => {
		if (rowRef.current && !rowWidth) {
			setRowWidth(rowRef.current.offsetWidth)
		}
	})

	useEffect(() => {
		return () => clearTimeout(debounceRef.current)
	}, [])

	return (
		<div
			style={{
				position: "absolute",
				top: 32,
				left: 42,
				fontFamily: "'Satoshi', sans-serif",
				fontWeight: 400,
			}}
		>
			{/* Input row */}
			<div
				ref={rowRef}
				style={{
					position: "relative",
					display: "inline-flex",
					alignItems: "flex-end",
					gap: 88,
					cursor: "text",
				}}
				onClick={handleLabelClick}
			>
				{/* Yellow underline — overlaps text baseline */}
				<div
					style={{
						position: "absolute",
						bottom: -2,
						left: 0,
						right: 0,
						height: 8,
						background: "#FFE25F",
						borderRadius: 1,
						zIndex: 0,
					}}
				/>
				<input
					ref={inputRef}
					value={query}
					onChange={handleChange}
					onFocus={() => setFocused(true)}
					onBlur={() => setFocused(false)}
					placeholder={focused ? "" : "seed your song..."}
					style={{
						fontFamily: "'Satoshi', sans-serif",
						fontWeight: 400,
						fontSize: 24,
						color: "#1b1b1b",
						background: "transparent",
						border: "none",
						outline: "none",
						padding: 0,
						margin: 0,
						lineHeight: 1,
						width: 220,
						position: "relative",
						zIndex: 1,
					}}
				/>
				<SearchIcon
					style={{
						fontSize: 28,
						color: "#1b1b1b",
						marginBottom: -3,
						position: "relative",
						zIndex: 1,
					}}
				/>
			</div>

			{/* Animated results container — search results or recent searches */}
			{visibleResults.length > 0 && (
				<div
					className={`results-wrapper${expanded ? " expanded" : ""}`}
					style={{ width: rowWidth || "auto" }}
				>
					<div style={{ padding: "8px 0 4px" }}>
						{visibleResults.map((song, i) => (
							<div key={song.song_id}>
								{i > 0 && (
									<div
										style={{
											height: 1,
											background: "rgba(27, 27, 27, 0.15)",
											margin: "0 16px",
										}}
									/>
								)}
								<div
									onClick={() => handleSelect(song)}
									style={{
										display: "flex",
										alignItems: "center",
										justifyContent: "space-between",
										padding: "10px 16px",
										cursor: "pointer",
										transition: "background 0.15s",
									}}
									onMouseEnter={(e) => {
										e.currentTarget.style.background =
											"rgba(27, 27, 27, 0.06)"
										const img = e.currentTarget.querySelector("img")
										if (img)
											img.style.transform = `rotate(${tiltDirs[i]}deg)`
									}}
									onMouseLeave={(e) => {
										e.currentTarget.style.background = "transparent"
										const img = e.currentTarget.querySelector("img")
										if (img) img.style.transform = "rotate(0deg)"
									}}
								>
									<div
										style={{
											overflow: "hidden",
											marginRight: 8,
											minWidth: 0,
										}}
									>
										<div
											style={{
												fontWeight: 500,
												fontSize: 14,
												color: "#1b1b1b",
												whiteSpace: "nowrap",
												overflow: "hidden",
												textOverflow: "ellipsis",
											}}
										>
											{song.title}
										</div>
										<div
											style={{
												fontSize: 13,
												color: "rgba(27, 27, 27, 0.5)",
												whiteSpace: "nowrap",
												overflow: "hidden",
												textOverflow: "ellipsis",
											}}
										>
											{song.artist}
										</div>
									</div>
									<img
										src={song.album_art}
										alt={song.title}
										style={{
											width: 40,
											height: 40,
											borderRadius: 4,
											flexShrink: 0,
											transition: "transform 0.25s ease-out",
										}}
									/>
								</div>
							</div>
						))}
					</div>
				</div>
			)}
		</div>
	)
}
