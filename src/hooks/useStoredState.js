import { useEffect, useState } from 'react'

const readStored = (key, fallback) => {
  try {
    const stored = localStorage.getItem(key)
    return stored ? JSON.parse(stored) : fallback
  } catch {
    return fallback
  }
}

export { readStored }

export function useStoredState(key, initialValue) {
  const [value, setValue] = useState(() => readStored(key, initialValue))
  const setStoredValue = (nextValue) => {
    const updatedValue = typeof nextValue === 'function' ? nextValue(value) : nextValue
    setValue(updatedValue)
    window.dispatchEvent(new CustomEvent('jobnexa-state-change', { detail: { key, value: updatedValue } }))
  }
  useEffect(() => {
    const syncValue = (event) => {
      if (event.detail.key === key) setValue(event.detail.value)
    }
    window.addEventListener('jobnexa-state-change', syncValue)
    return () => window.removeEventListener('jobnexa-state-change', syncValue)
  }, [key])
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value))
  }, [key, value])
  return [value, setStoredValue]
}
