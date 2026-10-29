// Summarizes one week's due tasks and stores the user's adjustment for that week.
import { useState } from 'react'

const toDateValue = (date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

const parseDate = (value) => new Date(`${value}T00:00:00`)

const getWeekStart = (date) => {
    const monday = new Date(date)
    monday.setHours(0, 0, 0, 0)
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
    return monday
}

const addDays = (date, amount) => {
    const result = new Date(date)
    result.setDate(result.getDate() + amount)
    return result
}

const reasonLabels = {
    underestimated_time: 'Underestimated time',
    low_energy: 'Low energy',
    unexpected_interruption: 'Unexpected interruption',
    task_too_large: 'Task was too large',
    other: 'Other',
}

const WeeklyReview = ({ tasks, reviews, onSaveReview }) => {
    const [weekStart, setWeekStart] = useState(() => toDateValue(getWeekStart(new Date())))
    const [expandedDays, setExpandedDays] = useState(() => new Set())
    const [adjustment, setAdjustment] = useState('')
    const [isSaving, setIsSaving] = useState(false)
    const [feedback, setFeedback] = useState('')
    const [feedbackIsError, setFeedbackIsError] = useState(false)
    const weekEnd = toDateValue(addDays(parseDate(weekStart), 6))
    const [today] = useState(() => toDateValue(new Date()))
    const dueTasks = tasks.filter((task) =>
        task.date >= weekStart &&
        task.date <= weekEnd &&
        task.date <= today
    )
    const completedTasks = dueTasks.filter((task) =>
        task.outcome === 'completed' || task.completed === true
    )
    const unfinishedTasks = dueTasks.filter((task) =>
        task.outcome !== 'completed' && task.completed !== true
    )
    const completionRate = dueTasks.length
        ? Math.round((completedTasks.length / dueTasks.length) * 100)
        : null
    const dailyPatterns = Array.from({ length: 7 }, (_, index) => {
        const date = toDateValue(addDays(parseDate(weekStart), index))
        const dayTasks = dueTasks.filter((task) => task.date === date)
        return {
            date,
            label: new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(parseDate(date)),
            completed: dayTasks.filter((task) =>
                task.outcome === 'completed' || task.completed === true
            ).length,
            unfinished: dayTasks.filter((task) =>
                task.outcome !== 'completed' && task.completed !== true
            ).length,
        }
    }).filter((day) => day.completed + day.unfinished > 0)
    const reasonPatterns = Object.entries(reasonLabels)
        .map(([reason, label]) => ({
            label,
            count: dueTasks.filter((task) =>
                (task.outcome === 'missed' || task.outcome === 'skipped') &&
                task.reflectionReason === reason
            ).length,
        }))
        .filter((reason) => reason.count > 0)
    const weekLabel = new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).formatRange(parseDate(weekStart), parseDate(weekEnd))

    const changeWeek = (amount) => {
        const nextWeekStart = toDateValue(addDays(parseDate(weekStart), amount * 7))
        setWeekStart(nextWeekStart)
        setExpandedDays(new Set())
        setAdjustment(reviews.find((item) => item.week_start === nextWeekStart)?.adjustment ?? '')
        setFeedback('')
        setFeedbackIsError(false)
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

    const handleSubmit = async (event) => {
        event.preventDefault()
        const cleanedAdjustment = adjustment.trim()
        if (!cleanedAdjustment) {
            setFeedback('Write one small adjustment before saving.')
            setFeedbackIsError(true)
            return
        }

        setIsSaving(true)
        let saved = false
        try {
            saved = await onSaveReview(weekStart, cleanedAdjustment)
        } catch (error) {
            console.error('Unable to save weekly adjustment.', error)
        }
        setIsSaving(false)
        setFeedback(saved ? 'Weekly adjustment saved.' : 'The adjustment could not be saved.')
        setFeedbackIsError(!saved)
    }

    return (
        <section className="weekly-review-card" aria-labelledby="weekly-review-heading">
            <div className="weekly-review-heading">
                <div>
                    <p className="eyebrow">LEARN FROM YOUR ROUTINE</p>
                    <h2 id="weekly-review-heading">Weekly review</h2>
                    <p className="weekly-review-range">{weekLabel}</p>
                </div>
                <div className="week-controls" aria-label="Choose a week">
                    <button
                        className="cancel-button"
                        type="button"
                        onClick={() => changeWeek(-1)}
                        disabled={isSaving}
                    >
                        Previous week
                    </button>
                    <button
                        className="cancel-button"
                        type="button"
                        onClick={() => changeWeek(1)}
                        disabled={isSaving}
                    >
                        Next week
                    </button>
                </div>
            </div>

            <div className="weekly-metrics" aria-label="Weekly task summary">
                <div className="weekly-metric">
                    <span>Completed</span>
                    <strong>{completedTasks.length}</strong>
                </div>
                <div className="weekly-metric">
                    <span>Not completed</span>
                    <strong>{unfinishedTasks.length}</strong>
                </div>
                <div className="weekly-metric">
                    <span>Due tasks</span>
                    <strong>{dueTasks.length}</strong>
                </div>
                <div className="weekly-metric">
                    <span>Completion rate</span>
                    <strong>{completionRate === null ? '—' : `${completionRate}%`}</strong>
                </div>
            </div>
            <p className="weekly-rate-note">
                Completion rate uses only tasks scheduled in this week that are due as of today.
                Future tasks are not counted.
            </p>

            {dueTasks.length === 0 ? (
                <p className="weekly-empty">No tasks were due during this week.</p>
            ) : (
                <div className="weekly-patterns">
                    <section aria-labelledby="day-pattern-heading">
                        <h3 id="day-pattern-heading">By day</h3>
                        {dailyPatterns.length > 0 ? (
                            <ul className="pattern-list">
                                {dailyPatterns.map((day) => {
                                    const isExpanded = expandedDays.has(day.date)
                                    const taskCount = day.completed + day.unfinished
                                    return (
                                        <li key={day.date}>
                                            <div className="review-day">
                                                <button
                                                    className="review-day-toggle"
                                                    type="button"
                                                    aria-expanded={isExpanded}
                                                    aria-controls={`review-day-${day.date}`}
                                                    onClick={() => toggleDay(day.date)}
                                                >
                                                    <span>{day.label}</span>
                                                    <span>{taskCount} task{taskCount === 1 ? '' : 's'}</span>
                                                    <span className="review-day-indicator" aria-hidden="true">
                                                        {isExpanded ? '−' : '+'}
                                                    </span>
                                                </button>
                                                <p
                                                    className="review-day-details"
                                                    id={`review-day-${day.date}`}
                                                    hidden={!isExpanded}
                                                >
                                                    {day.completed} completed · {day.unfinished} not completed
                                                </p>
                                            </div>
                                        </li>
                                    )
                                })}
                            </ul>
                        ) : (
                            <p>No tasks were scheduled on completed days this week.</p>
                        )}
                    </section>
                    <section aria-labelledby="reason-pattern-heading">
                        <h3 id="reason-pattern-heading">Reasons for unfinished tasks</h3>
                        {reasonPatterns.length > 0 ? (
                            <ul className="pattern-list">
                                {reasonPatterns.map((reason) => (
                                    <li key={reason.label}>
                                        <span>{reason.label}</span>
                                        <strong>{reason.count}</strong>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p>No reasons recorded for missed or skipped tasks this week.</p>
                        )}
                    </section>
                </div>
            )}

            <form className="adjustment-form" onSubmit={handleSubmit}>
                <label className="form-field">
                    <span>One small adjustment for next week</span>
                    <textarea
                        rows={3}
                        maxLength={500}
                        value={adjustment}
                        onChange={(event) => setAdjustment(event.target.value)}
                        placeholder="e.g. Leave a 30-minute buffer after work"
                        disabled={isSaving}
                        required
                    />
                </label>
                <div className="adjustment-actions">
                    {feedback && (
                        <p className={`review-feedback${feedbackIsError ? ' error' : ''}`} role="status">
                            {feedback}
                        </p>
                    )}
                    <button className="submit-button" type="submit" disabled={isSaving}>
                        {isSaving ? 'Saving…' : 'Save adjustment'}
                    </button>
                </div>
            </form>
        </section>
    )
}

export default WeeklyReview
