'use client'

// 모니터링 시행기록의 화면용 추이 차트.
// 인쇄·HWPX는 TrialRows 안의 CSS 막대 그래프를 그대로 쓰고, 이 차트는 화면에서만 보인다.
import React, { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { TrialRow } from './doc'

type Point = {
  label: string
  fullDate: string
  rate: number
  trials: string
  prompt: number
}

export default function MonitoringTrendChart({
  rows,
  criterionPct,
  domain,
  period,
  code,
}: {
  rows: TrialRow[]
  criterionPct: number
  domain: string
  period: string
  code?: string
}) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const data = useMemo<Point[]>(() => {
    return rows.flatMap((row, index) => {
      const marks = row.trials.filter(t => t === 'O' || t === 'X')
      if (!marks.length) return []
      const ok = marks.filter(t => t === 'O').length
      return [
        {
          label: row.date ? row.date.slice(5) : `#${index + 1}`,
          fullDate: row.date || `${index + 1}회기`,
          rate: Math.round((ok / marks.length) * 100),
          trials: `${ok}/${marks.length}`,
          prompt: row.promptLevel,
        },
      ]
    })
  }, [rows])

  if (!data.length) {
    return (
      <div className="card" style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
        시도별 O/X를 기록하면 달성률 추이 차트가 여기에 표시됩니다.
      </div>
    )
  }

  const average = Math.round(data.reduce((sum, item) => sum + item.rate, 0) / data.length)
  const heading = `${domain} · ${period}${code ? ` · ${code}` : ''}`

  return (
    <figure className="card" style={{ margin: '0 0 14px' }}>
      <figcaption style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
        <span style={{ fontWeight: 800, fontSize: '0.95rem' }}>📈 달성률 추이 · {heading}</span>
        <span className="badge badge-info">
          평균 {average}% · 목표 준거 {criterionPct}%
        </span>
      </figcaption>

      {mounted ? (
        <div style={{ width: '100%', height: 230 }} aria-label={`${heading} 달성률 추이 차트`} role="img">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="rate" domain={[0, 100]} tick={{ fontSize: 11 }} tickFormatter={v => `${v}%`} width={46} />
              <YAxis
                yAxisId="prompt"
                orientation="right"
                domain={[1, 5]}
                allowDecimals={false}
                tick={{ fontSize: 11 }}
                width={34}
                label={{ value: '촉진', angle: 90, position: 'insideRight', fontSize: 10 }}
              />
              <Tooltip
                formatter={(value, name, item) => {
                  if (name === '촉진 수준') return [`${value}단계`, name]
                  const point = item?.payload as Point | undefined
                  return [`${value}%${point ? ` (${point.trials})` : ''}`, name]
                }}
                labelFormatter={(label, payload) => {
                  const point = payload?.[0]?.payload as Point | undefined
                  return point?.fullDate || label
                }}
              />
              <Legend wrapperStyle={{ fontSize: '0.78rem' }} />
              <ReferenceLine
                yAxisId="rate"
                y={criterionPct}
                stroke="#16a34a"
                strokeDasharray="4 4"
                label={{ value: `준거 ${criterionPct}%`, position: 'insideTopRight', fontSize: 10, fill: '#15803d' }}
              />
              <Bar yAxisId="rate" dataKey="rate" name="달성률" fill="#93c5fd" radius={[3, 3, 0, 0]} maxBarSize={38} />
              <Line
                yAxisId="prompt"
                type="monotone"
                dataKey="prompt"
                name="촉진 수준"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div style={{ height: 230 }} />
      )}

      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
        막대 = 회기별 달성률(%), 주황 선 = 촉진 수준(1 신체촉진 ~ 5 독립). 인쇄·HWPX에는 문서 양식의 막대 그래프가 들어갑니다.
      </div>
    </figure>
  )
}
