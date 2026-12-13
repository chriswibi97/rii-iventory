import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'

const base = new URL('../', import.meta.url)
const output = new URL('dist/apps-script/', base)
mkdirSync(output, { recursive: true })
const built = new URL('dist/index.html', base)
if (!existsSync(built)) throw new Error('Run npm run build first.')
let html = readFileSync(built, 'utf8')
let scripts = 0
let styles = 0
html = html.replace(/<script\b[^>]*src="([^"]+)"[^>]*><\/script>/g, (_, file) => {
  scripts++
  const js = readFileSync(new URL(file.replace(/^\//, ''), new URL('dist/', base)), 'utf8')
  return '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script>'
}).replace(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, file) => {
  styles++
  const css = readFileSync(new URL(file.replace(/^\//, ''), new URL('dist/', base)), 'utf8')
  return '<style>' + css + '</style>'
})
if (scripts !== 1 || styles !== 1) throw new Error('Expected one JavaScript and one CSS bundle.')
writeFileSync(new URL('Index.html', output), html.replace('</head>', '<meta name="inventory-source" content="google-sheet"></head>'))
for (const name of ['Code.gs', 'appsscript.json']) {
  copyFileSync(new URL(name, import.meta.url), new URL(name, output))
}
