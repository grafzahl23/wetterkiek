const fs = require('node:fs')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const context = { T: { months: [] } }
vm.runInNewContext(fs.readFileSync('Wetterkiek/skins/Wetterkiek/data.js', 'utf8'), context)
const { combine, archiveMean, comparisonData, bounds } = context
const shower = [0, 0.25, 0.5, 0, null, 0.25].map((rain, i) => ({ v: { rain, rainRate: i === 2 ? 30 : 0 } }))
assert.deepEqual([...context.cumulativeRain(shower)], [0, 0.25, 0.75, 0.75, null, 1])
assert.deepEqual([...context.cumulativeRain(shower.slice(2))], [0.5, 0.5, null, 0.75])
assert.equal(shower[2].v.rainRate, 30)
assert.equal(shower[3].v.rainRate, 0)
const startWind = Date.parse('2026-03-01T00:00:00Z') / 1000
const windRow = (minute, speed, gust, angle, seconds = 60) => ({
  t: startWind + minute * 60,
  time: new Date((startWind + minute * 60) * 1000).toISOString(),
  seconds,
  v: { windSpeed: speed, windGust: gust, windDir: angle },
})
const winds = [
  windRow(8, 1, 7, 359, 120),
  windRow(9, 1, 4, 359),
  windRow(10, 3, 5, 1),
  windRow(11, 2, 6, 2),
  windRow(14, 1, 5, 3),
]
const windAt = (hours) =>
  context.windSeries({
    short: true,
    from: startWind,
    to: startWind + hours * 3600,
    points: context.intervals(winds, startWind + 360, winds.at(-1).t),
  })
const band = windAt(24)
assert.equal(band.windMinutes, 10)
assert.equal(band.points.length, 4)
assert.equal(band.points[0].v.windSpeed, 1.5)
assert.equal(band.points[0].v.windGust, 7)
assert.equal(band.points[0].stats.windGust.high, winds[0].time)
assert.equal(band.points[0].v.windDir, 0)
assert.equal(band.points[0].firstRow.t, winds[0].t)
assert.equal(band.points[1].v.windGust, 6)
assert(band.points[2].gap)
assert.equal(windAt(7 * 24).windMinutes, 60)
assert.equal(windAt(4).windMinutes, 5)
assert.equal(windAt(1).points[1], winds[1])
const rows = [
  {
    seconds: 300,
    time: 'a',
    v: { outTemp: 10, windSpeed: 2, windDir: 359, windGust: 5, rain: 0, rainRate: 0 },
  },
  {
    seconds: 600,
    time: 'b',
    v: { outTemp: 16, windSpeed: 1, windDir: 1, windGust: 5, rain: 2, rainRate: 4 },
  },
]
const stat = (key, input = rows) => combine(key, input)
assert.equal(stat('outTemp').value, 14)
assert.equal(stat('windGust').high, 'a')
assert.equal(stat('rainRate').value, 4)
assert.equal(stat('rain').value, 2)
assert.equal(stat('windDir').value, 0)
assert.equal(stat('outTemp', [...rows, { v: {}, gap: true }]).partial, true)
assert.equal(archiveMean('windDir', [{ value: 359 }, { value: 1 }]).value, 0)
assert.equal(archiveMean('windDir', [{ value: 0 }, { value: 180 }]).value, null)
assert.equal(archiveMean('rain', [{ value: 0 }, { value: 60 }, { value: 9, partial: true }]).value, 30)
assert.equal(bounds(3, null, null, '2026-06-19')[0], '2025-07-01')
assert.equal(bounds(1, null, null, '2024-03-01')[0], '2024-02-24')
const root = '.station/public_html/wetterkiek/'
const data = JSON.parse(
  fs.readFileSync(root + 'index.html', 'utf8').match(/id="weather-data">(.*?)<\/script>/)[1],
)
const load = (url) => JSON.parse(fs.readFileSync(root + url))
const index = load(data.index)
const years = Object.keys(index.years)
const days = Object.assign({}, ...Object.values(index.years).map((info) => load(info.url)))
assert(!days[data.end])
days[data.end] = data.today
assert.equal(data.cutoff, '2026-06-18')
const ytd = comparisonData(days, years, 'rain', '2026', 0, '', { cutoff: data.cutoff, lastDay: data.end })
assert.equal(ytd.points.length, 6)
assert.equal(ytd.baseline.n, 1)
assert.equal(ytd.baseline.used[0].year, '2024')
assert.equal(ytd.baseline.used[0].end, '2024-06-18')
assert.equal(ytd.totals[0].end, data.cutoff)
assert.equal(ytd.delta, ytd.totals[0].value - ytd.baseline.value)
assert.equal(ytd.points.at(-1).b.n, 2)
const leap = comparisonData(days, years, 'rain', '2024', 0, '2025', { cutoff: '2024-02-29' })
assert.equal(leap.totals[1].end, '2025-02-28')
for (const date of ['2024-03-31', '2024-10-27', '2024-02-29']) {
  const day = days[date]
  const amounts = context.cumulativeRain(load(day.url))
  assert.equal(amounts.at(-1), day.stats.rain.total)
  for (const field of data.fields) {
    const raw = stat(field, load(day.url)),
      aggregated = stat(field, [day])
    assert.ok(Math.abs(raw.value - aggregated.value) < 1e-9, field)
    assert.equal(raw.high, aggregated.high)
    assert.equal(aggregated.partial, false)
  }
}
const spring = ['2024-03-30', '2024-03-31', '2024-04-01'].map((key) => context.daily(key, days[key]))
assert.equal(context.cumulativeRain(spring).at(-1), stat('rain', spring).value)
assert.equal(stat('outTemp', [days['2024-01-05']]).partial, true)
const annual = comparisonData(days, years, 'outTemp', '2026', 0, '')
assert.equal(annual.points[5].b.n, 2)
assert.equal(annual.points[2].b.n, 2)
assert.equal(annual.points[1].b.n, 3)
const feb = comparisonData(days, years, 'rain', '2026', 2, '')
assert.equal(feb.points[28].b.n, 1)
assert.equal(feb.points[28].a.value, null)
assert.equal(feb.points[28].delta, null)
assert.equal(context.comparisonDelta('windDir', { value: 1 }, { value: 359 }), 2)
assert.equal(context.comparisonDelta('windDir', { value: 358 }, { value: 2 }), -4)
assert.equal(context.comparisonDelta('rain', { value: 0 }, { value: 5 }), -5)
const pair = comparisonData(days, ['2024', '2025'], 'rain', '2024', 0, '2025')
assert.equal(pair.points[2].b.value, null)
assert.equal(pair.totals[1].partial, true)
assert.ok(Math.abs(pair.totals[0].value - pair.points.reduce((sum, p) => sum + p.a.value, 0)) < 1e-8)
assert.equal(comparisonData(days, ['2024'], 'outTemp', '2024', 0, '').points[1].b.n, 1)
for (const mode of ['min', 'max']) {
  const field = 'outTemp'
  const summer = comparisonData(days, years, field, '2025', 0, '', { mode, zoom: { start: 7, end: 8 } })
  assert.equal(summer.points.length, 2)
  const july = (y) =>
    Math[mode](
      ...Object.keys(days)
        .filter((k) => k.startsWith(`${y}-07`))
        .map((k) => days[k].stats[field][mode]),
    )
  assert.equal(summer.points[0].a.value, july(2025))
  assert.equal(summer.points[0].b.value, (july(2024) + july(2025)) / 2)
  assert.equal(summer.totals[0].value, Math[mode](...summer.points.map((p) => p.a.value)))
  const pair = comparisonData(days, years, field, '2024', 2, '2025', { mode })
  assert.equal(pair.points[28].a.value, days['2024-02-29'].stats[field][mode])
  assert.equal(pair.points[28].a.stamp, days['2024-02-29'].stats[field][mode === 'min' ? 'low' : 'high'])
  assert.equal(pair.points[28].b.value, null)
}
const sample = structuredClone(days)
sample['2025-08-10'].stats.rain.n -= 60
sample['2025-08-10'].gap = true
const august = (options) => comparisonData(sample, years, 'rain', '2025', 0, '', options).points[7].b
assert.equal(august().n, 1)
assert.equal(august({ lastDay: '2025-09-01' }).n, 1)
assert.equal(august({ coverage: 'relaxed', lastDay: '2025-08-31' }).n, 1)
const approximate = august({ coverage: 'relaxed', lastDay: '2025-09-01' })
assert.equal(approximate.n, 2)
assert.equal(approximate.partial, true)
assert.equal(approximate.value, comparisonData(days, years, 'rain', '2025', 0, '').points[7].b.value)
delete sample['2025-08-11']
delete sample['2025-08-12']
assert.equal(august({ coverage: 'relaxed', lastDay: '2025-09-01' }).n, 1)
sample['2024-08-10'].gap = true
sample['2024-08-10'].stats.rain.n -= 60
assert.equal(august({ coverage: 'strict', lastDay: '2025-09-01' }).value, null)
const fallback = august({ lastDay: '2025-09-01' })
assert.equal(fallback.partial, true)
assert.equal(fallback.n, 1)
assert.equal(fallback.used[0].year, '2024')
assert.equal(august({ lastDay: '2024-08-31' }).n, 0)
for (const year of ['2024', '2025']) {
  const s = sample[year + '-07-14'].stats.outTemp
  s.total -= (s.total / s.n) * 60
  s.n -= 60
}
const july = comparisonData(sample, years, 'outTemp', '2026', 0, '', { lastDay: '2026-06-19' }).points[6].b
assert.equal(july.n, 2)
assert.equal(july.partial, true)
assert.ok(Math.abs(july.value - annual.points[6].b.value) < 0.001)
assert.equal(
  comparisonData(sample, years, 'outTemp', '2026', 7, '', { lastDay: '2026-06-19' }).points[13].b.n,
  0,
)
console.log('Kennzahlen, Abdeckung, Zeitgrenzen und Archivmittel geprüft')
