/** PluginBadges — 一个「设置/关于」齿轮小图标。
 *
 * 主页上只保留这一个图标，不占版面；点开后是关于面板：版本号、项目简介、
 * 开源链接（GitHub / npm / Issues）、检测更新、自动检测开关、Star 引导。
 * 网络检测静默进行、失败静默降级，不影响正常使用。
 */

import React from '../react'
import type { TFunc } from '../../shared/types'
import { fmt } from '../labels'

/** 构建期注入（scripts/build.mjs 的 define）；未注入时降级为 dev。 */
const VERSION: string = typeof __MPRO_VERSION__ === 'string' && __MPRO_VERSION__ ? __MPRO_VERSION__ : 'dev'

const REPO = 'https://github.com/wqy8593521/dsh-model-pro'
const NPM = 'https://www.npmjs.com/package/dsh-model-pro'
const REGISTRY = 'https://registry.npmjs.org/dsh-model-pro/latest'

const CACHE_KEY = 'dsh-model-pro:update-check'
const AUTO_KEY = 'dsh-model-pro:auto-update'
const TTL_OK = 12 * 60 * 60 * 1000 // 有结果：12h
const TTL_ERR = 30 * 60 * 1000 // 失败：30min

type Cache = { version: string | null; ts: number; failed?: boolean }

function readCache(): Cache | null {
  try {
    const raw = globalThis.localStorage?.getItem(CACHE_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Cache
    if (!v || typeof v.ts !== 'number') return null
    if (Date.now() - v.ts > (v.failed ? TTL_ERR : TTL_OK)) return null
    return v
  } catch {
    return null
  }
}

function writeCache(c: Cache) {
  try {
    globalThis.localStorage?.setItem(CACHE_KEY, JSON.stringify(c))
  } catch {
    /* 隐私模式 / 配额满：忽略 */
  }
}

function autoEnabled(): boolean {
  try {
    return globalThis.localStorage?.getItem(AUTO_KEY) !== '0'
  } catch {
    return true
  }
}

function setAuto(on: boolean) {
  try {
    globalThis.localStorage?.setItem(AUTO_KEY, on ? '1' : '0')
  } catch {
    /* ignore */
  }
}

/** `1.2.3-rc.4` → [1,2,3]；非法返回 null。 */
function parseVersion(v: string | null | undefined): number[] | null {
  if (typeof v !== 'string') return null
  const core = v.trim().replace(/^v/i, '').split(/[+-]/)[0]
  const parts = core.split('.')
  if (parts.length < 2 || parts.some((p) => p === '' || !/^\d+$/.test(p))) return null
  return [Number(parts[0]), Number(parts[1]), Number(parts[2] ?? 0)]
}

function isNewer(latest: string | null, current: string): boolean {
  const a = parseVersion(latest)
  const b = parseVersion(current)
  if (!a || !b) return false
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}

const IconGear = React.createElement(
  'svg',
  { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
  [
    React.createElement('circle', { key: 'c', cx: 12, cy: 12, r: 3.2 }),
    React.createElement('path', {
      key: 'p',
      d: 'M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z',
    }),
  ],
)

const IconStar = React.createElement(
  'svg',
  { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' },
  React.createElement('path', {
    d: 'M12 3.2l2.6 5.27 5.82.85-4.21 4.1.99 5.79L12 16.48l-5.2 2.73.99-5.79-4.21-4.1 5.82-.85z',
  }),
)

export function PluginBadges({ t }: { t: TFunc }) {
  const [open, setOpen] = React.useState(false)
  const [checking, setChecking] = React.useState(false)
  const [latest, setLatest] = React.useState<string | null>(null)
  const [auto, setAutoState] = React.useState<boolean>(true)
  const [note, setNote] = React.useState<'' | 'ok' | 'fail'>('')

  const available = latest !== null && isNewer(latest, VERSION)

  const runCheck = React.useCallback(async (silent: boolean) => {
    if (typeof fetch !== 'function') {
      if (!silent) setNote('fail')
      return
    }
    setChecking(true)
    if (!silent) setNote('')
    try {
      const res = await fetch(REGISTRY, { headers: { accept: 'application/json' }, cache: 'no-store' })
      if (!res || !res.ok) throw new Error(String(res && res.status))
      const data: any = await res.json()
      const v = data && typeof data.version === 'string' ? data.version : null
      setLatest(v)
      writeCache({ version: v, ts: Date.now() })
      if (!silent) setNote('ok')
    } catch {
      writeCache({ version: null, ts: Date.now(), failed: true })
      if (!silent) setNote('fail')
    } finally {
      setChecking(false)
    }
  }, [])

  React.useEffect(() => {
    const on = autoEnabled()
    setAutoState(on)
    const cached = readCache()
    if (cached) {
      setLatest(cached.version)
      return
    }
    if (on) void runCheck(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggleAuto = (next: boolean) => {
    setAutoState(next)
    setAuto(next)
    if (next && latest === null) void runCheck(true)
  }

  const statusText = checking
    ? t('checkingUpdate')
    : available
      ? fmt(t('updateAvailable'), { v: latest || '' })
      : note === 'ok'
        ? t('upToDate')
        : note === 'fail'
          ? t('updateError')
          : ''
  const statusKind = checking ? '' : available ? 'mpro-updAvail' : note === 'ok' ? 'mpro-updOk' : note === 'fail' ? 'mpro-updFail' : ''

  return (
    <div className="mpro-badges">
      <button type="button" className="mpro-icon" onClick={() => setOpen(true)} title={t('about')} aria-label={t('about')}>
        {IconGear}
      </button>
      {open ? (
        <div className="mpro-modalOverlay" onClick={() => setOpen(false)}>
          <div className="mpro-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={t('about')}>
            <div className="mpro-modalHead">
              <div>
                <div className="mpro-modalTitle">模型 Pro</div>
                <div className="mpro-modalSub">
                  {t('version')} v{VERSION}
                </div>
              </div>
              <button type="button" className="mpro-icon mpro-iconX" onClick={() => setOpen(false)} aria-label={t('close')}>
                ×
              </button>
            </div>
            <p className="mpro-modalText">{t('aboutIntro')}</p>
            <div className="mpro-updRow">
              <button type="button" className="mpro-btn mpro-btnSm" onClick={() => void runCheck(false)} disabled={checking}>
                {checking ? t('checkingUpdate') : t('checkUpdate')}
              </button>
              {statusText ? <span className={'mpro-updStatus ' + statusKind}>{statusText}</span> : null}
            </div>
            <div className="mpro-modalLinks">
              <a href={REPO} target="_blank" rel="noreferrer">GitHub</a>
              <a href={NPM} target="_blank" rel="noreferrer">npm</a>
              <a href={REPO + '/issues'} target="_blank" rel="noreferrer">{t('issues')}</a>
            </div>
            <label className="mpro-switch">
              <input type="checkbox" checked={auto} onChange={(e) => toggleAuto(e.currentTarget.checked)} />
              {t('autoCheck')}
            </label>
            <a className="mpro-starCta" href={REPO} target="_blank" rel="noreferrer">
              <span className="mpro-starCtaIcon">{IconStar}</span>
              <span>{t('starCta')}</span>
            </a>
          </div>
        </div>
      ) : null}
    </div>
  )
}
