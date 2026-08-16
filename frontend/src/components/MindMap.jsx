import { useState } from "react"
import CloseIcon from "@mui/icons-material/Close"
import useMapStore from "../store/mapStore"
import SongNode from "./SongNode"
import WebGraph from "./WebGraph"

const WEB_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315]

function SpiderWebIcon({ color }) {
	return (
		<svg width="15" height="15" viewBox="0 0 24 24" fill="none">
			{WEB_ANGLES.map((a) => {
				const rad = (a * Math.PI) / 180
				return (
					<line
						key={a}
						x1="12"
						y1="12"
						x2={12 + Math.cos(rad) * 10}
						y2={12 - Math.sin(rad) * 10}
						stroke={color}
						strokeWidth="1"
					/>
				)
			})}
			{/* Only a few central web rings — they don't reach the spoke ends */}
			{[3, 5].map((r) => {
				const pts = WEB_ANGLES.map((a) => {
					const rad = (a * Math.PI) / 180
					return `${12 + Math.cos(rad) * r},${12 - Math.sin(rad) * r}`
				}).join(" ")
				return (
					<polygon
						key={r}
						points={pts}
						fill="none"
						stroke={color}
						strokeWidth="1"
					/>
				)
			})}
		</svg>
	)
}

export default function MindMap() {
	const currentSong = useMapStore((s) => s.currentSong)
	const nodes = useMapStore((s) => s.nodes)
	const navigateToSong = useMapStore((s) => s.navigateToSong)
	const setHoveredSong = useMapStore((s) => s.setHoveredSong)
	const clearHoveredSong = useMapStore((s) => s.clearHoveredSong)
	const audioLevel = useMapStore((s) => s.audioLevel)
	const history = useMapStore((s) => s.history)

	const [webView, setWebView] = useState(false)

	const surroundingNodes = nodes.filter(
		(n) => n.data.song_id !== currentSong.song_id,
	)

	const radius = 260

	// Audio-reactive glow sizes
	const level = audioLevel * audioLevel
	const centerGlow = 80 + level * 400
	const smallGlow = 40 + level * 200
	const stemOpacity = 0.1 + level * 0.5

	// Compute positions for stems
	const positions = surroundingNodes.slice(0, 8).map((_, i) => {
		const angle =
			(i * 360) / Math.min(surroundingNodes.length, 8) + 90
		const rad = (angle * Math.PI) / 180
		return {
			x: Math.cos(rad) * radius,
			y: -Math.sin(rad) * radius,
		}
	})

	return (
		<div
			style={{
				position: "absolute",
				top: 0,
				left: 0,
				width: "100%",
				height: "100%",
				pointerEvents: "none",
			}}
		>
			{/* View toggle — aligned horizontally with the search bar */}
			<div
				onClick={() => setWebView((v) => !v)}
				style={{
					position: "absolute",
					top: 36,
					left: "50%",
					transform: "translateX(-50%)",
					display: "inline-flex",
					alignItems: "center",
					gap: 8,
					height: 32,
					padding: webView ? "0 8px 0 16px" : "0 16px",
					borderRadius: 16,
					background: "#1b1b1b",
					color: "#FFFAE1",
					fontFamily: "'Satoshi', sans-serif",
					fontSize: 13,
					letterSpacing: 0.5,
					cursor: "pointer",
					userSelect: "none",
					pointerEvents: "auto",
					zIndex: 5,
					transition: "padding 0.2s ease",
				}}
			>
				<span>web</span>
				<SpiderWebIcon color="#FFFAE1" />
				<span>view</span>
				{webView && (
					<>
						<div
							style={{
								width: 1,
								height: 16,
								background: "rgba(255, 250, 225, 0.3)",
								marginLeft: 2,
							}}
						/>
						<div
							onClick={(e) => {
								e.stopPropagation()
								setWebView(false)
							}}
							style={{
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
							}}
						>
							<CloseIcon style={{ fontSize: 16, color: "#FFFAE1" }} />
						</div>
					</>
				)}
			</div>

			{webView && (
				<WebGraph
					history={history}
					currentSong={currentSong}
					navigateToSong={navigateToSong}
					onHoverPlay={setHoveredSong}
					onHoverStop={clearHoveredSong}
				/>
			)}

			{!webView && (
				<>
			{/* Stems connecting center to surrounding nodes */}
			{positions.map((pos, i) => {
				const len = Math.sqrt(pos.x * pos.x + pos.y * pos.y)
				const angle = Math.atan2(pos.y, pos.x) * (180 / Math.PI)

				return (
					<div
						key={`stem-${i}`}
						style={{
							position: "absolute",
							top: "50%",
							left: "50%",
							width: len,
							height: 2 + audioLevel * 2,
							transformOrigin: "0 50%",
							transform: `rotate(${angle}deg)`,
							background: `linear-gradient(to right, rgba(255,255,255,${stemOpacity * 1.5}), rgba(255,255,255,${stemOpacity}))`,
							pointerEvents: "none",
							zIndex: 0,
						}}
					/>
				)
			})}

			{/* Center glow */}
			<div
				style={{
					position: "absolute",
					top: "50%",
					left: "50%",
					transform: "translate(-50%, -50%)",
					width: 500 + centerGlow * 5,
					height: 500 + centerGlow * 5,
					borderRadius: "50%",
					background: `radial-gradient(circle, rgba(255,255,255,${0.5 + level * 0.5}) 0%, rgba(255,255,255,${0.15 + level * 0.3}) 40%, transparent 70%)`,
					filter: `blur(${12 + level * 20}px)`,
					pointerEvents: "none",
					zIndex: 0,
				}}
			/>

			{/* Center node */}
			<div
				style={{
					position: "absolute",
					top: "50%",
					left: "50%",
					transform: "translate(-50%, -50%)",
					zIndex: 2,
					pointerEvents: "auto",
				}}
			>
				<SongNode song={currentSong} isCenter />
			</div>

			{/* Surrounding nodes with glows */}
			{surroundingNodes.slice(0, 8).map((node, i) => {
				const pos = positions[i]

				return (
					<div key={node.id}>
						{/* Small glow behind node */}
						<div
							style={{
								position: "absolute",
								top: "50%",
								left: "50%",
								transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`,
								width: 200 + smallGlow * 4,
								height: 200 + smallGlow * 4,
								borderRadius: "50%",
								background: `radial-gradient(circle, rgba(255,255,255,${0.4 + level * 0.4}) 0%, rgba(255,255,255,${0.1 + level * 0.2}) 40%, transparent 70%)`,
								filter: `blur(${8 + level * 16}px)`,
								pointerEvents: "none",
								zIndex: 0,
							}}
						/>
						{/* Node */}
						<div
							onClick={() => navigateToSong(node.data)}
							style={{
								position: "absolute",
								top: "50%",
								left: "50%",
								transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))`,
								zIndex: 1,
								cursor: "pointer",
								pointerEvents: "auto",
							}}
						>
							<SongNode
								song={node.data}
								onHoverPlay={setHoveredSong}
								onHoverStop={clearHoveredSong}
							/>
						</div>
					</div>
				)
			})}
				</>
			)}
		</div>
	)
}
