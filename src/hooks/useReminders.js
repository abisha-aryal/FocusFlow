import { useEffect, useState } from 'react'
import { read, write } from '../lib/storage'
import { notify } from '../lib/notify'

const SOURCES = [
  ['todos', 'date'],
  ['events', 'date'],
  ['assignments', 'due'],
  ['goals', 'target'],
]

// checks while the app is open; also catches reminders missed in the last 12 hours
export function useReminders() {
  const [alerts, setAlerts] = useState([])

  useEffect(() => {
    const check = () => {
      const now = Date.now()
      for (const [collection, dateField] of SOURCES) {
        for (const item of read(collection, [])) {
          const date = item[dateField]
          if (item.remind !== 'Yes' || !date) continue
          if (item.done || item.status === 'Done' || Number(item.progress) >= 100) continue
          // rings at the start time, and again when the end time is over
          for (const [at, label] of [[item.time, 'Reminder'], [item.end, 'Time over']]) {
            if (!at) continue
            const due = new Date(`${date}T${at}`).getTime()
            const key = `${item.id}@${date}T${at}`
            const seen = read('notified', [])
            if (due > now || now - due > 12 * 3600000 || seen.includes(key)) continue
            write('notified', [...seen, key].slice(-200))
            notify(`${label}: ${item.title}`, `Set for ${at}`, key)
            setAlerts((all) => [...all, { key, text: `${label}: ${item.title} (${at})` }])
          }
        }
      }
    }
    check()
    const id = setInterval(check, 15000)
    return () => clearInterval(id)
  }, [])

  return [alerts, (key) => setAlerts((all) => all.filter((a) => a.key !== key))]
}
