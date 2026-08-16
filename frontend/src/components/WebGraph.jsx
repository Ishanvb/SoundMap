// Exploration-path view. The seed sits at the center of a web whose spokes are
// the raw audio variables. Every song the user has navigated to is placed by
// how its variables drift from the seed, and the visited songs are connected
// into a path that shows the direction of exploration.

const SIZE = 860
const C = SIZE / 2
const R = 300

// The raw variables (17-dim standardized feature vector) — the spokes.
const FEATURE_LABELS = [
	"TEMPO",
	"ENERGY",
	"BRIGHTNESS",
	"NOISINESS",
	"TIMBRE 1",
	"TIMBRE 2",
	"TIMBRE 3",
	"TIMBRE 4",
	"TIMBRE 5",
	"TIMBRE 6",
	"TIMBRE 7",
	"TIMBRE 8",
	"TIMBRE 9",
	"TIMBRE 10",
	"TIMBRE 11",
	"TIMBRE 12",
	"TIMBRE 13",
]
const N = FEATURE_LABELS.length

const WEB_COLOR = "#1b1b1b"
const PATH_COLOR = "#2436D6"

// Spoke angle for feature i (degrees, screen coords with y pointing down).
function axisAngle(i) {
	return 90 + (i * 360) / N
}

function pointAt(angleDeg, dist) {
	const rad = (angleDeg * Math.PI) / 180
	return {
		x: C + Math.cos(rad) * dist,
		y: C - Math.sin(rad) * dist,
	}
}

export default function WebGraph({
	history,
	currentSong,
	navigateToSong,
	onHoverPlay,
	onHoverStop,
}) {
	const path = history.filter((s) => Array.isArray(s.std_features))
	const seed = path[0]

	// Project each song to a point: the star-coordinate sum of how its
	// variables differ from the seed. The seed itself lands at the center.
	let points = []
	if (seed) {
		const raw = path.map((song) => {
			let x = 0
			let y = 0
			for (let i = 0; i < N; i++) {
				const disp = (song.std_features[i] ?? 0) - (seed.std_features[i] ?? 0)
				const rad = (axisAngle(i) * Math.PI) / 180
				x += disp * Math.cos(rad)
				y += disp * -Math.sin(rad)
			}
			return { song, x, y }
		})

		const maxMag = Math.max(
			...raw.map((p) => Math.sqrt(p.x * p.x + p.y * p.y)),
			0.0001,
		)
		const scale = (R * 0.82) / maxMag

		points = raw.map((p) => ({
			song: p.song,
			x: C + p.x * scale,
			y: C + p.y * scale,
		}))
	}

	const pathLine = points.map((p) => `${p.x},${p.y}`).join(" ")

	return (
		<div
			style={{
				position: "absolute",
				top: "50%",
				left: "50%",
				width: SIZE,
				height: SIZE,
				transform: "translate(-50%, -50%)",
				pointerEvents: "none",
				fontFamily: "'Satoshi', sans-serif",
			}}
		>
			<svg
				width={SIZE}
				height={SIZE}
				viewBox={`0 0 ${SIZE} ${SIZE}`}
				style={{ position: "absolute", inset: 0 }}
			>
				<defs>
					<marker
						id="arrow"
						viewBox="0 0 10 10"
						refX="8"
						refY="5"
						markerWidth="6"
						markerHeight="6"
						orient="auto-start-reverse"
					>
						<path d="M 0 0 L 10 5 L 0 10 z" fill={PATH_COLOR} />
					</marker>
				</defs>

				{/* Concentric guide rings */}
				{[0.33, 0.66, 1].map((f) => (
					<circle
						key={f}
						cx={C}
						cy={C}
						r={R * f}
						fill="none"
						stroke={WEB_COLOR}
						strokeWidth={1}
						opacity={0.08}
					/>
				))}

				{/* Spokes + tick marks + labels */}
				{FEATURE_LABELS.map((label, i) => {
					const a = axisAngle(i)
					const end = pointAt(a, R)
					const lbl = pointAt(a, R + 26)
					return (
						<g key={label}>
							<line
								x1={C}
								y1={C}
								x2={end.x}
								y2={end.y}
								stroke={WEB_COLOR}
								strokeWidth={1}
								opacity={0.35}
							/>
							{[0.45, 0.7].map((f) => {
								const p = pointAt(a, R * f)
								return (
									<circle
										key={f}
										cx={p.x}
										cy={p.y}
										r={2}
										fill="none"
										stroke={WEB_COLOR}
										strokeWidth={1}
										opacity={0.35}
									/>
								)
							})}
							<circle
								cx={end.x}
								cy={end.y}
								r={3.5}
								fill="none"
								stroke={WEB_COLOR}
								strokeWidth={1}
								opacity={0.5}
							/>
							<text
								x={lbl.x}
								y={lbl.y}
								fill={WEB_COLOR}
								fontSize={10}
								letterSpacing={1}
								textAnchor="middle"
								dominantBaseline="middle"
								opacity={0.55}
							>
								{label}
							</text>
						</g>
					)
				})}

				{/* Exploration path */}
				{points.length > 1 && (
					<polyline
						points={pathLine}
						fill="none"
						stroke={PATH_COLOR}
						strokeWidth={2}
						strokeLinejoin="round"
						strokeLinecap="round"
					/>
				)}
				{/* Per-hop direction arrows */}
				{points.slice(1).map((p, i) => {
					const prev = points[i]
					const mx = (prev.x + p.x) / 2
					const my = (prev.y + p.y) / 2
					return (
						<line
							key={`hop-${p.song.song_id}`}
							x1={prev.x}
							y1={prev.y}
							x2={mx}
							y2={my}
							stroke="transparent"
							strokeWidth={2}
							markerEnd="url(#arrow)"
						/>
					)
				})}
			</svg>

			{/* Album covers along the path */}
			{points.map((p, i) => {
				const isSeed = i === 0
				const isCurrent = p.song.song_id === currentSong.song_id
				const size = isSeed ? 64 : isCurrent ? 56 : 46
				return (
					<div
						key={p.song.song_id}
						onClick={() => !isCurrent && navigateToSong(p.song)}
						onMouseEnter={() => !isSeed && onHoverPlay?.(p.song)}
						onMouseLeave={() => !isSeed && onHoverStop?.()}
						style={{
							position: "absolute",
							left: p.x,
							top: p.y,
							transform: "translate(-50%, -50%)",
							pointerEvents: "auto",
							cursor: isCurrent ? "default" : "pointer",
							zIndex: isCurrent ? 3 : isSeed ? 2 : 1,
						}}
					>
						<img
							src={p.song.album_art}
							alt={p.song.title}
							style={{
								width: size,
								height: size,
								borderRadius: isSeed ? 4 : 2,
								display: "block",
								boxShadow: "0 4px 14px rgba(0,0,0,0.2)",
								border: isCurrent
									? `2px solid ${PATH_COLOR}`
									: "2px solid rgba(255,255,255,0.7)",
							}}
						/>
						{isSeed && (
							<div
								style={{
									position: "absolute",
									top: -16,
									left: "50%",
									transform: "translateX(-50%)",
									fontSize: 9,
									letterSpacing: 1.5,
									color: WEB_COLOR,
									opacity: 0.6,
									whiteSpace: "nowrap",
								}}
							>
								SEED
							</div>
						)}
					</div>
				)
			})}
		</div>
	)
}
