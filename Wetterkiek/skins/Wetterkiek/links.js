'use strict'

// Zeitstempel und Kalendertage bleiben auch nach späteren Berichten stabil.
let linkedPins = new Map()
const pointKey = (point) => String(point.firstRow?.t ?? point.t ?? point.key ?? point.index)
function restorePin(el, series) {
  const key = el.dataset.chart
  const pin = linkedPins.get(key)
  if (!pin) return
  linkedPins.delete(key)
  const i = series.points.findIndex(
    (p) => pointKey(p) === pin || (p.firstRow && +pin >= p.firstRow.t && +pin <= p.t),
  )
  if (i >= 0) el.dataset.pin = i
}

function currentPins(root) {
  const pins = new Map()
  for (const el of root.querySelectorAll('.graph[data-pin]')) {
    const p = graphs.get(el)?.points[Number(el.dataset.pin)]
    if (p) pins.set(el.dataset.chart, pointKey(p))
  }
  return pins
}
function viewLink() {
  const url = new URL(location.pathname, location.origin)
  const q = new URLSearchParams({ v: view })
  const add = (obj) => {
    for (const [k, v] of Object.entries(obj)) if (v != null && v !== '') q.set(k, v)
  }
  if (view <= 1) {
    const h = historyState
    const [a, b] = bounds(h.period, h.start, h.end, station.end)
    const first = station.recentFirst ?? last.time
    const day = first.slice(11, 19) === '00:00:00' ? shiftDay(first.slice(0, 10), -1) : first.slice(0, 10)
    add({
      field: h.field,
      start: h.period ? (a < station.start ? station.start : a) : day,
      end: b,
      from: h.fixed?.from ?? (h.period === TODAY ? station.today.start : !h.period ? last.t - 86400 : null),
      to: h.fixed?.to ?? (b === station.end ? last.t : null),
      za: h.zoom?.start,
      zb: h.zoom?.end,
      zf: h.zoom?.from,
      zt: h.zoom?.to,
    })
    if ($('.diagnosis')?.open) add({ diag: 1, df: diagnosticZoom?.from, dt: diagnosticZoom?.to })
  } else if (view === 2) {
    const { field, year, month, mode, ref, coverage, cutoff, zoom } = compareState
    add({ field, year, month, mode, ref, coverage, cutoff, za: zoom?.start, zb: zoom?.end })
  } else if (view === 3) add(calendarState)
  else add({ report: reportKey })
  for (const [chart, pin] of currentPins(main)) q.set('pin.' + chart, pin)
  url.hash = q.toString()
  return url.href
}
async function copyView(button) {
  const link = viewLink()
  try {
    await navigator.clipboard.writeText(link)
    button.textContent = T.copied
    setTimeout(() => (button.textContent = T.copy), 1800)
  } catch {
    window.prompt(T.copy, link)
  }
}

async function openView() {
  const q = new URLSearchParams(location.hash.slice(1))
  const get = (k) => q.get(k)
  const validDay = (s) =>
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    shiftDay(s, 0) === s &&
    s >= station.start &&
    s <= station.end
  const times = (a, b) =>
    Number.isSafeInteger(+get(a)) &&
    +get(a) > 0 &&
    Number.isSafeInteger(+get(b)) &&
    +get(b) > +get(a) &&
    +get(b) <= last.t
      ? { from: +get(a), to: +get(b) }
      : null
  linkedPins.clear()
  fromCalendar = false
  diagnosticZoom = null
  view = last && /^[0-4]$/.test(get('v')) ? Number(get('v')) : 0
  const field = station.fields.includes(get('field')) ? get('field') : ''
  Object.assign(historyState, {
    period: view === 0 ? TODAY : 0,
    field: '',
    start: station.end,
    end: station.end,
    zoom: null,
    fixed: null,
  })
  if (last && q.has('v')) {
    for (const [k, v] of q) if (k.startsWith('pin.')) linkedPins.set(k.slice(4), v)
    const start = get('start'),
      end = get('end'),
      a = get('za'),
      b = get('zb')
    if (view <= 1 && validDay(start) && validDay(end) && start <= end) {
      // Ältere Übersichtslinks mit anderen Zeiträumen im Verlauf öffnen.
      if (view === 0 && (start !== station.end || end !== station.end)) view = 1
      const zoom =
        validDay(a) && validDay(b) && a >= start && a <= b && b <= end ? { start: a, end: b } : null
      const detail = times('zf', 'zt')
      const fixed =
        times('from', 'to') ??
        (Number.isSafeInteger(+get('to')) && +get('to') > 0 && +get('to') <= last.t
          ? { to: +get('to') }
          : null)
      Object.assign(historyState, {
        period: 4,
        field,
        start,
        end,
        fixed,
        zoom: detail ? { ...zoom, ...detail } : zoom,
      })
      diagnosticZoom = times('df', 'dt')
    } else if (view >= 2) {
      const year = get('year')
      const yearOK = (y) =>
        /^\d{4}$/.test(y) && y >= station.start.slice(0, 4) && y <= station.end.slice(0, 4)
      if (view === 2 && yearOK(year)) {
        const cutoff =
          validDay(get('cutoff')) && get('cutoff') <= station.cutoff && get('cutoff').startsWith(year)
            ? get('cutoff')
            : null
        const month = !cutoff && /^(?:[1-9]|1[012])$/.test(get('month')) ? +get('month') : 0
        const ref =
          yearOK(get('ref')) && get('ref') !== year && (!cutoff || get('ref') < year) ? get('ref') : ''
        const max = month ? 31 : cutoff ? +cutoff.slice(5, 7) : 12
        const zoom =
          Number.isInteger(+a) && Number.isInteger(+b) && +a > 0 && +a < +b && +b <= max
            ? { start: +a, end: +b }
            : null
        Object.assign(compareState, {
          year,
          month,
          ref,
          cutoff,
          zoom,
          field: field || 'outTemp',
          mode: ['min', 'max'].includes(get('mode')) ? get('mode') : 'mean',
          coverage: coverageChoices.some(([v]) => v === get('coverage')) ? get('coverage') : 'auto',
        })
      }
      if (view === 3 && yearOK(year))
        Object.assign(calendarState, {
          year,
          field: field || 'outTemp',
          day: validDay(get('day')) && get('day').startsWith(year) ? get('day') : station.end,
        })
      if (view === 4 && /^\d{4}(-\d\d)?$/.test(get('report'))) reportKey = get('report')
    }
  }
  await render()
  if (!view && get('diag') === '1' && $('.diagnosis')) $('.diagnosis').open = true
}
