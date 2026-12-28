"""Statischer Legacy-Bericht: Zeitgrenzen, fachliche Werte und Fehlerisolation."""
import json
import sys
from datetime import datetime
from pathlib import Path

import pytest

sys.path.insert(0, str(Path('Wetterkiek/bin').resolve()))
from user import wetterkiek_ipad as ipad
from user.wetterkiek import Publication, encode
from user.wetterkiek_data import FIELDS, summarize, summarize_span, value_of
from station import START
from test_data import model, record
from test_report import Archive


SOURCE = Path('Wetterkiek/skins/Wetterkiek/ipad')


def report(tmp_path, db, opts=None, name='Test & </title>', lang='de', system='metricwx'):
    first = db.data[0]['dateTime'] if db.data else None
    last = db.data[-1]['dateTime'] if db.data else None
    pub = Publication(tmp_path/'web', tmp_path/'work', 'a'*20, first, last)
    m = model(system)
    today = pub.archive(db, m)
    raw, parts, _, rows = pub.recent(db, m, today, False)
    data = dict(name=name, lang=lang, location='Station', digits=m.digits, units=m.labels,
                fields=list(FIELDS), names=dict(zip(FIELDS, FIELDS)), stale=15, rows=rows,
                parts=parts, today=today)
    pub.publish(encode(data), pub.store('index.json', encode(pub.index)), [])
    ipad.publish(pub, SOURCE, data, opts or {}, 60, raw, m)
    return json.loads((pub.root/'ipad/v1/status.json').read_bytes())


def minutes(count):
    db = Archive()
    db.data = [record(START + i*60, 1, outTemp=i % 13, outHumidity=60, windSpeed=2,
                      windDir=1 if i % 2 else 359, rain=.2 if i % 5 == 0 else 0,
                      windGust=5 if i % 10 == 0 else 2) for i in range(1, count+1)]
    return db


def test_empty_and_first(tmp_path):
    db = Archive()
    s = report(tmp_path, db)
    assert not s['row'] and not s['live'] and not s['first']
    assert s['pressureChange3h'] is None
    assert report(tmp_path, db) == s
    assert b'Test &amp; &lt;/title&gt;' in (tmp_path/'web/ipad/index.html').read_bytes()
    db.data = [record(START+1200, 20, windSpeed=0, windDir=70, outTemp=10, outHumidity=80,
                      UV=0, radiation=None, rain=0)]
    s = report(tmp_path, db, {'ipad_refresh_seconds': 'ungültig'}, lang='en', system='us')
    assert s['refresh'] == 1200 and s['rain'] == 0
    assert s['row']['v']['outTemp'] == 50 and 'dewpoint' in s['row']['v']
    assert 'windDir' not in s['row']['v'] and 'rainRate' not in s['row']['v']
    assert s['row']['v']['UV'] == 0 and 'radiation' not in s['row']['v']
    assert s['units']['outTemp'] == '°F' and s['lang'] == 'en'


@pytest.mark.parametrize('system', ['metricwx', 'us'])
def test_pressure_change(tmp_path, system):
    db = Archive()
    last = START + 3600
    db.data = [record(last - 10800, barometer=1010), record(last - 10740, barometer=1000),
               record(last, barometer=1012.5)]
    s = report(tmp_path, db, system=system)
    m = model(system)
    expected = m.normalize(db.data[-1])['v']['barometer'] - m.normalize(db.data[0])['v']['barometer']
    assert s['pressureChange3h'] == pytest.approx(expected)
    assert ipad.pressure_change(s['row'], db.data[1:], m) is None
    db.data[0]['barometer'] = None
    assert ipad.pressure_change(s['row'], db.data, m) is None


@pytest.mark.parametrize('day, hours', [('2024-03-31', 23), ('2024-10-27', 25), ('2024-12-31', 24)])
def test_local_time(day, hours):
    t = int(datetime.fromisoformat(day + 'T12:00').timestamp())
    bounds = ipad.boundaries(t)
    assert len(bounds) == 31 and bounds[-1]-bounds[-2] == hours*3600
    assert ipad.boundaries(bounds[-1]) == bounds
    assert ipad.boundaries(bounds[-1]+1)[-2] == bounds[-1]
    changes = ipad.offsets(bounds[0], bounds[-1])
    assert len(changes) == (1 if hours == 24 else 2)
    if hours != 24:
        assert changes[1][1] - changes[0][1] == (24-hours)*3600


def test_compact():
    m = model()
    rows = [m.normalize(record(300, outTemp=10, windSpeed=2, windDir=359, rain=.4, windGust=7)),
            m.normalize(record(900, 10, outTemp=16, windSpeed=1, windDir=1, rain=.8, windGust=7))]
    results = ipad.compact(rows, FIELDS, 3600, 0)
    t, (n, gap, total, low, when, high, end), dew = results['outTemp'][0]
    assert (t, n, gap, total/n, low, when, high, end) == (3600, 900, 1, 14, 10, 300, 16, 900)
    assert results['windSpeed'][0][2][-1] == 300
    assert results['rain'][0][1][2] == pytest.approx(1.2) and results['rain'][0][2] is None
    x, y, weight = results['windSpeed'][0][3]
    assert round(value_of('windDir', dict(n=n, x=x, y=y, weight=weight))) % 360 == 0
    assert ipad.compact(rows, FIELDS, 0, 0)['rain'] == [[300,300,.4,None],[900,600,.8,None]]
    rows[0]['v'].update(windDir=90, rainRate=1.6)
    rows[1]['v'].update(windDir=270, rainRate=1.6)
    results = ipad.compact(rows, FIELDS, 3600, 0)
    x, y, weight = results['windSpeed'][0][3]
    assert value_of('windDir', dict(n=n, x=x, y=y, weight=weight)) is None
    assert results['rain'][0][2] == [900,1,1.6,300]
    day = summarize(rows)
    assert encode(day) == encode(summarize_span(rows, day['start'], day['stop']))


@pytest.mark.parametrize('interval', [1, 5, 20])
def test_overview(tmp_path, interval):
    db = Archive()
    db.data = [record(START + i*60, interval, outTemp=i % 13, dewpoint=-1,
                      rain=.2, rainRate=1.6) for i in range(interval, 1501, interval)]
    # Lücke eines Sensors in der Mitte; die gemeinsame Achse bleibt vollständig.
    db.data[720//interval-1]['rain'] = None
    s = report(tmp_path, db)
    root = tmp_path/'web/ipad/v1'/s['gen']
    step = s['overviewStep']
    assert step == (300 if interval == 1 else 0)
    start = s['through']-86400
    count, missing, total = 0, 0, 0
    for name, offset, level, end in [('edge',0,0,3600), ('early',3600,step,43200),
                                      ('late',43200,step,86400)]:
        path = root/name/str(level)/f'{start+offset}.json'
        block = json.loads(path.read_bytes())
        assert block['through'] == start+end and block['base'] == start+offset
        assert block['field'] == 'overview' and block['step'] == level
        assert path.stat().st_size <= 65536
        for r in block['rows']:
            temp, dew, rain, rate = r[-4:]
            assert temp is not None and dew is not None and rate is not None
            missing += int(rain is None or level and rain[1])
            total += (rain[2] if level else rain) if rain is not None else 0
            count += 1
    assert missing == 1
    assert count == 60//interval + 1380//max(5,interval)
    assert total == pytest.approx((1440//interval-1)*.2)
    assert s['rain'] == pytest.approx(60//interval*.2)


def test_incremental(tmp_path):
    db = minutes(121)
    s = report(tmp_path, db)
    folder = tmp_path/'web/ipad'
    assert s['refresh'] == 60 and s['through'] == START+7200
    assert s['row'] == json.loads((tmp_path/'web/index.html').read_bytes())['rows'][-1]
    assert s['live'].startswith('../live/') and s['high'] == 12 and s['low'] == 0
    assert (folder/'v1/status.json').stat().st_size <= 4096

    def files():
        return {p:p.stat().st_mtime_ns for p in folder.rglob('*') if p.is_file()}

    before = files()
    assert report(tmp_path, db) == s and files() == before
    db.data = minutes(122).data
    assert report(tmp_path, db)['gen'] == s['gen']
    assert [p.name for p, stamp in files().items() if before.get(p) != stamp] == ['status.json']
    db.data = minutes(180).data
    s2 = report(tmp_path, db)
    assert s2['gen'] == s['gen'] and not s2['live']
    root = folder/'v1'/s['gen']
    for name in ('edge', 'early', 'late'):
        assert len(list((root/name).glob('*/*.json'))) == 2  # vorherige Stunde bleibt abrufbar
    for level, count in [(0,180),(300,36),(3600,3)]:
        rows = [r for p in (root/'rain'/str(level)).glob('*.json')
                for r in json.loads(p.read_bytes())['rows']]
        assert len(rows) == count
        assert sum(r[1][2] if level else r[2] for r in rows) == pytest.approx(s2['rain'])
    assert [g[0] for g in s['groups']] == ['outTemp','windSpeed','rain','barometer','outHumidity','radiation','UV']
    assert not (root/'windDir').exists() and not (root/'rainRate').exists()
    assert sum(len(json.loads(p.read_bytes())['rows']) for p in (root/'windSpeed/600').glob('*.json')) == 18
    (tmp_path/'work/state.json').unlink()
    db.data[0]['outTemp'] = 35
    rebuilt = report(tmp_path, db)
    assert rebuilt['gen'] != s['gen'] and rebuilt['high'] == 35 and root.is_dir()


def test_window(tmp_path, monkeypatch):
    db = Archive()
    db.data = [record(START + delta, 1, outTemp=i) for i, delta in
               enumerate((-40*86400, -2*86400, -60, 0, 3600, 3660))]
    s = report(tmp_path, db)
    year = tmp_path/'web/ipad/v1'/s['gen']/'outTemp'/'0'
    assert sum(len(json.loads(p.read_bytes())['rows']) for p in year.glob('*.json')) == 4
    assert len(db.starts) == 2  # Hauptarchiv und bestehende aktuelle Stunden.
    assert len(list(year.glob('*.json'))) <= 121
    previous = tmp_path/'web/ipad/v1'/s['gen']
    (tmp_path/'work/state.json').unlink()
    newer = report(tmp_path, db)
    assert newer['gen'] != s['gen']
    now = ipad.time.time()
    monkeypatch.setattr(ipad.time, 'time', lambda: now+47*3600)
    report(tmp_path, db)
    assert previous.exists()
    monkeypatch.setattr(ipad.time, 'time', lambda: now+49*3600)
    report(tmp_path, db)
    assert not previous.exists()


def test_conflicts(tmp_path, monkeypatch):
    db = minutes(3)
    folder = tmp_path/'web/ipad'
    folder.mkdir(parents=True)
    foreign = folder/'index.html'
    foreign.write_text('fremd')
    with pytest.raises(ValueError):
        report(tmp_path, db)
    assert foreign.read_text() == 'fremd'
    foreign.rename(tmp_path/'outside')
    folder.rmdir()
    folder.symlink_to(tmp_path, target_is_directory=True)
    with pytest.raises(ValueError):
        report(tmp_path, db)
    folder.unlink()
    report(tmp_path, db)
    (folder/'link').symlink_to(tmp_path/'outside')
    with pytest.raises(ValueError):
        report(tmp_path, db)
    assert (tmp_path/'outside').read_text() == 'fremd'
    (folder/'link').unlink()
    before = (folder/'v1/status.json').read_bytes()
    original = ipad.write

    def deny(path, data):
        if path.name == 'status.json':
            raise PermissionError
        original(path, data)

    monkeypatch.setattr(ipad, 'write', deny)
    db.data = minutes(61).data
    with pytest.raises(PermissionError):
        report(tmp_path, db)
    assert (folder/'v1/status.json').read_bytes() == before
    assert json.loads((tmp_path/'web/index.html').read_bytes())['rows'][0]['t'] == START+3660
    monkeypatch.setattr(ipad, 'write', original)
    assert report(tmp_path, db)['row']['t'] == START+3660
