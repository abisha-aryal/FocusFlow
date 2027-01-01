import { useEffect, useRef, useState } from 'react'
import { useStored } from '../lib/storage'
import { API, enablePush, fetchPreferences, savePreferences, syncNow } from '../lib/sync'
import { askPermission, notify, permission } from '../lib/notify'
import { BACKUP_COLLECTIONS, createBackup, mergeBackup, validateBackup } from '../lib/backup'

const DEFAULT_PREFERENCES = {
  theme: 'light',
  timeFormat: '12h',
  timezone: 'Asia/Kathmandu',
  notifications: { reminders: true, focus: true },
  schedule: {
    schoolDays: [1, 2, 3, 4, 5],
    schoolStart: '16:00',
    schoolEnd: '21:00',
    holidayStart: '08:00',
    holidayEnd: '20:00',
    studyMinutes: 25,
    breakMinutes: 5,
    assignmentHorizonDays: 3,
  },
}

const TIMEZONES = [
  'system', 'Asia/Kathmandu', 'America/Los_Angeles', 'America/New_York',
  'Europe/London', 'Europe/Berlin', 'Asia/Tokyo', 'Australia/Sydney', 'UTC',
]
const DAYS = [
  ['Mon', 1], ['Tue', 2], ['Wed', 3], ['Thu', 4], ['Fri', 5], ['Sat', 6], ['Sun', 0],
]

export default function Settings({ onLogout }) {
  const [user, setUser] = useStored('user', null)
  const [preferences, setPreferences] = useStored('preferences', DEFAULT_PREFERENCES)
  const [assignments, setAssignments] = useStored('assignments', [])
  const [subjects, setSubjects] = useStored('subjects', [])
  const [topics, setTopics] = useStored('topics', [])
  const [events, setEvents] = useStored('events', [])
  const [goals, setGoals] = useStored('goals', [])
  const [todos, setTodos] = useStored('todos', [])
  const [sessions, setSessions] = useStored('sessions', [])
  const [status] = useStored('syncStatus', '')
  const [profileName, setProfileName] = useState(user?.name || '')
  const [preferenceMessage, setPreferenceMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [loadingPreferences, setLoadingPreferences] = useState(false)
  const [allowed, setAllowed] = useState(permission())
  const [pushed, setPushed] = useState(false)
  const [pendingImport, setPendingImport] = useState(null)
  const [backupMessage, setBackupMessage] = useState('')
  const importInput = useRef(null)
  const formPreferences = {
    ...DEFAULT_PREFERENCES,
    ...preferences,
    notifications: { ...DEFAULT_PREFERENCES.notifications, ...preferences.notifications },
    schedule: {
      ...DEFAULT_PREFERENCES.schedule,
      ...preferences.schedule,
      schoolDays: Array.isArray(preferences.schedule?.schoolDays)
        ? preferences.schedule.schoolDays : DEFAULT_PREFERENCES.schedule.schoolDays,
    },
  }

  useEffect(() => {
    if (!user || !API) return
    let active = true
    setLoadingPreferences(true)
    fetchPreferences()
      .then((data) => {
        if (!active) return
        setPreferences({ ...DEFAULT_PREFERENCES, ...data.settings,
          notifications: { ...DEFAULT_PREFERENCES.notifications, ...data.settings.notifications } })
        setUser(data.user)
        setProfileName(data.user.name)
      })
      .catch((error) => {
        if (active) setPreferenceMessage(error.message)
      })
      .finally(() => {
        if (active) setLoadingPreferences(false)
      })
    return () => { active = false }
  }, [user?.id])

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme || 'light'
  }, [preferences.theme])

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setPreferenceMessage('')
    try {
      const saved = await savePreferences({ name: profileName, settings: formPreferences })
      setUser(saved.user)
      setProfileName(saved.user.name)
      setPreferences(saved.settings)
      setPreferenceMessage('Your profile and preferences have been saved.')
    } catch (error) {
      setPreferenceMessage(error instanceof TypeError
        ? 'Could not reach the server. Your saved preferences were not changed.'
        : error.message)
    } finally {
      setBusy(false)
    }
  }

  const setNotification = (key, checked) => {
    setPreferences((current) => ({
      ...current,
      notifications: { ...DEFAULT_PREFERENCES.notifications, ...current.notifications, [key]: checked },
    }))
  }
  const setScheduleField = (key, value) => setPreferences((current) => ({
    ...current,
    schedule: { ...DEFAULT_PREFERENCES.schedule, ...current.schedule, [key]: value },
  }))
  const currentCollections = () => ({ assignments, subjects, topics, events, goals, todos, sessions })
  const exportData = () => {
    const backup = createBackup(currentCollections())
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `focusflow-backup-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
    setBackupMessage('Your data-only backup was downloaded. It does not include login credentials or settings.')
  }
  const inspectImport = async (event) => {
    const file = event.target.files?.[0]
    setPendingImport(null)
    setBackupMessage('')
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      setBackupMessage('This file is too large. Choose a backup smaller than 10 MB.')
      event.target.value = ''
      return
    }
    try {
      const backup = validateBackup(JSON.parse(await file.text()))
      setPendingImport(backup)
      const count = BACKUP_COLLECTIONS.reduce((sum, name) =>
        sum + (backup.collections[name]?.length || 0), 0)
      setBackupMessage(`Ready to merge ${count} records. Existing records with matching IDs will be kept unchanged.`)
    } catch (error) {
      setBackupMessage(error instanceof SyntaxError ? 'This file is not valid JSON.' : error.message)
      event.target.value = ''
    }
  }
  const importData = () => {
    if (!pendingImport) return
    const result = mergeBackup(currentCollections(), pendingImport)
    setAssignments(result.collections.assignments)
    setSubjects(result.collections.subjects)
    setTopics(result.collections.topics)
    setEvents(result.collections.events)
    setGoals(result.collections.goals)
    setTodos(result.collections.todos)
    setSessions(result.collections.sessions)
    setPendingImport(null)
    if (importInput.current) importInput.current.value = ''
    setBackupMessage(`Import complete: ${result.added} new records added; ${result.kept} existing records kept unchanged.`)
  }

  return (
    <>
      <h1>Settings</h1>
      <div className="card">
        <h3>Use on laptop and phone</h3>
        {!API ? (
          <p>The server is not connected yet. Your records are saved on this device only.</p>
        ) : user ? (
          <>
            <p>You are logged in. {status}</p>
            <div className="row">
              <button className="primary" onClick={syncNow}>Sync now</button>
              <button onClick={onLogout}>Log out</button>
            </div>
          </>
        ) : <p role="status">{status || 'Log in to manage your account settings.'}</p>}
      </div>
      {user && (
        <div className="card">
          <h3>Profile and preferences</h3>
          <form className="settings-form" onSubmit={save}>
            <label className="settings-field">
              Full name
              <input required minLength={2} maxLength={80} value={profileName}
                onChange={(event) => setProfileName(event.target.value)} />
            </label>
            <label className="settings-field">
              Theme
              <select value={formPreferences.theme} onChange={(event) =>
                setPreferences((current) => ({ ...current, theme: event.target.value }))}>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <label className="settings-field">
              Time format
              <select value={formPreferences.timeFormat} onChange={(event) =>
                setPreferences((current) => ({ ...current, timeFormat: event.target.value }))}>
                <option value="12h">12-hour</option>
                <option value="24h">24-hour</option>
              </select>
            </label>
            <label className="settings-field">
              Timezone
              <select value={formPreferences.timezone} onChange={(event) =>
                setPreferences((current) => ({ ...current, timezone: event.target.value }))}>
                {TIMEZONES.map((timezone) => (
                  <option key={timezone} value={timezone}>{timezone === 'system' ? 'Use device timezone' : timezone}</option>
                ))}
              </select>
            </label>
            <fieldset className="settings-notifications">
              <legend>Notifications</legend>
              <label><input type="checkbox" checked={formPreferences.notifications.reminders}
                onChange={(event) => setNotification('reminders', event.target.checked)} /> Reminders</label>
              <label><input type="checkbox" checked={formPreferences.notifications.focus}
                onChange={(event) => setNotification('focus', event.target.checked)} /> Focus timer</label>
            </fieldset>
            <fieldset className="settings-schedule">
              <legend>Daily schedule</legend>
              <p className="muted">Set the time you are free on school days and holidays. You can change these defaults any time.</p>
              <div className="settings-days" aria-label="School days">
                {DAYS.map(([label, day]) => (
                  <label key={day}>
                    <input type="checkbox" checked={formPreferences.schedule.schoolDays.includes(day)}
                      onChange={(event) => {
                        const schoolDays = new Set(formPreferences.schedule.schoolDays)
                        if (event.target.checked) schoolDays.add(day)
                        else schoolDays.delete(day)
                        setScheduleField('schoolDays', [...schoolDays].sort((a, b) => a - b))
                      }} />
                    {label}
                  </label>
                ))}
              </div>
              <label className="settings-field">
                School-day free from
                <input type="time" value={formPreferences.schedule.schoolStart}
                  onChange={(event) => setScheduleField('schoolStart', event.target.value)} />
              </label>
              <label className="settings-field">
                School-day free until
                <input type="time" value={formPreferences.schedule.schoolEnd}
                  onChange={(event) => setScheduleField('schoolEnd', event.target.value)} />
              </label>
              <label className="settings-field">
                Holiday free from
                <input type="time" value={formPreferences.schedule.holidayStart}
                  onChange={(event) => setScheduleField('holidayStart', event.target.value)} />
              </label>
              <label className="settings-field">
                Holiday free until
                <input type="time" value={formPreferences.schedule.holidayEnd}
                  onChange={(event) => setScheduleField('holidayEnd', event.target.value)} />
              </label>
              <label className="settings-field">
                Study length (minutes)
                <input type="number" min="5" max="180" value={formPreferences.schedule.studyMinutes}
                  onChange={(event) => setScheduleField('studyMinutes', Number(event.target.value))} />
              </label>
              <label className="settings-field">
                Break length (minutes)
                <input type="number" min="0" max="60" value={formPreferences.schedule.breakMinutes}
                  onChange={(event) => setScheduleField('breakMinutes', Number(event.target.value))} />
              </label>
              <label className="settings-field">
                Schedule assignments due within (days)
                <input type="number" min="1" max="14" value={formPreferences.schedule.assignmentHorizonDays}
                  onChange={(event) => setScheduleField('assignmentHorizonDays', Number(event.target.value))} />
              </label>
            </fieldset>
            <div className="settings-save">
              <button className="primary" disabled={busy || loadingPreferences}>Save preferences</button>
              <p role="status" className="muted">{preferenceMessage}</p>
            </div>
          </form>
        </div>
      )}
      {user && (
        <section className="card">
          <h3>Back up or import your data</h3>
          <p className="muted">
            Export a JSON backup or merge a FocusFlow backup from your old app. Importing only adds records;
            it never replaces or deletes what is already here.
          </p>
          <div className="row">
            <button type="button" onClick={exportData}>Export my data</button>
            <label className="backup-file">
              Choose backup file
              <input ref={importInput} type="file" accept="application/json,.json" onChange={inspectImport} />
            </label>
            {pendingImport && <button className="primary" type="button" onClick={importData}>Merge data</button>}
          </div>
          <p role="status" className="muted">{backupMessage}</p>
        </section>
      )}
      <div className="card">
        <h3>Device notifications</h3>
        <p>
          {allowed === 'granted' && 'Notifications are on for this device.'}
          {allowed === 'default' && 'Turn these on to be told when a focus timer ends and when a reminder is due.'}
          {allowed === 'denied' && 'Notifications are blocked. Allow them in your browser settings for this site.'}
          {allowed === 'unsupported' && 'On iPhone, first add FocusFlow to your Home Screen, then open it from there.'}
        </p>
        <div className="row">
          <button onClick={async () => {
            setAllowed(await askPermission())
            setPushed(await enablePush())
          }}>Turn on</button>
          <button onClick={async () => { await askPermission(); notify('FocusFlow', 'It works!') }}>Test</button>
        </div>
        <p className="muted" role="status">
          {pushed ? 'This device will be notified even when FocusFlow is closed.'
            : 'To be notified when FocusFlow is closed: log in, then press Turn on.'}
        </p>
      </div>
    </>
  )
}
