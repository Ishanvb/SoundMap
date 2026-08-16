import { useState } from "react"
import SkipPreviousIcon from "@mui/icons-material/SkipPrevious"
import PauseIcon from "@mui/icons-material/Pause"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import SkipNextIcon from "@mui/icons-material/SkipNext"
import MoreHorizIcon from "@mui/icons-material/MoreHoriz"

export default function SoundBar({
	playing,
	currentTime,
	previewDuration,
	onTogglePlay,
	onSeek,
	onBack,
	onForward,
}) {
	const [hoverPct, setHoverPct] = useState(null)

	const progress = previewDuration > 0 ? currentTime / previewDuration : 0
	const progressPct = progress * 100
	const timeLeft = previewDuration - currentTime

	function formatTime(s) {
		const mins = Math.floor(s / 60)
		const secs = Math.floor(s % 60)
		return `${mins}:${secs.toString().padStart(2, "0")}`
	}

	function handleBarClick(e) {
		const rect = e.currentTarget.getBoundingClientRect()
		const x = e.clientX - rect.left
		const ratio = x / rect.width
		onSeek(ratio * previewDuration)
	}

	const boxBg = "rgba(255, 250, 225, 0.1)"
	const iconColor = "#FFFAE1"

	return (
		<div
			style={{
				width: 464,
				height: 48,
				borderRadius: 6,
				background: "#1b1b1b",
				display: "flex",
				alignItems: "center",
				padding: "0 8px",
				gap: 8,
				boxSizing: "border-box",
				fontFamily: "'Satoshi', sans-serif",
			}}
		>
			{/* Transport controls box — 104x32 */}
			<div
				style={{
					width: 104,
					height: 32,
					borderRadius: 4,
					background: boxBg,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					gap: 4,
					flexShrink: 0,
				}}
			>
				<div style={btnStyle} onClick={onBack}>
					<SkipPreviousIcon style={{ fontSize: 18, color: iconColor }} />
				</div>
				<div style={btnStyle} onClick={onTogglePlay}>
					{playing ? (
						<PauseIcon style={{ fontSize: 18, color: iconColor }} />
					) : (
						<PlayArrowIcon style={{ fontSize: 18, color: iconColor }} />
					)}
				</div>
				<div style={btnStyle} onClick={onForward}>
					<SkipNextIcon style={{ fontSize: 18, color: iconColor }} />
				</div>
			</div>

			{/* Dots box — 32x32 */}
			<div
				style={{
					width: 32,
					height: 32,
					borderRadius: 4,
					background: boxBg,
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					flexShrink: 0,
					cursor: "pointer",
				}}
			>
				<MoreHorizIcon style={{ fontSize: 18, color: iconColor }} />
			</div>

			{/* Progress box — preview duration only */}
			<div
				onClick={handleBarClick}
				onMouseMove={(e) => {
					const rect = e.currentTarget.getBoundingClientRect()
					const x = e.clientX - rect.left
					setHoverPct((x / rect.width) * 100)
				}}
				onMouseLeave={() => setHoverPct(null)}
				style={{
					flex: 1,
					height: 32,
					borderRadius: 4,
					background: boxBg,
					position: "relative",
					cursor: "pointer",
					overflow: "hidden",
				}}
			>
				{/* Yellow gradient — left of playhead */}
				<div
					style={{
						position: "absolute",
						top: 0,
						bottom: 0,
						left: 0,
						width: `${progressPct}%`,
						background: "linear-gradient(to left, #FFE25F, transparent)",
					}}
				/>

				{/* Red gradient — right of playhead */}
				<div
					style={{
						position: "absolute",
						top: 0,
						bottom: 0,
						left: `${progressPct}%`,
						right: 0,
						background: "linear-gradient(to right, #ED7771, transparent)",
					}}
				/>

				{/* Playhead line */}
				<div
					style={{
						position: "absolute",
						top: 0,
						bottom: 0,
						left: `${progressPct}%`,
						width: 2,
						background: "#FFFAE1",
						zIndex: 2,
					}}
				/>

				{/* Hover seek line */}
				{hoverPct !== null && (
					<div
						style={{
							position: "absolute",
							top: 0,
							bottom: 0,
							left: `${hoverPct}%`,
							width: 2,
							background: "rgba(255, 250, 225, 0.35)",
							zIndex: 1,
						}}
					/>
				)}

				{/* Elapsed time — 8px left of playhead */}
				<div
					style={{
						position: "absolute",
						top: "50%",
						left: `${progressPct}%`,
						transform: "translate(calc(-100% - 8px), -50%)",
						fontSize: 11,
						color: "#1b1b1b",
						whiteSpace: "nowrap",
						zIndex: 3,
					}}
				>
					{formatTime(currentTime)}
				</div>

				{/* Remaining time — 8px right of playhead */}
				<div
					style={{
						position: "absolute",
						top: "50%",
						left: `${progressPct}%`,
						transform: "translate(calc(0% + 8px), -50%)",
						fontSize: 11,
						color: "#1b1b1b",
						whiteSpace: "nowrap",
						zIndex: 3,
					}}
				>
					-{formatTime(timeLeft)}
				</div>
			</div>
		</div>
	)
}

const btnStyle = {
	width: 28,
	height: 28,
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
	cursor: "pointer",
}
