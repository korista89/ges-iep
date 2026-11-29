'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { useAuth } from './AuthProvider'
import { SIBLING_APPS } from '../constants'

interface AppShellProps {
  currentPage: string
  title?: string
  subtitle?: string
  headerActions?: React.ReactNode
  children: React.ReactNode
}

interface NavItem {
  href: string
  label: string
  key: string
  icon: string
  external?: boolean
}

interface NavGroup {
  groupTitle: string
  items: NavItem[]
}

export default function AppShell({ currentPage, title, subtitle, headerActions, children }: AppShellProps) {
  const { user, logout, isAdmin, isDivisionHead } = useAuth()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const admin = isAdmin()
  const division = isDivisionHead()
  const roleBadge = admin
    ? { mark: '관', color: '#f59e0b', text: '관리자' }
    : division
    ? { mark: '부', color: '#7c3aed', text: `${user?.scope || ''} 과정부장` }
    : { mark: '담', color: '#2563eb', text: user?.scope || user?.class_id || '담임교사' }

  const navGroups: NavGroup[] = [
    {
      groupTitle: '운영',
      items: [
        { href: '/', label: '운영 홈', key: 'home', icon: '🏠' },
        { href: '/flowchart', label: 'IEP운영흐름도', key: 'flowchart', icon: '🗺️' },
      ],
    },
    {
      groupTitle: '2026 즉시 사용',
      items: [{ href: '/eval-2026', label: '2026 평가 도우미', key: 'eval-2026', icon: '📝' }],
    },
    {
      groupTitle: 'IEP 5영역 · 12단계',
      items: [
        { href: '/profile', label: '⓪ 학생 특성 요약', key: 'profile', icon: '📇' },
        { href: '/iep', label: '① IEP 작성 (5영역·12단계)', key: 'iep', icon: '📋' },
        { href: '/monitoring', label: '② 모니터링 시행기록', key: 'monitoring', icon: '📈' },
        { href: '/meeting', label: '③ 개별화교육지원팀 협의록', key: 'meeting', icon: '🤝' },
      ],
    },
    {
      groupTitle: '현황 · 형제 앱',
      items: [
        { href: '/status', label: '학급·학생 작성 현황판', key: 'status', icon: '📊' },
        { href: SIBLING_APPS.pbst.url, label: '경은PBST ↗', key: 'pbst', icon: '🛡️', external: true },
        { href: SIBLING_APPS.curriculum.url, label: '경은 교과·평가 ↗', key: 'cu', icon: '📚', external: true },
      ],
    },
  ]

  if (!user) return null

  return (
    <div className="app-layout">
      {mobileMenuOpen && <div className="mobile-sidebar-backdrop no-print" onClick={() => setMobileMenuOpen(false)} />}
      <aside className={`app-sidebar no-print ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        <div
          style={{
            padding: '18px 18px',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#fff', fontWeight: 800, fontSize: '1.05rem' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo/school-logo.png"
              alt="경은학교 로고"
              style={{ height: 32, width: 32, borderRadius: '50%', background: '#fff', padding: 2 }}
            />
            <span>경은 IEP</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="mobile-close-btn"
            style={{ display: 'none', background: 'none', border: 'none', color: '#fff', fontSize: '1.2rem', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        <nav style={{ padding: '14px 10px', flex: 1, overflowY: 'auto' }} aria-label="IEP 주 메뉴">
          {navGroups.map(group => (
            <div key={group.groupTitle} style={{ marginBottom: 16 }}>
              <div style={{ padding: '0 10px 6px', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', letterSpacing: '0.03em' }}>
                {group.groupTitle}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {group.items.map(item => {
                  const isActive = currentPage === item.key
                  const linkStyle: React.CSSProperties = {
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '9px 12px',
                    borderRadius: 8,
                    fontSize: '0.88rem',
                    fontWeight: isActive ? 800 : 500,
                    color: isActive ? '#fff' : '#cbd5e1',
                    backgroundColor: isActive ? 'var(--bg-sidebar-active)' : 'transparent',
                    borderLeft: isActive ? '3px solid #60a5fa' : '3px solid transparent',
                  }
                  if (item.external) {
                    return (
                      <a
                        key={item.key}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="sidebar-link"
                        style={linkStyle}
                      >
                        <span style={{ fontSize: '1rem', width: 22, textAlign: 'center' }}>{item.icon}</span>
                        <span>{item.label}</span>
                      </a>
                    )
                  }
                  return (
                    <Link
                      key={item.key}
                      href={item.href}
                      className={`sidebar-link ${isActive ? 'active' : ''}`}
                      onClick={() => setMobileMenuOpen(false)}
                      style={linkStyle}
                    >
                      <span style={{ fontSize: '1rem', width: 22, textAlign: 'center' }}>{item.icon}</span>
                      <span>{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        <div style={{ padding: '10px 14px', fontSize: '0.74rem', color: '#94a3b8', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          학생 실명 미사용 · 4자리 학생코드 전용
        </div>

        <div
          style={{
            padding: '12px 14px',
            background: 'rgba(0,0,0,0.22)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden' }}>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: roleBadge.color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '0.8rem',
                color: '#fff',
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              {roleBadge.mark}
            </div>
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.name || user.id}
              </div>
              <div style={{ fontSize: '0.73rem', color: '#94a3b8' }}>{roleBadge.text}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.16)',
              color: '#e2e8f0',
              cursor: 'pointer',
              fontSize: '0.75rem',
              fontWeight: 700,
              padding: '6px 10px',
              borderRadius: 6,
            }}
          >
            로그아웃
          </button>
        </div>
      </aside>

      <div className="app-main-wrapper">
        <header className="app-topbar no-print">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="mobile-hamburger"
              style={{ display: 'none', background: 'none', border: '1px solid var(--border-subtle)', borderRadius: 6, padding: '6px 10px', fontSize: '1rem', cursor: 'pointer' }}
            >
              ☰
            </button>
            <div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {title || '경은학교 개별화교육계획(IEP) 운영'}
              </div>
              {subtitle && <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{subtitle}</div>}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {headerActions}
            <span className={`badge ${admin ? 'badge-warn' : 'badge-info'}`}>{admin ? '관리자' : roleBadge.text}</span>
          </div>
        </header>
        <main className="app-content">{children}</main>
      </div>

      <style jsx>{`
        .sidebar-link:hover {
          background-color: var(--bg-sidebar-hover) !important;
          color: #ffffff !important;
        }
        @media (max-width: 1024px) {
          .mobile-hamburger {
            display: block !important;
          }
          .mobile-sidebar-backdrop {
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.4);
            z-index: 95;
          }
          .app-sidebar {
            position: fixed;
            top: 0;
            left: -260px;
            height: 100vh;
            width: 240px;
            transition: left 0.22s ease;
          }
          .app-sidebar.mobile-open {
            left: 0 !important;
          }
          .mobile-close-btn {
            display: block !important;
          }
        }
      `}</style>
    </div>
  )
}
