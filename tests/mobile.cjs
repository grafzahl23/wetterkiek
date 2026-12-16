// Eine iPhone-Ansicht mit mehreren Markierungen kann beim Austausch der
// Diagramme kurz niedriger werden. WebKit begrenzt dann die Scrollposition.
const { chromium, webkit, devices } = require('playwright')
const assert = require('node:assert/strict')
const root = (process.env.TEST_URL || 'http://127.0.0.1:8765') + '/wetterkiek/'

async function mobile(engine) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({ ...devices['iPhone 14 Pro'], colorScheme: 'dark' })
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.goto(root)
    await page.waitForSelector('.overview-charts .graph svg')
    const data = await page.evaluate(() => JSON.parse(document.querySelector('#weather-data').textContent))
    const row = data.rows[0]
    const updates = []
    await page.route(root, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<script type="application/json" id="weather-data">${JSON.stringify(data)}</script>`,
      }),
    )
    await page.route('**/live/update.json*', (route) => route.fulfill({ json: updates }))
    async function refresh() {
      row.t += 60
      row.seconds = 60
      row.time = `2026-06-19T16:${41 + updates.length}:00+02:00`
      updates.push({ ...row })
      data.today.last = row.t
      for (const parts of [data.parts, data.today.parts]) {
        if (updates.length > 1) parts.pop()
        parts.push(`live/update.json?t=${row.t}`)
      }
      const [before, after] = await page.evaluate(async () => {
        const before = scrollY
        await refreshWeather()
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        return [before, scrollY]
      })
      assert(before > 0)
      assert.equal(after, before)
      assert.equal(await page.evaluate(() => last.t), row.t)
    }

    await page.tap('.almanac summary')
    await page.waitForSelector('.sky-details')
    for (const graph of await page.locator('.graph').all()) await graph.press('Enter')
    assert.equal(await page.locator('.tip.pinned').count(), 4)
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    await refresh()
    assert.equal(await page.locator('.tip.pinned').count(), 4)
    assert.match(await page.locator('.sky-details').innerText(), /16:41/)
    await page.evaluate(() => scrollBy(0, -400))
    await refresh()
    await page.setViewportSize({ width: 320, height: 680 })
    await page.waitForSelector('.card .spark.stacked')
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    await refresh()
    await page.tap('nav [data-view="1"]')
    await page.waitForSelector('.history-charts .graph svg')
    assert.equal(await page.locator('.period .active').innerText(), 'Heute')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight - innerHeight - 80))
    await refresh()
    const times = await page
      .locator('[data-chart=outTemp]')
      .evaluate((el) => graphs.get(el).points.map((p) => p.t))
    assert.equal(times.length, 50 + updates.length)
    assert.equal(times.at(-1), row.t)
    await page.tap('[data-period="0"]')
    await page.waitForSelector('.history-charts .graph svg')
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight - innerHeight - 80))
    await refresh()
    assert.deepEqual(errors, [])
    console.log(engine.name(), 'Scrollposition, Almanach, Heute und 24-Stunden-Verlauf geprüft')
  } finally {
    await browser.close()
  }
}

Promise.all([mobile(webkit), mobile(chromium)]).catch((error) => {
  console.error(error)
  process.exitCode = 1
})
