let audio

// browsers only allow sound after you tap something
export function unlockSound() {
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return
  audio ??= new Ctx()
  audio.resume()
}

function beep() {
  if (!audio) return
  ;[0, 0.35, 0.7].forEach((delay) => {
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.frequency.value = 880
    volume.gain.setValueAtTime(0.2, audio.currentTime + delay)
    volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + delay + 0.25)
    tone.connect(volume).connect(audio.destination)
    tone.start(audio.currentTime + delay)
    tone.stop(audio.currentTime + delay + 0.25)
  })
}

export const permission = () => ('Notification' in window ? Notification.permission : 'unsupported')

export async function askPermission() {
  unlockSound()
  if ('Notification' in window) await Notification.requestPermission()
  return permission()
}

export async function notify(title, body, tag) {
  beep()
  navigator.vibrate?.([200, 100, 200])
  if (permission() !== 'granted') return
  try {
    // phones need the service worker to show notifications
    const worker = await navigator.serviceWorker?.getRegistration()
    if (worker) await worker.showNotification(title, { body, tag, icon: './icon-192.png' })
    else new Notification(title, { body })
  } catch {
    // the sound and the in-app message still work
  }
}
