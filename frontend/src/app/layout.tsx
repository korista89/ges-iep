import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import './globals.css'
import { AuthProvider } from './components/AuthProvider'

export const metadata: Metadata = {
  title: {
    default: '경은학교 개별화교육계획(IEP) 운영',
    template: '%s | 경은 IEP',
  },
  description: '경은학교 2026·2027 개별화교육계획(IEP) 5영역·12단계, 모니터링 시행기록, 평가 도우미, 협의록 운영 앱',
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  )
}
