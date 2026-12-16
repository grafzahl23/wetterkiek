'use strict'
const station = JSON.parse(document.getElementById('weather-data').textContent)
const graphicsURL = new URL(document.currentScript.dataset.graphics, document.baseURI)
let d3, graphicsRequest
function loadGraphics() {
  // Ein fehlgeschlagener Modulimport kann im Browser zwischengespeichert bleiben.
  graphicsRequest ??= import(graphicsURL.href)
    .then((module) => {
      d3 = module
    })
    .catch((error) => {
      graphicsRequest = null
      graphicsURL.searchParams.set('retry', Date.now())
      throw error
    })
  return graphicsRequest
}
const T = station.text
const $ = (selector) => document.querySelector(selector)
const main = $('main')
const all = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const lang = station.lang === 'de' ? 'de-DE' : 'en-GB'
const diagnostics = ['rxCheckPercent', 'txBatteryStatus', 'supplyVoltage', 'referenceVoltage']
Object.assign(station.names, {
  rxCheckPercent: T.signal,
  txBatteryStatus: T.battery,
  supplyVoltage: station.meteostick ? T.capacitor : T.supply,
  referenceVoltage: station.meteostick ? T.cell : T.referenceV,
})
Object.assign(station.units, { rxCheckPercent: '%', supplyVoltage: 'V', referenceVoltage: 'V' })
Object.assign(station.digits, {
  rxCheckPercent: 0,
  txBatteryStatus: 0,
  supplyVoltage: 2,
  referenceVoltage: 2,
})
const valueFormat = Object.fromEntries(
  [...station.fields, ...diagnostics].map((key) => {
    const digits = station.digits[key]
    return [
      key,
      new Intl.NumberFormat(lang, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
        useGrouping: false,
      }),
    ]
  }),
)
const axisFormat = new Intl.NumberFormat(lang, { maximumFractionDigits: 4, useGrouping: false })
const axisNumber = (n) => axisFormat.format(n)
const fmt = (key, v) => (v == null ? '–' : valueFormat[key].format(v))
const unit = (key, v) =>
  v == null ? '–' : `${fmt(key, v)}${key === 'windDir' ? '' : ' '}${station.units[key]}`.trim()
const dateLabel = (s, options = { dateStyle: 'medium' }) =>
  new Date(s.slice(0, 10) + 'T12:00Z').toLocaleDateString(lang, { ...options, timeZone: 'UTC' })
const shortDate = (s) => dateLabel(s, { month: '2-digit', day: '2-digit' })
const timeLabel = (s) => `${dateLabel(s)} · ${s.slice(11, 16)} ${s.slice(19)}`
let last = station.rows.at(-1)
const viewIcons = ['Übersicht', 'Verlauf', 'Vergleich', 'Kalender', 'Klimaberichte']
const overview = ['outTemp', 'windSpeed', 'rain', 'barometer']
const heading = (page, subtitle) =>
  `<div class="title"><div><h1>${T.views[page]}</h1><p>${esc(subtitle)}</p></div></div>`
const select = (id, choices, selected, title) =>
  `<select id="${id}" aria-label="${esc(title)}">${choices
    .map(
      ([value, name]) =>
        `<option value="${esc(value)}"${String(selected) === String(value) ? ' selected' : ''}>${esc(name)}</option>`,
    )
    .join('')}</select>`
const metrics = station.fields.map((key) => [key, station.names[key]])
const yearOptions = (years) => years.map((y) => [y, y])
const locationTitle = (title) => [title, station.location].filter(Boolean).join(' · ')

function skyDetails(s) {
  const d = s.details
  if (!d) return `<p class="note">${T.astroUnavailable}</p>`
  const clock = (v) => (v ? `${v} ${T.clock}`.trim() : '–')
  const span = (a, b) => (a && b ? clock(`${a}–${b}`) : '–')
  const position = ({ alt, az }) => `${axisNumber(alt)}° · ${compass(az)} (${axisNumber(az)}°)`
  const row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`
  const [dawn, dusk] = d.twilight[0]
  const age = new Intl.NumberFormat(lang, { style: 'unit', unit: 'day', unitDisplay: 'long' }).format(d.age)
  const missing = [
    ...d.twilight.flat(),
    d.noon,
    s.riseTime,
    s.sunsetTime,
    d.moonRise,
    d.moonTransit,
    d.moonSet,
  ].some((value) => !value)
  return `<div class="sky-date">${dateLabel(last.time)} · ${last.time.slice(11, 16)} ${esc(station.zone)}</div>
    <div class="sky-columns">
      <section>
        <h3>${icon('sun')}${T.solar}</h3>
        <dl>
          ${row(T.dawnGlow, span(dawn, s.riseTime))}
          ${row(T.duskGlow, span(s.sunsetTime, dusk))}
          ${row(T.noon, clock(d.noon))}
          ${row(T.position, position(d.sun))}
        </dl>
        <p>${T.glowNote}</p>
        <table>
          <thead><tr><th scope="col">${T.twilight}</th><th scope="col">${T.dawnStart}</th><th scope="col">${T.duskEnd}</th></tr></thead>
          <tbody>${d.twilight
            .map(
              ([start, end], i) =>
                `<tr><th scope="row">${T.twilightNames[i]} (−${6 * (i + 1)}°)</th><td>${start || '–'}</td><td>${end || '–'}</td></tr>`,
            )
            .join('')}</tbody>
        </table>
      </section>
      <section>
        <h3>${icon('moon')}${T.lunar}</h3>
        <dl>
          ${row(T.moonRise, clock(d.moonRise))}
          ${row(T.moonTransit, clock(d.moonTransit))}
          ${row(T.moonSet, clock(d.moonSet))}
          ${row(T.position, position(d.moon))}
          ${row(T.moonAge, age)}
        </dl>
        <h4>${T.nextPhases}</h4>
        <dl>${d.phases
          .map(([phase, stamp]) =>
            row(
              `<i class="phase-${phase}"></i>${T.phases[phase]}`,
              `${dateLabel(stamp)} · ${stamp.slice(11, 16)}`,
            ),
          )
          .join('')}</dl>
      </section>
    </div>${missing ? `<p>${T.noEvent}</p>` : ''}`
}

function almanac() {
  const s = station.astro
  const duration = s.rise && s.sunset > s.rise ? Math.round((s.sunset - s.rise) / 60) : null
  const pos = duration ? (last.t - s.rise) / (s.sunset - s.rise) : -1
  const solarIcon = (down) => `<svg class="horizon" viewBox="0 0 32 32" aria-hidden="true">
    <path d="M7 22a9 9 0 0 1 18 0" fill="#ffbf52" opacity=".8"/>
    <path d="M3 22h26M7 27h18M5 10l3 3m19-3-3 3M2 17l2 1m26-1-2 1" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="${down ? 'M16 2v9m-4-4 4 4 4-4' : 'M16 11V2m-4 4 4-4 4 4'}" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`
  const moon =
    s.light == null
      ? ''
      : `<svg viewBox="0 0 40 40" class="moon" aria-hidden="true">
    <circle cx="20" cy="20" r="18" fill="#293d5d"/>
    <path transform="rotate(${s.phase > 4 ? 180 : 0} 20 20)" d="M20 2a18 18 0 0 1 0 36A${18 * Math.abs(1 - (2 * s.light) / 100)} 18 0 0 ${s.light > 50 ? 1 : 0} 20 2" fill="#ffdf92"/>
  </svg>`
  const clock = (t) => (t ? t + ' ' + T.clock : '–')
  return `<details class="almanac panel"><summary>
    <span class="astro-title">${T.astro}</span>
    <div class="astro">${solarIcon(false)}<div>${T.rise}<strong>${clock(s.riseTime)}</strong></div></div>
    <div class="daylight">${
      duration
        ? `<svg viewBox="0 0 230 37" aria-hidden="true">
      <path d="M5 32Q115 -17 225 32" fill="none" stroke="var(--amber)" stroke-dasharray="3 4" stroke-width="1.6"/>
      <path d="M3 32H227" stroke="var(--muted)" opacity=".55"/>
      ${pos >= 0 && pos <= 1 ? `<circle cx="${5 + 220 * pos}" cy="${32 - 98 * pos * (1 - pos)}" r="6" fill="#f3a43e" stroke="var(--card)" stroke-width="2"/>` : ''}
    </svg>`
        : ''
    }<span>${T.duration} · ${duration ? `${Math.floor(duration / 60)} h ${duration % 60} min` : '–'}</span></div>
    <div class="astro">${solarIcon(true)}<div>${T.sunset}<strong>${clock(s.sunsetTime)}</strong></div></div>
    <div class="astro lunar">${moon}<div>${T.moon}${s.light == null ? '' : ` · ${s.light} % ${T.lit}`}<strong>${T.phases[s.phase] || '–'}</strong></div></div>
  </summary><div class="sky-details">${skyDetails(s)}</div></details>`
}
function spark(field) {
  if (!d3) return ''
  if (station.rows.length === 1 && station.rows[0].t - station.rows[0].seconds > station.today.start)
    return ''
  const rain = field === 'rain'
  let rows = intervals(station.rows, station.today.start, last.t)
  if (field === 'windSpeed')
    rows = windSeries({ points: rows, short: true, from: station.today.start, to: last.t }).points
  const values = rain ? cumulativeRain(rows) : rows.map((r) => r.v[field])
  const hi = d3.max(values)
  if (hi == null) return ''
  if (rain && values[0] != null) {
    rows.unshift({ t: station.today.start })
    values.unshift(0)
  }
  const lo = rain ? 0 : d3.min(values)
  const x = (i) => ((rows[i].t - station.today.start) * 72) / (last.t - station.today.start)
  const y = (v) => 26 - ((v - lo) / (hi - lo || 1)) * 23
  const path = d3
    .line()
    .curve(rain ? d3.curveStepAfter : d3.curveLinear)
    .defined((v) => v != null)
    .x((v, i) => x(i))
    .y(y)
  return `<svg class="spark" viewBox="0 0 74 32" aria-hidden="true" style="color:var(--tone)">
    <path d="${path(values)}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"/></svg>`
}
function rainDetails({ percent, missing, seconds }) {
  const gap =
    missing == null
      ? `${T.missingTime}: ${axisNumber(seconds / 60)} min`
      : `${missing} ${missing === 1 ? T.missingInterval : T.missingIntervals}`
  return `<div id="rain-details" hidden>
    <strong>${station.names.rain} ${T.today}</strong> · ${axisNumber(percent)} % ${T.coverage} · ${gap}
  </div>`
}

function dashboard() {
  const w = station.weather,
    v = last.v,
    today = station.today.stats
  const kind = w.kind === 'sun' && w.night ? 'night' : w.kind
  const condition = w.time
    ? `${T.region}: ${T[kind]}<small><a href="https://open-meteo.com/" rel="noopener noreferrer">Open-Meteo</a> · ${timeLabel(w.time)}</small>`
    : T[kind] + (['sun', 'cloud'].includes(kind) ? ' · ' + T.estimate : '')
  const trend = station.rows.find((r) => r.t >= last.t - 10800)?.v.barometer
  const pressure =
    v.barometer == null || trend == null || station.rows.length === 1
      ? ''
      : trend < v.barometer
        ? T.rising
        : trend > v.barometer
          ? T.falling
          : T.steady
  const coverage = station.today.rainCoverage
  const cards = [
    ['windSpeed', v.windSpeed, `${compass(v.windDir)} · ${T.names[6]} ${fmt('windGust', v.windGust)}`, 'sea'],
    ['outHumidity', v.outHumidity, T.outside, 'blue'],
    ['barometer', v.barometer, pressure, 'sea'],
    ['rain', today.rain?.total, `${T.rate} ${unit('rainRate', v.rainRate)}`, 'blue'],
  ]
  if (station.fields.includes('radiation'))
    cards.push([
      'radiation',
      v.radiation,
      station.fields.includes('UV') ? `${T.names[10]} ${fmt('UV', v.UV)}` : '',
      'amber',
    ])
  else if (station.fields.includes('UV')) cards.push(['UV', v.UV, '', 'amber'])
  return `<section class="hero">${landscape({ ...w, kind })}<div class="heroCopy">
    <h1 class="place">${icon('pin')}${esc(station.location || station.name)}</h1>
    <div class="date">${dateLabel(last.time, { dateStyle: 'full' })}</div>
    <div class="temp">${fmt('outTemp', v.outTemp)}<small>${station.units.outTemp}</small>${
      station.feelsLike == null
        ? ''
        : `<span class="felt" title="${esc(T.feelsHint)}">${T.feelsLike}<b>${unit('outTemp', station.feelsLike)}</b></span>`
    }</div>
    <div class="extremes"><span title="${T.high}">${icon('up')}${unit('outTemp', today.outTemp?.max)}</span>
    <span title="${T.low}">${icon('down')}${unit('outTemp', today.outTemp?.min)}</span>
    <span class="dew">${icon('drop')}${T.names[1]} ${unit('dewpoint', v.dewpoint)}</span></div>
    <span class="condition">${condition}</span></div></section>
    <div class="cards">${cards
      .map(([field, value, sub, tone]) => {
        const attrs = `class="card" data-field="${field}" style="--tone:var(--${tone})"`
        const name = `${icon(symbols[field])}${station.names[field]}`
        const reading = `<span class="unit">${fmt(field, value)}<small>${station.units[field]}${field === 'rain' ? ' ' + T.today : ''}</small></span>
          <span class="sub">${sub}</span>${spark(field)}`
        if (field !== 'rain' || !coverage)
          return `<button ${attrs}><span class="cap">${name}</span>${reading}</button>`
        const label = coverage.warning ? T.rainWarning : T.rainCoverage
        return `<div ${attrs}>
          <div class="rain-heading">
            <button class="cap" data-rain-history aria-describedby="rain-reading">${name}</button>
            <button class="rain-info${coverage.warning ? ' warning' : ''}" aria-expanded="false"
              aria-controls="rain-details" aria-label="${label}" title="${label}">
              ${icon(coverage.warning ? 'warning' : 'info')}
            </button>
          </div>
          <div id="rain-reading">${reading}</div></div>`
      })
      .join('')}</div>${coverage ? rainDetails(coverage) : ''}${almanac()}`
}

let view = 0,
  sequence = 0,
  fromCalendar = false
const historyState = { period: TODAY, field: '', start: station.end, end: station.end }
const coverageKey = `wetterkiek:${location.pathname}:coverage`
const coverageChoices = [
  ['auto', T.autoCoverage],
  ['strict', T.fullCoverage],
  ['relaxed', T.smallGaps],
]
function savedCoverage() {
  try {
    const saved = localStorage.getItem(coverageKey)
    if (coverageChoices.some(([value]) => value === saved)) return saved
  } catch {
    // Die Auswahl funktioniert auch ohne Zugriff auf den Browserspeicher.
  }
  return 'auto'
}
const compareState = {
  year: station.end?.slice(0, 4),
  ref: '',
  month: 0,
  field: 'outTemp',
  mode: 'mean',
  coverage: savedCoverage(),
}
const calendarState = { year: compareState.year, field: 'outTemp', day: station.end }
let reportKey = station.end?.slice(0, 7)
const graphs = new WeakMap()
function fitSpark(target) {
  const spark = target.querySelector('.spark')
  if (!spark || !target.isConnected) return
  const space = target.clientWidth - target.querySelector('.sub').offsetWidth
  if (target.dataset.field === 'rain') {
    spark.classList.toggle('stacked', space < target.clientWidth * 0.29 + 36)
    return
  }
  spark.style.visibility = space < spark.getBoundingClientRect().width + 34 ? 'hidden' : 'visible'
}
const sparkObserver = new ResizeObserver((entries) => {
  requestAnimationFrame(() => entries.forEach(({ target }) => fitSpark(target)))
})
function drawSized(target) {
  if (!target.isConnected || target.clientWidth === Number(target.dataset.drawnWidth)) return
  // Beim Einfügen des SVG ändert sich die Höhe. Eine zweite Zeichnung
  // würde direkt danach die gerade gewählte Messung wieder ausblenden.
  target.dataset.drawnWidth = target.clientWidth
  draw(target, graphs.get(target))
}
// Das SVG ändert die Höhe des beobachteten Elements. Erst nach der
// Größenmeldung zeichnen, damit WebKit nicht im selben Durchlauf erneut misst.
const observer = new ResizeObserver((entries) => {
  requestAnimationFrame(() => entries.forEach(({ target }) => drawSized(target)))
})
function observe(series, wind) {
  main.querySelectorAll('#result .graph').forEach((el) => {
    const data = el.dataset.chart === 'windSpeed' ? wind : series
    restorePin(el, data)
    graphs.set(el, data)
    observer.observe(el)
  })
}
let diagnosticZoom
async function diagnosticData(source) {
  const end = source.today.last
  const [records, weather] = await Promise.all([
    loadParts(source.diagnostics, end - 86400, end, true),
    recentRows(source),
  ])
  const readings = new Map(
    records.map(([t, ...values]) => [t, Object.fromEntries(diagnostics.map((k, i) => [k, values[i]]))]),
  )
  return weather.map((row) => ({ ...row, v: readings.get(row.t) ?? {} }))
}
async function showDiagnostics(panel) {
  const body = panel.querySelector('.diagnostic-body')
  body.textContent = T.load
  try {
    const rows = await diagnosticData(station)
    if (panel.isConnected && rows.at(-1)?.t === last.t) displayDiagnostics(body, rows)
  } catch (error) {
    body.innerHTML = `<p class="note">${T.error} <button data-diag-retry>${T.retry}</button></p>`
  }
}
function displayDiagnostics(body, rows) {
  const has = (key) => rows.some((row) => row.v[key] != null)
  const current = diagnostics.filter(has).map((key) => [key, rows.findLast((r) => r.v[key] != null)])
  const keys = []
  if (has('rxCheckPercent')) {
    current.splice(1, 0, [
      'rxCheckPercent',
      d3.least(
        rows.filter((r) => r.v.rxCheckPercent != null),
        (r) => r.v.rxCheckPercent,
      ),
      T.weakest,
    ])
    keys.push('rxCheckPercent')
  }
  if (has('supplyVoltage')) {
    groups.supplyVoltage = has('referenceVoltage') ? ['supplyVoltage', 'referenceVoltage'] : ['supplyVoltage']
    keys.push('supplyVoltage')
  } else if (has('referenceVoltage')) keys.push('referenceVoltage')
  const { from, to } = diagnosticZoom ?? { from: last.t - 86400, to: last.t }
  const points = intervals(
    rows.filter((r) => r.t >= from && r.t <= to),
    from,
    to,
  )
  const series = { short: true, from, to, points, diagnostic: true }
  body.innerHTML = `<div class="readings">${
    current
      .map(([key, row, name]) => {
        const v = row.v[key]
        return `<div>${name ?? station.names[key]}<strong>${key === 'txBatteryStatus' ? (v ? T.lowBattery : T.ok) : unit(key, v)}</strong><small>${timeLabel(row.time)}</small></div>`
      })
      .join('') || T.empty
  }</div>
    ${diagnosticZoom ? `<button class="link" data-diag-reset>${T.reset}</button>` : ''}
    <div class="charts">${keys.map((key) => chartCard(key, series)).join('')}</div>`
  body.querySelectorAll('.graph').forEach((el) => {
    restorePin(el, series)
    graphs.set(el, series)
    observer.observe(el)
  })
}
function graphTools(zoom, range = '') {
  return `<div class="graph-tools"><span>${T.gestures}</span>${
    zoom ? `<strong>${esc(range)}</strong><button class="link" data-reset>${T.reset}</button>` : ''
  }</div>`
}
async function zoomChart(el, series, first, last) {
  const top = el.getBoundingClientRect().top
  const selector = `[data-chart="${el.dataset.chart}"]`
  if (series.diagnostic) {
    diagnosticZoom = { from: first.t, to: last.t }
    await showDiagnostics(el.closest('details'))
    return
  }
  if (view === 2) {
    compareState.zoom = { start: first.index, end: last.index }
  } else if (series.short) {
    historyState.zoom = { ...historyState.zoom, from: first.t, to: last.t }
  } else {
    historyState.zoom = { start: first.key, end: last.key }
  }
  const next = sequence + 1
  await render()
  if (next !== sequence) return
  const graph = $(selector)
  if (graph) {
    graph.focus({ preventScroll: true })
    scrollBy(0, graph.getBoundingClientRect().top - top)
  }
}
function historyControls() {
  if (view === 0)
    return `<div class="row section-row">
      <h2>${T.history} · ${T.todayPeriod}</h2>
      <button class="link" data-view="1">${T.toHistory} ${icon('right')}</button>
    </div>`
  const h = historyState
  return `<div class="row section-row">${select('metric', [['', T.group], ...metrics], h.field, T.field)}
    <div class="period">${T.periods
      .map(
        (label, i) =>
          `<button data-period="${i}" aria-pressed="${i === h.period}" class="${i === h.period ? 'active' : ''}">${label}</button>`,
      )
      .join('')}</div></div>
    ${
      h.period === 4
        ? `<form class="range" novalidate>
      ${['start', 'end'].map((key) => `<label>${T[key]}<input name="${key}" type="date" min="${station.start}" max="${station.end}" value="${h[key]}" required></label>`).join('')}
      <button class="download">${T.apply}</button><span role="alert"></span></form>`
        : ''
    }
    ${fromCalendar ? `<button class="link" data-back>${T.back}</button>` : ''}`
}
function updateDashboard() {
  const expanded = $('#rain-details')?.hidden === false
  const almanacOpen = $('.almanac')?.open
  const focused = document.activeElement.matches('.almanac summary')
  sparkObserver.disconnect()
  $('.overview').innerHTML = dashboard()
  if (almanacOpen) $('.almanac').open = true
  if (focused) $('.almanac summary').focus({ preventScroll: true })
  if (expanded && $('#rain-details')) {
    $('#rain-details').hidden = false
    $('.rain-info').setAttribute('aria-expanded', 'true')
  }
  // Die Regenkurve kann eine weitere Zeile brauchen. Vor Freigabe der Seitenhöhe einpassen.
  main.querySelectorAll('.card').forEach((el) => {
    fitSpark(el)
    sparkObserver.observe(el)
  })
}
async function showHistory(id) {
  const h = historyState
  if (view || !$('.overview'))
    main.innerHTML = view
      ? heading(1, locationTitle(T.historyTitle))
      : `<div class="overview">${dashboard()}</div>`
  main.querySelectorAll('.card').forEach((el) => sparkObserver.observe(el))
  main.querySelector('.history-area')?.remove()
  main.insertAdjacentHTML(
    'beforeend',
    `<div class="history-area">${historyControls()}<div id="result" aria-live="polite"></div></div>`,
  )
  const today = view === 0
  const [rows] = await Promise.all([today ? loadDay(station.today) : null, loadGraphics()])
  if (id !== sequence) return
  if (today) {
    station.rows = rows
    updateDashboard()
  }
  const series = await historyData(h.period, h.start, h.end, h.zoom, h.fixed)
  if (id !== sequence) return
  displayHistory(series)
  if (!view) setupDiagnostics()
}
function displayHistory(series) {
  const h = historyState
  const keys = view && h.field ? [chartGroup(h.field)] : overview
  const wind = keys.includes('windSpeed') ? windSeries(series) : null
  const label = (s) => (s.includes('T') ? timeLabel(s) : dateLabel(s))
  const range = `${label(series.first)} – ${label(series.last)}`
  $('#result').innerHTML = `${
    view
      ? `<p class="note">${range} · ${series.short ? T.intervals : T.days}
    ${series.partial || series.points.some((p) => p.gap) ? ' · ' + T.partial : ''}</p>`
      : ''
  }
    ${!view && h.period === 4 ? `<p class="note">${T.fixed}: ${range}</p>` : ''}
    ${graphTools(h.zoom, view ? '' : range)}
    <div class="charts ${view ? 'history-charts' : 'overview-charts'}">
    ${keys.map((key) => chartCard(key, key === 'windSpeed' ? wind : series, view ? h.field || key : null, series)).join('')}</div>`
  observe(series, wind)
}
function setupDiagnostics() {
  if (!station.diagnostics.length) $('.diagnosis')?.remove()
  else if (!$('.diagnosis')) {
    $('.history-area').insertAdjacentHTML(
      'beforeend',
      `<details class="diagnosis panel"><summary>${T.diagnosis} · ${T.periods[0]}</summary><div class="diagnostic-body"></div></details>`,
    )
    const panel = $('.diagnosis')
    panel.ontoggle = () => {
      if (panel.open && !panel.querySelector('.readings')) showDiagnostics(panel)
    }
  }
}

async function comparisonSeries(index, years, source) {
  const { year, ref, month, field, coverage, zoom, cutoff } = compareState
  const mode = hasExtremes(field) ? compareState.mode : 'mean'
  const used = ref ? [year, ref] : cutoff ? years.filter((y) => y <= year) : years
  const days = await loadYears(index, used, source)
  const options = { mode, coverage, lastDay: cutoff ? shiftDay(cutoff, 1) : source.end, zoom, cutoff }
  const data = comparisonData(days, used, field, year, month, ref, options)
  return { ...data, year, month, field, ref, years, mode }
}

async function showComparison(id, index, years) {
  const { year, ref, month, field, coverage, mode, cutoff } = compareState
  const modes = [
    ['mean', T.mean],
    ['min', T.low],
    ['max', T.high],
  ]
  const choices = [
    ['', cutoff ? T.prior : T.archive],
    ...yearOptions(years.filter((y) => (cutoff ? y < year : y !== year))),
  ]
  const periods = [T.full, ...T.months].map((s, i) => [i, s])
  if (years.includes(station.cutoff.slice(0, 4))) periods.splice(1, 0, ['ytd', T.through])
  main.innerHTML =
    heading(2, locationTitle(T.compareTitle)) +
    `<section class="panel">
    <div class="compare-controls">
      <label>${T.field}${select('which', metrics, field, T.field)}</label>
      ${hasExtremes(field) ? `<label>${T.statistic}${select('statistic', modes, mode, T.statistic)}</label>` : ''}
      <label>${T.choose}${select('compare', periods, cutoff ? 'ytd' : month, T.choose)}</label>
      <label class="vs">${cutoff ? dateLabel(cutoff) : T.year + select('year', yearOptions(years), year, T.year)}</label>
      <label>${T.reference}${select('reference', choices, ref, T.reference)}</label>
    </div>${ref ? '' : `<label class="coverage">${T.coverage}${select('coverage', coverageChoices, coverage, T.coverage)}</label>`}
    <div id="result" aria-live="polite"></div></section>
    <section class="panel numbers" tabindex="-1" aria-labelledby="table-title" hidden></section>`
  const series = await comparisonSeries(index, years, station)
  if (id !== sequence) return
  $('.title').insertAdjacentHTML(
    'beforeend',
    `<button class="link jump">${T.toTable} ${icon('down')}</button>`,
  )
  $('.jump').onclick = () => {
    $('.numbers').focus({ preventScroll: true })
    $('.numbers').scrollIntoView({ block: 'start' })
  }
  displayComparison(series)
}

function roundedDifference(field, delta) {
  return delta == null ? null : Number(delta.toFixed(station.digits[field])) || 0
}

function displayComparison(series) {
  const { year, ref, month, field, years, mode } = series
  const { coverage, cutoff, zoom } = compareState
  const metric =
    field === 'rain' ? T.sum : peak(field) || mode === 'max' ? T.high : mode === 'min' ? T.low : T.mean
  const missing = series.points.filter((p) => !ref && !p.b.n).map((p) => (month ? p.index : p.label))
  const automatic = coverage === 'auto' && !month
  const fallback = automatic && !ref ? series.points.filter((p) => p.b.partial) : []
  const note = automatic ? T.autoNote : coverage === 'relaxed' ? T.gapsNote : T.archiveNote
  const title = (y) =>
    cutoff ? y : y === station.end.slice(0, 4) ? `${y} · ${T.stamp} ${dateLabel(station.end)}` : y
  const baseline = series.baseline
  const difference = roundedDifference(field, series.delta)
  const comparison = cutoff
    ? `<p class="note">${T.through}: ${dateLabel(cutoff)}${ref ? '' : ' · ' + T.samePeriod}</p>
    <p class="note">${ref ? '' : `${T.prior}: <b>${showValue(field, baseline.value)}</b> · ${baseline.n} ${baseline.n === 1 ? T.oneYear : T.years}${baseline.partial ? ' · ' + T.partial : ''} · `}
    ${T.difference}: <b>${difference > 0 ? '+' : ''}${unit(field, difference)}</b></p>
    ${!ref && baseline.n ? `<p class="note">${T.used} · ${T.coverage}: ${baseline.used.map((s) => `${s.year}: ${axisNumber(Math.floor(s.coverage * 10000) / 100)} %`).join(' · ')}</p>` : ''}`
    : ''
  $('#result').innerHTML = `<div class="legend"><span><i></i>${title(year)}</span>
    <span class="${ref ? 'second' : 'archive'}"><i></i>${ref ? title(ref) : cutoff ? T.prior : `${T.archive} ${years.at(-1)}–${years[0]}`}</span>
    <span>${station.names[field]} · ${metric} (${station.units[field]})</span></div>
    ${graphTools(zoom, `${series.points[0].label} – ${series.points.at(-1).label}`)}
    <div class="graph" tabindex="0" data-chart="comparison" aria-label="${T.views[2]}, ${T.keys}. ${T.zoomKeys}"></div>
    <div class="row">${series.totals.map((s) => `<p class="note">${s.year} · ${metric}: <b>${showValue(field, s.value)}</b> ${s.stamp ? `· ${timeLabel(s.stamp)}` : ''} ${s.partial ? `(${T.partial})` : ''}</p>`).join('')}</div>
    ${comparison}
    ${years.length === 1 ? `<p class="note">${T.only}</p>` : ''}`
  const explanation = ref
    ? ''
    : `<details><summary>${T.calculation}</summary>
    <p class="archive-note">${note}
      ${fallback.length ? `<br><b>${T.withGaps}:</b> ${fallback.map(({ label, b }) => `${label}: ${showValue(field, b.value)} (${b.n} ${b.n === 1 ? T.oneYear : T.years})`).join(' · ')}` : ''}
      ${missing.length ? `<br><b>${T.noReference}:</b> ${missing.join(', ')}. ${T.coverageHint}` : ''}</p></details>`
  comparisonTable(series, metric, explanation)
  observe(series)
}

function comparisonTable(series, metric, explanation) {
  const { field, year, month, points, ref } = series
  const { cutoff } = compareState
  const label = `${station.names[field]} · ${metric}${station.units[field] ? ' in ' + station.units[field] : ''}`
  const deltas = points.map((p) => roundedDifference(field, p.delta))
  const max = Math.max(...deltas.map(Math.abs)) || 1
  const withGaps = !ref && points.some((p) => p.b.partial)
  const compact = (full, short) => `<span class="wide">${full}</span><span class="narrow">${short}</span>`
  const reference = ref || (cutoff ? compact(T.priorMean, T.priorShort) : compact(T.archive, T.archiveShort))
  const detail = (s) => {
    const coverage = `${axisNumber(Math.floor(s.coverage * 10000) / 100)} %`
    const stamp = s.stamp || (peak(field) && s.high)
    const value =
      s.value == null ? (field === 'windDir' && s.n ? T.noDirection : T.empty) : showValue(field, s.value)
    return `<span><b>${s.year}</b> · ${value}${stamp ? ` · ${timeLabel(stamp)}` : ''} · ${T.coverage}: ${coverage}</span>`
  }
  function row({ a, b, label: period, index }, i) {
    const delta = deltas[i]
    const direction = delta > 0 ? 'plus' : delta < 0 ? 'minus' : ''
    const lastDay = cutoff && index === +cutoff.slice(5, 7) ? +cutoff.slice(8) : null
    const prefix = lastDay ? `1${lastDay > 1 ? '–' + lastDay : ''}${T.daySeparator} ` : ''
    const name = prefix + period
    const short = month
      ? period.replace(T.months[month - 1], T.months[month - 1].slice(0, 3))
      : prefix + period.slice(0, 3)
    const years =
      !ref &&
      b.used
        .map((s) => s.year)
        .sort()
        .join(', ')
    const baseline = ref
      ? detail(b)
      : `<span>${cutoff ? T.prior : T.archive}: ${showValue(field, b.value)}${years ? ` · ${b.n} ${b.n === 1 ? T.oneYear : T.years}: ${years}` : ''}</span>`
    return `<tr class="values" data-point="${i}">
      <th scope="row"><button aria-expanded="false" aria-controls="extra-${index}" aria-label="${name}: ${T.details}">
      ${icon('expand')}${compact(name, short)}</button></th>
      <td class="measured">${fmt(field, a.value)}</td>
      <td>${!ref && b.partial ? `<i class="ring" role="img" aria-label="${T.tableGaps}" title="${T.tableGaps}"></i>` : ''}${fmt(field, b.value)}</td>
      ${ref ? '' : `<td class="years" title="${years}">${b.n || '–'}</td>`}
      <td class="diff ${direction}"><div>
        <span class="track" aria-hidden="true"><i style="width:${(Math.abs(delta) / max) * 50}%"></i></span>
        <strong>${delta > 0 ? '+' : ''}${fmt(field, delta)}</strong>
      </div></td>
      </tr><tr hidden class="extra" id="extra-${index}"><td colspan="${ref ? 4 : 5}">
      <div><b>${name} · ${station.names[field]} · ${metric}</b>${detail(a)}${baseline}</div></td></tr>`
  }
  const section = $('.numbers')
  // Bei einem neuen Messwert aufgeklappte Zeilen und den Tastaturfokus beibehalten.
  const expanded = [...section.querySelectorAll('.expanded')].map((tr) => tr.dataset.point)
  const noteOpen = !!section.querySelector('details[open]')
  const focused = document.activeElement
  const current = focused.closest('.values')?.dataset.point
  section.hidden = false
  section.innerHTML = `<div class="row"><h2 id="table-title">
    ${icon('table')}${month ? `${T.days} · ${T.months[month - 1]}` : T.monthlyValues}</h2>
    <span>${label}</span></div>
    <table aria-label="${label}"><thead><tr>
      <th scope="col">${month ? T.day : T.month}</th>
      <th scope="col"><i class="swatch"></i>${year}</th>
      <th scope="col"><i class="swatch ${ref ? 'ref' : 'avg'}"></i>${reference}</th>
      ${ref ? '' : `<th scope="col" class="years">${T.yearsInMean}</th>`}
      <th scope="col">${compact(T.difference, T.deltaShort)}</th>
    </tr></thead><tbody>${points.map(row).join('')}</tbody></table>
    <div class="meta"><span>${withGaps ? `<i class="ring"></i>${T.tableGaps} ` : ''}${T.rounding}</span>
      <button class="link" data-up>${T.toChart} ${icon('up')}</button></div>${explanation}`
  $('[data-up]').onclick = () => {
    $('.graph').focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
  const rows = section.querySelectorAll('.values')
  function toggle(tr) {
    const open = tr.classList.toggle('expanded')
    tr.nextElementSibling.hidden = !open
    tr.querySelector('button').setAttribute('aria-expanded', String(open))
  }
  section.querySelector('tbody').onclick = (e) => {
    const tr = e.target.closest('.values')
    if (tr) toggle(tr)
  }
  for (const i of expanded) if (rows[i]) toggle(rows[i])
  if (noteOpen) section.querySelector('details').open = true
  if (current != null) rows[current]?.querySelector('button').focus({ preventScroll: true })
  if (focused.matches('summary')) section.querySelector('summary')?.focus({ preventScroll: true })
  if (focused.matches('[data-up]')) $('[data-up]').focus({ preventScroll: true })
  series.onPin = (i) => {
    section.querySelector('.marked')?.classList.remove('marked')
    rows[i]?.classList.add('marked')
  }
}

let activeDays
function dayText(key) {
  const field = calendarState.field,
    s = activeDays[key]?.stats?.[field]
  const v = statValue(field, s)
  const partial = s && (activeDays[key].gap || s.n !== activeDays[key].stop - activeDays[key].start)
  return `${dateLabel(key)} · ${key > station.end ? T.future : v == null ? (s ? T.noDirection : T.empty) : showValue(field, v)}${partial ? ' · ' + T.partial : ''}`
}
function chooseDay(key) {
  calendarState.day = key
  const active = $('.month button[aria-pressed=true]')
  if (active) active.setAttribute('aria-pressed', false)
  $(`[data-day="${key}"]`)?.setAttribute('aria-pressed', true)
  $('.detail').innerHTML =
    `<b>${esc(dayText(key))}</b>${activeDays[key] ? `<button class="link" data-open>${T.open} ${icon('right')}</button>` : ''}`
}
async function showCalendar(id, index, years) {
  const { year, field } = calendarState
  main.innerHTML =
    heading(3, T.calendarTitle) +
    `<section class="panel"><div class="row"><div class="pickers">
    ${select('which', metrics, field, T.field)}${select('year', yearOptions(years), year, T.year)}
    </div><div class="legend" style="margin:0"></div></div><div id="result"></div></section>`
  const days = await loadYears(index, [year])
  if (id !== sequence) return
  activeDays = days
  const value = (key) => statValue(field, days[key]?.stats[field])
  const [lo, hi] = field === 'windDir' ? [0, 360] : d3.extent(Object.keys(days), value)
  const palette =
    field === 'windDir'
      ? d3.interpolateRainbow
      : field === 'rain'
        ? d3.interpolateRgb('#e4f2ff', '#64a9e3')
        : d3.interpolateRgbBasis(['#c0e0fc', '#a2e3d6', '#fbe3ab', '#f4a16e'])
  const color = (v) => palette((v - lo) / (hi - lo || 1))
  const gradient = Array.from({ length: 13 }, (_, i) => palette(i / 12)).join(',')
  $('.legend').innerHTML =
    lo == null
      ? T.empty
      : `${fmt(field, lo)}<div class="scale" style="background:linear-gradient(to right,${gradient})"></div>${unit(field, hi)}`
  const labels = all(
    7,
    (i) => `<small>${dateLabel(`2024-01-0${i + 1}`, { weekday: 'short' }).slice(0, 2)}</small>`,
  )
  $('#result').innerHTML = `<div class="row detail" aria-live="polite"></div><div class="months">
    ${T.months
      .map((month, m) => {
        const start = monthKey(year, m + 1)
        const offset = (new Date(`${start}-01T00:00Z`).getUTCDay() + 6) % 7
        return `<div class="month"><h3>${month}</h3>${labels}${all(offset, () => '<span></span>')}
        ${all(daysIn(year, m + 1), (i) => {
          const key = start + '-' + pad(i + 1),
            v = value(key),
            future = key > station.end
          const partial =
            days[key] && (days[key].gap || days[key].stats[field]?.n !== days[key].stop - days[key].start)
          const title = esc(dayText(key))
          const bg = v == null ? '' : color(v)
          const ink = bg && d3.lab(bg).l < 52 ? 'white' : '#102f40'
          return `<button data-day="${key}" aria-label="${title}" title="${title}" aria-pressed="false"
            class="${future ? 'future' : v == null ? 'missing' : partial ? 'partial' : ''}" ${future ? 'disabled' : ''}
            style="${bg ? `background:${bg};color:${ink}` : ''}">${i + 1}</button>`
        })}</div>`
      })
      .join('')}</div>`
  chooseDay(calendarState.day.startsWith(year) ? calendarState.day : Object.keys(days).at(-1))
}

async function showReports(id, index, years) {
  const key = reportKey,
    year = key.slice(0, 4),
    info = index.reports[key]
  const options = [
    [year, T.annual],
    ...Object.keys(index.years[year].months).map((m) => [m, T.months[Number(m.slice(5)) - 1]]),
  ]
  const name = info.url.split('/').at(-1)
  main.innerHTML =
    heading(4, locationTitle(T.reports)) +
    `<section class="panel">
    <div class="row"><div class="pickers">${select('year', yearOptions(years), year, T.year)}${select('month', options, key, T.report)}</div>
    <span id="download"></span></div>
    <div class="row" style="margin-top:22px"><h2>${options.find((o) => o[0] === key)[1]} ${year}</h2>
    <span class="note">${info.ongoing ? T.ongoing + ' · ' : ''}${T.stamp} ${timeLabel(info.time)}</span></div>
    <div id="result" aria-live="polite"></div></section>`
  const text = await load(info.url, true)
  if (id !== sequence) return
  $('#result').innerHTML = `<div class="report"><pre tabindex="0" aria-label="${name}"></pre></div>`
  $('pre').textContent = text
  $('#download').innerHTML =
    `<a class="download" href="${info.url}" download="${name}">${icon('save')}${T.download}</a>`
}

const systemNavigation = $('nav')
systemNavigation.innerHTML = T.views
  .map((v, i) => `<button data-view="${i}">${icon(viewIcons[i])}${v}</button>`)
  .join('')
function updateStamp(now = Date.now()) {
  const stale = !last || now / 1000 - last.t >= station.stale * 60
  const stamp = $('.stamp')
  stamp.classList.toggle('stale', stale)
  stamp.disabled = !stale
  stamp.title = stale ? T.stale : ''
  stamp.querySelector('span').textContent = !last
    ? T.empty
    : stale
      ? `${T.old}: ${dateLabel(last.time)} · ${last.time.slice(11, 16)}`
      : `${T.stamp} ${last.time.slice(11, 16)} ${T.clock}`
}
updateStamp()
setInterval(() => updateStamp(), 30000)
$('.stamp').onclick = () => {
  if ($('.stamp').classList.contains('stale')) location.reload()
}

async function render() {
  const id = ++sequence
  observer.disconnect()
  sparkObserver.disconnect()
  for (const [i, b] of [...systemNavigation.children].entries()) {
    b.classList.toggle('active', i === view)
    if (i === view) b.setAttribute('aria-current', 'page')
    else b.removeAttribute('aria-current')
  }
  if (!last) {
    main.innerHTML = heading(view, locationTitle(view === 4 ? T.none : T.empty))
    return
  }
  const focus = document.activeElement
  // Auf iOS öffnet ein erneutes focus() den gerade geschlossenen Auswahldialog.
  const touchSelect = touchInput && focus.tagName === 'SELECT'
  if (touchSelect) focus.blur()
  const restore =
    !touchSelect && focus.id
      ? '#' + focus.id
      : focus.dataset.period != null
        ? `[data-period="${focus.dataset.period}"]`
        : null
  const busy = setTimeout(() => {
    if (sequence === id && $('#result')) $('#result').innerHTML = `<p class="note">${T.load}</p>`
  }, 150)
  try {
    if (view <= 1) await showHistory(id)
    else {
      main.innerHTML = '<div id="result" aria-live="polite"></div>'
      const [index] = await Promise.all([load(station.index), view === 4 ? null : loadGraphics()])
      if (id !== sequence) return
      const years = Object.keys(index.years).sort().reverse()
      if (!years.includes(compareState.year)) compareState.year = years[0]
      if (!years.includes(compareState.ref)) compareState.ref = ''
      if (!years.includes(calendarState.year)) calendarState.year = years[0]
      if (!Object.hasOwn(index.reports, reportKey)) reportKey = station.end.slice(0, 7)
      await [showComparison, showCalendar, showReports][view - 2](id, index, years)
    }
    if (id === sequence && restore && document.activeElement === document.body)
      $(restore)?.focus({ preventScroll: true })
  } catch (error) {
    if (id !== sequence) return
    console.error(error)
    const target = $('#result') || main
    target.innerHTML = `<p class="note" role="alert">${T.error} <button data-retry>${T.retry}</button></p>`
  } finally {
    clearTimeout(busy)
  }
}
$('#page').addEventListener('click', (e) => {
  const button = e.target.closest('button')
  if (!button || button.closest('form')) return
  const d = button.dataset,
    h = historyState
  if (button.matches('.rain-info')) {
    const details = $('#rain-details')
    details.hidden = !details.hidden
    button.setAttribute('aria-expanded', String(!details.hidden))
    return
  }
  if ('share' in d) return copyView(button)
  if ('diagReset' in d || 'diagRetry' in d) {
    diagnosticZoom = null
    return showDiagnostics(button.closest('details'))
  }
  if (d.day) {
    chooseDay(d.day)
    return
  }
  const field = 'rainHistory' in d ? 'rain' : d.field
  if (d.view != null || field) {
    const fromOverview = view === 0
    view = field ? 1 : Number(d.view)
    if (view === 1) {
      if (fromOverview || h.period === TODAY) Object.assign(h, { period: 0, fixed: null, zoom: null })
      h.field = field || ''
    }
    if (view === 0) {
      h.period = TODAY
      h.fixed = null
      h.zoom = null
    }
    fromCalendar = false
    scrollTo(0, 0)
  } else if ('reset' in d) {
    const state = view === 2 ? compareState : h
    state.zoom = null
  } else if (d.period != null) {
    h.period = Number(d.period)
    h.fixed = null
    h.zoom = null
  } else if ('open' in d) {
    view = 1
    fromCalendar = true
    Object.assign(h, {
      period: 4,
      fixed: null,
      zoom: null,
      field: calendarState.field,
      start: calendarState.day,
      end: calendarState.day,
    })
    scrollTo(0, 0)
  } else if ('back' in d) {
    view = 3
    fromCalendar = false
    render().then(() => $(`[data-day="${calendarState.day}"]`)?.focus())
    return
  } else if (!('retry' in d)) return
  render()
})
main.addEventListener('focusin', (e) => {
  if (e.target.dataset.day) chooseDay(e.target.dataset.day)
})
let touchInput = matchMedia('(pointer: coarse)').matches
main.addEventListener('pointerdown', (e) => {
  touchInput = e.pointerType === 'touch' || e.pointerType === 'pen'
})
main.addEventListener('keydown', () => {
  touchInput = false
})
main.addEventListener('change', (e) => {
  if (e.target.tagName !== 'SELECT') return
  const { id, value } = e.target
  if (view === 1) historyState.field = value
  if (view === 2) {
    const c = compareState
    if (id === 'coverage') {
      c.coverage = value
      try {
        localStorage.setItem(coverageKey, value)
      } catch {
        // Ohne Browserspeicher gilt die Auswahl nur für diese Sitzung.
      }
    }
    if (id === 'year') {
      c.year = value
      if (c.ref === value) c.ref = ''
    }
    if (id === 'reference') c.ref = value
    if (id === 'compare') {
      c.cutoff = value === 'ytd' ? station.cutoff : null
      c.month = c.cutoff ? 0 : Number(value)
      if (c.cutoff) {
        c.year = c.cutoff.slice(0, 4)
        if (c.ref >= c.year) c.ref = ''
      }
      c.zoom = null
    }
    if (id === 'statistic') c.mode = value
    if (id === 'year' || id === 'reference') c.zoom = null
    if (id === 'which') c.field = value
  }
  if (view === 3) calendarState[id === 'year' ? 'year' : 'field'] = value
  if (view === 4) reportKey = value
  render()
})
main.addEventListener('submit', (e) => {
  e.preventDefault()
  const form = e.target
  if (!form.checkValidity() || form.start.value > form.end.value) {
    form.querySelector('[role=alert]').textContent = T.invalid
    return
  }
  Object.assign(historyState, { start: form.start.value, end: form.end.value, zoom: null, fixed: null })
  render()
})
$('#share').textContent = T.copy
$('#share').hidden = !last
openView()
window.addEventListener('hashchange', openView)
startLiveUpdates()
