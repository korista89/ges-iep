'use client'

import { useEffect, useRef, useState } from 'react'

interface Props {
  studentCode: string
  currentText: string
  onImport: (text: string) => void
}

export function PbstClipboardImport({ studentCode, currentText, onImport }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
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
      else if (typeof event.data.text === 'string' && event.data.text.trim()) setDraft(event.data.text)
      else setMessage('PBST에 가져올 학습면·생활면 작성본이 없습니다.')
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

  async function readClipboard() {
    setReading(true)
    setMessage('')
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (!text) {
        setMessage('복사한 내용이 없습니다. PBST에서 학습면·생활면을 먼저 복사하세요.')
        return
      }
      setDraft(text)
    } catch {
      setDraft('')
      setMessage('클립보드 접근이 제한되었습니다. 아래 확인 칸에 직접 붙여넣으세요.')
    } finally {
      setReading(false)
    }
  }

  function apply() {
    const text = draft?.trim()
    if (!text) return
    const existing = currentText.trim()
    if (existing.includes(text)) {
      setMessage('같은 내용이 이미 입력되어 있습니다.')
    } else {
      onImport([existing, text].filter(Boolean).join('\n\n'))
      setMessage('붙여넣기 칸에 반영했습니다. 내용을 확인하고 참고자료를 저장하세요.')
    }
    setDraft(null)
  }

  return (
    <div style={{ marginBottom: 8, display: 'grid', gap: 6, fontSize: '0.82rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <a href="https://gespbs.com/student-info" target="_blank" rel="noopener noreferrer">PBST 학생정보 열기</a>
        <button type="button" onClick={loadSavedProfile} disabled={reading || draft !== null}>
          PBST 저장 자료 가져오기
        </button>
        <button type="button" onClick={readClipboard} disabled={reading || draft !== null}>
          {reading ? '읽는 중…' : '복사한 PBST 자료 가져오기'}
        </button>
      </div>
      {message && <div role="status">{message}</div>}
      {draft !== null && (
        <div style={{ display: 'grid', gap: 6, padding: 8, border: '1px solid #cbd5e1', borderRadius: 8 }}>
          <label>
            학생 {studentCode}의 학습면·생활면인지 확인하고 실명·건강·투약 정보를 지우세요.
            <textarea
              rows={4}
              value={draft}
              onChange={e => setDraft(e.target.value)}
              style={{ display: 'block', width: '100%', boxSizing: 'border-box' }}
            />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" disabled={!draft.trim()} onClick={apply}>
              {currentText.trim() ? '기존 내용 뒤에 추가' : '붙여넣기 칸에 반영'}
            </button>
            <button type="button" onClick={() => { setDraft(null); setMessage('') }}>취소</button>
          </div>
        </div>
      )}
    </div>
  )
}
