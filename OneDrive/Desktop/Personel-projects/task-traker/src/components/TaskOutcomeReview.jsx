// Captures a due task's outcome and optional reflection without changing future tasks.
import { useState } from 'react'

const TaskOutcomeReview = ({ task, today, onUpdateTask, onFeedback }) => {
    const [isOpen, setIsOpen] = useState(false)
    const [outcome, setOutcome] = useState('missed')
    const [reason, setReason] = useState('')
    const [note, setNote] = useState('')
    const [isSaving, setIsSaving] = useState(false)
    const canReview = task.date <= today && task.completed !== true

    const openReview = () => {
        setOutcome(task.outcome === 'skipped' ? 'skipped' : 'missed')
        setReason(task.reflectionReason ?? '')
        setNote(task.reflectionNote ?? '')
        setIsOpen(true)
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        setIsSaving(true)
        let saved = false
        try {
            saved = await onUpdateTask(task.id, {
                outcome,
                reflectionReason: reason,
                reflectionNote: note,
            })
        } catch (error) {
            console.error('Unable to save task reflection.', error)
        }
        setIsSaving(false)
        onFeedback({
            message: saved
                ? `Task marked ${outcome} and reflection saved.`
                : 'The task outcome could not be saved.',
            isError: !saved,
        })
        if (saved) setIsOpen(false)
    }

    return (
        <div className="task-outcome">
            {task.outcome && (
                <span className={`outcome-badge outcome-${task.outcome}`}>
                    {task.outcome === 'completed' ? 'Completed' : task.outcome === 'missed' ? 'Missed' : 'Skipped'}
                </span>
            )}
            {task.reflectionReason && (
                <span className="reflection-summary">
                    {task.reflectionReason.replaceAll('_', ' ')}
                </span>
            )}
            {task.reflectionNote && <p className="reflection-note">{task.reflectionNote}</p>}
            {canReview && (
                <>
                    <button
                        className="text-action review-task-action"
                        type="button"
                        aria-expanded={isOpen}
                        onClick={isOpen ? () => setIsOpen(false) : openReview}
                    >
                        {isOpen ? 'Close reflection' : task.outcome ? 'Edit reflection' : 'Review outcome'}
                    </button>
                    {isOpen && (
                        <form className="task-review-form" onSubmit={handleSubmit}>
                            <label className="form-field">
                                <span>What happened?</span>
                                <select value={outcome} onChange={(event) => setOutcome(event.target.value)}>
                                    <option value="missed">I planned to, but didn’t</option>
                                    <option value="skipped">I chose not to do it</option>
                                </select>
                            </label>
                            <label className="form-field">
                                <span>Reason (optional)</span>
                                <select value={reason} onChange={(event) => setReason(event.target.value)}>
                                    <option value="">Choose a reason</option>
                                    <option value="underestimated_time">Underestimated time</option>
                                    <option value="low_energy">Low energy</option>
                                    <option value="unexpected_interruption">Unexpected interruption</option>
                                    <option value="task_too_large">Task was too large</option>
                                    <option value="other">Other</option>
                                </select>
                            </label>
                            <label className="form-field">
                                <span>Note (optional)</span>
                                <textarea
                                    rows={2}
                                    maxLength={500}
                                    value={note}
                                    onChange={(event) => setNote(event.target.value)}
                                    placeholder="Anything you want to remember?"
                                />
                            </label>
                            <div className="task-review-actions">
                                <button
                                    className="cancel-button"
                                    type="button"
                                    onClick={() => setIsOpen(false)}
                                >
                                    Cancel
                                </button>
                                <button className="submit-button" type="submit" disabled={isSaving}>
                                    {isSaving ? 'Saving…' : 'Save outcome'}
                                </button>
                            </div>
                        </form>
                    )}
                </>
            )}
        </div>
    )
}

export default TaskOutcomeReview
