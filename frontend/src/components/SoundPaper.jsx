import { useEffect, useRef } from "react"
import { getAnalyser } from "../audio/analyserBus"
import { analyseFrame, buildField, drawPaper, makeGeometry, makeState } from "./soundPaperRender"

/*
 * SoundPaper — the abstract half of the map.
 *
 * Owns capture: pulls a spectrum frame off the live analyser every animation
 * frame and hands it to the render core, which holds the easing state. Nothing
 * here touches React state, so the page redraws at frame rate without
 * re-rendering the tree. See soundPaperRender.js for what the drawing means.
 */

export default function SoundPaper() {
	const wrapRef = useRef(null)
	const canvasRef = useRef(null)
	const geomRef = useRef(null)
	const stateRef = useRef(null)
	const scratchRef = useRef(null) // reusable xs / ys arrays
	const specRef = useRef(null) // scratch FFT frame
	const lastFrameRef = useRef(0)
	const flatFramesRef = useRef(0)

	// Rebuild geometry whenever the panel is resized.
	useEffect(() => {
		const wrap = wrapRef.current
		if (!wrap) return

		function layout() {
			const w = Math.round(wrap.clientWidth)
			const h = Math.round(wrap.clientHeight)
			if (w < 2 || h < 2) return

			const geom = makeGeometry(w, h)
			geomRef.current = geom
			stateRef.current = makeState(geom)
			scratchRef.current = {
				xs: Array.from({ length: geom.cols }, (_, c) => (c / (geom.cols - 1)) * w),
				ys: new Array(geom.cols).fill(0),
			}
			flatFramesRef.current = 0

			const canvas = canvasRef.current
			const dpr = window.devicePixelRatio || 1
			canvas.width = Math.round(w * dpr)
			canvas.height = Math.round(h * dpr)
			canvas.style.width = `${w}px`
			canvas.style.height = `${h}px`
			canvas.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0)
		}

		layout()
		const ro = new ResizeObserver(layout)
		ro.observe(wrap)
		return () => ro.disconnect()
	}, [])

	// Capture + draw loop.
	useEffect(() => {
		let raf = 0

		function frame(now) {
			raf = requestAnimationFrame(frame)

			const geom = geomRef.current
			const state = stateRef.current
			if (!geom || !state) return

			const dt = lastFrameRef.current ? Math.min(0.1, (now - lastFrameRef.current) / 1000) : 1 / 60
			lastFrameRef.current = now

			const analyser = getAnalyser()
			if (analyser) {
				const bins = analyser.frequencyBinCount
				if (!specRef.current || specRef.current.length !== bins) {
					specRef.current = new Uint8Array(bins)
				}
				analyser.getByteFrequencyData(specRef.current)
				analyseFrame(specRef.current, analyser.context.sampleRate / 2, geom, state, dt)
			} else {
				// Nothing playing — let whatever is up settle back down.
				for (let b = 0; b < geom.lines; b++) state.level[b] *= 0.9
			}

			// Once the page is flat it stays flat; stop redrawing the same lines.
			let peak = 0
			for (let b = 0; b < geom.lines; b++) if (state.level[b] > peak) peak = state.level[b]
			if (peak < 0.004) {
				if (flatFramesRef.current > 2) return
				flatFramesRef.current++
			} else {
				flatFramesRef.current = 0
			}

			const field = buildField(geom, state)
			drawPaper(canvasRef.current.getContext("2d"), geom, field, scratchRef.current)
		}

		raf = requestAnimationFrame(frame)
		return () => cancelAnimationFrame(raf)
	}, [])

	return (
		<div
			ref={wrapRef}
			style={{
				// Equal top/bottom insets — the ruled block centres on the map's centre.
				position: "absolute",
				top: 24,
				bottom: 24,
				left: "calc(50% + 400px)",
				right: 64,
				minWidth: 0,
				pointerEvents: "none",
				zIndex: 1,
			}}
		>
			<canvas ref={canvasRef} style={{ display: "block" }} />
		</div>
	)
}
