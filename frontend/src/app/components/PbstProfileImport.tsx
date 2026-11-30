'use client'

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'

interface Props {
  studentCode: string
  onImport: Dispatch<SetStateAction<string>>
}

export function PbstProfileImport({ studentCode, onImport }: Props) {
  const [message, setMessage] = useState('')
  const [reading, setReading] = useState(false)

  const transferCleanup = useRef<(() => void) | null>(null)

  useEffect(() => () => transferCleanup.current?.(), [])

  function loadSavedProfile() {
    const origin = 'https://gespbs.com'
    const popup = window.open(
      origin + '/student-info/export-profile#origin=' + encodeURIComponent(window.location.origin),
      '_blank', 'popup,width=480,height=300',
    )
    if (!popup) {
      setMessage('팝업을 허용한 뒤 다시 가져오세요.')
      return
    }
    setReading(true)
    setMessage('')
    const finish = () => {
      cleanup()
      setReading(false)
    }
    const timer = window.setInterval(() => {
      if (popup.closed || Date.now() >= deadline) {
        finish()
        setMessage('PBST 연결이 끝났습니다. PBST 로그인 상태를 확인하고 다시 시도하세요.')
      }
    }, 500)
    const deadline = Date.now() + 30000
    function receive(event: MessageEvent) {
      if (event.origin !== origin || event.source !== popup) return
      if (event.data?.type === 'pbst-profile-ready') {
        popup?.postMessage({ type: 'pbst-profile-request', code: studentCode }, origin)
      }
      if (event.data?.type !== 'pbst-profile-result') return
      finish()
      if (typeof event.data.error === 'string') setMessage(event.data.error)
      else {
        const text = typeof event.data.text === 'string' ? event.data.text.trim() : ''
        if (!text) {
          setMessage('PBST에 가져올 학습면·생활면 작성본이 없습니다.')
          return
        }
        onImport(existing => existing.includes(text) ? existing : [existing.trimEnd(), text].filter(Boolean).join('\n\n'))
        setMessage('붙여넣기 칸을 확인한 뒤 참고자료를 저장하세요.')
      }
    }
    function cleanup() {
      window.clearInterval(timer)
      window.removeEventListener('message', receive)
      popup?.close()
      transferCleanup.current = null
    }
    transferCleanup.current = cleanup
    window.addEventListener('message', receive)
  }

  return (
    <div style={{ marginBottom: 8, display: 'grid', gap: 6, fontSize: '0.82rem' }}>
      <div>
        <button type="button" onClick={loadSavedProfile} disabled={reading}>
          {reading ? '가져오는 중…' : '작성한 학생정보 및 이해자료 가져오기'}
        </button>
      </div>
      {message && <div role="status">{message}</div>}
    </div>
  )
}
