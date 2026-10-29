// Provides the form for creating or editing a scheduled task.
import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'

const toDateValue = (date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

const ScheduleTask = ({ tasks, onAddTask, onUpdateTask }) => {
  const navigate = useNavigate()
  const { taskId } = useParams()
  const task = tasks.find((currentTask) => String(currentTask.id) === taskId)
  const [today] = useState(() => new Date())
  const [todayValue, setTodayValue] = useState(() => toDateValue(new Date()))
  const [dates, setDates] = useState(() => task?.date ?? toDateValue(today))
  const [startTime, setStartTime] = useState(() => task?.startTime ?? '09:00')
  const [endTime, setEndTime] = useState(() => task?.endTime ?? '10:00')
  const [description, setDescription] = useState(() => task?.description ?? '')
  const [timeError, setTimeError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setTodayValue(toDateValue(new Date()))
    }, 60_000)

    return () => window.clearInterval(intervalId)
  }, [])

  useEffect(() => {
    const nextDates = task?.date ?? toDateValue(today)
    const nextStartTime = task?.startTime ?? '09:00'
    const nextEndTime = task?.endTime ?? '10:00'
    const nextDescription = task?.description ?? ''

    setDates(nextDates)
    setStartTime(nextStartTime)
    setEndTime(nextEndTime)
    setDescription(nextDescription)
    setTimeError('')
    setIsSubmitting(false)
  }, [task, today])

  // Half-open interval comparison allows one task to end exactly when the next begins.
  const conflictingTasks = tasks.filter((currentTask) =>
    currentTask.id !== task?.id &&
    currentTask.completed !== true &&
    currentTask.date === dates &&
    startTime < currentTask.endTime &&
    endTime > currentTask.startTime
  )

  if (taskId && !task) {
    return <Navigate to="/" replace />
  }

  if (task && task.date < todayValue) {
    return (
      <div className="schedule-page">
        <Link className="back-link" to="/">← Back to your schedule</Link>
        <section className="schedule-card">
          <p className="eyebrow">TASK SCHEDULE LOCKED</p>
          <h1>This task is in the past</h1>
          <p className="schedule-intro">
            Its date, time, and description can no longer be changed. You can still update its outcome or reflection from your schedule.
          </p>
        </section>
      </div>
    )
  }

  const handleDescription = (event) => {
    setDescription(event.target.value)
  }

  const handleScheduleChange = (event, updateValue) => {
    updateValue(event.target.value)
    setTimeError('')
  }

  const handleDate = (event) => {
    setDates(event.target.value)
    setTimeError('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setTimeError('')

    if (task?.date < toDateValue(new Date())) {
      setTimeError('Past task schedules can no longer be changed.')
      return
    }

    const cleanedDescription = description.trim()
    if (!cleanedDescription) {
      setTimeError('Task description is required.')
      return
    }

    if (endTime <= startTime) {
      setTimeError('End time must be later than start time.')
      return
    }

    setIsSubmitting(true)
    const taskDetails = {
      date: dates,
      startTime,
      endTime,
      description: cleanedDescription,
    }

    let saved = false
    try {
      saved = task
        ? await onUpdateTask(task.id, taskDetails)
        : await onAddTask(taskDetails)
    } catch (error) {
      console.error('Unable to save task.', error)
      setTimeError('Could not save this task. Please try again.')
      setIsSubmitting(false)
      return
    }
    if (!saved) {
      setTimeError('Could not save this task. Please try again.')
      setIsSubmitting(false)
      return
    }

    navigate('/', {
      state: {
        notice: task ? 'Task updated.' : 'Task added.',
      },
    })
  }

  return (
    <div className="schedule-page">
      <Link className="back-link" to="/">← Back to your schedule</Link>
      <section className="schedule-card">
        <p className="eyebrow">{task ? 'YOUR TASK, YOUR WAY' : 'MAKE TIME FOR WHAT MATTERS'}</p>
        <h1>{task ? 'Edit your task' : 'Plan a task'}</h1>
        <p className="schedule-intro">Choose a time, give it a name, and make it happen.</p>
        <form className="schedule-form" onSubmit={handleSubmit}>
          <label className="form-field">
            <span>Date</span>
            <input
              type="date"
              aria-label="Task date"
              required
              min={todayValue}
              value={dates}
              onChange={handleDate}
            />
          </label>
          <div className="form-row">
            <label className="form-field">
              <span>Starts at</span>
              <input
                type="time"
                step="900"
                aria-label="Start time"
                required
                value={startTime}
                onChange={(event) => handleScheduleChange(event, setStartTime)}
              />
            </label>
            <label className="form-field">
              <span>Ends at</span>
              <input
                type="time"
                step="900"
                aria-label="End time"
                required
                value={endTime}
                onChange={(event) => handleScheduleChange(event, setEndTime)}
              />
            </label>
          </div>
          <label className="form-field">
            <span>What are you working on?</span>
            <textarea
              aria-label="Task description"
              placeholder="e.g. Finish the project proposal"
              required
              value={description}
              onChange={handleDescription}
              rows={4}
            />
          </label>
          {timeError && <p className="form-error" role="alert">{timeError}</p>}
          {conflictingTasks.length > 0 && (
            <div className="conflict-notice" role="status">
              <strong>This time overlaps another task.</strong>
              <ul>
                {conflictingTasks.map((conflictingTask) => (
                  <li key={conflictingTask.id}>
                    {conflictingTask.startTime}–{conflictingTask.endTime}: {conflictingTask.description}
                  </li>
                ))}
              </ul>
              You can still save if this overlap is intentional.
            </div>
          )}
          <div className="form-actions">
            <Link className="cancel-button" to="/">Cancel</Link>
            <button className="submit-button" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : task ? 'Save changes' : 'Add task'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default ScheduleTask
