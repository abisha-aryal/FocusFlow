import { useState } from 'react'
import { useStored } from '../lib/storage'
import { API, login, logout, syncNow } from '../lib/sync'
import { askPermission, notify, permission } from '../lib/notify'

export default function Settings() {
  const [token] = useStored('token', '')
  const [status] = useStored('syncStatus', '')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [allowed, setAllowed] = useState(permission())

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setMessage('Connecting. The first time can take about a minute.')
    try {
      await login(password)
      setPassword('')
      setMessage('')
    } catch (err) {
      setMessage(err instanceof TypeError ? 'Could not reach the server. Try again in a minute.' : err.message)
    }
    setBusy(false)
  }

  return (
    <>
      <h1>Sync and reminders</h1>
      <div className="card">
        <h3>Use on laptop and phone</h3>
        {!API ? (
          <p>The server is not connected yet. Your records are saved on this device only.</p>
        ) : token ? (
          <>
            <p>You are logged in. {status}</p>
            <div className="row">
              <button className="primary" onClick={syncNow}>Sync now</button>
              <button onClick={logout}>Log out</button>
            </div>
          </>
        ) : (
          <form className="row" onSubmit={submit}>
            <input type="password" placeholder="Your password" aria-label="Your password" required
              autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="primary" disabled={busy}>Log in</button>
            <p className="muted grow" role="status">{message || status}</p>
          </form>
        )}
      </div>
      <div className="card">
        <h3>Notifications</h3>
        <p>
          {allowed === 'granted' && 'Notifications are on for this device.'}
          {allowed === 'default' && 'Turn these on to be told when 25 minutes is up and when a reminder is due.'}
          {allowed === 'denied' && 'Notifications are blocked. Allow them in your browser settings for this site.'}
          {allowed === 'unsupported' && 'On iPhone, first add FocusFlow to your Home Screen, then open it from there.'}
        </p>
        <div className="row">
          <button onClick={async () => setAllowed(await askPermission())}>Turn on</button>
          <button onClick={async () => { await askPermission(); notify('FocusFlow', 'It works!') }}>Test</button>
        </div>
        <p className="muted">Reminders work while FocusFlow is open (a background tab is fine on a laptop).</p>
      </div>
    </>
  )
}
