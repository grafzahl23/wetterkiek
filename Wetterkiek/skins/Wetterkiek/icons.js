const paths = {
  moon: 'M20.5 14.5A9 9 0 0 1 9.5 3.5a9 9 0 1 0 11 11Z',
  info: 'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20M12 11v6M12 7v.5',
  warning: 'M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3Z M12 9v5M12 17v.5',
  thermometer: 'M9 13V5a3 3 0 0 1 6 0v8a5 5 0 1 1-6 0M12 9v9m-1 0h2',
  compass: 'M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20M17 7l-3 7-7 3 3-7Z',
  Übersicht: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  Verlauf: 'M3 3v18h18M6 15l4-5 4 3 7-8',
  Vergleich: 'M4 20v-7h4v7zm6 0V4h4v16zm6 0V9h4v11z',
  table: 'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3M2 10h20M2 15h20M9 10v10',
  expand: 'M9 5l7 7-7 7',
  Kalender:
    'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M7 14h1m4 0h1m4 0h1M7 17h1m4 0h1',
  Klimaberichte: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6M8 13h8m-8 4h6',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  up: 'M12 20V4m-6 6 6-6 6 6',
  down: 'M12 4v16m-6-6 6 6 6-6',
  wind: 'M3 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h9a3 3 0 1 1-3 3',
  drop: 'M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0C19 10 14 6 12 2ZM8 14q0 3 3 3',
  pressure: 'M4 19a10 10 0 1 1 16 0H4ZM12 14l4-6M6 11l1 1m5-6v1m6 5-1 1M13 15a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  rain: 'M6 15a5 5 0 0 1 0-10 7 7 0 0 1 13 3 4 4 0 0 1 0 8M9 14l-2 6m6-4-2 6m6-8-2 6',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M19 5l-1 1M6 18l-1 1',
  right: 'M4 12h16m-6-6 6 6-6 6',
  save: 'M12 2v13m-5-5 5 5 5-5M4 16v4h16v-4',
}
const icon = (name) =>
  `<svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="${paths[name]}"/></svg>`
