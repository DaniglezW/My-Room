import { useSyncExternalStore } from 'react'

export const NIGHT_TRACK_URL = '/audio/night.mp3?v=2'
export const NIGHT_VOLUME = 0.18

type Snapshot = {
  playing: boolean
  muted: boolean
  ready: boolean
}

let audio: HTMLAudioElement | null = null
let ctx: AudioContext | null = null
let snapshot: Snapshot = { playing: false, muted: false, ready: false }
const listeners = new Set<() => void>()

function emit(partial: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...partial }
  listeners.forEach((listener) => listener())
}

function getContext() {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!ctx) ctx = new AC()
  return ctx
}

function bindAudio(el: HTMLAudioElement) {
  el.loop = true
  el.preload = 'auto'
  el.volume = NIGHT_VOLUME
  el.addEventListener('play', () => emit({ playing: true }))
  el.addEventListener('pause', () => emit({ playing: false }))
  el.addEventListener('canplaythrough', () => emit({ ready: true }))
  el.addEventListener('error', () => {
    audio = null
    emit({ ready: false, playing: false })
  })
}

function getAudio() {
  if (audio?.error) audio = null
  if (!audio) {
    audio = new Audio(NIGHT_TRACK_URL)
    bindAudio(audio)
  }
  return audio
}

function playTrack() {
  const el = getAudio()
  void getContext().resume()
  el.muted = false
  el.volume = NIGHT_VOLUME
  void el.play().catch(() => {
    audio = null
    emit({ playing: false })
  })
}

/** ENTER gesture: unlock and start the bed, unless the user muted it. */
export function startNightRadio() {
  if (snapshot.muted) {
    getAudio()
    void getContext().resume()
    return
  }
  playTrack()
}

export function toggleNightRadio() {
  const el = getAudio()
  if (el.error) {
    audio = null
    return toggleNightRadio()
  }

  if (!el.paused) {
    emit({ muted: true })
    el.pause()
    return
  }

  emit({ muted: false })
  playTrack()
}

export function useNightRadio() {
  return useSyncExternalStore(
    (onStoreChange) => {
      listeners.add(onStoreChange)
      return () => listeners.delete(onStoreChange)
    },
    () => snapshot,
  )
}
