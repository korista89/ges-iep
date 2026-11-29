'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from './components/AuthProvider'

export default function HomePage() {
  const router = useRouter()
  const { loading } = useAuth()
  useEffect(() => {
    if (!loading) {
      router.replace('/eval-2026')
    }
  }, [loading, router])
  return null
}
