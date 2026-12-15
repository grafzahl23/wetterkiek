'use strict'

// Kalendertage bleiben unabhängig von der Zeitzone des Browsers.
const shiftDay = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)
const pad = (n) => String(n).padStart(2, '0')
const monthKey = (year, month) => `${year}-${pad(month)}`
const daysIn = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate()
function dates(start, end) {
  const dates = []
  for (let key = start; key <= end; key = shiftDay(key, 1)) dates.push(key)
  return dates
}

const peak = (field) => field === 'rainRate' || field === 'windGust'
const hasExtremes = (field) => !peak(field) && field !== 'rain' && field !== 'windDir'

const TODAY = 5

// Erst nach der Bereichsauswahl summieren. Originalwerte bleiben für Statistik und Zoom erhalten.
function cumulativeRain(points) {
  let total = 0
  return points.map(({ v }) => {
    if (v.rain == null) return null
    total += v.rain
    return total
  })
}
function direction(x, y, weight) {
  if (!weight || Math.hypot(x, y) <= weight * 1e-10) return null
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}
function statValue(field, s) {
  if (!s?.n) return null
  if (field === 'windDir') return direction(s.x, s.y, s.weight)
  if (field === 'rain') return s.total
  return peak(field) ? s.max : s.total / s.n
}
function intervalStat(field, row) {
  const v = row.v[field]
  if (v == null) return null
  const n = row.seconds,
    weight = row.v.windSpeed * n,
    radians = (v * Math.PI) / 180
  return {
    n,
    total: field === 'rain' ? v : v * n,
    min: v,
    max: v,
    low: row.time,
    high: row.time,
    ...(field === 'windDir' ? { weight, x: Math.cos(radians) * weight, y: Math.sin(radians) * weight } : {}),
  }
}
function combine(field, rows) {
  const result = { n: 0, total: 0, x: 0, y: 0, weight: 0, partial: false }
  for (const row of rows) {
    const s = row.stats ? row.stats[field] : intervalStat(field, row)
    if (row.gap || !s || (row.stats && s.n !== row.stop - row.start)) result.partial = true
    if (!s) continue
    if (!result.n || s.min < result.min) {
      result.min = s.min
      result.low = s.low
    }
    if (!result.n || s.max > result.max) {
      result.max = s.max
      result.high = s.high
    }
    for (const key of ['total', 'n', 'x', 'y', 'weight']) result[key] += s[key] ?? 0
  }
  result.value = statValue(field, result)
  return result
}

// Nur die Winddarstellung verdichten. Statistik und die übrigen Diagramme
// verwenden weiterhin die Originalintervalle des ausgewählten Ausschnitts.
function windSeries(series) {
  if (!series.short) return series
  const hours = (series.to - series.from) / 3600
  const minutes = hours <= 2 ? 0 : hours <= 6 ? 5 : hours <= 25 ? 10 : 60
  const step = minutes * 60
  if (!series.points.some((p) => p.seconds < step)) return series
  const points = []
  let batch = [],
    bucket
  function flush() {
    if (!batch.length) return
    const firstRow = batch[0],
      end = batch.at(-1)
    const stats = {},
      v = {}
    for (const field of ['windSpeed', 'windGust', 'windDir']) {
      stats[field] = combine(field, batch)
      v[field] = stats[field].value
    }
    points.push({
      t: end.t,
      time: end.time,
      firstRow,
      start: firstRow.t - firstRow.seconds,
      stop: end.t,
      stats,
      v,
    })
    batch = []
  }
  for (const row of series.points) {
    if (row.gap || row.seconds >= step) {
      flush()
      points.push(row)
      continue
    }
    // Das Intervall bis genau zur vollen Stunde gehört noch in die vorige Gruppe.
    // Die Stationsuhr richtet auch Zeitzonen mit halben Stunden korrekt aus.
    const seconds = Number(row.time.slice(14, 16)) * 60 + Number(row.time.slice(17, 19))
    const key = row.t - ((seconds + step - 1) % step)
    // Auch ein einzelner ausgefallener Sensor unterbricht seine Kurve.
    if (
      key !== bucket ||
      (batch.length &&
        ['windSpeed', 'windGust'].some((field) => (batch[0].v[field] == null) !== (row.v[field] == null)))
    )
      flush()
    bucket = key
    batch.push(row)
  }
  flush()
  return { ...series, points, windMinutes: minutes }
}

const fileCache = new Map()
function discard(url) {
  const path = url.split('?')[0]
  if (fileCache.get(path)?.url === url) fileCache.delete(path)
}
async function load(url, asText = false) {
  // Versionen einer laufenden Stunde teilen sich einen Cacheplatz.
  const path = url.split('?')[0]
  if (fileCache.get(path)?.url !== url) {
    const request = fetch(url, {
      cache: url.startsWith('live/') ? 'no-cache' : 'default',
      signal: AbortSignal.timeout(30000),
    })
      .then((response) => {
        if (!response.ok) throw Error(response.status)
        return asText ? response.text() : response.json()
      })
      .catch((error) => {
        discard(url)
        throw error
      })
    fileCache.set(path, { url, request })
    if (fileCache.size > 80) fileCache.delete(fileCache.keys().next().value)
  }
  return fileCache.get(path).request
}
async function loadParts(urls, start, end, diagnostic = false) {
  const timestamp = (row) => (diagnostic ? row[0] : row.t)
  const chunks = await Promise.all(
    urls.map(async (url) => {
      const rows = await load(url)
      if (!Array.isArray(rows) || !rows.length || !(timestamp(rows.at(-1)) >= Number(url.split('?t=')[1]))) {
        discard(url)
        throw Error('Incomplete upload')
      }
      return rows
    }),
  )
  return chunks.flat().filter((row) => timestamp(row) > start && timestamp(row) <= end)
}
async function recentRows(source = station) {
  const t = source.today.last
  const rows = await loadParts(source.parts, t - 86400, t)
  if (rows.at(-1)?.t !== t) throw Error('Incomplete upload')
  source.recentFirst = rows[0].time
  return rows
}
async function loadDay(day) {
  if (!day) return []
  return day.parts ? loadParts(day.parts, day.start, day.last) : load(day.url)
}
async function loadYears(index, years, source = station) {
  const days = {}
  await Promise.all(
    years.map(async (key) => {
      const info = index.years[key]
      if (info) Object.assign(days, await load(info.url))
    }),
  )
  if (years.includes(source.end.slice(0, 4))) days[source.end] = source.today
  return days
}
function bounds(period, start, end, last) {
  if (period === TODAY) return [last, last]
  if (period === 4) return [start, end]
  const [y, m] = last.split('-').map(Number)
  const first =
    period === 3
      ? new Date(Date.UTC(y, m - 12, 1)).toISOString().slice(0, 10)
      : shiftDay(last, period === 1 ? -6 : -29)
  return [first, last]
}
function intervals(rows, start, stop) {
  const points = []
  let prev = start
  for (const row of rows) {
    if (row.t - row.seconds > prev) points.push({ t: prev + 1, v: {}, gap: true })
    points.push(row)
    prev = row.t
  }
  if (prev < stop) points.push({ t: stop, v: {}, gap: true })
  return points
}
function daily(key, day) {
  const stats = day?.stats ?? {}
  return {
    ...day,
    key,
    stats,
    gap: !day || day.gap,
    v: Object.fromEntries(Object.entries(stats).map(([field, s]) => [field, statValue(field, s)])),
  }
}
async function historyData(period, start, end, zoom, fixed, source = station) {
  if (zoom) {
    const base = zoom.start
      ? await historyData(4, zoom.start, zoom.end, null, fixed, source)
      : await historyData(period, start, end, null, fixed, source)
    if (zoom.from == null || !base.short) return base
    const points = base.points.filter((p) => p.t >= zoom.from && p.t <= zoom.to)
    if (!points[0]?.time || !points.at(-1)?.time) return base
    return {
      points,
      short: true,
      first: points[0].time,
      last: points.at(-1).time,
      from: zoom.from,
      to: zoom.to,
      partial: points.some((p) => p.gap),
    }
  }
  const last = source.rows.at(-1)
  if (period === TODAY || period === 0) {
    const today = period === TODAY
    const from = today ? source.today.start : last.t - 86400
    const rows = today ? source.rows : await recentRows(source)
    return {
      points: intervals(rows, from, last.t),
      short: true,
      midnight: today,
      first: today ? source.today.midnight : rows[0].time,
      last: last.time,
      from,
      to: last.t,
    }
  }
  const [wanted, b] = bounds(period, start, end, source.end)
  const a = wanted < source.start ? source.start : wanted
  const index = await load(source.index)
  const years = Object.keys(index.years).filter((y) => y >= a.slice(0, 4) && y <= b.slice(0, 4))
  const days = await loadYears(index, years, source)
  const range = dates(a, b)
  const result = { first: a, last: b, partial: a !== wanted, short: range.length <= 7 }
  if (!result.short) {
    // Ein geteilter letzter Tag kann inzwischen weitere Messungen enthalten.
    const tail = days[b]
    if (fixed?.to && tail && fixed.to < tail.last && fixed.to > tail.start) {
      const rows = (await loadDay(tail)).filter((r) => r.t <= fixed.to)
      const stats = Object.fromEntries(
        station.fields.map((f) => [f, combine(f, rows)]).filter(([, s]) => s.n),
      )
      days[b] = { ...tail, stats, gap: true, last: fixed.to }
    }
    return { ...result, points: range.map((key) => daily(key, days[key])) }
  }
  const details = await Promise.all(range.map((k) => loadDay(days[k])))
  const rows = details.flat().filter((r) => r.t > (fixed?.from ?? 0) && r.t <= (fixed?.to ?? last.t))
  if (!rows.length) return { ...result, points: [], partial: true }
  // Auch längere Ausfälle erhalten ihre zeitliche Breite auf der Achse.
  const firstDay = range.find((k) => days[k])
  const lastDay = range.findLast((k) => days[k])
  const from = fixed?.from ?? days[firstDay].start - range.indexOf(firstDay) * 86400
  const to = Math.min(
    fixed?.to ?? last.t,
    days[lastDay].stop + (range.length - 1 - range.indexOf(lastDay)) * 86400,
  )
  const points = intervals(rows, from, to)
  const midnight = fixed?.from === days[firstDay].start
  return {
    ...result,
    midnight,
    ...(fixed?.from
      ? { first: midnight ? firstDay + 'T00:00:00' : rows[0].time, last: rows.at(-1).time }
      : {}),
    points,
    from,
    to,
    partial: result.partial || range.some((k) => !days[k] || days[k].gap),
  }
}

function chooseStat(s, mode) {
  if (mode === 'min' || mode === 'max') {
    s.value = s[mode] ?? null
    s.stamp = mode === 'min' ? s.low : s.high
  }
  return s
}
function periodStat(days, field, year, month, d, mode, limit) {
  const key = monthKey(year, month)
  const length = Math.min(daysIn(year, month), limit ?? 31)
  const rows = Array.from({ length: d ? 1 : length }, (_, i) => {
    const date = `${key}-${pad(d || i + 1)}`
    return daily(date, days[date])
  })
  const s = chooseStat(combine(field, rows), mode)
  // Die Monatslänge berücksichtigt auch die Zeitumstellung. Ein fehlender
  // Archivtag zählt als fehlende Zeit, niemals als Messwert null.
  const duration = rows.reduce((sum, r) => sum + (r.stop - r.start || 86400), 0)
  s.coverage = s.n / duration
  s.end = rows.at(-1).key
  s.year = year
  return s
}
function archiveMean(field, stats, policy = 'strict', lastDay) {
  const valid = stats.filter((s) => s.value != null)
  let used = valid.filter((s) => !s.partial)
  // Jeden Monat separat prüfen: vorhandene vollständige Mittel nicht verändern.
  if (policy === 'relaxed' || (policy === 'auto' && !used.length)) {
    used = valid.filter((s) => !s.partial || (s.end < lastDay && s.coverage >= 0.95 && s.coverage <= 1))
  }
  const numbers = used.map((s) => s.value)
  const n = numbers.length
  let value = null
  if (n && field === 'windDir') {
    const rad = numbers.map((v) => (v * Math.PI) / 180)
    value = direction(
      rad.reduce((s, v) => s + Math.cos(v), 0),
      rad.reduce((s, v) => s + Math.sin(v), 0),
      n,
    )
  } else if (n) value = numbers.reduce((s, v) => s + v, 0) / n
  return { value, n, partial: used.some((s) => s.partial), used }
}
function comparisonDelta(field, a, b) {
  if (a.value == null || b?.value == null) return null
  const delta = a.value - b.value
  return field === 'windDir' ? ((delta + 540) % 360) - 180 : delta
}
function comparisonData(days, years, field, year, month, ref, options = {}) {
  const { mode, coverage = 'auto', lastDay, zoom, cutoff } = options
  const until = cutoff ? Number(cutoff.slice(5, 7)) : 12
  const limit = cutoff ? Number(cutoff.slice(8, 10)) : 31
  const policy = month && coverage === 'auto' ? 'strict' : coverage
  const length = month ? Math.max(...years.map((y) => daysIn(y, month))) : until
  const begin = zoom?.start ?? 1,
    end = zoom?.end ?? length
  const points = Array.from({ length: end - begin + 1 }, (_, offset) => {
    const i = begin - 1 + offset
    const m = month || i + 1,
      d = month ? i + 1 : 0
    const entries = years.map((y) => periodStat(days, field, y, m, d, mode, m === until ? limit : 31))
    const a = entries[years.indexOf(year)]
    const b = ref
      ? entries[years.indexOf(ref)]
      : archiveMean(field, cutoff ? entries.filter((s) => s.year < year) : entries, policy, lastDay)
    return {
      label: month ? `${d}${T.daySeparator ?? '.'} ${T.months[m - 1]}` : T.months[m - 1],
      index: i + 1,
      a,
      b,
      delta: comparisonDelta(field, a, b),
      entries,
    }
  })
  const summaries = years.map((y) => {
    // Beim Stichtagsvergleich bleibt die Bilanz auch beim Zoomen ein Jahreswert.
    const first = monthKey(y, cutoff ? 1 : month || begin) + '-' + pad(month ? begin : 1)
    const finalMonth = cutoff ? until : month || end
    const lastDate = daysIn(y, finalMonth)
    const stop = monthKey(y, finalMonth) + '-' + pad(Math.min(lastDate, month ? end : limit))
    const period = dates(first, stop).map((key) => daily(key, days[key]))
    const stat = chooseStat(combine(field, period), mode)
    return {
      year: y,
      ...stat,
      end: stop,
      coverage: stat.n / period.reduce((sum, r) => sum + (r.stop - r.start || 86400), 0),
    }
  })
  const totals = [year, ref].filter(Boolean).map((y) => summaries.find((s) => s.year === y))
  const baseline =
    cutoff &&
    (ref
      ? totals[1]
      : archiveMean(
          field,
          summaries.filter((s) => s.year < year),
          policy,
          lastDay,
        ))
  return { points, totals, baseline, delta: comparisonDelta(field, totals[0], baseline) }
}
