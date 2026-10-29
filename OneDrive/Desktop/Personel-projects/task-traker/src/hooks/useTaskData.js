// Loads and updates the signed-in user's tasks, reviews, and legacy browser data.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  addTask as addTaskRecord,
  deleteTask as deleteTaskRecord,
  importTasks as importTaskRecords,
  loadTasks,
  loadWeeklyReviews,
  saveWeeklyReview as saveWeeklyReviewRecord,
  updateTask as updateTaskRecord,
} from '../lib/taskRepository'

const LEGACY_STORAGE_KEY = 'task-tracker-tasks'

const isLegacyTask = (task) =>
  task !== null &&
  typeof task === 'object' &&
  typeof task.date === 'string' &&
  typeof task.startTime === 'string' &&
  typeof task.endTime === 'string' &&
  typeof task.description === 'string'

const readLegacyTasks = () => {
  try {
    const saved = window.localStorage.getItem(LEGACY_STORAGE_KEY)
    const parsed = saved ? JSON.parse(saved) : []
    return Array.isArray(parsed) && parsed.every(isLegacyTask) ? parsed : []
  } catch (error) {
    console.error('Unable to read tasks saved in this browser.', error)
    throw new Error('Tasks saved in this browser could not be read for import.')
  }
}

const useTaskData = (userId) => {
  const [data, setData] = useState({
    userId: null,
    tasks: [],
    reviews: [],
    legacyTasks: [],
    error: '',
  })
  const isLoading = Boolean(userId && data.userId !== userId)

  useEffect(() => {
    let active = true
    if (!userId || !supabase) return () => { active = false }

    const loadData = async () => {
      let loadedTasks = []
      let loadedReviews = []
      let loadError = ''
      let savedTasks = []
      let storageError = ''
      const [taskResult, reviewResult] = await Promise.allSettled([
        loadTasks(),
        loadWeeklyReviews(),
      ])
      if (taskResult.status === 'fulfilled') {
        loadedTasks = taskResult.value
      } else {
        console.error('Unable to load account tasks.', taskResult.reason)
        loadError = `Could not load your tasks: ${taskResult.reason.message}`
      }
      if (reviewResult.status === 'fulfilled') {
        loadedReviews = reviewResult.value
      } else {
        console.error('Unable to load weekly reviews.', reviewResult.reason)
        loadError = loadError
          ? `${loadError} Could not load weekly reviews: ${reviewResult.reason.message}`
          : `Could not load weekly reviews: ${reviewResult.reason.message}`
      }

      try {
        savedTasks = readLegacyTasks()
      } catch (readError) {
        storageError = readError.message
      }
      if (!active) return
      setData({
        userId,
        tasks: taskResult.status === 'fulfilled' ? loadedTasks : [],
        reviews: reviewResult.status === 'fulfilled' ? loadedReviews : [],
        legacyTasks: savedTasks,
        error: loadError || storageError,
      })
    }

    loadData()
    return () => { active = false }
  }, [userId])

  const addTask = async (task) => {
    try {
      const savedTask = await addTaskRecord(userId, task)
      setData((current) => current.userId !== userId
        ? current
        : { ...current, tasks: [...current.tasks, savedTask], error: '' })
      return true
    } catch (saveError) {
      console.error('Unable to add task.', saveError)
      setData((current) => current.userId !== userId
        ? current
        : { ...current, error: `Could not save task: ${saveError.message}` })
      return false
    }
  }

  const updateTask = async (id, updatedTask) => {
    try {
      const existingTask = data.userId === userId
        ? data.tasks.find((task) => task.id === id)
        : undefined
      const savedTask = await updateTaskRecord(id, updatedTask, existingTask)
      setData((current) => current.userId !== userId
        ? current
        : {
          ...current,
          tasks: current.tasks.map((task) => task.id === id ? savedTask : task),
          error: '',
        })
      return true
    } catch (saveError) {
      console.error('Unable to update task.', saveError)
      setData((current) => current.userId !== userId
        ? current
        : { ...current, error: `Could not update task: ${saveError.message}` })
      return false
    }
  }

  const removeTask = async (id) => {
    try {
      await deleteTaskRecord(id)
      setData((current) => current.userId !== userId
        ? current
        : {
          ...current,
          tasks: current.tasks.filter((task) => task.id !== id),
          error: '',
        })
      return true
    } catch (deleteError) {
      console.error('Unable to delete task.', deleteError)
      setData((current) => current.userId !== userId
        ? current
        : { ...current, error: `Could not delete task: ${deleteError.message}` })
      return false
    }
  }

  const importLegacyTasks = async () => {
    try {
      const legacyTasks = data.userId === userId ? data.legacyTasks : []
      const importedTasks = await importTaskRecords(userId, legacyTasks)
      setData((current) => current.userId !== userId
        ? current
        : { ...current, tasks: [...current.tasks, ...importedTasks], legacyTasks: [], error: '' })
      try {
        window.localStorage.removeItem(LEGACY_STORAGE_KEY)
      } catch (storageError) {
        console.error('Imported tasks but could not remove the browser copy.', storageError)
      }
    } catch (importError) {
      console.error('Unable to import browser tasks.', importError)
      setData((current) => current.userId !== userId
        ? current
        : { ...current, error: `Could not import saved tasks: ${importError.message}` })
    }
  }

  const saveReview = async (weekStart, adjustment) => {
    try {
      const savedReview = await saveWeeklyReviewRecord(userId, weekStart, adjustment)
      setData((current) => current.userId !== userId
        ? current
        : {
          ...current,
          reviews: [
            ...current.reviews.filter((review) => review.week_start !== savedReview.week_start),
            savedReview,
          ],
          error: '',
        })
      return true
    } catch (saveError) {
      console.error('Unable to save weekly review.', saveError)
      setData((current) => current.userId !== userId
        ? current
        : { ...current, error: `Could not save weekly review: ${saveError.message}` })
      return false
    }
  }

  return {
    tasks: data.userId === userId ? data.tasks : [],
    reviews: data.userId === userId ? data.reviews : [],
    legacyTasks: data.userId === userId ? data.legacyTasks : [],
    isLoading,
    error: data.userId === userId ? data.error : '',
    addTask,
    updateTask,
    removeTask,
    importLegacyTasks,
    saveReview,
  }
}

export default useTaskData
