// Encapsulates Supabase queries and database-to-UI task mapping.
import { supabase } from './supabase'

const TASK_COLUMNS = 'id, date, start_time, end_time, description, completed, outcome, completed_at, reflection_reason, reflection_note'

const mapTask = (row) => ({
  id: row.id,
  date: row.date,
  startTime: row.start_time.slice(0, 5),
  endTime: row.end_time.slice(0, 5),
  description: row.description,
  completed: row.completed,
  outcome: row.outcome,
  completedAt: row.completed_at,
  reflectionReason: row.reflection_reason,
  reflectionNote: row.reflection_note ?? '',
})

const unwrap = ({ data, error }) => {
  if (error) throw error
  return data
}

export const loadTasks = async () => {
  const { data, error } = await supabase
    .from('tasks')
    .select(TASK_COLUMNS)
    .order('date')
    .order('start_time')
  if (error) throw error
  return data.map(mapTask)
}

export const loadWeeklyReviews = async () => unwrap(await supabase
  .from('weekly_reviews')
  .select('week_start, adjustment'))

export const addTask = async (userId, task) => {
  const { data, error } = await supabase
    .from('tasks')
    .insert({
      user_id: userId,
      date: task.date,
      start_time: task.startTime,
      end_time: task.endTime,
      description: task.description,
    })
    .select(TASK_COLUMNS)
    .single()
  if (error) throw error
  return mapTask(data)
}

const buildTaskChanges = (updatedTask, existingTask) => {
  const changes = {}
  if (updatedTask.date !== undefined) changes.date = updatedTask.date
  if (updatedTask.startTime !== undefined) changes.start_time = updatedTask.startTime
  if (updatedTask.endTime !== undefined) changes.end_time = updatedTask.endTime
  if (updatedTask.description !== undefined) changes.description = updatedTask.description

  if (updatedTask.completed !== undefined) {
    changes.completed = updatedTask.completed
    changes.outcome = updatedTask.completed ? 'completed' : null
    changes.completed_at = updatedTask.completed
      ? updatedTask.completedAt ?? new Date().toISOString()
      : null
    changes.reflection_reason = null
    changes.reflection_note = null
  }

  if (updatedTask.outcome !== undefined) {
    changes.outcome = updatedTask.outcome
    changes.completed = updatedTask.outcome === 'completed'
    changes.completed_at = updatedTask.outcome === 'completed'
      ? updatedTask.completedAt ?? new Date().toISOString()
      : null
    changes.reflection_reason = updatedTask.outcome === 'missed' || updatedTask.outcome === 'skipped'
      ? updatedTask.reflectionReason || null
      : null
    changes.reflection_note = updatedTask.outcome === 'missed' || updatedTask.outcome === 'skipped'
      ? updatedTask.reflectionNote?.trim() || null
      : null
  }

  if (updatedTask.date !== undefined && existingTask?.date !== updatedTask.date) {
    changes.completed = false
    changes.outcome = null
    changes.completed_at = null
    changes.reflection_reason = null
    changes.reflection_note = null
  }

  return changes
}

export const updateTask = async (id, updatedTask, existingTask) => {
  const { data, error } = await supabase
    .from('tasks')
    .update(buildTaskChanges(updatedTask, existingTask))
    .eq('id', id)
    .select(TASK_COLUMNS)
    .single()
  if (error) throw error
  return mapTask(data)
}

export const deleteTask = async (id) => unwrap(await supabase
  .from('tasks')
  .delete()
  .eq('id', id))

export const importTasks = async (userId, tasks) => {
  const rows = tasks.map((task) => ({
    user_id: userId,
    date: task.date,
    start_time: task.startTime,
    end_time: task.endTime,
    description: task.description,
    completed: task.completed === true,
    outcome: task.completed === true ? 'completed' : null,
  }))
  const { data, error } = await supabase
    .from('tasks')
    .insert(rows)
    .select(TASK_COLUMNS)
  if (error) throw error
  return data.map(mapTask)
}

export const saveWeeklyReview = async (userId, weekStart, adjustment) => {
  const { data, error } = await supabase
    .from('weekly_reviews')
    .upsert({
      user_id: userId,
      week_start: weekStart,
      adjustment,
    }, { onConflict: 'user_id,week_start' })
    .select('week_start, adjustment')
    .single()
  if (error) throw error
  return data
}
