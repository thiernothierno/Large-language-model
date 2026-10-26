import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AuthScreen from './components/AuthScreen'
import Home from './components/Home'
import ScheduleTask from './components/ScheduleTask'
import { supabase, supabaseConfigError } from './lib/supabase'
import './App.css'

const LEGACY_STORAGE_KEY = 'task-tracker-tasks'

// Keep the old browser-only task format separate from authenticated database rows.
const isTask = (task) =>
  task !== null &&
  typeof task === 'object' &&
  typeof task.date === 'string' &&
  typeof task.startTime === 'string' &&
  typeof task.endTime === 'string' &&
  typeof task.description === 'string'

// Convert Postgres column names and time values into the shape used by React components.
const mapTask = (row) => ({
  id: row.id,
  date: row.date,
  startTime: row.start_time.slice(0, 5),
  endTime: row.end_time.slice(0, 5),
  description: row.description,
  completed: row.completed,
})

const AppContent = () => {
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [recoveryMode, setRecoveryMode] = useState(() =>
    window.location.pathname === '/reset-password' ||
    window.location.hash.includes('type=recovery') ||
    new URLSearchParams(window.location.search).get('type') === 'recovery'
  )
  const [accountOpen, setAccountOpen] = useState(false)
  const [tasks, setTasks] = useState([])
  const [loadedUserId, setLoadedUserId] = useState(null)
  const [appError, setAppError] = useState('')
  const [legacyTasks, setLegacyTasks] = useState([])

  useEffect(() => {
    if (!supabase) return undefined

    let active = true
    // Supabase owns the session; clear cached tasks whenever the active identity changes.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return
      setSession(nextSession)
      setAuthReady(true)
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'INITIAL_SESSION') {
        setTasks([])
        setLoadedUserId(null)
      }
      if (event === 'SIGNED_IN') setAppError('')
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true)
      }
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
  const taskLoading = Boolean(userId && loadedUserId !== userId)
  useEffect(() => {
    if (!userId || !supabase) return undefined

    let active = true
    // RLS scopes this request to the current user; the userId dependency prevents showing a prior user's tasks.
    supabase
      .from('tasks')
      .select('id, date, start_time, end_time, description, completed')
      .order('date')
      .order('start_time')
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          console.error('Unable to load account tasks.', error)
          setAppError(`Could not load your tasks: ${error.message}`)
          setTasks([])
        } else {
          setTasks(data.map(mapTask))
          setAppError('')
        }

        try {
          const saved = window.localStorage.getItem(LEGACY_STORAGE_KEY)
          const parsed = saved ? JSON.parse(saved) : []
          setLegacyTasks(Array.isArray(parsed) && parsed.every(isTask) ? parsed : [])
        } catch (error) {
          console.error('Unable to read tasks saved in this browser.', error)
          setAppError('Tasks saved in this browser could not be read for import.')
        }
        setLoadedUserId(userId)
      })

    return () => {
      active = false
    }
  }, [userId])

  const handleAddTask = async (task) => {
    const { data, error } = await supabase
      .from('tasks')
      .insert({
        user_id: session.user.id,
        date: task.date,
        start_time: task.startTime,
        end_time: task.endTime,
        description: task.description,
      })
      .select('id, date, start_time, end_time, description, completed')
      .single()

    if (error) {
      console.error('Unable to add task.', error)
      setAppError(`Could not save task: ${error.message}`)
      return false
    }
    setTasks((currentTasks) => [...currentTasks, mapTask(data)])
    setAppError('')
    return true
  }

  const handleUpdateTask = async (id, updatedTask) => {
    const changes = {}
    if (updatedTask.date !== undefined) changes.date = updatedTask.date
    if (updatedTask.startTime !== undefined) changes.start_time = updatedTask.startTime
    if (updatedTask.endTime !== undefined) changes.end_time = updatedTask.endTime
    if (updatedTask.description !== undefined) changes.description = updatedTask.description
    if (updatedTask.completed !== undefined) changes.completed = updatedTask.completed

    const { data, error } = await supabase
      .from('tasks')
      .update(changes)
      .eq('id', id)
      .select('id, date, start_time, end_time, description, completed')
      .single()
    if (error) {
      console.error('Unable to update task.', error)
      setAppError(`Could not update task: ${error.message}`)
      return false
    }
    setTasks((currentTasks) =>
      currentTasks.map((task) => task.id === id ? mapTask(data) : task)
    )
    setAppError('')
    return true
  }

  const handleDeleteTask = async (id) => {
    const { error } = await supabase
      .from('tasks')
      .delete()
      .eq('id', id)
    if (error) {
      console.error('Unable to delete task.', error)
      setAppError(`Could not delete task: ${error.message}`)
      return false
    }
    setTasks((currentTasks) => currentTasks.filter((task) => task.id !== id))
    setAppError('')
    return true
  }

  const handleImportLegacyTasks = async () => {
    const rows = legacyTasks.map((task) => ({
      user_id: session.user.id,
      date: task.date,
      start_time: task.startTime,
      end_time: task.endTime,
      description: task.description,
      completed: task.completed === true,
    }))
    const { data, error } = await supabase
      .from('tasks')
      .insert(rows)
      .select('id, date, start_time, end_time, description, completed')

    if (error) {
      console.error('Unable to import browser tasks.', error)
      setAppError(`Could not import saved tasks: ${error.message}`)
      return
    }
    setTasks((currentTasks) => [...currentTasks, ...data.map(mapTask)])
    try {
      // Remove the old copy only after the database confirms the import succeeded.
      window.localStorage.removeItem(LEGACY_STORAGE_KEY)
    } catch (storageError) {
      console.error('Imported tasks but could not remove the browser copy.', storageError)
    }
    setLegacyTasks([])
    setAppError('')
  }

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) {
      console.error('Unable to log out.', error)
      setAppError(`Could not log out: ${error.message}`)
      return error.message
    }
    setSession(null)
    setTasks([])
    setLoadedUserId(null)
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
      {appError && <div className="storage-notice" role="alert">{appError}</div>}
      {taskLoading ? (
        <main className="auth-page"><p>Loading your tasks…</p></main>
      ) : (
        <Routes>
          <Route
            path="/"
            element={
              <Home
                tasks={tasks}
                onDeleteTask={handleDeleteTask}
                onUpdateTask={handleUpdateTask}
                userEmail={session.user.email}
                onAccount={() => setAccountOpen(true)}
                onLogout={handleLogout}
                legacyTaskCount={legacyTasks.length}
                onImportLegacyTasks={handleImportLegacyTasks}
              />
            }
          />
          <Route
            path="/schedule"
            element={
              <ScheduleTask
                tasks={tasks}
                onAddTask={handleAddTask}
                onUpdateTask={handleUpdateTask}
              />
            }
          />
          <Route
            path="/schedule/:taskId"
            element={
              <ScheduleTask
                tasks={tasks}
                onAddTask={handleAddTask}
                onUpdateTask={handleUpdateTask}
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
