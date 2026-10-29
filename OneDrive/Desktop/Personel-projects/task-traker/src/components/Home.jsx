// Shows the user's schedule, task filters, and weekly progress review.
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AddIcon from '@mui/icons-material/Add'
import TaskOutcomeReview from './TaskOutcomeReview'
import WeeklyReview from './WeeklyReview'

const toDateValue = (date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')

    return `${year}-${month}-${day}`
}

const getWeekStart = (date) => {
    const monday = new Date(date)
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
    return toDateValue(monday)
}

const shiftDateValue = (dateValue, days) => {
    const [year, month, day] = dateValue.split('-').map(Number)
    const date = new Date(year, month - 1, day)
    date.setDate(date.getDate() + days)
    return toDateValue(date)
}

const formatWeekRange = (startValue, endValue) => {
    const parseDate = (value) => {
        const [year, month, day] = value.split('-').map(Number)
        return new Date(year, month - 1, day)
    }
    const start = parseDate(startValue)
    const end = parseDate(endValue)
    const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
    const fullDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

    return start.getFullYear() === end.getFullYear()
        ? `${shortDate.format(start)} – ${fullDate.format(end)}`
        : `${fullDate.format(start)} – ${fullDate.format(end)}`
}

const formatTaskDay = (dateValue) => {
    const [year, month, day] = dateValue.split('-').map(Number)
    return new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(new Date(year, month - 1, day))
}

const views = [
    { id: 'all', label: 'All' },
    { id: 'today', label: 'Today' },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'completed', label: 'Completed' },
]

const Home = ({
    tasks,
    onDeleteTask,
    onUpdateTask,
    userEmail,
    onAccount,
    onLogout,
    legacyTaskCount,
    onImportLegacyTasks,
    reviews,
    onSaveReview,
}) => {
    const [activeView, setActiveView] = useState('all')
    const [today, setToday] = useState(() => toDateValue(new Date()))
    const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()))
    const [expandedDays, setExpandedDays] = useState(() => new Set())
    const location = useLocation()
    const [feedback, setFeedback] = useState(() => ({
        message: location.state?.notice ?? '',
        isError: location.state?.noticeError ?? false,
    }))
    useEffect(() => {
        const intervalId = window.setInterval(() => {
            setToday(toDateValue(new Date()))
        }, 60_000)

        return () => window.clearInterval(intervalId)
    }, [])
    // ISO dates and 24-hour HH:mm times sort correctly as strings; copy to avoid mutating state.
    const sortedTasks = [...tasks].sort((first, second) =>
        first.date.localeCompare(second.date) ||
        first.startTime.localeCompare(second.startTime)
    )
    const weekEnd = shiftDateValue(weekStart, 6)
    const currentWeekStart = getWeekStart(new Date(`${today}T00:00:00`))
    const weekTasks = sortedTasks.filter((task) =>
        task.date >= weekStart && task.date <= weekEnd
    )
    const visibleTasks = weekTasks.filter((task) => {
        const isCompleted = task.completed === true

        // Today and Upcoming are active-work views; completed tasks live in their own view.
        if (activeView === 'today') {
            return task.date === today && !isCompleted
        }
        if (activeView === 'upcoming') {
            return task.date > today && !isCompleted
        }
        if (activeView === 'completed') {
            return isCompleted
        }
        return true
    })
    const visibleDays = []
    visibleTasks.forEach((task) => {
        const lastDay = visibleDays.at(-1)
        if (lastDay?.date === task.date) {
            lastDay.tasks.push(task)
        } else {
            visibleDays.push({ date: task.date, tasks: [task] })
        }
    })
    const viewCounts = {
        all: weekTasks.length,
        today: weekTasks.filter((task) => task.date === today && task.completed !== true).length,
        upcoming: weekTasks.filter((task) => task.date > today && task.completed !== true).length,
        completed: weekTasks.filter((task) => task.completed === true).length,
    }
    const emptyHeadings = {
        all: 'No tasks to show',
        today: 'Nothing left for today',
        upcoming: 'No upcoming tasks',
        completed: 'No completed tasks',
    }
    const taskCountDescription = {
        all: 'this week',
        today: 'today',
        upcoming: 'coming up this week',
        completed: 'completed this week',
    }
    const handleCompletion = async (task, completed) => {
        let saved = false
        try {
            saved = await onUpdateTask(task.id, { completed })
        } catch (error) {
            console.error('Unable to update task completion.', error)
        }
        setFeedback({
            message: saved
                ? completed ? 'Task marked complete.' : 'Task marked as not completed.'
                : 'Your change could not be saved to your account.',
            isError: !saved,
        })
    }
    const handleDelete = async (task) => {
        if (!window.confirm(`Delete "${task.description}"? This cannot be undone.`)) {
            return
        }

        const saved = await onDeleteTask(task.id)
        setFeedback({
            message: saved
                ? 'Task deleted.'
                : 'The task could not be deleted from your account.',
            isError: !saved,
        })
    }
    const toggleDay = (date) => {
        setExpandedDays((current) => {
            const next = new Set(current)
            if (next.has(date)) {
                next.delete(date)
            } else {
                next.add(date)
            }
            return next
        })
    }

    return (
        <div className="home">
            {feedback.message && (
                <p
                    className={`success-notice${feedback.isError ? ' error' : ''}`}
                    role="status"
                    aria-live="polite"
                >
                    {feedback.message}
                </p>
            )}
            <header className="page-header">
                <div>
                    <p className="eyebrow">YOUR PERSONAL PLANNER</p>
                    <h1>Task Tracker</h1>
                    {/* <p className="page-subtitle">A little organization goes a long way.</p> */}
                    <p className="signed-in-as">Signed in as {userEmail}</p>
                </div>
                <div className="home-header-actions">
                    <button className="cancel-button" type="button" onClick={onAccount}>Account</button>
                    <button className="cancel-button" type="button" onClick={onLogout}>Log out</button>
                    <Link className="add-task" to="/schedule">
                        <AddIcon aria-hidden="true" />
                        <span>Add a task</span>
                    </Link>
                </div>
            </header>
            {legacyTaskCount > 0 && (
                <div className="import-notice" role="status">
                    <span>
                        Found {legacyTaskCount} task{legacyTaskCount === 1 ? '' : 's'} saved in this browser.
                    </span>
                    <button className="text-action" type="button" onClick={onImportLegacyTasks}>
                        Import to this account
                    </button>
                </div>
            )}
            <section className="task-card" aria-label="Your tasks">
                <div className="card-heading">
                    <div>
                        <h2>Your schedule</h2>
                        <p>
                            {visibleTasks.length} task{visibleTasks.length === 1 ? '' : 's'} {taskCountDescription[activeView]}
                        </p>
                    </div>
                </div>
                <nav className="week-navigator" aria-label="Choose schedule week">
                    <button
                        className="week-nav-button"
                        type="button"
                        onClick={() => setWeekStart((current) => shiftDateValue(current, -7))}
                    >
                        Previous week
                    </button>
                    <div className="week-navigator-current">
                        <span>{formatWeekRange(weekStart, weekEnd)}</span>
                        {weekStart !== currentWeekStart && (
                            <button
                                className="this-week-button"
                                type="button"
                                onClick={() => setWeekStart(currentWeekStart)}
                            >
                                This week
                            </button>
                        )}
                    </div>
                    <button
                        className="week-nav-button"
                        type="button"
                        onClick={() => setWeekStart((current) => shiftDateValue(current, 7))}
                    >
                        Next week
                    </button>
                </nav>
                <nav className="task-filters" aria-label="Filter tasks">
                    {views.map(({ id, label }) => (
                        <button
                            key={id}
                            className={`filter-button${activeView === id ? ' active' : ''}`}
                            type="button"
                            aria-pressed={activeView === id}
                            onClick={() => setActiveView(id)}
                        >
                            {label}
                            <span>{viewCounts[id]}</span>
                        </button>
                    ))}
                </nav>
                {visibleTasks.length > 0 ? (
                    <>
                        <div className="table-scroll">
                            <table className="task-table">
                                <thead>
                                    <tr>
                                        <th scope="col">Done</th>
                                        <th>Date</th>
                                        <th>Start</th>
                                        <th>End</th>
                                        <th>Task</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                {visibleDays.map(({ date, tasks: dayTasks }) => {
                                    const isExpanded = expandedDays.has(date)
                                    return (
                                        <tbody key={date}>
                                            <tr className="task-day-row">
                                                <th colSpan={6} scope="rowgroup">
                                                    <button
                                                        className="task-day-toggle"
                                                        type="button"
                                                        aria-expanded={isExpanded}
                                                        onClick={() => toggleDay(date)}
                                                    >
                                                        <span className="task-day-name">{formatTaskDay(date)}</span>
                                                        <span className="task-day-count">
                                                            {dayTasks.length} task{dayTasks.length === 1 ? '' : 's'}
                                                        </span>
                                                        <span className="task-day-indicator" aria-hidden="true">
                                                            {isExpanded ? '−' : '+'}
                                                        </span>
                                                    </button>
                                                </th>
                                            </tr>
                                            {isExpanded && dayTasks.map((task) => (
                                                <tr className={task.completed ? 'completed-task' : ''} key={task.id}>
                                                    <td>
                                                        <input
                                                            className="completion-checkbox"
                                                            type="checkbox"
                                                            checked={task.completed === true}
                                                            onChange={(event) => handleCompletion(task, event.target.checked)}
                                                            aria-label={`${task.completed ? 'Mark incomplete' : 'Mark complete'}: ${task.description}`}
                                                        />
                                                    </td>
                                                    <td className="task-date">{task.date}</td>
                                                    <td>{task.startTime}</td>
                                                    <td>{task.endTime}</td>
                                                    <td className="task-description">
                                                        {task.description}
                                                        <TaskOutcomeReview
                                                            task={task}
                                                            today={today}
                                                            onUpdateTask={onUpdateTask}
                                                            onFeedback={setFeedback}
                                                        />
                                                    </td>
                                                    <td className="task-actions">
                                                        {task.date < today
                                                            ? <span>Past task</span>
                                                            : (
                                                                <Link
                                                                    className="text-action"
                                                                    to={`/schedule/${task.id}`}
                                                                >
                                                                    Edit
                                                                </Link>
                                                            )}
                                                        <button
                                                            className="text-action delete-action"
                                                            type="button"
                                                            onClick={() => handleDelete(task)}
                                                            aria-label={`Delete task: ${task.description}`}
                                                        >
                                                            Delete
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    )
                                })}
                            </table>
                        </div>
                        <ul className="mobile-task-list" aria-label="Your tasks">
                            {visibleDays.map(({ date, tasks: dayTasks }) => {
                                const isExpanded = expandedDays.has(date)
                                return (
                                    <li className="mobile-task-day" key={date}>
                                        <button
                                            className="task-day-toggle mobile-task-day-toggle"
                                            type="button"
                                            aria-expanded={isExpanded}
                                            onClick={() => toggleDay(date)}
                                        >
                                            <span className="task-day-name">{formatTaskDay(date)}</span>
                                            <span className="task-day-count">
                                                {dayTasks.length} task{dayTasks.length === 1 ? '' : 's'}
                                            </span>
                                            <span className="task-day-indicator" aria-hidden="true">
                                                {isExpanded ? '−' : '+'}
                                            </span>
                                        </button>
                                        {isExpanded && (
                                            <ul className="mobile-task-day-list">
                                                {dayTasks.map((task) => (
                                                    <li
                                                        className={`mobile-task-card${task.completed ? ' completed-task' : ''}`}
                                                        key={task.id}
                                                    >
                                                        <div className="mobile-task-heading">
                                                            <input
                                                                className="completion-checkbox"
                                                                type="checkbox"
                                                                checked={task.completed === true}
                                                                onChange={(event) => handleCompletion(task, event.target.checked)}
                                                                aria-label={`${task.completed ? 'Mark incomplete' : 'Mark complete'}: ${task.description}`}
                                                            />
                                                            <time className="mobile-task-date" dateTime={task.date}>{task.date}</time>
                                                            <span className="mobile-task-time">{task.startTime}–{task.endTime}</span>
                                                        </div>
                                                        <p className="mobile-task-description">{task.description}</p>
                                                        <TaskOutcomeReview
                                                            task={task}
                                                            today={today}
                                                            onUpdateTask={onUpdateTask}
                                                            onFeedback={setFeedback}
                                                        />
                                                        <div className="mobile-task-actions">
                                                            {task.date < today
                                                                ? <span>Past task</span>
                                                                : <Link className="text-action" to={`/schedule/${task.id}`}>Edit</Link>}
                                                            <button
                                                                className="text-action delete-action"
                                                                type="button"
                                                                onClick={() => handleDelete(task)}
                                                                aria-label={`Delete task: ${task.description}`}
                                                            >
                                                                Delete
                                                            </button>
                                                        </div>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </li>
                                )
                            })}
                        </ul>
                    </>
                ) : (
                    <div className="empty-state">
                        <span className="empty-state-icon" aria-hidden="true">📝</span>
                        <h3>
                            {tasks.length === 0
                                ? 'A fresh start'
                                : weekTasks.length === 0
                                  ? 'No tasks this week'
                                  : emptyHeadings[activeView]}
                        </h3>
                        <p>
                            {tasks.length === 0
                                ? 'Add a task to get things moving.'
                                : weekTasks.length === 0
                                  ? 'Choose another week or add a task to this one.'
                                : activeView === 'completed'
                                  ? 'Tasks you complete will show up here.'
                                  : 'Try another view or add a task to your schedule.'}
                        </p>
                        {(tasks.length === 0 || weekTasks.length === 0) && (
                            <Link className="empty-state-link" to="/schedule">
                                {tasks.length === 0 ? 'Create your first task' : 'Add a task'}
                            </Link>
                        )}
                    </div>
                )}
            </section>
            <WeeklyReview tasks={tasks} reviews={reviews} onSaveReview={onSaveReview} />
            <footer className="page-footer">One thing at a time. You’ve got this.</footer>
        </div>
    )
}

export default Home