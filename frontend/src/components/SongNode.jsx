import { useMemo } from "react"
import useMapStore from "../store/mapStore"

export default function SongNode({ song, isCenter = false, onHoverPlay, onHoverStop }) {
	const seedSong = useMapStore((s) => s.seedSong)
	const albumSize = isCenter ? 160 : 80
	const padding = isCenter ? 24 : 8
	const gap = isCenter ? 16 : 8

	const bars = useMemo(() => {
		return Array.from({ length: 20 }, () => 20 + Math.random() * 80)
	}, [])

	function handleMouseEnter() {
		if (isCenter || !onHoverPlay) return
		onHoverPlay(song)
	}

	function handleMouseLeave() {
		if (isCenter || !onHoverStop) return
		onHoverStop()
	}

	const isSeed = seedSong && song.song_id === seedSong.song_id

	// Use seed_similarity if available (multi-hop), fallback to overall_similarity
	const simValue = song.seed_similarity ?? song.overall_similarity
	const similarity = !isSeed && simValue != null
		? Math.round(simValue * 100)
		: null

	return (
		<div
			onMouseEnter={handleMouseEnter}
			onMouseLeave={handleMouseLeave}
			style={{
				background: "rgba(255, 255, 255, 0.25)",
				backdropFilter: "blur(12px)",
				WebkitBackdropFilter: "blur(12px)",
				border: "1px solid rgba(255, 255, 255, 0.3)",
				boxShadow: "0 4px 16px rgba(0, 0, 0, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.4)",
				display: "inline-flex",
				flexDirection: "column",
				alignItems: "center",
				padding: `${padding}px ${padding}px ${isCenter ? 16 : padding}px`,
				borderRadius: 4,
				fontFamily: "'Satoshi', sans-serif",
			}}
		>
			<img
				src={song.album_art}
				alt={song.title}
				style={{
					width: albumSize,
					height: albumSize,
					borderRadius: 2,
					display: "block",
				}}
			/>

			{isCenter ? (
				<div
					style={{
						marginTop: 16,
						display: "flex",
						flexDirection: "column",
						width: albumSize,
					}}
				>
					{/* Seed song row */}
					<div
						style={{
							display: "flex",
							alignItems: "baseline",
							justifyContent: "space-between",
							gap: 8,
							paddingBottom: 8,
							borderBottom: "1px solid rgba(27, 27, 27, 0.2)",
						}}
					>
						<span
							style={{
								fontSize: 13,
								color: "rgba(27, 27, 27, 0.5)",
								fontWeight: 400,
								lineHeight: 1.2,
								whiteSpace: "nowrap",
							}}
						>
							Seed:
						</span>
						<span
							style={{
								fontSize: 13,
								color: "#1b1b1b",
								fontWeight: 400,
								lineHeight: 1.2,
								textAlign: "right",
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap",
							}}
						>
							{seedSong ? seedSong.title : song.title}
						</span>
					</div>

					{/* Current song row */}
					<div
						style={{
							display: "flex",
							alignItems: "baseline",
							justifyContent: "space-between",
							gap: 8,
							paddingTop: 8,
						}}
					>
						<span
							style={{
								fontSize: 13,
								color: "#1b1b1b",
								fontWeight: 400,
								lineHeight: 1.2,
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap",
							}}
						>
							{song.title}
						</span>
						<span
							style={{
								fontSize: 13,
								color: "#1b1b1b",
								fontWeight: 400,
								lineHeight: 1.2,
								whiteSpace: "nowrap",
							}}
						>
							{similarity !== null ? `${similarity}%` : "100%"}
						</span>
					</div>
				</div>
			) : (
				<div
					style={{
						marginTop: gap,
						width: albumSize,
						height: 16,
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						gap: 1,
					}}
				>
					{bars.map((h, i) => (
						<div
							key={i}
							style={{
								width: 2,
								height: `${h}%`,
								background: "#1b1b1b",
								borderRadius: 1,
								opacity: 0.4,
							}}
						/>
					))}
				</div>
			)}
		</div>
	)
}
