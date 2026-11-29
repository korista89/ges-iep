'use client'

import React from 'react'

// 규칙 2: 맨 위 안내 띠(연한 빨강 상자, 2줄)
// 1줄: "아래 표는 인쇄되는 문서와 같은 칸입니다. 쓴 그대로 인쇄됩니다."
// 2줄: 문서별 작성 요령 1줄(핵심 낱말은 굵게)
export default function GuideBanner({ tip }: { tip: React.ReactNode }) {
  return (
    <div
      className="no-print"
      style={{
        background: '#fef2f2',
        border: '1px solid #fecaca',
        borderRadius: 8,
        padding: '9px 13px',
        fontSize: '0.84rem',
        color: '#7f1d1d',
        marginBottom: 12,
        lineHeight: 1.65,
      }}
    >
      <div>아래 표는 인쇄되는 문서와 같은 칸입니다. 쓴 그대로 인쇄됩니다.</div>
      <div>{tip}</div>
    </div>
  )
}
