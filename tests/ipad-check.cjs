// Prüfung der vom installierten ZIP erzeugten Dateien. Node mit --expose-internals starten.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const acorn = require('internal/deps/acorn/acorn/dist/acorn')
const root = process.argv[2] || '.station/public_html/wetterkiek/ipad'
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
function script(source) {
  acorn.parse(source, { ecmaVersion: 5 })
  assert.doesNotMatch(source, /\b(fetch|Promise|Map|Set|serviceWorker|ResizeObserver|AbortController|PointerEvent|eval|import|includes|startsWith|padStart|replaceAll)\b/)
}
function style(source) {
  assert.doesNotMatch(source, /@import|@font-face|@container|\bgrid\b|var\(|--[a-z]|url\(/i)
}
assert.throws(() => script('const f = () => 1'), SyntaxError)
assert.throws(() => script('fetch("status.json")'), assert.AssertionError)
assert.throws(() => style('body{display:grid}'), assert.AssertionError)
assert.doesNotMatch(html, /type="module"|user-scalable|maximum-scale|\son\w+=|<style/i)
const resources = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1])
assert.match(html, /name="apple-mobile-web-app-capable" content="yes"/)
assert.match(html, /rel="apple-touch-icon" href="\.\.\/apple-touch-icon.png"/)
assert.equal(resources.length, 4)
let total = Buffer.byteLength(html)
assert.ok(total <= 8192)
for (const name of resources) {
  if (name === '../apple-touch-icon.png') {
    const icon = fs.readFileSync(path.join(root,name))
    assert.equal(icon.readUInt32BE(16),180)
    assert.equal(icon.readUInt32BE(20),180)
    total += icon.length
    continue
  }
  assert.match(name, /^assets\/[a-f0-9]{20}\/(style\.css|app\.js|land\.svg)$/)
  const data = fs.readFileSync(path.join(root, name))
  total += data.length
  if (name.endsWith('.js')) {
    assert.ok(data.length <= 32768)
    script(data.toString())
  } else if (name.endsWith('.css')) {
    assert.ok(data.length <= 10240)
    style(data.toString())
  } else assert.doesNotMatch(data.toString(), /<script|href=/)
}
assert.ok(total <= 51200)
assert.ok(fs.statSync(path.join(root, 'v1/status.json')).size <= 4096)
console.log(`ES5, CSS, lokale Ressourcen und Gegenproben OK · Oberfläche ${total} B`)
