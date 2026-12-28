"""Optionale, statische iPad-Ausgabe aus dem bereits veröffentlichten Bericht."""
import json
import logging
import time
import uuid
from datetime import datetime, timedelta
from html import escape
from itertools import groupby
from string import Template

from .wetterkiek import app_names, digest, encode, write
from .wetterkiek_data import day, summarize_span, value_of

log = logging.getLogger(__name__)
# Stufe in Sekunden (0 = Originalintervall) -> Blockdauer in Sekunden.
BLOCKS = {0: 21600, 300: 86400, 600: 86400, 3600: 604800}
GROUPS = (('outTemp', 'dewpoint'), ('windSpeed', 'windGust', 'windDir'),
          ('rain', 'rainRate'), ('barometer',), ('outHumidity',), ('radiation',), ('UV',))


def groups(fields, step):
    return [g for g in GROUPS if g[0] in fields and (step != 600 or g[0] == 'windSpeed')]


def boundaries(last):
    """Lokale Mitternächte aufsteigend, auch für 23- und 25-Stunden-Tage."""
    midnight = datetime.fromtimestamp(last - 1).replace(hour=0, minute=0, second=0, microsecond=0)
    return [int((midnight - timedelta(days=i)).timestamp()) for i in range(29, -2, -1)]


def offsets(start, end):
    """UTC-Versätze ab der ersten Grenze; Übergänge sekundengenau eingrenzen."""
    def offset(ts):
        return int(datetime.fromtimestamp(ts).astimezone().utcoffset().total_seconds())

    changes = [[start, offset(start)]]
    while start < end:
        stop = min(start + 21600, end)
        if offset(stop) != changes[-1][1]:
            lo, hi = start, stop
            while hi - lo > 1:
                mid = (lo + hi) // 2
                if offset(mid) == changes[-1][1]:
                    lo = mid
                else:
                    hi = mid
            changes.append([hi, offset(hi)])
        start = stop
    return changes


class Output:
    """Nur eigene Pfade ersetzen. Besitzliste und Fortschritt bleiben privat."""
    def __init__(self, pub):
        self.root = pub.root / 'ipad'
        self.state = pub.work / 'ipad.json'
        self.pending = pub.work / 'ipad-pending.json'
        self.old = json.loads(self.state.read_bytes()) if self.state.exists() else {}
        self.files = self.old.get('files', {}).copy()
        self.now = int(time.time())
        self.interrupted = self.pending.exists()
        if self.interrupted:
            self.files.update(json.loads(self.pending.read_bytes()))
        if self.root.is_symlink() or self.root.exists() and not self.root.is_dir():
            raise ValueError('iPad-Ziel ist kein eigenes Verzeichnis')
        present = set()
        if self.root.exists():
            folders = set()
            for name in self.files:
                while '/' in name:
                    name = name.rsplit('/', 1)[0]
                    folders.add(name)
            for path in self.root.rglob('*'):
                key = path.relative_to(self.root).as_posix()
                if path.is_symlink() or (key not in folders if path.is_dir() else key not in self.files):
                    raise ValueError('Fremder Pfad im iPad-Ziel: ' + key)
                present.add(key)
        if any(not age and key not in present for key, age in self.files.items()):
            self.interrupted = True

    def reserve(self, paths):
        # Auch nach Prozessabbruch müssen bereits geschriebene Dateien zuordenbar sein.
        new = {key: self.now for key in paths if key not in self.files}
        if new or self.interrupted:
            if self.pending.exists():
                new.update(json.loads(self.pending.read_bytes()))
            write(self.pending, encode(new))
            self.files.update(new)

    def put(self, key, content):
        path = self.root / key
        if key not in self.files or path.is_symlink():
            raise ValueError('Fremde Datei: ' + key)
        self.files[key] = 0
        write(path, content)

    def finish(self, state, keep):
        # 48 h ab Ablösung, auch für gerade aus dem Zeitfenster gefallene Blöcke.
        for key, retired in list(self.files.items()):
            if keep(key):
                self.files[key] = 0
            elif not retired:
                self.files[key] = self.now
            elif self.now - retired >= 172800:
                path = self.root / key
                if self.root.resolve() not in path.resolve().parents:
                    raise ValueError('Ungültiger iPad-Pfad')
                if path.is_file():
                    path.unlink()
                del self.files[key]
                parent = path.parent
                while parent != self.root and parent.is_dir() and not any(parent.iterdir()):
                    parent.rmdir()
                    parent = parent.parent
        write(self.state, encode(dict(state, files=self.files)))
        if self.pending.exists():
            self.pending.unlink()


def source_rows(pub, today, start, stop):
    """Jeweils höchstens einen Archivtag aus dem vorhandenen Export lesen."""
    year, days = None, {}
    cursor = start
    while cursor < stop:
        key = day(cursor + 1)
        if key[:4] != year:
            year = key[:4]
            info = pub.index['years'].get(year)
            days = pub.read(info['url']) if info else {}
        if key in days:
            refs = [days[key]['url']]
        elif key == day(pub.index['last']):
            refs = [p.split('?')[0] for p in today.get('parts', [])]
        else:
            refs = []
        end = int((datetime.fromisoformat(key) + timedelta(days=1)).timestamp())
        for ref in refs:
            for row in pub.read(ref):
                if cursor < row['t'] <= min(end, stop):
                    yield row
        cursor = end


def compact(rows, fields, step, base):
    """Pro Diagramm eine Zeitachse. Fehlende Sensorwerte behalten ihren Platz."""
    charts = groups(fields, step)
    series = {g[0]: [] for g in charts}
    if not step:
        for row in rows:
            for chart in charts:
                series[chart[0]].append([row['t'] - base, row['seconds'],
                                         *(row['v'].get(f) for f in chart)])
        return series
    for k, batch in groupby(rows, lambda r: (r['t'] - 1) // step):
        chunk = list(batch)
        end = (k + 1) * step
        summary = summarize_span(chunk, end - step, end)
        times = {row['time']: row['t'] - base for row in chunk}
        def pack(field):
            stat = summary['stats'].get(field)
            if not stat:
                return None
            gap = int(summary['gap'] or stat['n'] != step)
            if field == 'windDir':
                return [stat['x'], stat['y'], stat['weight']]
            if field in ('windGust', 'rainRate'):
                return [stat['n'], gap, stat['max'], times[stat['high']]]
            if field == 'rain':
                return [stat['n'], gap, stat['total']]
            return [stat['n'], gap, stat['total'], stat['min'], times[stat['low']],
                    stat['max'], times[stat['high']]]

        for chart in charts:
            series[chart[0]].append([end - base, *(pack(f) for f in chart)])
    return series


def blocks(out, pub, data, generation, start, stop):
    """Einmal durch neue Stunden laufen; nur angebrochene Blöcke ergänzen."""
    fields = data['fields']
    raw = iter(groupby(source_rows(pub, data['today'], start, stop),
                       lambda r: (r['t'] - 1) // 3600 * 3600))
    hour, rows = next(raw, (None, ()))
    buffers = {}
    for at in range(start, stop, 3600):
        batch = []
        if hour == at:
            batch = list(rows)
            hour, rows = next(raw, (None, ()))
        for step, length in BLOCKS.items():
            base = at // length * length
            parts = compact(batch, fields, step, base)
            for field in parts:
                key = f'v1/{generation}/{field}/{step}/{base}.json'
                if key not in buffers:
                    previous = []
                    if at > base and (out.root / key).is_file():
                        block = json.loads((out.root / key).read_bytes())
                        if block['through'] != at:
                            raise ValueError('Abweichender iPad-Blockstand')
                        previous = block['rows']
                    buffers[key] = previous
                buffers[key].extend(parts[field])
                if at + 3600 == min(base + length, stop):
                    block = dict(v=1, gen=generation, field=field, step=step, base=base,
                                 through=at + 3600, rows=buffers.pop(key))
                    out.put(key, encode(block))


def overview(out, pub, today, generation, through, interval, same):
    """Die erste Stunde bleibt für den gleitenden linken Rand unverdichtet."""
    base = through - 86400
    reuse = same and through == out.old['through'] and 'overviewStep' in out.old
    if reuse:
        step = out.old['overviewStep']
    else:
        rows = list(source_rows(pub, today, base, through))
        step = 300 if interval < 300 or any(r['seconds'] < 300 for r in rows) else 0
    paths = set()
    for name, start, stop, level in [('edge', base, base+3600, 0),
                                     ('early', base+3600, base+43200, step),
                                     ('late', base+43200, through, step)]:
        key = f'v1/{generation}/{name}/{level}/{start}.json'
        paths.add(key)
        if reuse:
            continue
        batch = [r for r in rows if start < r['t'] <= stop]
        parts = compact(batch, ('outTemp', 'rain'), level, start)
        # compact erzeugt für beide Gruppen dieselben Intervalle, auch bei Sensorlücken.
        values = [temp + rain[1 if level else 2:]
                  for temp, rain in zip(parts['outTemp'], parts['rain'])]
        out.reserve([key])
        out.put(key, encode(dict(v=1, gen=generation, field='overview', step=level,
                                 base=start, through=stop, rows=values)))
    return step, paths


def pressure_change(row, raw, model):
    """Differenz in Berichtseinheiten, auch über Mitternacht und Zeitwechsel."""
    if not row or 'barometer' not in row['v']:
        return None
    target = row['t'] - 3 * 3600
    earlier = next((r for r in reversed(raw) if r['dateTime'] == target), None)
    if earlier is not None:
        previous = model.normalize(earlier)['v'].get('barometer')
        if previous is not None:
            return row['v']['barometer'] - previous
    return None


def publish(pub, source, data, opts, report, raw, model):
    out = Output(pub)
    last, first = pub.index['last'], pub.index['first']
    row = data['rows'][-1] if last else None
    interval = row['seconds'] if row else 0
    try:
        refresh = int(opts.get('ipad_refresh_seconds', 60))
        if not 1 <= refresh <= 86400:
            raise ValueError
    except (ValueError, TypeError):
        log.warning('Ungültiges ipad_refresh_seconds, verwende 60')
        refresh = 60
    days = boundaries(last or int(time.time()))
    begin = max(days[0], first - interval) if first else days[0]
    through = last // 3600 * 3600 if last else 0
    signature = digest(encode([2, pub.signature, first, data['fields']]))
    old = out.old
    same = (not out.interrupted and old.get('signature') == signature and
            old.get('last') == pub.previous and (pub.previous or last is None) and through >= old['through'])
    # Bei einer rückwirkenden Korrektur startet der Hauptbericht ohne previous.
    gen = old['gen'] if same else uuid.uuid4().hex[:20]
    start = max(begin // 3600 * 3600, old['through'] if same else 0)
    state = dict(gen=gen, signature=signature, last=last, through=through)
    assets = {}
    for name in ('style.css', 'land.svg', 'app.js'):
        content = (source / ('bundle.js' if name == 'app.js' else name)).read_bytes()
        assets[name] = ('assets/' + digest(content) + '/' + name, content)
    today = data['today']
    stats = today.get('stats', {})
    temp = stats.get('outTemp', {})
    astro = data.get('astro', {})
    status = {k: data[k] for k in ('lang', 'name', 'location', 'fields', 'names', 'units', 'digits', 'stale')}
    status.update(v=1, groups=groups(data['fields'], 0), gen=gen, row=row, first=first, begin=begin, days=days, through=through,
                  rise=astro.get('rise'), sunset=astro.get('sunset'),
                  offsets=offsets(days[0] - 86400, days[-1] + 86400),
                  interval=interval, report=report, refresh=max(refresh, interval, report),
                  live=('../' + data['parts'][-1]) if last and last > through else None,
                  rain=value_of('rain', stats.get('rain')), coverage=today.get('rainCoverage'),
                  pressureChange3h=pressure_change(row, raw, model),
                  low=temp.get('min'), high=temp.get('max'))
    page = Template((source / 'index.html.tmpl').read_text(encoding='utf-8')).substitute(
        short=escape(app_names(data['name'], data['location'], opts.get('app_short_name', ''))[1]),
        name=escape(data['name']), lang=data['lang'], style=assets['style.css'][0],
        script=assets['app.js'][0], land=assets['land.svg'][0]).encode()
    fixed = {path for path, _ in assets.values()} | {'index.html', 'v1/status.json'}
    if last:
        step, paths = overview(out, pub, today, gen, through, interval, same)
        status['overviewStep'] = state['overviewStep'] = step
        fixed.update(paths)

    def keep(key):
        if key in fixed:
            return True
        if not key.startswith('v1/' + gen + '/'):
            return False
        _, _, field, step, base = key.split('/')
        if field in ('edge', 'early', 'late'):
            return False
        return int(base[:-5]) + BLOCKS[int(step)] > begin

    expected = set(fixed)
    if start < through:
        for step, length in BLOCKS.items():
            expected.update(f'v1/{gen}/{g[0]}/{step}/{base}.json'
                            for base in range(start // length * length, through, length)
                            for g in groups(data['fields'], step))
    out.reserve(expected)
    if start < through:
        blocks(out, pub, data, gen, start, through)
    for path, content in assets.values():
        out.put(path, content)
    out.put('v1/status.json', encode(status))
    out.put('index.html', page)
    out.finish(state, keep)
