import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AddIcon from '@mui/icons-material/Add'

const toDateValue = (date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')

    return `${year}-${month}-${day}`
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
}) => {
    const [activeView, setActiveView] = useState('all')
    const [today] = useState(() => toDateValue(new Date()))
    const location = useLocation()
    const [feedback, setFeedback] = useState(() => ({
        message: location.state?.notice ?? '',
        isError: location.state?.noticeError ?? false,
    }))
    // ISO dates and 24-hour HH:mm times sort correctly as strings; copy to avoid mutating state.
    const sortedTasks = [...tasks].sort((first, second) =>
        first.date.localeCompare(second.date) ||
        first.startTime.localeCompare(second.startTime)
    )
    const visibleTasks = sortedTasks.filter((task) => {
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
    const viewCounts = {
        all: tasks.length,
        today: tasks.filter((task) => task.date === today && task.completed !== true).length,
        upcoming: tasks.filter((task) => task.date > today && task.completed !== true).length,
        completed: tasks.filter((task) => task.completed === true).length,
    }
    const emptyHeadings = {
        all: 'No tasks to show',
        today: 'Nothing left for today',
        upcoming: 'No upcoming tasks',
        completed: 'No completed tasks',
    }
    const handleCompletion = async (task, completed) => {
        const saved = await onUpdateTask(task.id, { completed })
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
                            {visibleTasks.length === 1
                                ? '1 task'
                                : `${visibleTasks.length} tasks`}
                            {activeView === 'all' ? ' planned' : ` in ${views.find((view) => view.id === activeView).label.toLowerCase()}`}
                        </p>
                    </div>
                </div>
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
                                <tbody>
                                    {visibleTasks.map((task) => (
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
                                            <td className="task-description">{task.description}</td>
                                            <td className="task-actions">
                                                <Link
                                                    className="text-action"
                                                    to={`/schedule/${task.id}`}
                                                >
                                                    Edit
                                                </Link>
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
                            </table>
                        </div>
                        <ul className="mobile-task-list" aria-label="Your tasks">
                            {visibleTasks.map((task) => (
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
                                    <div className="mobile-task-actions">
                                        <Link className="text-action" to={`/schedule/${task.id}`}>Edit</Link>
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
                    </>
                ) : (
                    <div className="empty-state">
                        <span className="empty-state-icon" aria-hidden="true">📝</span>
                        <h3>{tasks.length === 0 ? 'A fresh start' : emptyHeadings[activeView]}</h3>
                        <p>
                            {tasks.length === 0
                                ? 'Add a task to get things moving.'
                                : activeView === 'completed'
                                  ? 'Tasks you complete will show up here.'
                                  : 'Try another view or add a task to your schedule.'}
                        </p>
                        {tasks.length === 0 && (
                            <Link className="empty-state-link" to="/schedule">Create your first task</Link>
                        )}
                    </div>
                )}
            </section>
            <footer className="page-footer">One thing at a time. You’ve got this.</footer>
        </div>
    )
}

export default Home