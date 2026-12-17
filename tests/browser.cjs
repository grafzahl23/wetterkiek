// Start nach Bereitstellung der Testberichte unter /wetterkiek/, /en/ und /us/.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const origin = process.env.TEST_URL || 'http://127.0.0.1:8765'
const errors = []
const screenshots = process.env.VISUAL
const widths = [320, 390, 980, 981, 1360]
const observeErrors = (page) => {
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('request', (req) => {
    if (!req.url().startsWith(origin) && !req.url().startsWith('file:')) errors.push(req.url())
  })
}
async function open(page, view) {
  await page.locator(`nav [data-view="${view}"]`).click()
  await page.waitForSelector(
    ['.overview-charts .graph svg', '.charts .graph svg', '.graph svg', '.months button', 'pre'][view],
  )
}
async function layout(page) {
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme })
    for (const width of widths) {
      await page.setViewportSize({ width, height: 840 })
      for (let v = 0; v < 5; v++) {
        await open(page, v)
        const info = await page.evaluate(async () => {
          await document.fonts.ready
          const charts = [...document.querySelectorAll('.charts .panel')]
          return [
            document.documentElement.scrollWidth - innerWidth,
            new Set(charts.map((c) => c.offsetLeft)).size,
            new Set(charts.map((c) => c.offsetTop)).size,
            document.querySelectorAll('main .graph svg').length,
            document.querySelector('main').innerText.match(/NaN|undefined/),
          ]
        })
        if (
          info[0] > 0 ||
          info[4] ||
          (v === 1 && (info[1] !== 1 || info[2] !== 4 || info[3] !== 4)) ||
          (v === 0 &&
            (info[1] !== (width > 980 ? 2 : 1) || info[2] !== (width > 980 ? 2 : 4) || info[3] !== 4))
        )
          errors.push([page.url(), scheme, width, v, info])
        if (screenshots)
          await page.screenshot({
            path: `${screenshots}/skin-${scheme}-${width}-${v}.png`,
            fullPage: true,
          })
      }
    }
  }
}
async function check(browser, site) {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 850 },
    timezoneId: 'America/New_York',
  })
  page.setDefaultTimeout(5000)
  observeErrors(page)
  const urls = []
  page.on('request', (req) => urls.push(req.url()))
  await page.goto(`${origin}/${site}/`)
  await page.waitForSelector('.overview-charts .graph svg')
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Page.enable')
  const app = await cdp.send('Page.getAppManifest')
  assert.deepEqual(app.errors, [])
  assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors, [])
  const manifest = JSON.parse(app.data)
  assert.equal(manifest.lang, site === 'wetterkiek' ? 'de' : 'en')
  assert.equal(manifest.short_name, 'WS Musterort')
  assert.equal(manifest.display, 'standalone')
  assert.equal(app.manifest.id, page.url())
  assert.equal(app.manifest.scope, page.url())
  assert.equal(app.manifest.startUrl, page.url())
  assert.deepEqual(
    app.manifest.shortcuts.map((shortcut) => shortcut.url),
    [0, 1, 2, 3].map((v) => `${page.url()}#v=${v}`),
  )
  await cdp.detach()
  assert(!urls.some((url) => url.endsWith('.json')))
  assert(!urls.some((u) => u.includes('-diag.json')))
  await page.click('.diagnosis summary')
  await page.waitForSelector('[data-chart=supplyVoltage] svg')
  assert(urls.some((u) => u.includes('-diag.json')))
  assert.match(await page.locator('.readings').innerText(), /0 %\n/)
  if (site === 'wetterkiek') {
    assert.match(
      await page.locator('.readings').innerText(),
      /Keine Batteriewarnung.*16:20.*Kondensator.*Solarzelle/s,
    )
    await page.click('[data-chart=supplyVoltage]')
    assert.match(
      await page.locator('.diagnosis .tip.pinned').innerText(),
      /Kondensator: .* V.*Solarzelle: .* V/s,
    )
  }
  await page.click('.diagnosis summary')
  const initial = await page.evaluate(() => [
    document.title,
    station.rows.length,
    station.fields,
    station.lang,
    station.units,
    performance
      .getEntriesByType('resource')
      .reduce((s, r) => s + r.encodedBodySize, performance.getEntriesByType('navigation')[0].encodedBodySize),
  ])
  console.log(site, initial[0], initial[1], initial[3], initial[4].outTemp, initial[5])
  assert.equal(initial[3], site === 'wetterkiek' ? 'de' : 'en')
  assert.equal(initial[4].outTemp, site === 'us' ? '°F' : '°C')
  assert.equal(initial[1], 50)
  assert.match(
    await page.locator('.felt').innerText(),
    site === 'us' ? /Feels like\s*66.6 °F/ : site === 'en' ? /Feels like\s*19.2 °C/ : /Gefühlt\s*19,2 °C/,
  )
  assert.equal(
    await page.locator('footer a').getAttribute('href'),
    'https://github.com/grafzahl23/wetterkiek',
  )
  assert.equal(await page.locator('[data-period]').count(), 0)
  assert.match(await page.locator('.section-row h2').innerText(), /· (Heute|Today)$/)
  for (const chart of await page.locator('.overview-charts .graph').all()) {
    assert.match(await chart.innerText(), /00:00/)
    assert(
      await chart.evaluate(
        (el) =>
          graphs.get(el).from === station.today.start &&
          graphs.get(el).points.every((p) => p.t > station.today.start),
      ),
    )
  }
  assert.match(await page.locator('.stamp').innerText(), /16:40/)
  assert.match(await page.locator('.almanac').innerText(), /04:54/)
  const almanac = page.locator('.almanac summary')
  await almanac.press('Enter')
  const sky = await page.locator('.sky-details').innerText()
  assert.match(sky, /04:02–04:54/)
  assert.match(sky, /00:19 \(\+1\)/)
  assert.match(sky, /01:56/)
  assert.match(sky, site === 'wetterkiek' ? /Mondaufgang.*10:15/s : /Moonrise.*10:15/s)
  await almanac.press('Enter')
  const select = async (id, value) => page.selectOption('#' + id, String(value))
  const period = async (n) => {
    await page.click(`[data-period="${n}"]`)
    await page.waitForSelector('.graph svg')
  }
  const nav = async (v) => open(page, v)
  const graph = page.locator('.graph').first()
  await page.locator('[data-chart=windSpeed]').press('End')
  assert.match(await page.locator('.tip:visible').first().innerText(), /141\s?°/)
  await graph.hover()
  await page.mouse.move(0, 0)
  if (site === 'wetterkiek') {
    const rain = page.locator('[data-chart=rain]')
    await rain.press('End')
    assert.match(
      await rain.locator('.tip').innerText(),
      /Kumuliert: 0,4 mm.*Im Intervall: 0,0 mm.*Regenrate: 0,0 mm\/h/s,
    )
  }
  await page.click('.section-row [data-view="1"]')
  await page.waitForSelector('.history-charts .graph svg')
  assert.equal(await page.locator('.period .active').innerText(), site === 'wetterkiek' ? 'Heute' : 'Today')
  assert.equal(await page.locator('[data-period]').count(), 6)
  assert.equal(await graph.evaluate((el) => graphs.get(el).points.length), 50)
  await period(0)
  assert.equal(await graph.evaluate((el) => graphs.get(el).points.length), 72)
  await period(5)
  assert(await graph.evaluate((el) => graphs.get(el).from === station.today.start))
  await period(1)
  assert.equal(urls.filter((u) => /\d{4}-\d\d-\d\d\.json$/.test(u)).length, 6)
  const before = urls.length
  await period(2)
  await period(3)
  assert(!urls.slice(before).some((u) => /\d{4}-\d\d-\d\d\.json$/.test(u)))
  await nav(1)
  await select('metric', 'windGust')
  await period(4)
  await page.fill('[name=start]', '2024-02-29')
  await page.fill('[name=end]', '2024-02-29')
  await page.click('.range button')
  await page.waitForSelector('.stats small')
  assert.match(await page.locator('.stats').innerText(), /2024/)
  await page.fill('[name=end]', '2024-02-28')
  await page.click('.range button')
  assert((await page.locator('[role=alert]').innerText()).length > 0)
  assert.match(await page.locator('.stats').innerText(), /2024/)
  await nav(2)
  const table = page.locator('.numbers')
  assert.equal(await table.locator('.values').count(), 12)
  assert.match(
    await table.locator('h2').innerText(),
    site === 'wetterkiek' ? /Monatswerte/ : /Monthly values/,
  )
  assert((await table.locator('.row').innerText()).includes(initial[4].outTemp))
  await select('compare', 2)
  await page.waitForSelector('.graph svg')
  await graph.press('End')
  await page.waitForSelector('.tip:visible')
  assert.match(await page.locator('.tip').innerText(), /29.*\n.*\n.*\n1 /)
  const leap = table.locator('.values').last()
  assert.equal(await table.locator('.values').count(), 29)
  assert.equal(await leap.locator('.measured').innerText(), '–')
  assert.equal(await leap.locator('.diff').innerText(), '–')
  await leap.locator('button').press('Enter')
  assert.match(await table.locator('.extra:visible').innerText(), /2024/)
  await select('reference', 2025)
  await select('which', 'rain')
  await page.waitForSelector('.graph svg')
  assert.equal(await page.locator('#result .row p').count(), 2)
  assert.equal(await table.locator('th.years').count(), 0)
  assert.equal(await table.locator('.values').count(), 28)
  assert.equal(await table.locator('thead th').nth(2).innerText(), '2025')
  await nav(3)
  await select('year', 2025)
  await page.waitForSelector('[data-day="2025-03-01"].missing')
  await select('which', 'windGust')
  await page.click('[data-day="2025-10-08"]')
  await page.click('[data-open]')
  await page.waitForSelector('.stats small')
  assert.equal(await page.inputValue('#metric'), 'windGust')
  await page.click('[data-back]')
  await page.waitForSelector('[data-day="2025-10-08"][aria-pressed=true]')
  await nav(4)
  assert.equal(await page.inputValue('#month'), '2026-06')
  await select('year', 2024)
  for (const key of ['2024', '2024-02']) {
    await select('month', key)
    await page.waitForSelector(`a[download="NOAA-${key}.txt"]`)
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download a')])
    assert.equal(download.suggestedFilename(), `NOAA-${key}.txt`)
    assert.equal(fs.readFileSync(await download.path(), 'utf8'), await page.locator('pre').textContent())
  }
  await page.route('**/NOAA-2024-03.txt', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200))
    await route.continue()
  })
  await select('month', '2024-03')
  await select('month', '2024-04')
  await page.waitForSelector('a[download="NOAA-2024-04.txt"]')
  await page.waitForLoadState('networkidle')
  assert.match(await page.locator('pre').innerText(), /April 2024/)
  await page.route('**/NOAA-2024-01.txt', (route) => route.abort(), { times: 1 })
  await select('month', '2024-01')
  await page.waitForSelector('[data-retry]')
  assert.equal(await page.locator('pre,#download a').count(), 0)
  await page.click('[data-retry]')
  await page.waitForSelector('pre')
  await nav(0)
  await page.route('**/2026-06-11.json', (route) => route.abort(), { times: 1 })
  await nav(1)
  await period(4)
  await page.fill('[name=start]', '2026-06-11')
  await page.fill('[name=end]', '2026-06-11')
  await page.click('.range button')
  await page.waitForSelector('[data-retry]')
  await page.click('[data-retry]')
  await page.waitForSelector('.graph svg')
  await page.reload()
  if (site === 'wetterkiek') await layout(page)
  else {
    await page.setViewportSize({ width: 320, height: 740 })
    for (let i = 0; i < 5; i++) {
      await nav(i)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    }
  }
  await page.close()
}

async function interactions(browser) {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 940 },
    timezoneId: 'America/New_York',
  })
  page.setDefaultTimeout(5000)
  observeErrors(page)
  await page.goto(origin + '/wetterkiek/')
  const graph = page.locator('.graph').first()
  const pin = graph.locator('.tip.pinned:visible')
  const drag = async (start, end) => {
    await graph.locator('svg').waitFor()
    await graph.scrollIntoViewIfNeeded()
    const box = await graph.locator('svg').boundingBox()
    const x = (f) => box.x + 40 + f * (box.width - 60)
    await page.mouse.move(x(start), box.y + 94)
    await page.mouse.down()
    await page.mouse.move(x(end), box.y + 94, { steps: 5 })
    await graph.locator('.cursor rect').waitFor()
    await page.mouse.up()
    await page.waitForSelector('[data-reset]')
    await graph.locator('svg').waitFor()
  }
  await graph.click()
  await page.mouse.move(0, 0)
  const firstText = await pin.innerText()
  assert.match(firstText, /Temperatur:.*Taupunkt:/s)
  await pin.getByLabel('Nächster Messpunkt').click()
  assert.notEqual(await pin.innerText(), firstText)
  await pin.getByLabel('Voriger Messpunkt').click()
  assert.equal(await pin.innerText(), firstText)
  await page.setViewportSize({ width: 1150, height: 940 })
  assert.equal(await pin.innerText(), firstText)
  await graph.press('Escape')
  assert.equal(await pin.count(), 0)
  await drag(0.2, 0.8)
  assert.equal(await page.locator('.overview-charts .graph').count(), 4)
  await page.click('[data-reset]')
  await open(page, 1)
  await page.click('[data-period="1"]')
  await drag(1, 0.55)
  let interval = await graph.evaluate((el) => graphs.get(el))
  assert(interval.points.length > 200 && interval.points.length < 220)
  assert.match(interval.last, /2026-06-19T16:40/)
  const selectedMean = interval.points.reduce((sum, p) => sum + p.v.outTemp, 0) / interval.points.length
  assert.match(
    await page.locator('.stats').first().innerText(),
    new RegExp(selectedMean.toFixed(1).replace('.', ',')),
  )
  await page.click('[data-reset]')
  await drag(0, 0.45)
  interval = await graph.evaluate((el) => graphs.get(el))
  assert.match(interval.first, /2026-06-13/)
  assert.match(interval.last, /2026-06-16/)
  await page.click('[data-period="2"]')
  await drag(0.1, 0.2)
  assert.equal(await graph.evaluate((el) => graphs.get(el).short), true)
  await drag(0.2, 0.6)
  assert.match(await page.locator('#result .note').first().innerText(), /Archivintervalle/)
  await page.click('[data-reset]')
  await graph.locator('svg').waitFor()
  assert.equal(await graph.evaluate((el) => graphs.get(el).points.length), 30)
  await open(page, 2)
  await page.focus('#compare')
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'year')
  await page.selectOption('#year', '2025')
  await graph.locator('svg').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'year')
  assert.equal(await page.inputValue('#year'), '2025')
  await page.selectOption('#statistic', 'max')
  await graph.locator('svg').waitFor()
  await graph.press('Home')
  await graph.press('Enter')
  assert.match(await pin.innerText(), /Januar.*2025.*°C.*\+01:00.*Datenabdeckung/s)
  assert.match(await page.locator('.values.marked').innerText(), /Januar/)
  await page.click('.values.marked')
  assert.match(await page.locator('.extra:visible').innerText(), /Maximum.*°C.*\+01:00.*Datenabdeckung/s)
  assert.equal(await page.inputValue('#coverage'), 'auto')
  await page.selectOption('#coverage', 'relaxed')
  await graph.locator('svg').waitFor()
  assert.equal(await graph.evaluate((el) => graphs.get(el).points[0].b.partial), true)
  assert.equal(await page.locator('.values').first().locator('.ring').count(), 1)
  await graph.press('Home')
  await graph.press('Shift+ArrowRight')
  await graph.press('Enter')
  await page.waitForSelector('[data-reset]')
  assert.equal(await graph.evaluate((el) => graphs.get(el).points.length), 2)
  assert.equal(await page.locator('.numbers .values').count(), 2)
  assert.match(await page.locator('.numbers .values').last().innerText(), /Februar/)
  await page.click('[data-reset]')
  await page.selectOption('#statistic', 'min')
  await page.selectOption('#reference', '2024')
  await page.selectOption('#compare', '7')
  await graph.locator('svg').waitFor()
  assert.equal(
    await graph.evaluate((el) =>
      graphs.get(el).points.every((p) => p.a.value === p.a.min && p.b.value === p.b.min),
    ),
    true,
  )
  await page.selectOption('#which', 'rain')
  assert.equal(await page.locator('#statistic').count(), 0)
  await page.reload()
  await open(page, 2)
  assert.equal(await page.inputValue('#coverage'), 'relaxed')
  await page.selectOption('#coverage', 'strict')
  await graph.locator('svg').waitFor()
  assert.equal(await graph.evaluate((el) => graphs.get(el).points[0].b.partial), false)
  await page.close()
}
async function touchAndSensors(browser) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 750 },
    hasTouch: true,
    isMobile: true,
  })
  observeErrors(page)
  page.setDefaultTimeout(5000)
  await page.goto(origin + '/wetterkiek/')
  await page.tap('.almanac summary')
  await page.waitForSelector('.sky-details')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  await page.tap('.almanac summary')
  await page.tap('.diagnosis summary')
  await page.waitForSelector('.diagnosis .graph svg')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  await page.tap('.diagnosis summary')
  const graph = page.locator('[data-chart=outTemp]')
  await graph.tap()
  await graph.locator('.tip.pinned').waitFor()
  await graph.getByLabel('Markierung entfernen').tap()
  const box = await graph.locator('svg').boundingBox()
  const client = await page.context().newCDPSession(page)
  for (const [type, offset] of [
    ['touchStart', 55],
    ['touchMove', 85],
    ['touchMove', 150],
    ['touchEnd', null],
  ]) {
    await client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: offset ? [{ x: box.x + offset, y: box.y + 90 }] : [],
    })
  }
  await page.waitForSelector('[data-reset]')
  assert(await graph.evaluate((el) => graphs.get(el).points.length < 72))
  await page.tap('.section-row [data-view="1"]')
  await page.waitForSelector('.history-charts .graph svg')
  assert.equal(await graph.evaluate((el) => graphs.get(el).points.length), 50)
  for (const period of [0, 1, 2, 3]) {
    await page.tap(`[data-period="${period}"]`)
    await page.waitForSelector('[data-chart=windSpeed] svg')
    await page.tap('[data-chart=windSpeed]')
    await page.waitForSelector('[data-chart=windSpeed] .tip:visible')
    assert.match(await page.locator('[data-chart=windSpeed] .tip').innerText(), /Böen:.*km\/h/)
  }
  await page.tap('nav [data-view="2"]')
  for (const [id, value] of [
    ['which', 'rain'],
    ['year', '2025'],
    ['compare', '7'],
    ['reference', '2024'],
  ]) {
    await page.tap('#' + id)
    await page.selectOption('#' + id, value)
    await page.waitForSelector('[data-chart=comparison] svg')
    assert.equal(await page.inputValue('#' + id), value)
    assert.equal(await page.locator('select:focus').count(), 0)
  }
  await page.tap('nav [data-view="3"]')
  await page.waitForSelector('[data-day="2026-06-19"].partial')
  assert(await page.locator('[data-day="2026-06-20"]').isDisabled())
  await page.selectOption('#which', 'rain')
  await page.waitForSelector('[data-day="2026-06-19"]')
  await page.tap('[data-day="2026-06-19"]')
  await page.tap('[data-open]')
  await page.waitForSelector('.stats')
  assert.equal(await page.inputValue('#metric'), 'rain')
  await page.tap('nav [data-view="0"]')
  await page.waitForSelector('.hero')
  for (const [kind, expected] of [
    ['snow', 'Schneefall'],
    ['fog', 'Nebel'],
    ['thunder', 'Gewitter'],
  ]) {
    await page.evaluate((kind) => {
      station.weather = { kind, time: '2026-06-19T16:30:00+02:00' }
      station.today.stats.rain.total = 0
      main.innerHTML = ''
      return render()
    }, kind)
    assert.match(
      await page.locator('.condition').innerText(),
      new RegExp(`Region: ${expected}.*Open-Meteo.*16:30`, 's'),
    )
    assert.match(await page.locator('[data-field=rain] .unit').innerText(), /^0,0/)
    assert.equal(await page.locator(`.hero .${kind}`).count(), 1)
  }
  await page.evaluate(() => {
    station.weather = { kind: 'night', night: true }
    last.v.radiation = 0
    delete last.v.UV
    delete last.v.windDir
    delete last.v.rainRate
    station.astro.sunset = null
    delete station.astro.sunsetTime
    main.innerHTML = ''
    return render()
  })
  assert.match(await page.locator('[data-field=radiation]').innerText(), /0.*UV-Index –/s)
  assert.match(await page.locator('[data-field=rain]').innerText(), /Rate –/)
  assert.match(await page.locator('.almanac').innerText(), /Sonnenuntergang\s+–/)
  await page.evaluate(() => {
    station.fields = station.fields.filter((f) => !['UV', 'radiation'].includes(f))
    main.innerHTML = ''
    return render()
  })
  assert.equal(await page.locator('.card').count(), 4)
  const setCoverage = (percent, missing, warning) =>
    page.evaluate(
      (coverage) => {
        station.today.rainCoverage = coverage
        return render()
      },
      { percent, missing, warning },
    )
  await setCoverage(99.6, 4, false)
  assert.equal(await page.locator('.rain-info.warning').count(), 0)
  await page.tap('.rain-info')
  assert.match(
    await page.locator('#rain-details').innerText(),
    /99,6 % Datenabdeckung · 4 fehlende Messintervalle/,
  )
  await page.locator('.rain-info').press('Enter')
  assert(await page.locator('#rain-details').isHidden())
  await setCoverage(98, 1, true)
  await page.tap('.rain-info.warning')
  assert.match(
    await page.locator('#rain-details').innerText(),
    /98 % Datenabdeckung · 1 fehlendes Messintervall/,
  )
  // Die Schaltfläche für den Verlauf überspannt die Kachel, auch den Zahlenwert.
  const reading = await page.locator('[data-field=rain] .unit').boundingBox()
  await page.touchscreen.tap(reading.x + 10, reading.y + reading.height / 2)
  assert.equal(await page.inputValue('#metric'), 'rain')
  await page.close()
}
async function linksAndDates(browser) {
  const page = await browser.newPage({ permissions: ['clipboard-read', 'clipboard-write'] })
  page.setDefaultTimeout(5000)
  observeErrors(page)
  const root = origin + '/wetterkiek/'
  // Während eines Uploads kann das HTML vor den neuen Stundenwerten eintreffen.
  await page.route(
    /\/live\/.*\.json\?t=1781880000$/,
    async (route) => {
      const response = await route.fetch()
      const rows = await response.json()
      await route.fulfill({ response, json: rows.slice(0, -1) })
    },
    { times: 1 },
  )
  await page.goto(root)
  await page.waitForSelector('[data-retry]')
  assert.match(await page.locator('.temp').innerText(), /21,4/)
  await page.click('[data-retry]')
  await page.waitForSelector('.graph svg')
  assert.deepEqual(
    await page.evaluate(() => {
      const at = (seconds) => {
        updateStamp((last.t + seconds) * 1000)
        return $('.stamp').classList.contains('stale')
      }
      return [at(0), at(3599), at(3600)]
    }),
    [false, false, true],
  )
  const openCopy = async () => {
    await page.click('#share')
    const url = await page.evaluate(() => navigator.clipboard.readText())
    assert(url.startsWith(root + '#v='))
    await page.goto('about:blank')
    await page.goto(url)
    return url
  }
  const temperature = page.locator('[data-chart=outTemp]')
  await temperature.press('End')
  await temperature.press('Enter')
  await openCopy()
  await page.waitForSelector('.tip.pinned')
  assert.equal(await temperature.evaluate((el) => graphs.get(el).points.length), 50)
  assert.match(await temperature.innerText(), /00:00/)
  await page.goto(root + '#v=0&start=2026-06-13&end=2026-06-19')
  await page.waitForSelector('.history-charts .graph svg')
  assert.equal(await page.inputValue('[name=start]'), '2026-06-13')
  await open(page, 0)
  assert.equal(await page.locator('[data-period]').count(), 0)
  await open(page, 1)
  await page.click('[data-period="1"]')
  await page.selectOption('#metric', 'rain')
  const graph = page.locator('.graph').first()
  await graph.locator('svg').waitFor()
  await graph.press('Home')
  await graph.press('Shift+ArrowRight')
  await graph.press('Enter')
  await page.waitForSelector('[data-reset]')
  await graph.locator('svg').waitFor()
  await graph.press('Enter')
  const text = await page.locator('.tip.pinned').innerText()
  const url = await openCopy()
  assert.match(url, /start=2026-06-13&end=2026-06-19/)
  assert.equal(await page.locator('.tip.pinned').innerText(), text)
  assert.equal(await graph.evaluate((el) => graphs.get(el).points.length), 2)
  await open(page, 2)
  await page.selectOption('#compare', 'ytd')
  await page.selectOption('#which', 'rain')
  await graph.locator('svg').waitFor()
  await graph.press('End')
  await graph.press('Enter')
  await openCopy()
  await page.waitForSelector('.tip.pinned')
  assert.equal(await page.inputValue('#compare'), 'ytd')
  assert.match(await page.locator('.numbers .marked').innerText(), /1–18\. Juni/)
  assert.match(await page.locator('#result').innerText(), /18\.06\.2026.*Abweichung:.*mm/s)
  await open(page, 3)
  await page.click('[data-day="2026-04-04"]')
  await openCopy()
  await page.waitForSelector('[data-day="2026-04-04"][aria-pressed=true]')
  await open(page, 4)
  await page.selectOption('#month', '2026-03')
  await openCopy()
  await page.waitForSelector('a[download="NOAA-2026-03.txt"]')
  await page.goto('about:blank')
  await page.goto(root + '#v=1')
  await page.waitForSelector('.history-charts .graph svg')
  assert.equal(await page.locator('.period .active').innerText(), 'Heute')
  assert.equal(await temperature.evaluate((el) => graphs.get(el).points.length), 50)
  await page.goto(root + '#v=1&field=bad&start=2026-04-31&end=3000-01-01')
  await page.waitForSelector('.graph svg')
  await page.close()
}
async function liveUpdates(browser) {
  const page = await browser.newPage({ viewport: { width: 1360, height: 840 } })
  page.setDefaultTimeout(5000)
  observeErrors(page)
  await page.clock.install({ time: new Date('2026-06-19T14:41:00Z') })
  const root = origin + '/wetterkiek/'
  await page.goto(root)
  await page.waitForSelector('.overview-charts .graph svg')
  const data = await page.evaluate(() => JSON.parse(document.querySelector('#weather-data').textContent))
  const original = data.rows[0]
  const rows = [],
    diag = []
  let requests = 0,
    incomplete = false
  await page.route(root, (route) => {
    requests++
    return route.fulfill({
      contentType: 'text/html',
      body: `<script type="application/json" id="weather-data">${JSON.stringify(data)}</script>`,
    })
  })
  await page.route('**/live/test*', (route) =>
    route.fulfill({
      json: route.request().url().includes('diag') ? diag : incomplete ? rows.slice(0, -1) : rows,
    }),
  )
  function advance(n) {
    const t = original.t + 60 * n
    const row = {
      seconds: 60,
      t,
      time: `2026-06-19T16:${40 + n}:00+02:00`,
      v: { ...original.v, outTemp: 22 + n, windGust: 40 + n },
    }
    rows.push(row)
    diag.push([t, 90 + n, 0, 2.1, 0])
    data.rows = [row]
    data.feelsLike = 20 + n
    data.today.last = t
    for (const list of [data.parts, data.today.parts, data.diagnostics]) {
      if (n !== 1) list.pop()
      list.push(`live/test${list === data.diagnostics ? '-diag' : ''}.json?t=${t}`)
    }
  }
  const temp = page.locator('[data-chart=outTemp]')
  await temp.press('End')
  await temp.press('Enter')
  const pinned = await temp.locator('.tip.pinned').innerText()
  await page.click('.diagnosis summary')
  await page.waitForSelector('.diagnosis .graph svg')
  const scroll = await page.evaluate(() => scrollY)
  advance(1)
  await page.clock.fastForward(60000)
  await page.waitForFunction(() => document.querySelector('.stamp').innerText.includes('16:41'))
  assert.equal(requests, 1)
  assert.match(await page.locator('.readings').innerText(), /91 %/)
  assert.match(await page.locator('.felt').innerText(), /21,0/)
  assert.equal(await temp.locator('.tip.pinned').innerText(), pinned)
  assert.equal(await page.evaluate(() => scrollY), scroll)
  advance(2)
  incomplete = true
  await page.evaluate(() => refreshWeather())
  assert.match(await page.locator('.stamp').innerText(), /16:41/)
  assert.match(await page.locator('.temp').innerText(), /^23,0/)
  incomplete = false
  await page.evaluate(() => refreshWeather())
  assert.match(await page.locator('.stamp').innerText(), /16:42/)
  const wind = page.locator('[data-chart=windSpeed]')
  await wind.press('End')
  assert.match(await wind.locator('.tip').innerText(), /16:41–16:42.*42 km\/h/s)
  await wind.press('Shift+ArrowLeft')
  await wind.press('Enter')
  await page.waitForSelector('[data-reset]')
  const range = await page.locator('.graph-tools strong').innerText()
  advance(3)
  await page.evaluate(() => refreshWeather())
  assert.match(await page.locator('.stamp').innerText(), /16:43/)
  assert.equal(await page.locator('.graph-tools strong').innerText(), range)
  assert.equal(await wind.evaluate((el) => graphs.get(el).points.length), 3)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const before = requests
  await page.clock.fastForward(120000)
  assert.equal(requests, before)
  advance(4)
  await page.evaluate(() => {
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForFunction(() => document.querySelector('.stamp').innerText.includes('16:44'))
  assert.equal(requests, before + 1)
  // Der erste Archivwert nach Mitternacht eröffnet die neue Tagesansicht.
  const midnight = data.today.stop
  const row = { ...original, t: midnight + 60, time: '2026-06-20T00:01:00+02:00', seconds: 60 }
  rows.push(row)
  data.rows = [row]
  data.end = '2026-06-20'
  data.today = {
    ...data.today,
    start: midnight,
    stop: midnight + 86400,
    last: row.t,
    midnight: '2026-06-20T00:00:00+02:00',
    parts: [`live/test.json?t=${row.t}`],
  }
  data.diagnostics = []
  data.feelsLike = null
  await page.evaluate(() => refreshWeather())
  assert.equal(await page.locator('.felt, [data-reset], .diagnosis').count(), 0)
  assert.equal(await temp.evaluate((el) => graphs.get(el).points.length), 1)
  assert.match(await page.locator('.date').innerText(), /20. Juni/)
  await open(page, 2)
  await page.selectOption('#which', 'rain')
  await page.selectOption('#compare', '6')
  const day = page.locator('.values').nth(19)
  await day.locator('button').click()
  const currentScroll = await page.evaluate(() => scrollY)
  data.today.stats.rain.total = 8.5
  data.rows = [{ ...row, t: row.t + 60, time: '2026-06-20T00:02:00+02:00' }]
  data.today.last = data.rows[0].t
  await page.evaluate(() => refreshWeather())
  assert.equal(await day.locator('.measured').innerText(), '8,5')
  assert.match(await page.locator('.extra:visible').innerText(), /8,5 mm/)
  assert.equal(await page.locator('.graph').evaluate((el) => graphs.get(el).points[19].a.value), 8.5)
  assert.equal(await page.evaluate(() => scrollY), currentScroll)
  await page.close()
}
async function delayedGraphics(browser) {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } })
  page.setDefaultTimeout(5000)
  observeErrors(page)
  let requests = 0
  await page.route('**/d3.min.js*', (route) => {
    requests++
    return requests === 1 ? route.abort() : route.continue()
  })
  const url = `${origin}/wetterkiek/`
  await page.goto(url + '#v=4')
  await page.waitForSelector('pre')
  assert.equal(requests, 0)
  await page.click('[data-view="0"]')
  await page.waitForSelector('[data-retry]')
  assert.match(await page.locator('.temp').innerText(), /21,4/)
  assert.match(await page.locator('.almanac').innerText(), /04:54/)
  await page.click('[data-retry]')
  await page.waitForSelector('.overview-charts .graph svg')
  assert.equal(await page.locator('.overview-charts .graph svg').count(), 4)
  assert.equal(requests, 2)
  await page.close()
}
async function run() {
  const browser = await chromium.launch()
  try {
    await delayedGraphics(browser)
    await liveUpdates(browser)
    for (const site of ['wetterkiek', 'en', 'us']) await check(browser, site)
    await interactions(browser)
    await touchAndSensors(browser)
    await linksAndDates(browser)
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } })
    await page.goto(origin + '/wetterkiek/')
    assert.match(await page.locator('main').innerText(), /21,4/)
    assert.deepEqual(errors, [])
    console.log('Browserprüfung bestanden')
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.error(errors.slice(0, 5), e)
  process.exitCode = 1
})
