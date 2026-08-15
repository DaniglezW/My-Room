const SIP_URL = '/audio/sip.wav'

let sip: HTMLAudioElement | null = null

function getSip() {
  if (sip?.error) sip = null
  if (!sip) {
    sip = new Audio(SIP_URL)
    sip.preload = 'auto'
    sip.volume = 0.62
  }
  return sip
}

export function playSip() {
  const el = getSip()
  el.currentTime = 0
  void el.play().catch(() => {
    sip = null
  })
}
