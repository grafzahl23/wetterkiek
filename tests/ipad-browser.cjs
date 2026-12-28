// Ziel ist die isolierte Minuten-Teststation mit aktivierter Zusatzansicht.
const { chromium, webkit } = require('playwright')
const assert = require('node:assert/strict')
const root = new URL(process.env.IPAD_URL || 'http://127.0.0.1:8767/ipad/')

async function checkSun(browser, status) {
  const page = await browser.newPage({viewport:{width:1024,height:704},timezoneId:'America/New_York'})
  try {
    // Die Testuhr wird für alle XHR-Antworten anstelle der HTTP-Serveruhr verwendet.
    await page.addInitScript(() => {
      const get = XMLHttpRequest.prototype.getResponseHeader
      XMLHttpRequest.prototype.getResponseHeader = function (name) {
        return name === 'Date' ? null : get.call(this,name)
      }
    })
    const time = stamp => new Date(stamp*1000)
    await page.clock.install({time:time(status.rise-60)})
    await page.clock.pauseAt(time(status.rise-15))
    await page.goto(root.href,{waitUntil:'networkidle'})
    await page.clock.runFor(100)
    const mode = () => page.inputValue('#theme')
    const night = () => page.locator('body').evaluate(body=>body.classList.contains('night'))
    assert.equal(await mode(),'auto')
    assert.equal(await night(),true)
    await page.mouse.click(400,400)
    await page.clock.runFor(100)
    const selected = await page.textContent('#detail')
    assert.ok(selected)
    await page.clock.runFor(14800)
    assert.equal(await night(),false)
    await page.clock.setSystemTime(time(status.sunset-15))
    await page.clock.runFor(15000)
    assert.equal(await night(),true)
    assert.equal(await page.textContent('#detail'),selected)
    await page.selectOption('#theme','light')
    assert.equal(await night(),false)
    await page.selectOption('#theme','auto')
    assert.equal(await night(),true)
  } finally { await page.close() }
}

async function check(engine) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 704 },
      hasTouch: true, isMobile: true, timezoneId: 'America/New_York' })
    page.setDefaultTimeout(5000)
    const errors = [], requests = []
    let status, mode = '', current = 0, peak = 0
    page.on('pageerror', e => errors.push(e.message))
    page.on('request', r => {
      assert.equal(new URL(r.url()).origin, root.origin)
      requests.push(r)
    })
    await page.addInitScript(() => {
      const send = XMLHttpRequest.prototype.send
      const listen=EventTarget.prototype.addEventListener
      const clear=CanvasRenderingContext2D.prototype.clearRect
      window.bindings=window.draws=0
      EventTarget.prototype.addEventListener=function(...args){
        if (this===window || this===document || this instanceof HTMLCanvasElement) window.bindings++
        return listen.apply(this,args)
      }
      CanvasRenderingContext2D.prototype.clearRect=function(...args){
        window.draws++
        return clear.apply(this,args)
      }
      window.pending = window.maxPending = 0
      XMLHttpRequest.prototype.send = function (...args) {
        window.maxPending = Math.max(window.maxPending, ++window.pending)
        this.addEventListener('readystatechange', () => { if (this.readyState===4) window.pending-- })
        return send.apply(this, args)
      }
    })
    await page.route('**/v1/status.json*', async route => {
      peak = Math.max(peak, ++current)
      const response = await route.fetch()
      if (!status) status = await response.json()
      current--
      if (mode === 'offline') return route.abort()
      if (mode === 'broken') return route.fulfill({ body: 'INVALID' })
      if (mode === '503') return route.fulfill({ status: 503 })
      return route.fulfill({ response, json: status })
    })
    const text = id => page.locator('#' + id).textContent()
    async function idle() {
      await page.waitForFunction(() => window.pending === 0)
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))
    }
    async function size(begin) {
      let bytes = 0
      const loaded = requests.slice(begin)
      for (const r of loaded) {
        const res = await r.response()
        assert.equal(res.status(), 200, r.url())
        bytes += (await res.body()).length
      }
      return [loaded.length, bytes]
    }
    await page.goto(root.href)
    await page.waitForFunction(() => document.getElementById('window').textContent.length > 0)
    await idle()
    const start = await size(0)
    assert.ok(start[0] <= 9 && start[1] <= 160 * 1024)
    assert.equal(await text('window'),'Letzte 24 Stunden')
    assert.equal(await page.locator('.tools,#periods,#back').evaluateAll(nodes=>nodes.every(e=>!e.offsetWidth)),true)
    assert.match(await text('rainKey'),/Regensumme.*Regenrate/)
    assert.equal(await text('detail'),'')
    assert.match(await page.locator('.primary #outHumidity').textContent(),/%/)
    assert.match(await page.locator('.air #pressureTrend').textContent(),/^[↗↘→].*mbar$/)
    const charts = status.groups.map(g=>g[0])
    assert.deepEqual(await page.locator('#field option').evaluateAll(options=>options.map(o=>o.value)),charts)
    assert.equal(await page.locator('#legend button').count(),2)
    const toggle=page.locator('#legend button').nth(1)
    const image=()=>page.locator('canvas').evaluate(canvas=>canvas.toDataURL())
    const both=await image()
    const reqCount=requests.length
    await toggle.tap()
    await idle()
    assert.equal(await toggle.getAttribute('aria-pressed'),'false')
    assert.notEqual(await image(),both)
    await toggle.tap()
    await idle()
    assert.equal(await image(),both)
    assert.equal(requests.length,reqCount)
    assert.doesNotMatch(await text('age'),/\d:\d/)
    assert.match(await text('age'),/Messung.*Abruf/)
    await page.tap('#times')
    assert.ok((await text('age')).includes(status.row.time.slice(11, 16)))
    assert.match(await text('age'),/Abruf .* \d\d:\d\d:\d\d/)
    await page.tap('#times')
    assert.doesNotMatch(await text('age'),/\d:\d/)
    assert.equal(requests.length,reqCount)
    assert.equal(await text('notice'), '')
    assert.equal(await page.inputValue('#theme'),'auto')
    assert.ok(status.rise && status.sunset)
    await page.selectOption('#theme','light')
    await idle()
    assert.equal(await page.locator('body').getAttribute('class'),'')
    for (const [width, height] of [[1024,640],[768,960],[1024,768],[1024,748],[1024,704]]) {
      await page.setViewportSize({ width, height })
      await page.waitForFunction(() => document.body.scrollHeight <= innerHeight && document.body.scrollWidth <= innerWidth)
      assert.ok(await page.evaluate(() => Array.from(document.querySelectorAll('button,select'))
        .every(e => !e.offsetWidth || e.offsetWidth >= 44 && e.offsetHeight >= 44)))
      const baselines = await page.evaluate(() => ['name','date','clock'].map(id => {
        const probe = document.createElement('span')
        probe.style.cssText='display:inline-block;width:0;height:0;vertical-align:baseline'
        document.getElementById(id).appendChild(probe)
        const y = probe.getBoundingClientRect().bottom
        probe.remove()
        return y
      }))
      assert.equal(new Set(baselines).size,1,`${width} × ${height}: Grundlinien ${baselines}`)
      assert.ok(await page.evaluate(() => {
        const box = id => document.getElementById(id).getBoundingClientRect()
        return box('trendLabel').right < box('pressureTrend').left &&
          Math.max(box('dewpoint').right,box('extremes').right) < document.querySelector('.humidity').getBoundingClientRect().left
      }))
    }
    if (process.env.VISUAL) await page.screenshot({path: `${process.env.VISUAL}/${engine.name()}-hell.png`})
    await page.selectOption('#theme','dark')
    await idle()
    assert.equal(await page.locator('body').getAttribute('class'), 'night')
    if (process.env.VISUAL) await page.screenshot({path: `${process.env.VISUAL}/${engine.name()}-dunkel.png`})
    const canvas=page.locator('canvas')
    const originalBox=await canvas.boundingBox()
    await canvas.tap()
    await idle()
    assert.match(await text('detail'),/Temperatur.*Taupunkt.*Summe.*Regenrate/)
    assert.deepEqual(await canvas.boundingBox(),originalBox)
    await canvas.tap()
    await idle()
    assert.equal(await text('detail'),'')
    await canvas.tap({position:{x:330,y:originalBox.height-50}})
    await idle()
    assert.match(await text('detail'),/Temperatur.*Taupunkt.*Summe.*Regenrate/)
    await page.tap('[data-field="outTemp"]')
    await idle()
    assert.equal(await page.locator('#periods .on').textContent(),'Heute')
    assert.match(await text('range'),/00:00 –/)
    assert.equal(await text('detail'),'')
    assert.ok(await canvas.evaluate(e=>e.height<250))
    // Fingerwechsel am ausgelieferten Skript, unabhängig von der Touch-Hardware.
    const gestures=await page.evaluate(()=>{
      const chart=document.getElementById('chart'), rect=chart.getBoundingClientRect()
      const finger=(identifier,x,target=chart)=>({identifier,target,
        clientX:rect.left+x,clientY:rect.top+55})
      const send=(type,touches,target=chart)=>{
        const event=new Event(type,{bubbles:true,cancelable:true})
        Object.defineProperty(event,'touches',{value:touches})
        return !target.dispatchEvent(event)
      }
      const first=finger(1,220), second=finger(2,320), side=finger(3,60,document.body)
      const handled=[send('touchstart',[first]),send('touchstart',[first,second]),
        send('touchmove',[finger(2,370),finger(1,170)]),send('touchend',[finger(1,170)]),
        send('touchmove',[finger(1,170)])]
      send('touchcancel',[])
      chart.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,clientX:first.clientX}))
      document.dispatchEvent(new MouseEvent('mouseup'))
      send('touchstart',[first])
      handled.push(send('touchstart',[first,second,finger(3,400)]))
      send('touchend',[])
      send('touchstart',[first])
      handled.push(send('touchstart',[first,side],document.body))
      handled.push(send('touchmove',[first,side],document.body))
      send('touchend',[])
      handled.push(send('touchstart',[side],document.body))
      return handled
    })
    assert.deepEqual(gestures,[true,true,true,true,true,false,false,false,false])
    await idle()
    assert.equal(await text('detail'),'')
    assert.match(await text('range'),/00:00 –/)
    await canvas.tap()
    await idle()
    assert.match(await text('detail'),/Temperatur.*Taupunkt/)
    await page.tap('#back')
    await idle()
    assert.equal(await text('detail'),'')
    assert.deepEqual(await canvas.boundingBox(),originalBox)
    await page.tap('[data-field="outTemp"]')
    await idle()
    const before = requests.length
    await page.tap('#periods button:last-child')
    await idle()
    const long = await size(before)
    assert.ok(long[0] <= 12 && long[1] <= 192 * 1024)
    assert.match(await text('step'), /1 h/)
    await page.tap('[data-field="windSpeed"]')
    await idle()
    const wind = await size(before+long[0])
    assert.ok(wind[0] <= 12 && wind[1] <= 192 * 1024)
    assert.equal(await page.locator('#legend button').count(),3)
    assert.equal(await text('detail'),'')
    await canvas.tap()
    await idle()
    assert.match(await text('detail'),/Wind.*Böen.*°/)
    if (process.env.VISUAL) await page.screenshot({path:`${process.env.VISUAL}/${engine.name()}-wind.png`})
    await page.tap('[data-field="rain"]')
    await page.locator('#periods button').nth(5).click()
    await idle()
    assert.equal(await text('detail'),'')
    await canvas.tap()
    await idle()
    assert.match(await text('detail'),/Summe.*Intervall.*Regenrate/)
    if (process.env.VISUAL) await page.screenshot({path:`${process.env.VISUAL}/${engine.name()}-regen.png`})
    for (const f of ['outHumidity','barometer','outTemp']) {
      await page.tap(`[data-field="${f}"]`)
      await idle()
      assert.equal(await page.locator('#field').inputValue(),f)
      assert.ok((await text('detail')).includes(status.names[f]))
    }
    const resources=()=>page.evaluate(()=>{
      const surface=document.querySelector('canvas')
      return {elements:document.getElementsByTagName('*').length,
        handlers:window.bindings+Array.from(document.querySelectorAll('*')).filter(e=>e.onclick||e.onchange).length,
        width:surface.width,height:surface.height}
    })
    const initial=await resources()
    for (let i=0; i<50; i++) {
      await page.selectOption('#field',charts[i % charts.length])
      await page.locator('#periods button').nth(i % 8).click()
      await idle()
      assert.equal(await text('notice'), '', `Wechsel ${i}`)
      assert.equal(await text('detail'),'')
      await canvas.tap()
      await idle()
      assert.ok(await text('detail'))
      assert.doesNotMatch(await text('detail'), /[\r\n↓]/)
      assert.ok(await page.locator('#detail').evaluate(e => e.scrollHeight <= e.clientHeight))
      assert.equal(await page.locator('canvas').count(), 1)
      const r=await resources()
      assert.ok(r.width<=1024 && r.height<=384)
      assert.ok(r.elements<=initial.elements+1 && r.handlers<=initial.handlers+1)
    }
    await page.selectOption('#field', 'outTemp')
    await page.locator('#periods button').nth(4).click()
    await idle()
    assert.deepEqual(await resources(),initial)
    console.log(engine.name(),'vor/nach 50 Wechseln',initial)
    const bounds = await text('range')
    await page.tap('#prev')
    await idle()
    assert.match(await text('range'), /Historie/)
    const earlier = await text('range')
    await page.tap('#plus')
    await idle()
    assert.notEqual(await text('range'), earlier)
    await page.tap('#minus')
    await idle()
    assert.equal(await text('range'), earlier)
    await page.tap('#reset')
    await idle()
    assert.equal(await text('detail'),'')
    assert.equal(await text('range'), bounds)
    await page.mouse.click(310,410)
    await idle()
    const clicked=await text('detail')
    await page.touchscreen.tap(400,400)
    await idle()
    const marked = await text('detail')
    assert.notEqual(marked,clicked)
    await page.locator('canvas').press('ArrowRight')
    await idle()
    assert.notEqual(await text('detail'), marked)
    const selection=await text('detail')
    await page.selectOption('#field','windSpeed')
    await idle()
    assert.equal(await text('range'),bounds)
    assert.match(await text('step'),/10 min/)
    await page.selectOption('#field','outTemp')
    await idle()
    assert.equal(await text('detail'),selection)
    const prior = requests.length
    const draws=await page.evaluate(()=>window.draws)
    await page.tap('#retry')
    await idle()
    assert.equal(requests.length, prior + 1)
    assert.equal(await page.evaluate(()=>window.draws),draws)
    assert.equal(await text('detail'),selection)
    await canvas.press('Escape')
    await idle()
    assert.equal(await text('detail'),'')
    assert.equal(await text('range'), bounds)
    const saved = await text('outTemp')
    for (mode of ['broken', 'offline', '503']) {
      await page.tap('#retry')
      await idle()
      assert.match(await text('retry'), /↻/)
      assert.equal(await text('outTemp'), saved)
    }
    mode = ''
    await page.tap('#retry')
    await idle()
    assert.doesNotMatch(await text('retry'), /Netzfehler|HTTP|Datenfehler/)
    assert.equal(peak,1)
    assert.equal(await page.evaluate(() => window.maxPending),1)
    assert.equal(requests.filter(r => r.resourceType()==='document').length,1)
    assert.deepEqual(errors,[])
    await page.selectOption('#field','rain')
    await idle()
    await page.reload()
    await idle()
    assert.equal(await page.locator('#field').inputValue(),'rain')
    assert.equal(await text('detail'),'')
    assert.ok(await page.locator('#periods').isHidden())
    await page.tap('[data-field="rain"]')
    await idle()
    assert.equal(await page.locator('#periods .on').textContent(),'24 h')
    assert.equal(await page.locator('body').getAttribute('class'),'night')
    assert.equal(await page.inputValue('#theme'),'dark')
    await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('gesperrt')}}))
    await page.reload()
    await idle()
    assert.equal(await page.locator('#field').inputValue(),'outTemp')
    assert.ok(await page.locator('#periods').isHidden())
    await page.tap('[data-field="outTemp"]')
    await idle()
    assert.equal(await page.locator('#periods .on').textContent(),'Heute')
    assert.equal(await page.inputValue('#theme'),'auto')
    await page.selectOption('#theme','dark')
    await idle()
    assert.equal(await page.locator('body').getAttribute('class'),'night')
    assert.deepEqual(errors,[])
    await checkSun(browser,status)
    console.log(engine.name(), 'Sonnenwechsel OK · Aufrufe/Bytes Übersicht', start, '30 Tage Temperatur', long, 'Wind',wind)
  } finally { await browser.close() }
}
Promise.all([chromium,webkit].map(check)).catch(e => { console.error(e); process.exitCode = 1 })
