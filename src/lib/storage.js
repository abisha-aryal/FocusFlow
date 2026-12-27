import { useEffect, useState } from 'react'

const read = (key, fallback) => {
  try {
    const saved = localStorage.getItem('focusflow:' + key)
    return saved ? JSON.parse(saved) : fallback
  } catch {
    return fallback
  }
}

export function useStored(key, fallback) {
  const [value, setValue] = useState(() => read(key, fallback))
  useEffect(() => {
    localStorage.setItem('focusflow:' + key, JSON.stringify(value))
  }, [key, value])
  return [value, setValue]
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
