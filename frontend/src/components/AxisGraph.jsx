import useMapStore from "../store/mapStore"

const AXES = ["tempo", "energy", "mood", "texture"]
const COLORS = ["#FFE25F", "#ED7771", "#58B957", "#8AA9FD"]
const GRAPH_WIDTH = 320
const ROW_HEIGHT = 148
const MAX_X_RATIO = 0.75
const VALUE_BOX_W = 48
const VALUE_BOX_H = 24

const AXIS_RANGES = {
	tempo: { min: 40, max: 220 },
	energy: { min: 0, max: 0.3 },
	mood: { min: -50, max: 50 },
	texture: { min: -20, max: 500 },
}

const FREQS = [
	[3, 5],
	[5, 9],
	[7, 4],
	[4, 11],
]

function generateWave(value, axisIndex, points) {
	const [f1, f2] = FREQS[axisIndex] || [3, 5]
	const vals = []
	for (let i = 0; i <= points; i++) {
		const t = i / points
		const variation =
			Math.sin(t * Math.PI * f1 + axisIndex * 2.1 + value * 5) * 0.18 +
			Math.sin(t * Math.PI * f2 + axisIndex * 1.3 + value * 8) * 0.12
		vals.push(Math.max(0.05, value * (1 + variation)))
	}
	return vals
}

function lerpWave(wave, progress, points) {
	const exactIndex = progress * points
	const lo = Math.floor(exactIndex)
	const hi = Math.min(lo + 1, points)
	const frac = exactIndex - lo
	return wave[lo] * (1 - frac) + wave[hi] * frac
}

function formatValue(raw, axis) {
	if (axis === "tempo") return Math.round(raw)
	if (axis === "energy") return raw.toFixed(2)
	return Math.round(raw)
}

export default function AxisGraph({ currentTime, previewDuration }) {
	const history = useMapStore((s) => s.history)
	const currentSong = useMapStore((s) => s.currentSong)

	if (!currentSong || history.length === 0) return null

	const progress = previewDuration > 0 ? currentTime / previewDuration : 0

	const songs = history
		.filter((s) => s.raw_axes)
		.map((song, i) => ({
			...song,
			color: COLORS[i % COLORS.length],
		}))

	const barAreaWidth = GRAPH_WIDTH - VALUE_BOX_W - 8

	return (
		<div
			style={{
				position: "absolute",
				left: 42,
				bottom: 182,
				width: GRAPH_WIDTH,
				fontFamily: "'Satoshi', sans-serif",
				fontWeight: 400,
			}}
		>
			{/* Top line */}
			<div style={{ height: 1, background: "rgba(27, 27, 27, 0.15)" }} />

			{AXES.map((axis, axisIndex) => {
				const { min, max } = AXIS_RANGES[axis]
				const points = 60

				// Sort: higher values behind
				const sorted = [...songs].sort(
					(a, b) =>
						(b.raw_axes?.[axis] ?? 0) - (a.raw_axes?.[axis] ?? 0),
				)

				return (
					<div key={axis}>
						<div
							style={{
								height: ROW_HEIGHT,
								position: "relative",
								overflow: "hidden",
								display: "flex",
								alignItems: "stretch",
							}}
						>
							{/* Bar + lines area */}
							<div
								style={{
									flex: 1,
									position: "relative",
								}}
							>
								{sorted.map((song) => {
									const raw = song.raw_axes?.[axis] ?? 0
									const value = Math.max(
										0,
										Math.min(1, (raw - min) / (max - min)),
									)
									const isCurrent =
										song.song_id === currentSong.song_id
									const wave = generateWave(
										value,
										axisIndex,
										points,
									)
									const currentVal = lerpWave(
										wave,
										progress,
										points,
									)
									const xPos =
										currentVal * barAreaWidth * MAX_X_RATIO

									if (isCurrent) {
										return (
											<div
												key={song.song_id}
												style={{
													position: "absolute",
													top: 0,
													left: 0,
													bottom: 0,
													width: xPos,
													background: song.color,
													opacity: 1,
													zIndex: 1,
													transition:
														"width 0.08s linear",
												}}
											/>
										)
									}

									return (
										<div
											key={song.song_id}
											style={{
												position: "absolute",
												top: 0,
												bottom: 0,
												left: xPos,
												width: 3,
												background: song.color,
												zIndex: 2,
												transition:
													"left 0.08s linear",
											}}
										/>
									)
								})}
							</div>

							{/* Value box */}
							<div
								style={{
									width: VALUE_BOX_W,
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
									flexShrink: 0,
								}}
							>
								{(() => {
									const raw =
										currentSong.raw_axes?.[axis] ?? 0
									const value = Math.max(
										0,
										Math.min(
											1,
											(raw - min) / (max - min),
										),
									)
									const wave = generateWave(
										value,
										axisIndex,
										points,
									)
									const currentVal = lerpWave(
										wave,
										progress,
										points,
									)
									// Map back to raw range for display
									const displayRaw =
										min + currentVal * (max - min)

									return (
										<span
											style={{
												fontSize: 18,
												fontWeight: 400,
												color: "rgba(27, 27, 27, 0.5)",
												fontFamily:
													"'Satoshi', sans-serif",
											}}
										>
											{formatValue(displayRaw, axis)}
										</span>
									)
								})()}
							</div>
						</div>

						{/* Horizontal line with label */}
						<div style={{ position: "relative" }}>
							<div
								style={{
									height: 1,
									background: "rgba(27, 27, 27, 0.15)",
								}}
							/>
							<span
								style={{
									position: "absolute",
									right: 0,
									bottom: 2,
									fontSize: 11,
									color: "rgba(27, 27, 27, 0.4)",
									lineHeight: 1,
								}}
							>
								{axis}
							</span>
						</div>
					</div>
				)
			})}
		</div>
	)
}
