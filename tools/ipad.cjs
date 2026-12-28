// Nur beim Paketbau: klassisches ES5 ohne Laufzeitabhängigkeiten.
const fs = require('node:fs')
const path = require('node:path')
const dir = path.join(__dirname, '../Wetterkiek/skins/Wetterkiek/ipad')
const source = ['data','chart','app'].map(name =>
  fs.readFileSync(path.join(dir,name+'.js'),'utf8')).join('\n;\n')
const { code } = require('esbuild').transformSync(
  "(function(){'use strict';\n"+source+'\n}());', {target:'es5', minify:true, charset:'utf8'})
fs.writeFileSync(path.join(dir,'bundle.js'),code)
