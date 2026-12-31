import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { apiRequest } from '../lib/api'
import { useAuth } from '../contexts/useAuth'

const resources = {
  'jobnexa-profile': { path: '/me/profile', field: 'profile' },
  'jobnexa-preferences': { path: '/me/preferences', field: 'preferences' },
  'jobnexa-skills': { path: '/me/skills', field: 'skills' },
  'jobnexa-roadmap': { path: '/me/roadmap', field: 'roadmap' },
  'jobnexa-saved-jobs': { path: '/me/saved-jobs', field: 'jobIds' },
  'jobnexa-applied-jobs': { path: '/me/applications', field: 'jobIds' },
}

export function useApiState(key, initialValue) {
  const resource = resources[key]
  if (!resource) throw new Error(`Unknown API state resource: ${key}`)
  const { user } = useAuth()
  const userId = user?.id
  const currentUserId = useRef(userId)
  const initialValueRef = useRef(initialValue)
  const [valueState, setValueState] = useState(() => ({ userId, value: initialValue }))
  const [loadedUserId, setLoadedUserId] = useState(null)
  const [errorState, setErrorState] = useState({ userId, message: '' })
  const value = valueState.userId === userId ? valueState.value : initialValue
  const error = errorState.userId === userId ? errorState.message : ''
  const valueRef = useRef(value)
  const confirmedValue = useRef(initialValue)
  const revision = useRef(0)
  const loadRevision = useRef(0)
  const writeQueue = useRef(Promise.resolve())
  const instanceId = useRef(Symbol(key))

  const setError = useCallback((message) => {
    setErrorState({ userId, message })
  }, [userId])

  useLayoutEffect(() => {
    currentUserId.current = userId
    revision.current += 1
    valueRef.current = initialValueRef.current
    confirmedValue.current = initialValueRef.current
  }, [userId])

  useEffect(() => {
    let active = true
    if (!userId) return () => { active = false }

    const loadValue = async () => {
      const requestRevision = revision.current
      const requestLoadRevision = ++loadRevision.current
      try {
        const result = await apiRequest(resource.path)
        if (!active || revision.current !== requestRevision || loadRevision.current !== requestLoadRevision) return
        const remoteValue = result[resource.field]
        valueRef.current = remoteValue
        confirmedValue.current = remoteValue
        setValueState({ userId, value: remoteValue })
        setLoadedUserId(userId)
        setErrorState({ userId, message: '' })
      } catch (requestError) {
        if (active && revision.current === requestRevision && loadRevision.current === requestLoadRevision) {
          setErrorState({ userId, message: requestError.message })
          setLoadedUserId(userId)
        }
      }
    }

    const refreshOnFocus = () => { void loadValue() }
    void loadValue()
    const refreshInterval = window.setInterval(refreshOnFocus, 30000)
    window.addEventListener('focus', refreshOnFocus)
    return () => {
      active = false
      window.clearInterval(refreshInterval)
      window.removeEventListener('focus', refreshOnFocus)
    }
  }, [resource.field, resource.path, userId])

  useEffect(() => {
    const syncValue = (event) => {
      if (event.detail.key !== key || event.detail.userId !== userId || event.detail.source === instanceId.current) return
      revision.current += 1
      valueRef.current = event.detail.value
      confirmedValue.current = event.detail.value
      setValueState({ userId, value: event.detail.value })
      setLoadedUserId(userId)
      setErrorState({ userId, message: '' })
    }
    window.addEventListener('jobnexa-api-state-change', syncValue)
    return () => window.removeEventListener('jobnexa-api-state-change', syncValue)
  }, [key, userId])

  const updateValue = useCallback((nextValue) => {
    const updatedValue = typeof nextValue === 'function' ? nextValue(valueRef.current) : nextValue
    const currentRevision = ++revision.current
    const targetUserId = userId
    valueRef.current = updatedValue
    setValueState({ userId: targetUserId, value: updatedValue })
    setErrorState({ userId: targetUserId, message: '' })
    window.dispatchEvent(new CustomEvent('jobnexa-api-state-change', {
      detail: { key, userId: targetUserId, source: instanceId.current, value: updatedValue },
    }))
    const request = writeQueue.current.catch(() => {}).then(() => {
      if (currentUserId.current !== targetUserId) throw new Error('Your account changed before this update could be saved.')
      return apiRequest(resource.path, {
        method: 'PUT',
        body: { [resource.field]: updatedValue },
      })
    }).then((result) => {
      const savedValue = result[resource.field]
      if (currentUserId.current === targetUserId) confirmedValue.current = savedValue
      if (currentUserId.current === targetUserId && revision.current === currentRevision) {
        valueRef.current = savedValue
        setValueState({ userId: targetUserId, value: savedValue })
        window.dispatchEvent(new CustomEvent('jobnexa-api-state-change', {
          detail: { key, userId: targetUserId, source: instanceId.current, value: savedValue },
        }))
      }
      return savedValue
    }).catch((requestError) => {
      if (currentUserId.current === targetUserId && revision.current === currentRevision) {
        valueRef.current = confirmedValue.current
        setValueState({ userId: targetUserId, value: confirmedValue.current })
        setErrorState({ userId: targetUserId, message: requestError.message })
        window.dispatchEvent(new CustomEvent('jobnexa-api-state-change', {
          detail: { key, userId: targetUserId, source: instanceId.current, value: confirmedValue.current },
        }))
      }
      throw requestError
    })
    writeQueue.current = request
    request.catch(() => {})
    return request
  }, [key, resource.field, resource.path, userId])

  return [value, updateValue, { loading: Boolean(user && loadedUserId !== user.id), error, setError }]
}
