import { createContext, useContext, useState, useEffect, ReactNode } from 'react'

const API = '/api/v1/auth'

interface User {
  id: string
  name: string
  email: string
  created_at?: string
  notifications?: Record<string, boolean>
  thresholds?: Record<string, number>
}

interface AuthContextType {
  user: User | null
  token: string | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  signup: (name: string, email: string, password: string) => Promise<void>
  logout: () => void
  updateUser: (updates: Partial<User>) => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('gh_token'))
  const [isLoading, setIsLoading] = useState(true)

  // On mount, verify stored token
  useEffect(() => {
    const storedToken = localStorage.getItem('gh_token')
    if (!storedToken) {
      setIsLoading(false)
      return
    }
    fetch(`${API}/me`, {
      headers: { Authorization: `Bearer ${storedToken}` },
    })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(data => {
        setUser(data)
        setToken(storedToken)
      })
      .catch(() => {
        localStorage.removeItem('gh_token')
        setToken(null)
      })
      .finally(() => setIsLoading(false))
  }, [])

  const login = async (email: string, password: string) => {
    const r = await fetch(`${API}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const data = await r.json()
    if (!r.ok) throw new Error(data.detail || 'Login failed')
    localStorage.setItem('gh_token', data.access_token)
    setToken(data.access_token)
    setUser(data.user)
  }

  const signup = async (name: string, email: string, password: string) => {
    const r = await fetch(`${API}/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    })
    const data = await r.json()
    if (!r.ok) throw new Error(data.detail || 'Signup failed')
    localStorage.setItem('gh_token', data.access_token)
    setToken(data.access_token)
    setUser(data.user)
  }

  const logout = () => {
    localStorage.removeItem('gh_token')
    setToken(null)
    setUser(null)
  }

  const updateUser = (updates: Partial<User>) => {
    setUser(prev => (prev ? { ...prev, ...updates } : prev))
  }

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, signup, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
