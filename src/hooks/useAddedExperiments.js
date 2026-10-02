import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'mbu-dslab.added-experiments'

function read() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : []
  } catch {
    return []
  }
}

/**
 * The student's own shortlist of experiments.
 *
 * Persisted so the "+ ADD" selection survives a reload, and guarded with
 * try/catch because localStorage throws in private-mode and file:// contexts.
 */
export function useAddedExperiments() {
  const [added, setAdded] = useState(read)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(added))
    } catch {
      /* Persistence is a nicety, never a requirement. */
    }
  }, [added])

  const has = useCallback((id) => added.includes(id), [added])

  const add = useCallback((id) => {
    setAdded((prev) => (prev.includes(id) ? prev : [...prev, id]))
  }, [])

  const remove = useCallback((id) => {
    setAdded((prev) => prev.filter((value) => value !== id))
  }, [])

  const toggle = useCallback((id) => {
    setAdded((prev) =>
      prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id],
    )
  }, [])

  const clear = useCallback(() => setAdded([]), [])

  return { added, has, add, remove, toggle, clear, count: added.length }
}
