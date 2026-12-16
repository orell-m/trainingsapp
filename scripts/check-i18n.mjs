// Prüft, ob jeder Text in t(...) eine englische Übersetzung in src/i18n/en.ts hat.
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const src = join(dirname(fileURLToPath(import.meta.url)), '../src')
const unescape = (s) => s.replace(/\\(.)/g, '$1')
const keys = new Set(
  [...readFileSync(join(src, 'i18n/en.ts'), 'utf8').matchAll(/^ {2}'((?:[^'\\]|\\.)*)':/gm)].map((m) => unescape(m[1])),
)

const missing = []
for (const file of readdirSync(src, { recursive: true })) {
  if (!/\.tsx?$/.test(file) || file.startsWith('i18n')) continue
  const code = readFileSync(join(src, file), 'utf8')
  for (const m of code.matchAll(/(?<![\w.])t\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g)) {
    const key = unescape(m[1] ?? m[2])
    if (!keys.has(key)) missing.push(`${file}: ${key}`)
  }
}

if (missing.length) {
  console.error(`Ohne englische Übersetzung (src/i18n/en.ts):\n${missing.join('\n')}`)
  process.exit(1)
}
