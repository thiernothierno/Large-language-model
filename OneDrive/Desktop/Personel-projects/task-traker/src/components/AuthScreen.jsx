import { useEffect, useState } from 'react'

const AuthScreen = ({ client, session, recoveryMode, onPasswordUpdated, onClose, onSignOut }) => {
  const [mode, setMode] = useState(() =>
    recoveryMode ? 'set-password' : session ? 'account' : 'sign-in'
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [recoveryEmail, setRecoveryEmail] = useState('')
  const [verificationCode, setVerificationCode] = useState('')
  const [profileLoading, setProfileLoading] = useState(Boolean(session))
  const [profileRecoveryEmail, setProfileRecoveryEmail] = useState('')
  const [isChangingRecoveryEmail, setIsChangingRecoveryEmail] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!session) return
    let active = true
    client
      .from('profiles')
      .select('recovery_email, recovery_email_verified_at')
      .eq('user_id', session.user.id)
      .maybeSingle()
      .then(({ data, error: profileError }) => {
        if (!active) return
        if (profileError) {
          setError(`Could not load recovery email settings: ${profileError.message}`)
        } else {
          setProfileRecoveryEmail(data?.recovery_email_verified_at ? data.recovery_email : '')
        }
        setProfileLoading(false)
      })
      .catch((profileError) => {
        if (!active) return
        setError(`Could not load recovery email settings: ${profileError.message}`)
        setProfileLoading(false)
      })
    return () => {
      active = false
    }
  }, [client, session])

  const changeMode = (nextMode) => {
    setMode(nextMode)
    setMessage('')
    setError('')
  }

  const getRequestErrorMessage = (requestError) => {
    if (requestError instanceof TypeError && requestError.message.toLowerCase().includes('fetch')) {
      return 'Could not connect to Supabase. Verify the project URL in .env.local, check your internet or VPN, then restart the Vite dev server.'
    }
    return requestError.message || 'Something went wrong. Please try again.'
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')

    try {
      if (mode === 'sign-in') {
        const { error: authError } = await client.auth.signInWithPassword({ email, password })
        if (authError) throw authError
      } else if (mode === 'sign-up') {
        // Supabase sends confirmation when enabled; passwords are never stored by this app.
        const { data, error: authError } = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        })
        if (authError) throw authError
        setMessage(data.session
          ? 'Your account is ready. Add a verified recovery email in account settings.'
          : 'Check your inbox to confirm your email, then sign in and add a recovery email.')
        setMode('sign-in')
      } else if (mode === 'forgot-password') {
        const { error: authError } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        })
        if (authError) throw authError
        setMessage('If an account uses that email, password reset instructions will be sent shortly.')
      } else if (mode === 'recover-account') {
        // The server returns the same response whether or not a recovery email is registered.
        const { data, error: invokeError } = await client.functions.invoke('recover-account', {
          body: { recoveryEmail },
        })
        if (invokeError) throw invokeError
        setMessage(data.message)
      } else if (mode === 'set-password') {
        if (password.length < 8) {
          throw new Error('Use a password with at least 8 characters.')
        }
        const { error: authError } = await client.auth.updateUser({ password })
        if (authError) throw authError
        setPassword('')
        setMessage('Your password has been updated.')
        onPasswordUpdated()
      }
    } catch (submitError) {
      setError(getRequestErrorMessage(submitError))
    } finally {
      setBusy(false)
    }
  }

  const sendRecoveryCode = async () => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { data, error: invokeError } = await client.functions.invoke('manage-recovery-email', {
        body: { action: 'send-code', email: recoveryEmail },
      })
      if (invokeError) throw invokeError
      setMessage(data.message)
      setMode('verify-recovery-email')
    } catch (sendError) {
      setError(sendError.message || 'Could not send a verification code.')
    } finally {
      setBusy(false)
    }
  }

  const verifyRecoveryCode = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { data, error: invokeError } = await client.functions.invoke('manage-recovery-email', {
        body: {
          action: 'verify-code',
          email: recoveryEmail,
          code: verificationCode,
        },
      })
      if (invokeError) throw invokeError
      setProfileRecoveryEmail(recoveryEmail.trim().toLowerCase())
      setVerificationCode('')
      setMode('account')
      setMessage(data.message)
    } catch (verifyError) {
      setError(verifyError.message || 'Could not verify that code.')
    } finally {
      setBusy(false)
    }
  }

  const handleSignOut = async () => {
    setBusy(true)
    setError('')
    try {
      const signOutError = await onSignOut()
      if (signOutError) setError(signOutError)
      else setMode('sign-in')
    } catch (signOutError) {
      setError(signOutError.message || 'Could not log out.')
    }
    setBusy(false)
  }

  const isAuthenticated = Boolean(session)
  const title = mode === 'sign-in'
    ? 'Welcome back'
    : mode === 'sign-up'
      ? 'Create your account'
      : mode === 'forgot-password'
        ? 'Reset your password'
        : mode === 'recover-account'
          ? 'Find your account'
          : mode === 'set-password'
            ? 'Choose a new password'
            : mode === 'verify-recovery-email'
              ? 'Verify your recovery email'
              : 'Account settings'

  return (
    <main className="auth-page">
      <section className="auth-card">
        <p className="eyebrow">YOUR PERSONAL PLANNER</p>
        <h1>{title}</h1>
        <p className="auth-intro">
          {isAuthenticated
            ? `Signed in as ${session.user.email}`
            : 'Sign in to access your private task schedule.'}
        </p>
        {message && <p className="auth-message" role="status">{message}</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}

        {isAuthenticated && mode === 'account' && (
          <div className="auth-settings">
            <div className="auth-account-actions">
              <button className="auth-link" type="button" onClick={onClose}>Back to tasks</button>
              <button className="auth-link" type="button" disabled={busy} onClick={handleSignOut}>Log out</button>
            </div>
            <h2>Recovery email</h2>
            {profileLoading ? (
              <p>Loading account settings…</p>
            ) : profileRecoveryEmail && !isChangingRecoveryEmail ? (
              <>
                <p>Verified recovery address: <strong>{profileRecoveryEmail}</strong></p>
                <button className="auth-link" type="button" onClick={() => setIsChangingRecoveryEmail(true)}>
                  Change recovery email
                </button>
              </>
            ) : (
              <>
                <p>
                  {profileRecoveryEmail
                    ? 'Verify the new address before it replaces your current recovery email.'
                    : 'Add a second email address so you can recover your account if you forget your login email.'}
                </p>
                <label className="form-field">
                  <span>Recovery email</span>
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={recoveryEmail}
                    onChange={(event) => setRecoveryEmail(event.target.value)}
                  />
                </label>
                <button className="submit-button" type="button" disabled={busy || !recoveryEmail} onClick={sendRecoveryCode}>
                  {busy ? 'Sending…' : 'Send verification code'}
                </button>
                {profileRecoveryEmail && (
                  <button className="auth-link" type="button" onClick={() => setIsChangingRecoveryEmail(false)}>
                    Keep current recovery email
                  </button>
                )}
              </>
            )}
            <div className="auth-actions">
              <button className="cancel-button" type="button" onClick={() => changeMode('set-password')}>Change password</button>
            </div>
          </div>
        )}

        {isAuthenticated && mode === 'verify-recovery-email' && (
          <form className="auth-form" onSubmit={verifyRecoveryCode}>
            <p>Enter the six-digit code sent to <strong>{recoveryEmail}</strong>.</p>
            <label className="form-field">
              <span>Verification code</span>
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={verificationCode}
                onChange={(event) => setVerificationCode(event.target.value)}
              />
            </label>
            <button className="submit-button" type="submit" disabled={busy}>
              {busy ? 'Verifying…' : 'Verify recovery email'}
            </button>
            <button className="auth-link" type="button" onClick={() => changeMode('account')}>Back to account settings</button>
          </form>
        )}

        {isAuthenticated && mode === 'set-password' && (
          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="form-field">
              <span>New password</span>
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <button className="submit-button" type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Update password'}
            </button>
            <button className="auth-link" type="button" onClick={() => changeMode('account')}>Back to account settings</button>
          </form>
        )}

        {!isAuthenticated && mode !== 'recover-account' && (
          <form className="auth-form" onSubmit={handleSubmit}>
            {(mode === 'sign-in' || mode === 'sign-up' || mode === 'forgot-password') && (
              <label className="form-field">
                <span>Email</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
            )}
            {(mode === 'sign-in' || mode === 'sign-up') && (
              <label className="form-field">
                <span>Password</span>
                <input
                  type="password"
                  autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                  minLength={mode === 'sign-up' ? 8 : undefined}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
            )}
            {mode === 'set-password' && (
              <label className="form-field">
                <span>New password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
            )}
            <button className="submit-button" type="submit" disabled={busy}>
              {busy
                ? 'Please wait…'
                : mode === 'sign-in'
                  ? 'Sign in'
                  : mode === 'sign-up'
                    ? 'Create account'
                    : mode === 'forgot-password'
                      ? 'Send reset email'
                      : 'Update password'}
            </button>
            {mode === 'sign-in' && (
              <>
                <button className="auth-link" type="button" onClick={() => changeMode('forgot-password')}>Forgot password?</button>
                <button className="auth-link" type="button" onClick={() => changeMode('recover-account')}>Forgot login email?</button>
                <p className="auth-switch">New here? <button className="auth-link inline" type="button" onClick={() => changeMode('sign-up')}>Create an account</button></p>
              </>
            )}
            {(mode === 'sign-up' || mode === 'forgot-password') && (
              <button className="auth-link" type="button" onClick={() => changeMode('sign-in')}>Back to sign in</button>
            )}
          </form>
        )}

        {!isAuthenticated && mode === 'recover-account' && (
          <form className="auth-form" onSubmit={handleSubmit}>
            <p>Enter the verified recovery email linked to your account. We’ll send a secure sign-in email if it matches.</p>
            <label className="form-field">
              <span>Recovery email</span>
              <input
                type="email"
                autoComplete="email"
                required
                value={recoveryEmail}
                onChange={(event) => setRecoveryEmail(event.target.value)}
              />
            </label>
            <button className="submit-button" type="submit" disabled={busy}>
              {busy ? 'Sending…' : 'Send recovery instructions'}
            </button>
            <button className="auth-link" type="button" onClick={() => changeMode('sign-in')}>Back to sign in</button>
          </form>
        )}

        {isAuthenticated && mode !== 'account' && mode !== 'verify-recovery-email' && mode !== 'set-password' && (
          <button className="auth-link" type="button" onClick={onClose}>Back to tasks</button>
        )}
      </section>
    </main>
  )
}

export default AuthScreen
