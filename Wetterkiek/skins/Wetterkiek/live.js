'use strict'

// Erst wenn alle sichtbaren Stundenabschnitte zum HTML passen, wechseln wir
// den Stand. Bei einer laufenden Übertragung bleibt die bisherige Ansicht da.
let updating
async function refreshWeather() {
  const id = sequence
  if (updating === id || document.hidden) return
  updating = id
  let restoreScroll
  try {
    const response = await fetch(location.pathname + location.search, {
      cache: 'no-cache',
      signal: AbortSignal.timeout(20000),
    })
    if (!response.ok || id !== sequence) return
    const html = await response.text()
    // Nur den JSON-Block lesen, keine fremden HTML-Elemente oder Skripte übernehmen.
    const payload = html.match(/id="weather-data">([^<]+)<\/script>/)
    if (!payload) return
    const next = JSON.parse(payload[1])
    const latest = next.rows.at(-1)
    if (!latest || latest.t !== next.today.last || latest.t <= last?.t) return
    if (
      next.lang !== station.lang ||
      next.fields.join() !== station.fields.join() ||
      next.fields.some(
        (key) => next.units[key] !== station.units[key] || next.digits[key] !== station.digits[key],
      )
    )
      return

    const h = historyState
    const newDay = next.end !== station.end
    const reset = newDay && h.period === TODAY && !h.fixed
    const panel = $('.diagnosis')
    const open = !!panel?.open
    const live = view <= 1 && !h.fixed && (!h.zoom || reset) && (h.period !== 4 || h.end === next.end)
    if (live && last && !d3) await loadGraphics()
    let series, readings, comparison
    // Vergleich und Tabelle wechseln zusammen. Historische und geteilte
    // Stichtage bleiben fest; für den offenen Tag reicht der Stand aus dem HTML.
    const chart = $('[data-chart=comparison]')
    if (chart && !compareState.cutoff) {
      const { year, ref, month } = compareState
      const current = next.end.slice(0, 4)
      if (newDay || ((year === current || ref === current) && (!month || month === +next.end.slice(5, 7)))) {
        const index = await load(next.index)
        const years = Object.keys(index.years).sort().reverse()
        comparison = await comparisonSeries(index, years, next)
      }
    }
    if (view === 0 || (live && h.period === TODAY)) {
      next.rows = await loadDay(next.today)
      if (next.rows.at(-1)?.t !== latest.t) return
    }
    if (live) series = await historyData(h.period, h.start, h.end, null, null, next)
    if (open && next.diagnostics.length) readings = await diagnosticData(next)
    if (
      id !== sequence ||
      document.hidden ||
      open !== !!$('.diagnosis')?.open ||
      main.querySelector('.graph:active, .graph[data-selecting]')
    )
      return

    // Erst nach allen Abrufen messen: Während des Ladens darf man weiterscrollen.
    if (scrollY > 0) restoreScroll = holdScroll()
    const initial = !last
    for (const key of [
      'start',
      'end',
      'today',
      'rows',
      'weather',
      'astro',
      'feelsLike',
      'index',
      'parts',
      'diagnostics',
      'zone',
      'stale',
      'cutoff',
    ])
      station[key] = next[key]
    if (next.recentFirst) station.recentFirst = next.recentFirst
    last = latest
    if (reset) h.zoom = null
    if (newDay && h.period !== 4) h.start = h.end = station.end
    if (diagnosticZoom?.from < last.t - 86400) diagnosticZoom = null
    $('#zone').textContent = station.zone
    updateStamp()
    if (initial) {
      $('#share').hidden = false
      return openView()
    }
    if (!view) {
      updateDashboard()
      setupDiagnostics()
      if (!open && panel) panel.querySelector('.diagnostic-body').replaceChildren()
    }
    if (series) replaceCharts($('#result'), () => displayHistory(series))
    if (comparison) replaceCharts($('#result'), () => displayComparison(comparison))
    if (readings) {
      const body = panel.querySelector('.diagnostic-body')
      replaceCharts(body, () => displayDiagnostics(body, readings))
    }
    main.querySelectorAll('.range input').forEach((input) => (input.max = station.end))
  } catch {
    // Bei Netzausfall weiter den letzten gültigen Stand samt Alterswarnung zeigen.
    updateStamp()
  } finally {
    if (updating === id) updating = undefined
    restoreScroll?.()
  }
}

function holdScroll() {
  // WebKit begrenzt die Scrollposition schon beim ersten Messen der noch leeren
  // Diagramme. Auch den Platz für offene Messwerte und Detailzeilen reservieren.
  const top = scrollY
  main.style.minHeight = `${main.offsetHeight}px`
  return () => {
    main.style.removeProperty('min-height')
    if (Math.abs(scrollY - top) >= 1) window.scrollTo({ top, behavior: 'instant' })
  }
}

function replaceCharts(root, display) {
  const focused = document.activeElement.closest('.graph')
  const pins = currentPins(root)
  for (const [key, pin] of pins) linkedPins.set(key, pin)
  root.querySelectorAll('.graph').forEach((el) => observer.unobserve(el))
  display()
  // Vor dem nächsten Bild zeichnen, damit sich die Scrollposition nicht verschiebt.
  root.querySelectorAll('.graph').forEach((el) => {
    drawSized(el)
    if (el.dataset.chart === focused?.dataset.chart) el.focus({ preventScroll: true })
  })
  for (const key of pins.keys()) linkedPins.delete(key)
}

function startLiveUpdates() {
  if (!['http:', 'https:'].includes(location.protocol)) return
  const homeAfter = station.appHomeMinutes * 60000
  let timer, background
  function schedule() {
    clearInterval(timer)
    if (!document.hidden) timer = setInterval(refreshWeather, 60000)
  }
  document.addEventListener('visibilitychange', async () => {
    schedule()
    if (document.hidden) {
      // Im Hintergrund pausieren mobile Betriebssysteme den JavaScript-Timer.
      if (homeAfter > 0 && (navigator.standalone || matchMedia('(display-mode: standalone)').matches))
        background = { since: Date.now(), url: location.href }
      return
    }
    updateStamp()
    const previous = background
    background = null
    // Ein neu geöffneter Direktlink oder Schnellzugriff hat Vorrang.
    if (previous?.url === location.href && Date.now() - previous.since >= homeAfter) {
      if (location.hash) history.replaceState(history.state, '', location.pathname + location.search)
      main.replaceChildren()
      window.scrollTo({ top: 0, behavior: 'instant' })
      await openView()
    }
    refreshWeather()
  })
  window.addEventListener('online', refreshWeather)
  schedule()
}
