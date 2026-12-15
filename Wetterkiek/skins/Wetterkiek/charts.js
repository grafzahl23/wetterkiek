'use strict'

function compass(degrees) {
  return degrees == null ? '–' : T.directions[Math.round(degrees / 22.5) % 16]
}

const groups = {
  outTemp: ['outTemp', 'dewpoint'],
  windSpeed: ['windSpeed', 'windGust', 'windDir'],
  rain: ['rain', 'rainRate'],
  barometer: ['barometer'],
  outHumidity: ['outHumidity'],
  radiation: ['radiation'],
  UV: ['UV'],
  rxCheckPercent: ['rxCheckPercent'],
  supplyVoltage: ['supplyVoltage', 'referenceVoltage'],
  referenceVoltage: ['referenceVoltage'],
}
const symbols = {
  outTemp: 'thermometer',
  windSpeed: 'wind',
  rain: 'rain',
  barometer: 'pressure',
  outHumidity: 'drop',
  radiation: 'sun',
  UV: 'sun',
  rxCheckPercent: 'compass',
  supplyVoltage: 'sun',
  referenceVoltage: 'sun',
}
const chartGroup = (field) => Object.keys(groups).find((key) => groups[key].includes(field))
const chartName = (key) =>
  ['outTemp', 'windSpeed'].includes(key)
    ? groups[key]
        .slice(0, 2)
        .map((k) => station.names[k])
        .join(' & ')
    : station.names[key]
const showValue = (key, v) =>
  key === 'windDir' && v != null ? `${compass(v)} · ${unit(key, v)}` : unit(key, v)

function statistics(field, series) {
  const s = combine(field, series.points)
  if (s.value == null) return `<p class="note">${field === 'windDir' && s.n ? T.noDirection : T.empty}</p>`
  const items = peak(field)
    ? [[T.high, s.max, s.high]]
    : field === 'rain'
      ? [
          [T.sum, s.total],
          [
            T.maximumRate,
            combine('rainRate', series.points).value,
            combine('rainRate', series.points).high,
            'rainRate',
          ],
        ]
      : field === 'windDir'
        ? [[T.mean, s.value]]
        : [
            [T.low, s.min, s.low],
            [T.mean, s.value],
            [T.high, s.max, s.high],
          ]
  return `<div class="stats" style="--columns:${items.length}">${items
    .map(
      ([label, value, stamp, key = field]) =>
        `<div><span class="sub">${label}${key !== chartGroup(key) && key !== 'rainRate' ? `<span>${station.names[key]}</span>` : ''}</span>
     <strong>${showValue(key, value)}</strong>${stamp ? `<small>${timeLabel(stamp)}</small>` : ''}</div>`,
    )
    .join('')}</div>
     ${series.partial || s.partial ? `<span class="note">${T.partial}</span>` : ''}`
}

function chartCard(key, series, detail, raw = series) {
  const [a, b] = groups[key],
    wind = key === 'windSpeed',
    rain = key === 'rain'
  const heading = key === 'supplyVoltage' ? T.power : chartName(key)
  const resolution = !series.short ? T.dailyWind : series.windMinutes ? `${series.windMinutes} min` : ''
  const legend = rain
    ? `<span><i class="rain-total"></i>${T.accumulated} (${station.units.rain})</span>
    <span><i class="rate-key"></i>${series.short ? T.names[8] : T.maximumRate} (${station.units.rainRate})</span>`
    : wind
      ? `<span><i></i>${T.meanWind}</span><span><i class="gust"></i>${T.peakGust}</span>
      <span>${station.units[a]}${resolution ? ` · ${resolution}` : ''}</span>
      <span class="direction-key" title="${T.arrows}"><svg viewBox="-8 -10 16 20" aria-hidden="true"><path d="M0 -9L6 7L0 4L-6 7Z" fill="var(--sea)"/></svg>${station.names.windDir}</span>`
      : `<span><i></i>${station.names[a]}</span>${b ? `<span><i class="dash"></i>${station.names[b]}</span>` : ''} ${station.units[a]}`
  return `<section class="panel ${wind ? 'wind-chart' : ''}">
    <div class="row"><h2 class="chart-title">${icon(symbols[key])}${esc(heading)}</h2>
    <div class="chart-key">${legend}</div></div>
    <div class="graph" tabindex="0" data-chart="${key}" aria-label="${esc(heading)}, ${T.keys}. ${T.zoomKeys}"></div>
    ${wind ? `<p class="wind-explainer">${icon('compass')}${T.arrows}</p>` : ''}
    ${detail ? statistics(detail, raw) : ''}</section>`
}

// Ein gemeinsamer Wertezeiger für alle Reihen; Auswahl bleibt unabhängig von der Achsendichte.
function cursor(el, series, points, x, describe, selected) {
  const tip = document.createElement('div')
  tip.className = 'tip'
  tip.hidden = true
  tip.innerHTML = `<div aria-live="polite"></div><div class="pin-actions">
    <button aria-label="${T.earlier}">‹</button><button aria-label="${T.later}">›</button>
    <button aria-label="${T.clear}">×</button></div><div class="year-coverage"></div>`
  el.append(tip)
  const [prev, next, close] = tip.querySelectorAll('button')
  const svg = el.querySelector('svg')
  const overlay = d3.select(svg).append('g').attr('class', 'cursor')
  const bottom = svg.viewBox.baseVal.height - 29
  let k = Number(el.dataset.pin ?? points.length - 1)
  let drag, anchor
  const pinned = () => el.dataset.pin != null
  const nearest = (e) => {
    const box = svg.getBoundingClientRect()
    return d3.bisector(x).center(points, ((e.clientX - box.left) * el.clientWidth) / box.width)
  }
  function show(i) {
    k = Math.max(0, Math.min(points.length - 1, i))
    if (pinned()) el.dataset.pin = k
    const p = points[k]
    overlay.selectAll('*').remove()
    overlay
      .append('line')
      .attr('x1', x(p))
      .attr('x2', x(p))
      .attr('y1', 12)
      .attr('y2', bottom)
      .attr('stroke', 'var(--muted)')
      .attr('stroke-dasharray', '3 3')
    selected(overlay, p)
    tip.hidden = false
    tip.classList.toggle('pinned', pinned())
    prev.disabled = !k
    next.disabled = k === points.length - 1
    tip.firstElementChild.innerHTML = describe(p)
      .map((text) => `<span>${esc(text)}</span>`)
      .join('')
    if (pinned()) {
      series.onPin?.(k)
      if (p.p.entries && !series.ref) {
        tip.lastElementChild.innerHTML =
          `<b>${T.coverage}</b>` +
          p.p.entries
            .map((s) => {
              const percent = axisNumber(Math.floor(s.coverage * 10000) / 100)
              const included = p.p.b.used.includes(s)
              return `<span>${esc(s.year)}: ${percent} % · ${included ? T.used : T.skipped}</span>`
            })
            .join('')
      }
      tip.style.left = tip.style.top = ''
      return
    }
    positionTip(x(p))
  }
  function positionTip(at) {
    const pad = tip.offsetWidth / 2
    tip.style.left = `${Math.max(pad, Math.min(el.clientWidth - pad, at))}px`
    tip.style.top = `${Math.max(tip.offsetHeight - 10, 52)}px`
  }
  function hide() {
    tip.hidden = true
    overlay.selectAll('*').remove()
  }
  function clear() {
    series.onPin?.(null)
    delete el.dataset.pin
    delete el.dataset.selecting
    drag = anchor = null
    hide()
  }
  function pin(i) {
    el.dataset.pin = i
    show(i)
  }
  function shade(a, b) {
    hide()
    const label = ({ p }) =>
      p.time
        ? `${shortDate(p.time)} ${p.time.slice(11, 16)}`
        : p.key
          ? dateLabel(p.key)
          : (p.label ?? T.empty)
    tip.classList.remove('pinned')
    const first = points[Math.min(a, b)].p
    tip.firstElementChild.textContent = `${label({ p: first.firstRow ?? first })} – ${label(points[Math.max(a, b)])}`
    tip.hidden = false
    positionTip((x(points[a]) + x(points[b])) / 2)
    overlay
      .append('rect')
      .attr('x', Math.min(x(points[a]), x(points[b])))
      .attr('y', 12)
      .attr('height', bottom - 12)
      .attr('width', Math.abs(x(points[a]) - x(points[b])))
      .attr('fill', 'var(--sea)')
      .attr('fill-opacity', 0.2)
      .attr('stroke', 'var(--sea)')
  }
  function zoom(a, b) {
    const range = points.slice(Math.min(a, b), Math.max(a, b) + 1)
    const valid = series.short ? range.filter((d) => d.p.time) : range
    if (valid.length < 2) {
      pin(b)
      return
    }
    zoomChart(el, series, valid[0].p.firstRow ?? valid[0].p, valid.at(-1).p)
  }
  prev.onclick = () => pin(k - 1)
  next.onclick = () => pin(k + 1)
  close.onclick = () => {
    el.focus({ preventScroll: true })
    clear()
  }
  el.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || tip.contains(e.target)) return
    delete el.dataset.selecting
    anchor = null
    drag = { id: e.pointerId, start: nearest(e), x: e.clientX }
    el.setPointerCapture(e.pointerId)
    if (!pinned()) show(drag.start)
  }
  el.onpointermove = (e) => {
    if (drag && drag.id === e.pointerId) {
      if (Math.abs(e.clientX - drag.x) >= 8) shade(drag.start, nearest(e))
    } else if (!pinned() && anchor == null && e.pointerType === 'mouse') show(nearest(e))
  }
  el.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return
    const { start, x } = drag
    drag = null
    const end = nearest(e)
    if (Math.abs(e.clientX - x) >= 8 && start !== end) zoom(start, end)
    else if (pinned() && k === end) clear()
    else pin(end)
  }
  el.onpointercancel = el.onlostpointercapture = (e) => {
    if (drag?.id !== e.pointerId) return
    drag = null
    if (pinned()) show(k)
    else hide()
  }
  el.onfocus = () => {
    if (!drag && !pinned() && el.matches(':focus-visible')) show(k)
  }
  el.onblur = () => {
    delete el.dataset.selecting
    anchor = null
    if (!pinned() && !drag) hide()
  }
  el.onpointerleave = () => {
    if (!pinned() && !drag && anchor == null) hide()
  }
  el.onkeydown = (e) => {
    if (e.key === 'Escape') {
      clear()
      return
    }
    if (e.target !== el) return
    const dest = { ArrowLeft: k - 1, ArrowRight: k + 1, Home: 0, End: points.length - 1 }[e.key]
    if (dest !== undefined) {
      e.preventDefault()
      if (e.shiftKey) {
        el.dataset.selecting = ''
        anchor ??= k
        k = Math.max(0, Math.min(points.length - 1, dest))
        shade(anchor, k)
      } else {
        delete el.dataset.selecting
        anchor = null
        show(dest)
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      delete el.dataset.selecting
      if (anchor != null) zoom(anchor, k)
      else if (pinned()) clear()
      else pin(k)
      anchor = null
    }
  }
  if (pinned()) show(k)
}

function arrow(layer, x, y, angle, highlight = false) {
  if (angle == null) return
  const group = layer.append('g').attr('transform', `translate(${x} ${y})`)
  if (highlight) group.append('circle').attr('r', 12).attr('fill', 'var(--card)').attr('stroke', 'var(--sea)')
  group
    .append('path')
    .attr('d', 'M0 -9L6 7L0 4L-6 7Z')
    .attr('fill', 'var(--sea)')
    .attr('transform', `rotate(${angle})`)
}

// Runde Uhrzeiten aus der Stationszeit ableiten, auch bei Zeitumstellung und Messlücken.
function timeTicks(series, span, spacing) {
  const minimum = ((series.to - series.from) * spacing) / (60 * span)
  const step = [1, 2, 5, 10, 15, 20, 30, 60, 120, 180, 240, 360, 480, 720].find((n) => n >= minimum) ?? 1440
  const ticks = new Map([[series.from, '00:00']])
  let prev = series.from
  for (const p of series.points) {
    if (!p.time) continue
    const [hour, minute, second] = p.time.slice(11, 19).split(':').map(Number)
    const minuteTick = minute - (minute % Math.min(step, 60))
    if ((hour * 60 + minuteTick) % step) continue
    const t = p.t - (minute - minuteTick) * 60 - second
    if (t - prev < minimum * 60) continue
    ticks.set(t, `${pad(hour)}:${pad(minuteTick)}`)
    prev = t
  }
  return ticks
}

function draw(el, series) {
  const key = el.dataset.chart,
    cmp = key === 'comparison',
    field = cmp ? series.field : key
  const rain = key === 'rain',
    wind = key === 'windSpeed',
    points = series.points
  const width = el.clientWidth
  if (!width) return
  const arrows = wind ? (width > 720 ? 54 : 31) : 0
  const height =
    Number(getComputedStyle(el).getPropertyValue('--paired-height')) ||
    (width < 500 ? 194 : width > 760 ? 248 : 205) + arrows
  const left = field === 'barometer' ? 50 : 40,
    right = rain ? 44 : 20,
    bottom = 29 + arrows
  const span = width - left - right
  const [a, b] = cmp ? [] : groups[key]
  const totals = rain ? cumulativeRain(points) : null
  const items = points.map((p, i) => ({
    p,
    i,
    x: series.from != null ? p.t : i,
    a: cmp ? p.a.value : rain ? totals[i] : p.v[a],
    b: cmp ? p.b.value : p.v[b],
  }))
  const numbers = items.flatMap((d) => [d.a, rain ? null : d.b]).filter(Number.isFinite)
  if (!numbers.length && !items.some((d) => d.b != null)) {
    el.innerHTML = `<p class="note">${T.empty}</p>`
    return
  }
  const [lo = 0, hi = 0] = d3.extent(numbers)
  const y = d3
    .scaleLinear()
    .domain([rain || wind ? 0 : cmp ? Math.min(lo, 0) : lo === hi ? lo - 1 : lo, cmp ? Math.max(hi, 0) : hi])
    .nice(4)
  if (y.domain()[0] === y.domain()[1]) y.domain([0, 1])
  const rate = d3
    .scaleLinear()
    .domain([0, d3.max(items, (d) => d.b) || 1])
    .nice(4)
    .range(y.domain())
  const step = series.from != null ? (series.to - series.from) / Math.max(1, items.length - 1) || 1 : 1
  const padX = cmp || (items.length === 1 && series.from == null) ? step * 0.5 : 0
  const minX = (series.from ?? 0) - padX,
    maxX = (series.to ?? items.length - 1) + padX
  const px = d3.scaleLinear([minX, maxX], [left, width - right])
  const x = (d) => px(d.x)
  const withDates = series.short && !series.midnight && series.to - series.from > 86400
  const spacing = withDates ? 91 : 54
  const tickStep = Math.max(1, Math.ceil(items.length / Math.max(2, Math.floor(span / spacing))))
  let prevTick = -Infinity
  const ticks = series.midnight
    ? []
    : items.filter((d) => {
        if (d.i % tickStep || (series.short && !d.p.time) || x(d) - prevTick < spacing - 5) return false
        prevTick = x(d)
        return true
      })
  const labels = series.midnight
    ? timeTicks(series, span, spacing)
    : new Map(
        ticks.map(({ p, x }) => [
          x,
          cmp
            ? series.month
              ? p.index
              : p.label.slice(0, 3)
            : p.time
              ? !withDates
                ? p.time.slice(11, 16)
                : shortDate(p.time) + ' ' + p.time.slice(11, 16)
              : shortDate(p.key),
        ]),
      )
  const accent = 'var(--accent)',
    blue = 'var(--blue)',
    sea = 'var(--sea)'
  // Achsen, Kurven und Messzeiger teilen sich exakt dieselben Skalen.
  y.range([height - bottom, 14])
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const layer = d3
    .select(svg)
    .attr('viewBox', `0 0 ${width} ${height}`)
    .attr('fill', 'currentColor')
    .attr('text-anchor', 'middle')
  function rule(n, stroke, dash) {
    layer
      .append('line')
      .attr('x1', left)
      .attr('x2', width - right)
      .attr('y1', y(n))
      .attr('y2', y(n))
      .attr('stroke', stroke)
      .attr('stroke-dasharray', dash)
  }
  function label(x, y, text, anchor) {
    return layer
      .append('text')
      .attr('x', x)
      .attr('y', y)
      .attr('text-anchor', anchor)
      .attr('dy', anchor ? '0.32em' : '0.71em')
      .text(text)
  }
  for (const n of y.ticks(4)) {
    rule(n, 'var(--line)', '4 4')
    label(left - 8, y(n), axisNumber(n) + (field === 'outTemp' ? '°' : ''), 'end')
  }
  for (const [n, text] of labels) {
    if (!withDates || width - px(n) >= 38) label(px(n), height - 17, text)
  }
  function line(k, color, dash, values = items, thickness = dash ? 2.4 : 2.8) {
    const path = d3
      .line()
      .defined((d) => d[k] != null)
      .x(x)
      .y((d) => y(d[k]))
    if (rain && k === 'a') path.curve(d3.curveStepAfter)
    layer
      .append('path')
      .attr('d', path(values))
      .attr('fill', 'none')
      .attr('stroke', color)
      .attr('stroke-width', thickness)
      .attr('stroke-dasharray', dash)
      .attr('stroke-linecap', 'round')
      .attr('stroke-linejoin', 'round')
  }
  function area(k, base, color, opacity, values = items) {
    const path = d3
      .area()
      .defined((d) => d[k] != null && base(d) != null)
      .x(x)
      .y0((d) => y(base(d)))
      .y1((d) => y(d[k]))
    if (rain) path.curve(d3.curveStepAfter)
    layer.append('path').attr('d', path(values)).attr('fill', color).attr('fill-opacity', opacity)
  }
  function dot(d, k, r, color, stroke, weight = 1.5) {
    if (d[k] == null) return
    layer
      .append('circle')
      .attr('cx', x(d))
      .attr('cy', y(d[k]))
      .attr('r', r)
      .attr('fill', color)
      .attr('stroke', stroke)
      .attr('stroke-width', weight)
  }
  function bars(k, color, offset, size) {
    const w = (size * step * span) / (maxX - minX)
    for (const d of items) {
      if (d[k] == null) continue
      const cx = px(d.x + offset * step)
      layer
        .append('rect')
        .attr('x', cx - w / 2)
        .attr('y', Math.min(y(0), y(d[k])))
        .attr('width', w)
        .attr('height', Math.abs(y(d[k]) - y(0)))
        .attr('rx', 2)
        .attr('fill', color)
      if (k === 'b')
        layer
          .append('rect')
          .attr('x', cx - 2.25)
          .attr('y', y(d[k]) - 2.25)
          .attr('width', 4.5)
          .attr('height', 4.5)
          .attr('fill', color)
    }
  }
  if (cmp) {
    rule(0, 'var(--muted)')
    if (series.ref) {
      bars('a', accent, -0.19, 0.33)
      bars('b', blue, 0.19, 0.33)
    } else {
      const amber = 'var(--amber)',
        card = 'var(--card)'
      bars('a', accent, 0, 0.62)
      line('b', amber, '6 4')
      for (const d of items) {
        const partial = d.p.b.partial
        dot(d, 'b', 4, partial ? card : amber, partial ? amber : card, 1.8)
      }
    }
  } else if (rain) {
    const rates = items.map((d) => ({ ...d, b: d.b == null ? null : rate(d.b) }))
    const amounts =
      items[0].a != null && series.from < items[0].x ? [{ x: series.from, a: 0 }, ...items] : items
    area('a', () => 0, blue, 0.1, amounts)
    line('a', blue, null, amounts)
    dot(items.at(-1), 'a', 4, blue, 'var(--card)')
    line('b', sea, null, rates)
    if (span / items.length > 2) for (const d of rates) if (d.b > 0) dot(d, 'b', 3, sea, 'var(--card)')
    for (const n of rate.ticks(4))
      label(width - right + 7, y(rate(n)), axisNumber(n), 'start').attr('fill', sea)
  } else if (wind) {
    area('a', () => 0, accent, 0.12)
    area('b', (d) => d.a, blue, 0.14)
    line('b', blue, null, items, 1.4)
    line('a', accent)
    // Auch eine einzelne Messung zwischen zwei Ausfällen muss sichtbar sein.
    for (const [k, color] of [
      ['a', accent],
      ['b', blue],
    ]) {
      const isolated = items.filter(
        (d, i) => d[k] != null && items[i - 1]?.[k] == null && items[i + 1]?.[k] == null,
      )
      for (const d of isolated) dot(d, k, 3, color)
    }
  } else {
    const loBound = y.domain()[0]
    area('a', () => loBound, `url(#fill-${key})`)
    line('a', accent)
    dot(items.at(-1), 'a', 5, accent, 'var(--card)')
    if (b) line('b', blue, '7 5')
    if (items.length === 1 && b) dot(items[0], 'b', 4, blue)
  }
  el.replaceChildren(svg)
  const grad = layer
    .append('defs')
    .append('linearGradient')
    .attr('id', 'fill-' + key)
    .attr('x2', 0)
    .attr('y2', 1)
  for (const [offset, opacity] of [
    [0, 0.19],
    [1, 0.02],
  ])
    grad.append('stop').attr('offset', offset).attr('stop-color', accent).attr('stop-opacity', opacity)
  const arrowY = height - bottom + 20
  if (wind) {
    let prev = Infinity
    for (const d of [...items].reverse()) {
      if (prev - x(d) < 35 || d.p.v.windDir == null) continue
      arrow(layer, x(d), arrowY, d.p.v.windDir)
      if (width > 720)
        layer
          .append('text')
          .attr('x', x(d))
          .attr('y', arrowY + 21)
          .attr('text-anchor', 'middle')
          .attr('fill', 'currentColor')
          .text(compass(d.p.v.windDir))
      prev = x(d)
    }
  }
  cursor(
    el,
    series,
    items,
    x,
    ({ p, a: amount }) => {
      if (cmp) {
        const label = (title, s) =>
          `${title}: ${showValue(field, s.value)}${s.partial && s.value != null ? ' · ' + T.partial : ''}${s.stamp ? ' · ' + timeLabel(s.stamp) : ''}`
        return [
          p.label,
          label(series.year, p.a),
          label(series.ref || T.archive, p.b),
          ...(!series.ref ? [`${p.b.n} ${p.b.n === 1 ? T.oneYear : T.years}`] : []),
        ]
      }
      const result = [p.time ? timeLabel(p.time) : p.key ? dateLabel(p.key) : T.empty]
      if (p.gap && !p.stats) return [...result, T.empty]
      if (wind && p.firstRow && p.firstRow.t !== p.t)
        result[0] = `${dateLabel(p.firstRow.time)} · ${p.firstRow.time.slice(11, 16)}–${p.time.slice(11, 16)} ${p.time.slice(19)}`
      if (rain) result.push(`${T.accumulated}: ${unit('rain', amount)}`)
      for (const f of groups[key]) {
        const name =
          f === 'rain'
            ? series.short
              ? T.intervalRain
              : T.dayRain
            : f === 'rainRate' && !series.short
              ? T.maximumRate
              : station.names[f]
        const partial = p.stats && (p.gap || p.stats[f]?.n !== p.stop - p.start)
        const gustTime = f === 'windGust' && p.stats?.windGust?.high
        result.push(
          `${name}: ${showValue(f, p.v[f])}${gustTime ? ' · ' + gustTime.slice(11, 16) : ''}${partial && p.v[f] != null ? ' · ' + T.partial : ''}`,
        )
      }
      return result
    },
    (g, d) => {
      const dot = (v, color, dx) => {
        if (v == null) return
        g.append('circle')
          .attr('cx', px(d.x + dx))
          .attr('cy', y(v))
          .attr('r', 5)
          .attr('fill', color)
          .attr('stroke', 'var(--card)')
          .attr('stroke-width', 2)
      }
      const offset = cmp && series.ref ? 0.19 : 0
      dot(d.a, rain ? blue : accent, -offset)
      dot(
        rain && d.b != null ? rate(d.b) : d.b,
        rain ? sea : cmp && !series.ref ? 'var(--amber)' : blue,
        offset,
      )
      if (wind) arrow(g, x(d), arrowY, d.p.v.windDir, true)
    },
  )
}
