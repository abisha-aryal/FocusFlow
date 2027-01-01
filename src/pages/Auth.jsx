import { useState } from 'react'
import Icon from '../components/Icon'
import { completePasswordReset, login, register, resetPassword } from '../lib/sync'

export default function Auth({ onLoggedIn }) {
  const resetToken = new URLSearchParams(window.location.search).get('reset') || ''
  const [mode, setMode] = useState(resetToken ? 'reset' : 'login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const returning = localStorage.getItem('ff-returning') === 'yes'
  const finishLogin = (user) => {
    localStorage.setItem('ff-returning', 'yes')
    onLoggedIn(user)
  }

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      if (mode === 'register') {
        if (password !== confirmPassword) throw new Error('The passwords do not match.')
        finishLogin(await register({ name, email, password }))
      }
      else if (mode === 'reset') {
        if (password !== confirmPassword) throw new Error('The passwords do not match.')
        await completePasswordReset(resetToken, password)
        setPassword('')
        setConfirmPassword('')
        window.history.replaceState(null, '', window.location.pathname)
        setMode('login')
        setMessage('Your password has been updated. Log in with your new password.')
      }
      else if (mode === 'forgot') {
        await resetPassword(email)
        setMessage('If that account exists, password reset instructions have been sent.')
        setBusy(false)
        return
      } else finishLogin(await login(email, password))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not complete the request.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand-pane">
          <div className="auth-brand"><Icon name="cap" size={44} /><b>FocusFlow</b><span>Plan · Learn · Grow</span></div>
        </div>
        <div className="auth-form-pane">
          <h1>{mode === 'register' ? 'Sign Up' : mode === 'forgot' || mode === 'reset' ? 'Reset password' : 'Log In'}</h1>
          {mode === 'login' && <p className="muted">{returning ? 'Welcome back! Please log in to your account.' : 'Log in to your account.'}</p>}
          {mode === 'register' && <p className="muted">Create your FocusFlow account.</p>}
          <form onSubmit={submit}>
            {mode === 'register' && (
              <label><Icon name="person" /><input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" autoComplete="name" /></label>
            )}
            {mode !== 'reset' && (
              <label><Icon name="mail" /><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" autoComplete="email" /></label>
            )}
            {mode !== 'forgot' && (
              <label><Icon name="lock" /><input required minLength={8} type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === 'reset' ? 'New password' : 'Password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /><button className="password-visibility" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}><Icon name={showPassword ? 'eyeOff' : 'eye'} size={17} /></button></label>
            )}
            {mode === 'register' && (
              <label><Icon name="lock" /><input required minLength={8} type={showPassword ? 'text' : 'password'}
                value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm password" autoComplete="new-password" /></label>
            )}
            {mode === 'reset' && (
              <label><Icon name="lock" /><input required minLength={8} type="password" value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm new password" autoComplete="new-password" /></label>
            )}
            {mode === 'login' && <button type="button" className="auth-forgot" onClick={() => setMode('forgot')}>Forgot password?</button>}
            {message && <p className="auth-message" role="status">{message}</p>}
            <button className="primary" disabled={busy}>{busy ? 'Please wait...' : mode === 'register' ? 'Create Account' : mode === 'forgot' ? 'Send reset link' : mode === 'reset' ? 'Update password' : 'Log In'}</button>
          </form>
          {mode !== 'forgot' && mode !== 'reset' && (
            <p className="auth-switch">
              {mode === 'register' ? 'Already have an account?' : "Don't have an account?"}{' '}
              <button type="button" onClick={() => setMode(mode === 'register' ? 'login' : 'register')}>
                {mode === 'register' ? 'Log In' : 'Sign Up'}
              </button>
            </p>
          )}
          {(mode === 'forgot' || mode === 'reset') && (
            <button type="button" className="auth-back" onClick={() => setMode('login')}>Back to Log In</button>
          )}
        </div>
      </section>
    </main>
  )
}