// A closed asset list. Developer fixtures and runtime bindings never enter the site.
import { buildSync } from 'esbuild'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root = new URL('./public/', import.meta.url)
export function publicFiles() {
  const read = (file) => readFileSync(new URL(file, root), 'utf8')
  const { outputFiles } = buildSync({
    entryPoints: [fileURLToPath(new URL('app.js', root))],
    bundle: true,
    write: false,
    platform: 'browser',
    target: 'es2022',
    format: 'esm',
    legalComments: 'none',
    external: ['./plan.mjs', './copy.mjs'],
  })
  return {
    'index.html': read('index.html'),
    'plan.mjs': read('plan.mjs'),
    'copy.mjs': read('copy.mjs'),
    'style.css': ['style.css', 'rhythm.css', 'editor.css', 'value.css'].map(read).join('\n'),
    'app.js': outputFiles[0].text,
  }
}
