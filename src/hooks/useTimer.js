import { useEffect, useState } from 'react'
import { newId, useStored } from '../lib/storage'
import { toKey } from '../lib/date'
import { notify, unlockSound } from '../lib/notify'

export const LENGTH = { focus: 25 * 60, break: 5 * 60 }
const fresh = (mode) => ({ mode, left: LENGTH[mode], endsAt: null })

export function useTimer() {
  const [timer, setTimer] = useStored('timer', fresh('focus'))
  const [sessions, setSessions] = useStored('sessions', [])
  const [subject, setSubject] = useStored('timerSubject', '')
  const [now, setNow] = useState(Date.now())

  const running = timer.endsAt !== null
  const left = running ? Math.max(0, Math.ceil((timer.endsAt - now) / 1000)) : timer.left

  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [running])

  const save = (seconds, when) => {
    if (seconds < 60) return // ignore accidental starts
    setSessions((all) => [...all, { id: newId(), date: toKey(new Date(when)), seconds, subject }])
  }

  useEffect(() => {
    if (!running || left > 0) return
    if (timer.mode === 'focus') save(LENGTH.focus, timer.endsAt)
    notify(
      timer.mode === 'focus' ? '25 minutes done!' : 'Break is over',
      timer.mode === 'focus' ? 'Great work. Take a break.' : 'Ready to focus again?',
    )
    setTimer(fresh(timer.mode === 'focus' ? 'break' : 'focus'))
  }, [running, left])

  return {
    mode: timer.mode,
    left,
    running,
    started: left < LENGTH[timer.mode],
    subject,
    setSubject,
    sessions,
    start: () => {
      unlockSound()
      setNow(Date.now())
      setTimer({ ...timer, endsAt: Date.now() + left * 1000 })
    },
    pause: () => setTimer({ ...timer, left, endsAt: null }),
    reset: () => setTimer(fresh(timer.mode)),
    stopAndSave: () => {
      if (timer.mode === 'focus') save(LENGTH.focus - left, Date.now())
      setTimer(fresh('focus'))
    },
    switchMode: () => setTimer(fresh(timer.mode === 'focus' ? 'break' : 'focus')),
    remove: (id) => setSessions((all) => all.filter((s) => s.id !== id)),
  }
}
