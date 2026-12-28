"""Statischer WeeWX-Bericht: Stundenabschnitte, Archiv und zuletzt HTML."""
import hashlib
import json
import logging
import math
import os
import re
import shutil
import time
from html import escape
from itertools import groupby
from pathlib import Path
from string import Template
from tempfile import NamedTemporaryFile, TemporaryDirectory

from configobj import ConfigObj
from weeutil.weeutil import archiveDaySpan
from weewx.cheetahgenerator import CheetahGenerator

from .wetterkiek_data import Model, FIELDS, day, iso, language, summarize, value_of
from .wetterkiek_weather import almanac, coordinates, local, regional

log = logging.getLogger(__name__)


def encode(obj):
    return json.dumps(obj, separators=(',', ':'), ensure_ascii=False,
                      allow_nan=False, sort_keys=True).encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()[:20]


def app_names(name, place, short_name):
    """Bei einem allgemeinen Stationstitel den ersten Ortsteil zur Unterscheidung nutzen."""
    label = re.sub(r'^(?:Wetterstation|Weather station|WS)(?:\s+|$)', '', name, flags=re.I)
    if not label:
        label = place.split(',')[0].strip()
        if label:
            name = f'{name} {label}'
    return name, short_name.strip() or (f'WS {label}' if label else name)


def publish_app(publication, source, assets, data, short_name):
    """Die App ist relativ zum Berichtsverzeichnis, unabhängig vom lokalen HTML_ROOT."""
    name, short = app_names(data['name'], data['location'], short_name)
    icons = source / 'icons'
    for filename in ('favicon.ico', 'favicon.svg', 'apple-touch-icon.png'):
        write(publication.root / filename, (icons / filename).read_bytes())
    images = []
    for filename, size, purpose in (('icon-192.png', 192, 'any'), ('icon-512.png', 512, 'any'),
                                    ('maskable-512.png', 512, 'maskable')):
        url = publication.store(filename, (icons / filename).read_bytes())
        assets[filename] = url
        images.append(dict(src=url, sizes=f'{size}x{size}', type='image/png', purpose=purpose))
    # Ohne explizite id ist die aufgelöste Start-URL die stabile, pfadspezifische App-ID.
    # Ein explizites id="./" würde dagegen für alle Unterpfade zur Domainwurzel auflösen.
    manifest = dict(name=name, short_name=short, lang=data['lang'], categories=['weather'],
                    description=data['text']['appDescription'].format(name=name),
                    start_url='./', scope='./', display='standalone',
                    background_color='#ffffff', theme_color='#ffffff', icons=images,
                    shortcuts=[dict(name=label, url=f'./#v={i}')
                               for i, label in enumerate(data['text']['views'][:4])])
    write(publication.root / 'manifest.webmanifest', encode(manifest))
    return short


def rain_coverage(rows, start):
    """Nur die verstrichene Zeit des Archivtages zählt, einschließlich echter Nullwerte."""
    cursor = start
    missing = uncovered = 0
    previous = None
    countable = True
    for row in rows:
        end, step = row['t'], row['seconds']
        begin = max(start, end - step)
        if begin > cursor:
            gap = begin - cursor
            uncovered += gap
            if step > 0 and gap % step == 0 and previous in (None, step):
                missing += gap // step
            else:
                # Bei wechselndem Takt ist nur die Dauer der Lücke sicher.
                countable = False
        if row['v'].get('rain') is None:
            uncovered += end - max(begin, cursor)
            missing += 1
        cursor, previous = end, step
    if not uncovered:
        return None
    elapsed = cursor - start
    return dict(warning=uncovered * 100 > elapsed, seconds=uncovered,
                missing=missing if countable else None,
                percent=(elapsed - uncovered) * 10000 // elapsed / 100)


def write(path, data):
    if path.is_file() and path.read_bytes() == data:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        try:
            tmp.write(data)
            tmp.flush()
            os.chmod(tmp.name, 0o644)
            os.replace(tmp.name, path)
        finally:
            if os.path.exists(tmp.name):
                os.unlink(tmp.name)


class Publication:
    def __init__(self, output, work, signature, first, last):
        self.root, self.work, self.signature = output, work, signature
        work.mkdir(parents=True, exist_ok=True)
        self.state = work / 'state.json'
        self.index = dict(years={}, reports={})
        self.previous = None
        self.previous_url = None
        self.archive_changed = False
        self.cleanup = 0
        try:
            state = json.loads(self.state.read_bytes())
            if (state['signature'] == signature and first == state['first']
                    and last and state['last'] and last >= state['last']):
                self.index = self.read(state['index'])
                self.previous = state['last']
                self.previous_url = state['index']
                self.cleanup = state['cleanup']
        except (OSError, KeyError, ValueError):
            pass
        self.index.update(first=first, last=last)

    def read(self, url):
        return json.loads((self.root / url).read_bytes())

    def store(self, name, data):
        url = f'data/{digest(data)}/{name}'
        path = self.root / url
        if not path.exists():
            write(path, data)
        return url

    def archive(self, db, model):
        """Nur das geänderte Jahr und jeweils einen Tag im Speicher halten."""
        first, last = self.index['first'], self.index['last']
        if not first:
            return {}
        start = archiveDaySpan(self.previous or first).start
        rows = db.genBatchRecords(start, last)
        years = self.index['years']
        today = {}
        for year, year_rows in groupby(rows, lambda r: day(r['dateTime'])[:4]):
            days = self.read(years[year]['url']) if year in years else {}
            for key, batch in groupby(year_rows, lambda r: day(r['dateTime'])):
                details = [model.normalize(row) for row in batch]
                today = summarize(details)
                today['last'] = details[-1]['t']
                if key == day(last) and today['last'] < today['stop']:
                    # Der offene Tag steht im HTML, nie im unveränderlichen Jahresarchiv.
                    days.pop(key, None)
                else:
                    today['url'] = self.store(key + '.json', encode(details))
                    days[key] = today
            months = {}
            fields = set()
            for key, item in days.items():
                months[key[:7]] = max(months.get(key[:7], 0), item['last'])
                fields.update(item['stats'])
            if year == day(last)[:4]:
                months[day(last)[:7]] = last
                fields.update(today['stats'])
            url = self.store(year + '.json', encode(days))
            self.archive_changed |= url != years.get(year, {}).get('url')
            years[year] = dict(url=url, months=months, fields=sorted(fields))
        # Nur im HTML ergänzen, nicht in den unveränderlichen Jahresdateien.
        return dict(today, midnight=iso(today['start']), rainCoverage=rain_coverage(details, today['start']))

    def recent(self, db, model, today, diagnostics):
        """Stabile Stundenpfade, geteilte Zeitachse, Diagnose getrennt laden."""
        last = self.index['last']
        if not last:
            return [], [], [], []
        start = min(today['start'], ((last - 86400) // 3600) * 3600)
        raw = list(db.genBatchRecords(start, last))
        parts, extra, active = [], [], []
        for hour, group in groupby(raw, lambda r: (r['dateTime'] - 1) // 3600):
            batch = list(group)
            rows = [model.normalize(r) for r in batch]
            prefix = f'live/{self.signature}/{hour}'
            # Der letzte Zeitstempel erkennt eine noch ausstehende Übertragung.
            stamp = rows[-1]['t']
            path = prefix + '.json'
            write(self.root / path, encode(rows))
            url = f'{path}?t={stamp}'
            if stamp > today['start']:
                active.append(url)
            if stamp <= last - 86400:
                continue
            parts.append(url)
            if diagnostics:
                readings = [diagnostic(r) for r in batch]
                if any(any(v is not None for v in obs[1:]) for obs in readings):
                    path = prefix + '-diag.json'
                    write(self.root / path, encode(readings))
                    extra.append(f'{path}?t={stamp}')
        if 'url' not in today:
            today['parts'] = active
        return [r for r in raw if r['dateTime'] > last-86400], parts, extra, [model.normalize(raw[-1])]

    def update_reports(self, generate):
        last, prev = self.index['last'], self.previous
        if (prev and not self.archive_changed and last // 3600 == prev // 3600 and day(prev) == day(last)
                and day(prev+1) == day(last+1) and self.index['reports']):
            return self.previous_url
        self.reports(generate)
        return self.store('index.json', encode(self.index))

    def reports(self, generate):
        """Unveränderte Texte für den nativen Cheetah-Lauf wiederverwenden."""
        expected = {}
        for year, info in self.index['years'].items():
            expected.update(info['months'])
            expected[year] = max(info['months'].values())
        if not expected:
            return
        since = day(self.previous) if self.previous else ''
        with TemporaryDirectory(dir=self.work) as tmp:
            directory = Path(tmp) / 'NOAA'
            directory.mkdir()
            for period, info in self.index['reports'].items():
                if period < since[:len(period)]:
                    old = self.root / info['url']
                    if old.is_file():
                        shutil.copyfile(old, directory / old.name)
            generate(tmp)
            reports = {}
            for period, stamp in expected.items():
                name = 'NOAA-' + period + '.txt'
                path = directory / name
                if not path.is_file() or not path.stat().st_size:
                    raise RuntimeError(f'NOAA-Bericht fehlt: {period}')
                data = path.read_bytes()
                if re.search(rb'\$(?:day|month|year|station|gettext)\b', data):
                    raise RuntimeError(f'Ungültiger NOAA-Bericht: {period}')
                reports[period] = dict(url=self.store(name, data), time=iso(stamp),
                                       ongoing=day(self.index['last']+1).startswith(period))
            self.index['reports'] = reports

    def publish(self, page, index_url, assets):
        write(self.root / 'index.html', page)
        now = time.time()
        if now - self.cleanup > 86400:
            self.collect(set(assets) | {index_url}, now)
            self.cleanup = now
        write(self.state, encode(dict(signature=self.signature, index=index_url,
                                      first=self.index['first'], last=self.index['last'],
                                      cleanup=self.cleanup)))

    def collect(self, keep, now):
        # Erst die Ablösung einer Datei beginnt die Schonfrist, nicht ihr Erstelldatum.
        keep.update(info['url'] for info in self.index['reports'].values())
        for info in self.index['years'].values():
            keep.add(info['url'])
            keep.update(item['url'] for item in self.read(info['url']).values())
        path = self.work / 'obsolete.json'
        obsolete = json.loads(path.read_bytes()) if path.exists() else {}
        stale = {}
        for file in (self.root / 'data').glob('*/*'):
            if not re.fullmatch('[a-f0-9]{20}', file.parent.name) or not file.is_file():
                continue
            url = file.relative_to(self.root).as_posix()
            if url not in keep:
                retired = obsolete.get(url, now)
                if now - retired > 7 * 86400:
                    file.unlink()
                    if not any(file.parent.iterdir()):
                        file.parent.rmdir()
                else:
                    stale[url] = retired
        write(path, encode(stale))
        for file in (self.root / 'live').glob('*/*.json'):
            if (re.fullmatch('[a-f0-9]{20}', file.parent.name)
                    and re.fullmatch(r'\d+(-diag)?\.json', file.name)
                    and now - file.stat().st_mtime > 3 * 86400
                    and (file.parent.name != self.signature or
                         int(file.name.split('.')[0].split('-')[0]) * 3600 < (self.index['last'] or 0) - 48*3600)):
                file.unlink()


def diagnostic(record):
    values = [record['dateTime']]
    for name in ('rxCheckPercent', 'txBatteryStatus', 'supplyVoltage', 'referenceVoltage'):
        v = record.get(name)
        if (not isinstance(v, (float, int)) or not math.isfinite(v) or v < 0
                or (name == 'rxCheckPercent' and v > 100)
                or (name == 'txBatteryStatus' and v not in (0, 1))):
            v = None
        values.append(v)
    return values


class SummaryStart:
    """Die erste Archivgrenze ist exklusiv, auch bei einem Start um Mitternacht."""
    def __init__(self, manager):
        self.manager = manager

    def firstGoodStamp(self):
        stamp = self.manager.firstGoodStamp()
        return stamp - 1 if stamp is not None else None

    def __getattr__(self, key):
        return getattr(self.manager, key)


class SummaryBinder:
    def __init__(self, binder):
        self.binder = binder

    def get_manager(self, binding):
        return SummaryStart(self.binder.get_manager(binding))

    def __getattr__(self, key):
        return getattr(self.binder, key)


class WetterkiekGenerator(CheetahGenerator):
    def _getSearchList(self, encoding, timespan, default_binding, section_name, file_name):
        search = super()._getSearchList(encoding, timespan, default_binding, section_name, file_name)
        months = self.text['months']
        search[0].update(station_title=self.identity,
                         month_name=months[time.localtime(timespan.start).tm_mon-1],
                         month_short=lambda ts: months[time.localtime(ts).tm_mon-1][:3] if ts else 'N/A')
        return search

    def generate_reports(self, tmp):
        original = self.skin_dict['HTML_ROOT']
        binder = self.db_binder
        try:
            self.db_binder = SummaryBinder(binder)
            self.skin_dict['HTML_ROOT'] = tmp
            super().run()
        finally:
            self.db_binder = binder
            self.skin_dict['HTML_ROOT'] = original

    def run(self):
        skin = self.skin_dict
        root = Path(self.config_dict['WEEWX_ROOT'])
        output = root / skin['HTML_ROOT']
        source = root / skin['SKIN_ROOT'] / skin['skin']
        work = root / 'wetterkiek-work' / digest(encode([skin['REPORT_NAME'], str(output)]))
        if work.resolve() == output.resolve() or output.resolve() in work.resolve().parents:
            raise ValueError('HTML_ROOT muss außerhalb des Arbeitsverzeichnisses liegen')
        lang = language(skin.get('lang', 'de'))
        labels = ConfigObj(str(source / 'lang' / (lang + '.conf')), encoding='utf-8',
                           interpolation=False, file_error=True)
        self.text = labels['Wetterkiek'].dict()
        # Reine Bedienhinweise ändern weder Archivdateien noch NOAA-Texte.
        # Sie bleiben damit außerhalb der bisherigen Archivsignatur.
        self.text.update(labels.pop('Interaction', {}))
        skin['Texts'] = labels['Texts'].dict()
        opts = skin['Extras']
        name = opts.get('station_name', '').strip() or self.text['station']
        place = opts.get('station_location', '').strip() or (
            self.stn_info.location if self.config_dict['Station'].get('location') else '')
        self.identity = ' · '.join(filter(None, (name, place)))
        binding = skin['data_binding']
        db = self.db_binder.get_manager(binding)
        first, last = db.firstGoodStamp(), db.lastGoodStamp()
        if (last and self.gen_ts and self.gen_ts < last
                and binding == self.config_dict.get('StdArchive', {}).get('data_binding', 'wx_binding')):
            # Native Periodenstatistiken berücksichtigen sonst spätere Messungen.
            raise ValueError('WetterkiekReport benötigt den jüngsten Archivstand')
        self.gen_ts = last
        signature = digest(encode([1, binding, str(db.database_name), skin['Units'].dict(),
                                   lang, self.identity, coordinates(self.stn_info),
                                   list(self.stn_info.altitude_vt), time.tzname, os.getenv('TZ'),
                                   labels.dict(), [digest(p.read_bytes()) for p in
                                                   sorted((source / 'NOAA').glob('*.tmpl'))]]))
        publication = Publication(output, work, signature, first, last)
        model = Model(skin)
        today = publication.archive(db, model)
        index_url = publication.update_reports(self.generate_reports)
        assets = {}
        resources = ('style.css', 'manrope.woff2', 'OFL.txt', 'vendor/d3.min.js', 'vendor/D3-LICENSE.txt')
        for resource in resources:
            p = source / resource
            assets[p.name] = publication.store(p.name, p.read_bytes())
        # Eine gemeinsame Anfrage für die Anwendung; die Grafikbibliothek folgt separat.
        scripts = ('data.js', 'charts.js', 'links.js', 'live.js', 'icons.js', 'landscape.js', 'app.js')
        assets['app.js'] = publication.store(
            'app.js', b'\n;\n'.join((source / name).read_bytes() for name in scripts))
        driver = self.config_dict.get('Station', {}).get('station_type', '').lower()
        mode = opts.get('diagnostics', 'auto').lower()
        if mode == 'auto':
            mode = 'meteostick' if 'meteostick' in driver else 'generic'
        raw, parts, extra, rows = publication.recent(db, model, today, mode in ('generic','meteostick'))
        ts = last or int(time.time())
        astro = almanac(self.stn_info, ts)
        weather = local(raw, astro, ts)
        ext = regional(opts, coordinates(self.stn_info), work / 'conditions.json') if last else None
        if ext:
            weather.update(ext)
        available = set().union(*(set(y['fields']) for y in publication.index['years'].values()))
        fields = [k for k in FIELDS if k not in ('radiation', 'UV') or k in available]
        interval = int(opts['report_interval_minutes'])
        timing = re.fullmatch(r'\*/(\d+)\s+\*\s+\*\s+\*\s+\*', str(skin.get('report_timing', '')))
        if timing:
            interval = max(interval, int(timing[1]))
        cutoff = None
        if last:
            cutoff = day(last) if last == today['stop'] else day(today['start'])
        try:
            home_minutes = max(0, int(opts.get('app_home_minutes', 30)))
        except (ValueError, TypeError):
            home_minutes = 30
        data = dict(lang=lang, text=self.text, name=name, location=place, appHomeMinutes=home_minutes,
                    start=day(first) if first else None, end=day(last) if last else None,
                    fields=fields, names=dict(zip(FIELDS, self.text['names'])),
                    units=model.labels, digits=model.digits, index=index_url,
                    rows=rows, today=today, astro=astro, weather=weather, cutoff=cutoff,
                    feelsLike=model.apparent_temperature(raw[-1]) if raw else None,
                    parts=parts, diagnostics=extra, meteostick=mode == 'meteostick',
                    stale=max(15, int(opts['stale_minutes']), 3*interval,
                              3*int(raw[-1]['interval']) if raw else 0),
                    zone=time.strftime('%Z', time.localtime(ts)))
        for k in ('rise', 'sunset'):
            if astro[k]:
                astro[k+'Time'] = iso(astro[k])[11:16]
        short = publish_app(publication, source, assets, data, opts.get('app_short_name', ''))
        page = self.html(source, data, assets, short)
        publication.publish(page, index_url, assets.values())
        enabled = str(opts.get('ipad_enabled', 'false')).strip().lower()
        if enabled in ('true', 'yes', '1', 'on'):
            try:
                from .wetterkiek_ipad import publish
                publish(publication, source / 'ipad', data, opts, interval * 60, raw, model)
            except Exception:
                log.exception('Wetterkiek: iPad-Ausgabe fehlgeschlagen, Hauptbericht veröffentlicht')
        elif enabled not in ('false', 'no', '0', 'off'):
            log.warning('Wetterkiek: ungültiges ipad_enabled, iPad-Ausgabe deaktiviert')
        log.info('WetterkiekReport: %s bis %s', data['start'], data['end'])

    def html(self, source, data, assets, short):
        template = Template((source / 'index.html.tmpl').read_text(encoding='utf-8'))
        rows = data['rows']
        stamp = rows[-1]['time'] if rows else ''
        current = dict(rows[-1]['v']) if rows else {}
        rain = data['today'].get('stats', {}).get('rain')
        current['rain'] = value_of('rain', rain)
        fallback = []
        for field in data['fields'] if rows else []:
            v = current.get(field)
            value = f"{v:.{data['digits'][field]}f}" if v is not None else '–'
            if data['lang'] == 'de':
                value = value.replace('.', ',')
            label = data['names'][field]
            if field == 'rain':
                label += ' ' + self.text['today']
                coverage = data['today']['rainCoverage']
                if coverage and coverage['warning']:
                    percent = f"{coverage['percent']:g}"
                    if data['lang'] == 'de':
                        percent = percent.replace('.', ',')
                    label += f" · ⚠ {percent} % {self.text['coverage']}"
            fallback.append(f'<div class="card">{escape(label)}<strong class="unit">{value} '
                            f'<small>{escape(data["units"][field])}</small></strong></div>')
        return template.substitute(
            lang=data['lang'], title=escape(self.identity), name=escape(data['name']), short_name=escape(short),
            credit=escape(self.text['credit']), zone=escape(data['zone']),
            stamp=escape(self.text['stamp'] + ' ' + stamp[11:16]) if stamp else '–',
            time=escape(stamp.replace('T', ' ') or self.text['empty']),
            fallback=''.join(fallback), style=assets['style.css'], font=assets['manrope.woff2'],
            graphics=assets['d3.min.js'], app=assets['app.js'],
            data=encode(data).decode().replace('<', '\\u003c').replace('>', '\\u003e')
            .replace('&', '\\u0026')).encode()
