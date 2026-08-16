/*
 * Rendering core for SoundPaper — pure canvas + math, no React.
 *
 * The page is ruled paper and the whole page is one 2D graph of the sound
 * happening right now. Nothing accumulates: the lines hold whatever is
 * sounding this instant, so silence between two piano keys is a page of flat
 * lines.
 *
 *   vertical   — pitch. Which line lifts is the frequency band the sound is
 *                in: bass at the bottom, treble at the top.
 *   horizontal — where inside that band the sound actually sits. A note near
 *                the bottom of its band bulges the left of the line, a note
 *                near the top of it bulges the right, so two different notes
 *                excite two different places on the page.
 *   height     — how much that sound stands out from everything around it.
 *
 * Lines are painted top-to-bottom and each fills paper colour down to the
 * bottom edge, so lower ridges occlude higher ones (joyplot / ridgeline).
 * The area under a curve — the integral — carries the gradient, coloured by
 * where in the spectrum that line sits.
 */

export const LINE_GAP = 20 // px between ruled lines
const BLOCK_FRACTION = 0.74 // share of the panel the ruled lines occupy
const AMP_MAX = 150 // ceiling on how far a line can travel

const PAPER = "#FFFAE1"
const LINE_QUIET = "rgba(27, 27, 27, 0.15)"
const LINE_ACTIVE = "rgba(27, 27, 27, 0.55)"

const F_MIN = 40
const F_MAX = 15000
const NOISE_FLOOR = 0.14 // below this a band reads as silence, not a bulge
const CONTRAST_WIN = 4 // lines either side that a band is judged against
const SIGMA_FRAC = 0.11 // bump half-width, as a share of the page width
const POS_MARGIN = 0.16 // keeps a bump clear of the left and right edges
const TENSION = 0.8 // spline slack through the sample points

// Time constants (seconds) — the sound moves faster than the paper does.
const TAU_RISE = 0.05
const TAU_FALL = 0.28
const TAU_POS = 0.16

// Bottom (bass) to top (treble) — the project's axis palette.
const COLOR_STOPS = [
	{ p: 0.0, c: [138, 169, 253] }, // blue
	{ p: 0.42, c: [88, 185, 87] }, // green
	{ p: 0.72, c: [255, 226, 95] }, // yellow
	{ p: 1.0, c: [237, 119, 113] }, // red
]

export function bandColor(t) {
	for (let i = 1; i < COLOR_STOPS.length; i++) {
		const b = COLOR_STOPS[i]
		if (t > b.p && i !== COLOR_STOPS.length - 1) continue
		const a = COLOR_STOPS[i - 1]
		const k = Math.max(0, Math.min(1, (t - a.p) / (b.p - a.p)))
		return [
			Math.round(a.c[0] + (b.c[0] - a.c[0]) * k),
			Math.round(a.c[1] + (b.c[1] - a.c[1]) * k),
			Math.round(a.c[2] + (b.c[2] - a.c[2]) * k),
		]
	}
	return COLOR_STOPS[0].c
}

/**
 * Ruled lines fill BLOCK_FRACTION of the panel and are centred in it, so with
 * equal insets the block centres on the middle of the map. The rest of the
 * panel is blank page above and below — amp is capped to that margin so a peak
 * on the very top line can never be clipped.
 */
export function makeGeometry(w, h) {
	const lines = Math.max(6, Math.floor((h * BLOCK_FRACTION) / LINE_GAP) + 1)
	// Coarse on purpose: a column is a broad slice of the page, so a sound
	// reads as a hump rather than a spike.
	const cols = Math.max(48, Math.min(140, Math.round(w / 6)))
	const top = (h - (lines - 1) * LINE_GAP) / 2
	const amp = Math.max(LINE_GAP, Math.min(AMP_MAX, top - 6))
	return { w, h, lines, cols, top, amp }
}

export function makeState(geom) {
	return {
		level: new Float32Array(geom.lines), // smoothed prominence per line
		pos: new Float32Array(geom.lines).fill(0.5), // smoothed x per line
		raw: new Float32Array(geom.lines),
		rawPos: new Float32Array(geom.lines).fill(0.5),
		field: new Float32Array(geom.lines * geom.cols),
	}
}

// Sub-bin peak location, so a note gliding inside one band moves smoothly
// along its line instead of stepping bin to bin.
function refinePeak(spectrum, i) {
	const l = i > 0 ? spectrum[i - 1] : spectrum[i]
	const c = spectrum[i]
	const r = i < spectrum.length - 1 ? spectrum[i + 1] : spectrum[i]
	const denom = l - 2 * c + r
	if (denom === 0) return i
	const d = (0.5 * (l - r)) / denom
	return i + Math.max(-0.5, Math.min(0.5, d))
}

/**
 * Read one FFT frame into per-line height and per-line x position, then ease
 * both toward those targets. dt is seconds since the last frame, so the feel
 * doesn't change with frame rate.
 */
export function analyseFrame(spectrum, nyquist, geom, state, dt) {
	const { lines } = geom
	const bins = spectrum.length
	const ratio = F_MAX / F_MIN
	const raw = state.raw
	const rawPos = state.rawPos

	for (let b = 0; b < lines; b++) {
		const f0 = F_MIN * ratio ** (b / lines)
		const f1 = F_MIN * ratio ** ((b + 1) / lines)
		let lo = Math.floor((f0 / nyquist) * bins)
		let hi = Math.ceil((f1 / nyquist) * bins)
		lo = Math.max(0, Math.min(bins - 1, lo))
		hi = Math.max(lo + 1, Math.min(bins, hi))

		let peak = 0
		let peakBin = lo
		for (let i = lo; i < hi; i++) {
			if (spectrum[i] > peak) {
				peak = spectrum[i]
				peakBin = i
			}
		}

		let v = Math.max(0, (peak / 255 - NOISE_FLOOR) / (1 - NOISE_FLOOR))
		// Music falls off with frequency, so raw treble would never lift a line.
		// Tilt the response upward so the top of the page can speak.
		v = Math.min(1, v * (0.8 + 0.9 * (b / lines)))
		raw[b] = v ** 1.35

		// Where in the band the loudest partial actually sits — the x axis.
		const fPeak = (refinePeak(spectrum, peakBin) * nyquist) / bins
		const x = Math.log(Math.max(fPeak, f0) / f0) / Math.log(f1 / f0)
		rawPos[b] = Math.max(0, Math.min(1, x))
	}

	// A line rises on prominence, not loudness: what stands out against the
	// spectrum around it. Otherwise a thick mix lifts the whole page at once,
	// and a single bright instrument never gets a line of its own.
	let sum = 0
	for (let b = 0; b < lines; b++) sum += raw[b]
	const mean = sum / lines
	for (let b = 0; b < lines; b++) {
		let local = 0
		const lo = Math.max(0, b - CONTRAST_WIN)
		const hi = Math.min(lines - 1, b + CONTRAST_WIN)
		for (let i = lo; i <= hi; i++) local += raw[i]
		local /= hi - lo + 1
		raw[b] = Math.min(1, Math.max(0, raw[b] - (0.7 * local + 0.15 * mean)) * 1.7)
	}

	// Ease toward the new frame — fast to rise, slow to fall, so notes strike
	// sharply and decay like the sound does.
	const kUp = 1 - Math.exp(-dt / TAU_RISE)
	const kDown = 1 - Math.exp(-dt / TAU_FALL)
	const kPos = 1 - Math.exp(-dt / TAU_POS)
	for (let b = 0; b < lines; b++) {
		const target = raw[b]
		const k = target > state.level[b] ? kUp : kDown
		state.level[b] += (target - state.level[b]) * k
		// Only chase a new position while the band is actually sounding,
		// otherwise silence would drag every bump toward noise.
		if (target > 0.04) {
			state.pos[b] += (rawPos[b] - state.pos[b]) * kPos
		}
	}
}

/**
 * Turn the per-line state into a displacement field: a bump on each line,
 * centred where that band is sounding, then blurred vertically so one loud
 * instrument lifts the lines around its own into a single form.
 */
export function buildField(geom, state) {
	const { lines, cols } = geom
	const field = state.field
	const sigma = Math.max(2, SIGMA_FRAC * cols)
	const inv = 1 / (2 * sigma * sigma)

	for (let b = 0; b < lines; b++) {
		const base = b * cols
		const level = state.level[b]
		if (level < 0.004) {
			field.fill(0, base, base + cols)
			continue
		}
		// Inset so a bump at either extreme still draws its whole shape.
		const center = (POS_MARGIN + state.pos[b] * (1 - 2 * POS_MARGIN)) * (cols - 1)
		for (let c = 0; c < cols; c++) {
			const d = c - center
			field[base + c] = level * Math.exp(-d * d * inv)
		}
	}

	// Vertical cohesion: keep each line's own peak, add the shoulder its
	// neighbours give it.
	for (let b = lines - 1; b >= 0; b--) {
		const base = b * cols
		const up = Math.max(0, b - 1) * cols
		const up2 = Math.max(0, b - 2) * cols
		const dn = Math.min(lines - 1, b + 1) * cols
		const dn2 = Math.min(lines - 1, b + 2) * cols
		for (let c = 0; c < cols; c++) {
			const blurred =
				(field[up2 + c] + field[up + c] * 2 + field[base + c] * 3 + field[dn + c] * 2 + field[dn2 + c]) / 9
			const own = field[base + c] * 0.9
			field[base + c] = own > blurred ? own : blurred
		}
	}
	return field
}

// Catmull-Rom through the samples, emitted as beziers. TENSION slackens the
// control points so the curve stays smooth without overshooting into the line
// above it.
function tracePath(ctx, xs, ys) {
	const n = xs.length
	ctx.beginPath()
	ctx.moveTo(xs[0], ys[0])
	for (let i = 0; i < n - 1; i++) {
		const x0 = xs[i > 0 ? i - 1 : 0]
		const y0 = ys[i > 0 ? i - 1 : 0]
		const x1 = xs[i]
		const y1 = ys[i]
		const x2 = xs[i + 1]
		const y2 = ys[i + 1]
		const x3 = xs[i + 2 < n ? i + 2 : n - 1]
		const y3 = ys[i + 2 < n ? i + 2 : n - 1]
		ctx.bezierCurveTo(
			x1 + ((x2 - x0) * TENSION) / 6,
			y1 + ((y2 - y0) * TENSION) / 6,
			x2 - ((x3 - x1) * TENSION) / 6,
			y2 - ((y3 - y1) * TENSION) / 6,
			x2,
			y2,
		)
	}
}

/** Draw the whole page from a displacement field. */
export function drawPaper(ctx, geom, field, scratch) {
	const { w, h, lines, cols, top, amp } = geom
	const { xs, ys } = scratch

	ctx.clearRect(0, 0, w, h)
	ctx.lineWidth = 1

	// Top line down to bottom line: later (lower) ridges paint over earlier ones.
	for (let i = 0; i < lines; i++) {
		const band = lines - 1 - i
		const y = top + i * LINE_GAP
		const base = band * cols

		let maxV = 0
		for (let c = 0; c < cols; c++) {
			if (field[base + c] > maxV) maxV = field[base + c]
		}

		// Silent band — a plain ruled line.
		if (maxV < 0.008) {
			ctx.fillStyle = PAPER
			ctx.fillRect(0, y, w, h - y)
			ctx.strokeStyle = LINE_QUIET
			ctx.beginPath()
			ctx.moveTo(0, y + 0.5)
			ctx.lineTo(w, y + 0.5)
			ctx.stroke()
			continue
		}

		let minY = y
		for (let c = 0; c < cols; c++) {
			const yy = y - field[base + c] * amp
			ys[c] = yy
			if (yy < minY) minY = yy
		}

		// Paper first, so this ridge hides everything behind it.
		tracePath(ctx, xs, ys)
		ctx.lineTo(w, h)
		ctx.lineTo(0, h)
		ctx.closePath()
		ctx.fillStyle = PAPER
		ctx.fill()

		// The integral carries the colour — strongest at the crest, gone by the
		// time it reaches the line's own baseline.
		const [r, g, b] = bandColor(band / (lines - 1))
		const strength = Math.min(1, maxV)
		const grad = ctx.createLinearGradient(0, minY, 0, y + 2)
		grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.95 * strength})`)
		grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${0.45 * strength})`)
		grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
		tracePath(ctx, xs, ys)
		ctx.lineTo(w, y)
		ctx.lineTo(0, y)
		ctx.closePath()
		ctx.fillStyle = grad
		ctx.fill()

		tracePath(ctx, xs, ys)
		ctx.strokeStyle = strength > 0.06 ? LINE_ACTIVE : LINE_QUIET
		ctx.stroke()
	}
}
