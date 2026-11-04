#!/usr/bin/env node
/**
 * scripts/extract-release-notes.mjs — 从 CHANGELOG.md 取出某个版本的段落，
 * 作为 GitHub Release 的正文（body）。
 *
 * 用法（CI）：
 *   node scripts/extract-release-notes.mjs 2.1.1 > release-notes.md
 *
 * 行为：
 *   - 定位 `## <version>` 标题行（允许 v 前缀、日期后缀），收集其下到下一个
 *     `## ` 标题之前的全部内容（去掉标题行本身与尾部空行）。
 *   - 追加一行 `**Full Changelog**: <compare-url>`（有上一个 tag 时用 compare，
 *     否则退回 release tag 链接），保证既有版本说明也保留方便的对比入口。
 *   - 找不到该版本段落时，输出一条指向 CHANGELOG 的兜底说明，绝不让 Release
 *     正文为空。
 */

import { existsSync, readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'

const version = (process.argv[2] || '').trim().replace(/^v/i, '')
if (!version) {
  console.error('usage: extract-release-notes.mjs <version>')
  process.exit(1)
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Return the markdown body under `## <version>` in CHANGELOG.md. */
function sectionFromChangelog() {
  if (!existsSync('CHANGELOG.md')) return ''
  const lines = readFileSync('CHANGELOG.md', 'utf8').split(/\r?\n/)
  const heading = new RegExp(`^##\\s+v?${escapeRe(version)}(?![0-9.])`)
  const start = lines.findIndex((line) => heading.test(line))
  if (start < 0) return ''
  const out = []
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) break
    out.push(lines[i])
  }
  return out.join('\n').trim()
}

/** Previous tag reachable from the release commit, for a compare link. */
function previousTag() {
  for (const ref of [`v${version}^`, `${version}^`, 'HEAD~1']) {
    try {
      const tag = execSync(`git describe --tags --abbrev=0 ${ref}`, {
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .toString()
        .trim()
      if (tag && tag !== `v${version}` && tag !== version) return tag
    } catch {
      /* try the next ref */
    }
  }
  return ''
}

const repo = process.env.GITHUB_REPOSITORY || ''
let compare = ''
if (repo) {
  const prev = previousTag()
  compare = prev
    ? `https://github.com/${repo}/compare/${prev}...v${version}`
    : `https://github.com/${repo}/releases/tag/v${version}`
}

const body = sectionFromChangelog()
const parts = body
  ? [body]
  : [
      `详见 [CHANGELOG.md](https://github.com/${repo || ''}/blob/main/CHANGELOG.md) 的 ${version} 段。`,
      repo ? `**Release**: https://github.com/${repo}/releases/tag/v${version}` : '',
    ].filter(Boolean)
if (body && compare) parts.push(`**Full Changelog**: ${compare}`)

process.stdout.write(parts.join('\n\n') + '\n')
