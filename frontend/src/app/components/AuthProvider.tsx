'use client'

import React, { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import type { Access, AiMode, Eval2026Session } from './Eval2026Doc'

export interface IepUser extends Eval2026Session {
  id: string
  name: string
  role: string
  group: string
  class_id: string
  class_name: string
  scope: string | null
  account_admin: boolean
  privacy_mode: string
}

interface AuthContextType {
  user: IepUser | null
  loading: boolean
  classroom: string
  setClassroom: (cls: string) => void
  login: (userData: IepUser) => void
  logout: () => Promise<void>
  isAdmin: () => boolean
  isDivisionHead: () => boolean
  scopeLabel: () => string
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  classroom: '',
  setClassroom: () => {},
  login: () => {},
  logout: async () => {},
  isAdmin: () => false,
  isDivisionHead: () => false,
  scopeLabel: () => '',
  refreshUser: async () => {},
})

function normalizeUser(raw: Record<string, unknown>): IepUser {
  const classes = Array.isArray(raw.classes) ? (raw.classes as string[]) : []
  const access = (raw.access as Access) || { read: classes, write: classes, export: classes }
  return {
    id: String(raw.id || ''),
    name: String(raw.name || raw.id || ''),
    role: String(raw.role || 'teacher'),
    group: String(raw.group || 'TEACHER'),
    class_id: String(raw.class_id || ''),
    class_name: String(raw.class_name || ''),
    scope: raw.scope === null || raw.scope === undefined ? null : String(raw.scope),
    account_admin: Boolean(raw.account_admin),
    privacy_mode: String(raw.privacy_mode || '2027_FULL_ZERO_PII'),
    classes,
    access,
    ai_mode: (raw.ai_mode as AiMode) || 'off',
    school_roster: Boolean(raw.school_roster),
    can_sync_roster: Boolean(raw.can_sync_roster),
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<IepUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [classroom, setClassroomState] = useState('')
  const router = useRouter()

  const applyUser = useCallback((next: IepUser | null) => {
    setUser(next)
    if (!next) {
      setClassroomState('')
      return
    }
    setClassroomState(prev => {
      if (prev && next.classes.includes(prev)) return prev
      return next.classes[0] || ''
    })
  }, [])

  const fetchCurrentUser = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/auth/me', { cache: 'no-store' })
      if (!res.ok) {
        applyUser(null)
      } else {
        const data = await res.json()
        applyUser(normalizeUser(data))
      }
    } catch {
      applyUser(null)
    } finally {
      setLoading(false)
    }
  }, [applyUser])

  useEffect(() => {
    const run = async () => {
      const rawHash = typeof window !== 'undefined' ? window.location.hash : ''
      const hashParams = new URLSearchParams(rawHash.startsWith('#') ? rawHash.slice(1) : '')
      const ssoToken = hashParams.get('sso')
      if (ssoToken) {
        // 처리 즉시 주소창에서 SSO 토큰 제거
        window.history.replaceState(null, '', window.location.pathname + window.location.search)
        try {
          const res = await fetch('/api/v1/auth/sso', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: ssoToken }),
            credentials: 'include',
            cache: 'no-store',
          })
          if (res.ok) {
            const data = await res.json()
            applyUser(normalizeUser(data))
            setLoading(false)
            return
          }
        } catch {
          // SSO 실패 시 기존 세션 확인으로 폴백
        }
      }
      await fetchCurrentUser()
    }
    void run()
  }, [applyUser, fetchCurrentUser])

  const login = useCallback(
    (userData: IepUser) => {
      applyUser(normalizeUser(userData as unknown as Record<string, unknown>))
      setLoading(false)
    },
    [applyUser],
  )

  const logout = useCallback(async () => {
    try {
      await fetch('/api/v1/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    } catch {
      // ignore network error on logout
    } finally {
      applyUser(null)
      router.push('/login')
    }
  }, [applyUser, router])

  const isAdmin = useCallback(() => {
    const r = (user?.role || '').toLowerCase()
    return r === 'admin' || r === 'superadmin'
  }, [user?.role])

  const isDivisionHead = useCallback(() => (user?.role || '').toLowerCase() === 'division_head', [user?.role])

  const scopeLabel = useCallback(() => {
    if (isAdmin()) return '전교'
    if (isDivisionHead()) return `${user?.scope || ''} 과정`
    return user?.scope || user?.class_id || '담당 학급'
  }, [isAdmin, isDivisionHead, user?.scope, user?.class_id])

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        classroom,
        setClassroom: setClassroomState,
        login,
        logout,
        isAdmin,
        isDivisionHead,
        scopeLabel,
        refreshUser: fetchCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}

export function AuthCheck({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!loading && !user && pathname !== '/login') {
      router.replace('/login')
    }
  }, [user, loading, pathname, router])

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', color: '#475569', fontSize: '1.05rem', fontWeight: 600 }}>
        인증 확인 중…
      </div>
    )
  }
  if (!user && pathname !== '/login') return null
  return <>{children}</>
}
