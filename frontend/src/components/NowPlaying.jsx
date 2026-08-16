import { useRef, useState, useEffect, useCallback } from "react"
import SoundBar from "./SoundBar"
import useMapStore from "../store/mapStore"
import { setAnalyser } from "../audio/analyserBus"

export default function NowPlaying({ song }) {
	const goBack = useMapStore((s) => s.goBack)
	const goForward = useMapStore((s) => s.goForward)
	const hoveredSong = useMapStore((s) => s.hoveredSong)
	const setPlaybackTime = useMapStore((s) => s.setPlaybackTime)
	const setPlaybackDuration = useMapStore((s) => s.setPlaybackDuration)
	const setAudioLevel = useMapStore((s) => s.setAudioLevel)

	// Play hovered song if hovering, otherwise the center song
	const activeSong = hoveredSong || song
	const audioRef = useRef(null)
	const analyserRef = useRef(null)
	const audioCtxRef = useRef(null)
	const rafRef = useRef(null)
	const [playing, setPlaying] = useState(false)
	const [currentTime, setCurrentTime] = useState(0)
	const [previewDuration, setPreviewDuration] = useState(0)

	const fullDuration = activeSong?.full_duration || 0

	// Smooth animation loop — updates time every frame
	const tick = useCallback(() => {
		const audio = audioRef.current
		if (audio && !audio.paused) {
			setCurrentTime(audio.currentTime)
			setPlaybackTime(audio.currentTime)

			const analyser = analyserRef.current
			if (analyser) {
				const data = new Uint8Array(analyser.frequencyBinCount)
				analyser.getByteFrequencyData(data)
				const avg = data.reduce((a, b) => a + b, 0) / data.length / 255
				setAudioLevel(avg)
			}
		} else {
			setAudioLevel(0)
		}
		rafRef.current = requestAnimationFrame(tick)
	}, [])

	useEffect(() => {
		if (!activeSong?.song_id) return

		let cancelled = false
		let blobUrl = null
		const audio = new Audio()
		audioRef.current = audio

		audio.addEventListener("loadedmetadata", () => {
			setPreviewDuration(audio.duration)
			setPlaybackDuration(audio.duration)
		})
		audio.addEventListener("ended", () => {
			setPlaying(false)
		})
		audio.addEventListener("play", () => {
			if (!analyserRef.current) {
				try {
					const ctx = new AudioContext()
					const source = ctx.createMediaElementSource(audio)
					const analyser = ctx.createAnalyser()
					// Fine enough to separate bass bands for SoundPaper
					analyser.fftSize = 4096
					analyser.smoothingTimeConstant = 0.7
					source.connect(analyser)
					analyser.connect(ctx.destination)
					analyserRef.current = analyser
					audioCtxRef.current = ctx
					setAnalyser(analyser)
				} catch (e) {
					// Web Audio not available
				}
			}
		})

		const shouldAutoPlay = !!hoveredSong

		fetch(`/api/preview/${activeSong.song_id}`)
			.then((res) => res.blob())
			.then((blob) => {
				if (cancelled) return
				blobUrl = URL.createObjectURL(blob)
				audio.src = blobUrl
				audio.load()
				if (shouldAutoPlay) {
					audio
						.play()
						.then(() => setPlaying(true))
						.catch(() => {})
				}
			})
			.catch((err) => console.error("Preview fetch failed:", err))

		rafRef.current = requestAnimationFrame(tick)

		return () => {
			cancelled = true
			cancelAnimationFrame(rafRef.current)
			audio.pause()
			if (blobUrl) URL.revokeObjectURL(blobUrl)
			audio.removeAttribute("src")
			analyserRef.current = null
			setAnalyser(null)
			if (audioCtxRef.current) {
				audioCtxRef.current.close()
				audioCtxRef.current = null
			}
		}
	}, [activeSong?.song_id, tick])

	function togglePlay() {
		const audio = audioRef.current
		if (!audio) return
		if (playing) {
			audio.pause()
			setPlaying(false)
		} else {
			audio
				.play()
				.then(() => setPlaying(true))
				.catch((err) => console.error("Playback failed:", err))
		}
	}

	function handleSeek(time) {
		if (!audioRef.current) return
		audioRef.current.currentTime = time
		setCurrentTime(time)
	}

	function formatTime(s) {
		const mins = Math.floor(s / 60)
		const secs = Math.floor(s % 60)
		return `${mins}:${secs.toString().padStart(2, "0")}`
	}

	if (!activeSong) return null

	return (
		<div
			style={{
				position: "absolute",
				bottom: 32,
				left: 42,
				fontFamily: "'Satoshi', sans-serif",
				fontWeight: 400,
				width: 464,
			}}
		>
			<SoundBar
				playing={playing}
				currentTime={currentTime}
				previewDuration={previewDuration}
				onTogglePlay={togglePlay}
				onSeek={handleSeek}
				onBack={goBack}
				onForward={goForward}
			/>

			{/* Generic line */}
			<div
				style={{
					height: 2,
					background: "rgba(27, 27, 27, 0.15)",
					marginTop: 12,
					marginBottom: 6,
				}}
			/>

			{/* Artist name + preview duration badge */}
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
					marginBottom: 2,
				}}
			>
				<div
					style={{
						fontSize: 13,
						color: "rgba(27, 27, 27, 0.5)",
						lineHeight: 1,
					}}
				>
					{activeSong.artist}
				</div>
				<div
					style={{
						width: 32,
						height: 16,
						borderRadius: 4,
						background: "rgba(27, 27, 27, 0.1)",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						fontSize: 12,
						color: "rgba(27, 27, 27, 0.5)",
						lineHeight: 1,
					}}
				>
					{formatTime(previewDuration)}
				</div>
			</div>

			{/* Song title + timer */}
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "baseline",
				}}
			>
				<div
					style={{
						fontSize: 24,
						color: "#1b1b1b",
						fontWeight: 400,
						lineHeight: 1.2,
					}}
				>
					{activeSong.title}
				</div>
				<div
					style={{
						fontSize: 24,
						fontWeight: 400,
						color: "#1b1b1b",
						whiteSpace: "nowrap",
					}}
				>
					{formatTime(currentTime)}/{formatTime(fullDuration)}
				</div>
			</div>
		</div>
	)
}
