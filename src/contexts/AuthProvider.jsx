import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './AuthContext'
import { apiRequest } from '../lib/api'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')

  const refreshUser = useCallback(async () => {
    const result = await apiRequest('/auth/me')
    setUser(result.user)
    setAuthError('')
    return result.user
  }, [])

  const updateUserProfile = useCallback((profile) => {
    setUser((currentUser) => currentUser ? { ...currentUser, name: profile.name, profile } : currentUser)
  }, [])

  useEffect(() => {
    let active = true
    apiRequest('/auth/csrf')
      .then(() => apiRequest('/auth/me'))
      .then(({ user: currentUser }) => {
        if (active) setUser(currentUser)
      })
      .catch((error) => {
        if (!active) return
        if (error.status !== 401) setAuthError(error.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const signIn = useCallback(async (email, password) => {
    const result = await apiRequest('/auth/login', { method: 'POST', body: { email, password } })
    setUser(result.user)
    setAuthError('')
    return result.user
  }, [])

  const register = useCallback(async (name, email, password) => {
    return apiRequest('/auth/register', { method: 'POST', body: { name, email, password } })
  }, [])

  const verifyEmail = useCallback(async (email, code) => {
    const result = await apiRequest('/auth/verify-email', { method: 'POST', body: { email, code } })
    setUser(result.user)
    setAuthError('')
    return result
  }, [])

  const signOut = useCallback(async () => {
    await apiRequest('/auth/logout', { method: 'POST' })
    setUser(null)
  }, [])

  const value = useMemo(() => ({
    user,
    loading,
    authError,
    signIn,
    register,
    verifyEmail,
    signOut,
    refreshUser,
    updateUserProfile,
  }), [user, loading, authError, signIn, register, verifyEmail, signOut, refreshUser, updateUserProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
