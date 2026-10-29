// Coordinates authentication, routes, and the task-data hook for the app screens.
import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AuthScreen from './components/AuthScreen'
import Home from './components/Home'
import ScheduleTask from './components/ScheduleTask'
import useTaskData from './hooks/useTaskData'
import { supabase, supabaseConfigError } from './lib/supabase'
import './App.css'

const AppContent = () => {
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [recoveryMode, setRecoveryMode] = useState(() =>
    window.location.pathname === '/reset-password' ||
    window.location.hash.includes('type=recovery') ||
    new URLSearchParams(window.location.search).get('type') === 'recovery'
  )
  const [accountOpen, setAccountOpen] = useState(false)
  const [appError, setAppError] = useState('')

  useEffect(() => {
    if (!supabase) return undefined

    let active = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      setAuthReady(true)
      if (event === 'SIGNED_IN') setAppError('')
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true)
    })

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) setAppError(`Could not restore your sign-in: ${error.message}`)
      setSession(data.session)
      setAuthReady(true)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const userId = session?.user.id
  const taskData = useTaskData(userId)

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) {
      console.error('Unable to log out.', error)
      setAppError(`Could not log out: ${error.message}`)
      return error.message
    }
    setSession(null)
    setAccountOpen(false)
    setRecoveryMode(false)
    setAppError('')
    return ''
  }

  if (supabaseConfigError) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <p className="eyebrow">TASK TRACKER SETUP</p>
          <h1>Connect your Supabase project</h1>
          <p className="auth-error" role="alert">{supabaseConfigError}</p>
        </section>
      </main>
    )
  }

  if (!authReady) {
    return <main className="auth-page"><p>Checking your session…</p></main>
  }

  if (!session || recoveryMode || accountOpen) {
    return (
      <AuthScreen
        client={supabase}
        session={session}
        recoveryMode={recoveryMode}
        onPasswordUpdated={() => {
          setRecoveryMode(false)
          setAccountOpen(true)
        }}
        onClose={() => {
          setRecoveryMode(false)
          setAccountOpen(false)
        }}
        onSignOut={handleLogout}
      />
    )
  }

  return (
    <>
      {(appError || taskData.error) && (
        <div className="storage-notice" role="alert">{appError || taskData.error}</div>
      )}
      {taskData.isLoading ? (
        <main className="auth-page"><p>Loading your tasks…</p></main>
      ) : (
        <Routes>
          <Route
            path="/"
            element={
              <Home
                tasks={taskData.tasks}
                onDeleteTask={taskData.removeTask}
                onUpdateTask={taskData.updateTask}
                reviews={taskData.reviews}
                onSaveReview={taskData.saveReview}
                userEmail={session.user.email}
                onAccount={() => setAccountOpen(true)}
                onLogout={handleLogout}
                legacyTaskCount={taskData.legacyTasks.length}
                onImportLegacyTasks={taskData.importLegacyTasks}
              />
            }
          />
          <Route
            path="/schedule"
            element={
              <ScheduleTask
                tasks={taskData.tasks}
                onAddTask={taskData.addTask}
                onUpdateTask={taskData.updateTask}
              />
            }
          />
          <Route
            path="/schedule/:taskId"
            element={
              <ScheduleTask
                tasks={taskData.tasks}
                onAddTask={taskData.addTask}
                onUpdateTask={taskData.updateTask}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </>
  )
}

const App = () => (
  <BrowserRouter>
    <AppContent />
  </BrowserRouter>
)

export default App
