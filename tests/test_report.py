import io
import json
import sys
import time
from pathlib import Path
from types import SimpleNamespace

import pytest
import weewx.defaults

sys.path.insert(0, str(Path('Wetterkiek/bin').resolve()))
from user.wetterkiek import Publication, app_names, diagnostic, encode, rain_coverage
from user.wetterkiek_data import Model
from user import wetterkiek_weather as weather
from station import START, records


class Archive:
    def __init__(self):
        self.data = []
        self.starts = []

    def genBatchRecords(self, start, stop):
        self.starts.append(start)
        return (r for r in self.data if start < r['dateTime'] <= stop)


def build(path, db, signature='a'):
    first = db.data[0]['dateTime'] if db.data else None
    last = db.data[-1]['dateTime'] if db.data else None
    out = Publication(path/'site', path/'private', signature, first, last)
    out.archive(db, Model(weewx.defaults.defaults))
    return out


def commit(out, html=b'OK'):
    url = out.store('index.json', json.dumps(out.index).encode())
    out.publish(html, url, [])


def test_publish(tmp_path):
    db = Archive()
    empty = build(tmp_path, db)
    assert empty.index['years'] == {}
    commit(empty)
    db.data = list(records(START, START + 2*86400))
    one = build(tmp_path, db)
    commit(one)
    db.data.extend(records(START + 2*86400, START + 7*86400))
    two = build(tmp_path, db)
    assert db.starts[-1] == START + 86400
    full = build(tmp_path, db, 'other')
    assert full.index == two.index and db.starts[-1] == START
    with pytest.raises(RuntimeError, match='2024'):
        two.reports(lambda directory: None)
    assert (two.root/'index.html').read_bytes() == b'OK'
    assert one.read(one.index['years']['2024']['url'])['2024-01-01']['last'] == START + 86400
    commit(two)
    db.data[0]['outTemp'] = 35
    assert build(tmp_path, db).index == two.index
    two.state.unlink()
    rebuilt = build(tmp_path, db)
    assert rebuilt.index != two.index
    rebuilt.collect(set(), time.time())
    assert (two.root/two.index['years']['2024']['url']).exists()
    rebuilt.collect(set(), time.time()+8*86400)
    assert not (two.root/two.index['years']['2024']['url']).exists()


def test_app_names():
    assert app_names('Wetterstation Seefeld', 'Seefeld, Deutschland', '') == (
        'Wetterstation Seefeld', 'WS Seefeld')
    assert app_names('Weather station', 'London, UK', '') == ('Weather station London', 'WS London')
    assert app_names('WS Bremen', '', '') == ('WS Bremen', 'WS Bremen')
    assert app_names('Gartenstation', '', '') == ('Gartenstation', 'WS Gartenstation')
    assert app_names('Wetterstation', '', '') == ('Wetterstation', 'Wetterstation')
    assert app_names('Wetterstation Süd', '', ' Mein Garten ') == ('Wetterstation Süd', 'Mein Garten')


def test_apparent_temperature():
    model = Model(weewx.defaults.defaults)  # Ausgabe in °F
    sample = dict(usUnits=weewx.METRICWX, outTemp=10, outHumidity=80, windSpeed=3)
    expected = pytest.approx(44.84584, abs=0.0001)
    assert model.apparent_temperature(sample) == expected
    assert model.apparent_temperature(dict(sample, usUnits=weewx.METRIC, windSpeed=10.8)) == expected
    assert model.apparent_temperature(dict(sample, usUnits=weewx.US, outTemp=50,
                                           windSpeed=3/0.44704)) == expected
    assert model.apparent_temperature(dict(sample, windSpeed=0)) is not None
    for key, value in [('outHumidity', 101), ('outTemp', None), ('windSpeed', -1)]:
        assert model.apparent_temperature(dict(sample, **{key: value})) is None


def test_rain_coverage():
    rows = [dict(t=START+i*60, seconds=60, v={'rain': 0}) for i in range(1, 1001)]
    assert rain_coverage(rows, START) is None
    rows[40]['v'] = {}  # Ein archiviertes Intervall ohne Regenwert.
    assert rain_coverage(rows[:100], START) == dict(percent=99, seconds=60, missing=1, warning=False)
    assert rain_coverage(rows[:99], START)['warning']
    del rows[50:53]  # Außerdem drei fehlende Archivzeilen.
    assert rain_coverage(rows, START) == dict(percent=99.6, seconds=240, missing=4, warning=False)
    # Bei einem Taktwechsel über einer Lücke ist die Anzahl nicht rekonstruierbar.
    rows[50].update(seconds=120)
    assert rain_coverage(rows[:51], START)['missing'] is None


def test_minute(tmp_path):
    db = Archive()
    model = Model(weewx.defaults.defaults)
    db.data = [dict(dateTime=START+60*i, interval=1, usUnits=weewx.METRICWX,
                    outTemp=10, rxCheckPercent=0, txBatteryStatus=1) for i in range(1, 1452)]

    def run():
        out = Publication(tmp_path/'site', tmp_path/'work', 'a'*20, START+60, db.data[-1]['dateTime'])
        today = out.archive(db, model)
        _, parts, extra, rows = out.recent(db, model, today, True)
        if not out.previous:
            out.index['reports'] = {'2024': {'url': 'placeholder'}}
            url = out.store('index.json', encode(out.index))
        else:
            url = out.update_reports(lambda _: pytest.fail('NOAA zu früh'))
        out.publish(encode(dict(today=today, rows=rows, parts=parts, extra=extra)),url,[])
        return {p:p.stat().st_mtime_ns for p in out.root.rglob('*') if p.is_file()}

    before = run()
    assert before == run()
    db.data.append(dict(db.data[-1], dateTime=START+1452*60))
    after = run()
    assert before.keys()==after.keys()
    hour = str((START+86400)//3600)
    assert {p.name for p in after if after[p]!=before[p]}=={'index.html', hour+'.json', hour+'-diag.json'}
    assert diagnostic(db.data[-1])[1:]==[0,1,None,None]
    assert diagnostic(dict(dateTime=1, rxCheckPercent=101, txBatteryStatus=2,
                           supplyVoltage=float('nan'), referenceVoltage=0))==[1,None,None,None,0]


def test_regional(tmp_path, monkeypatch):
    now = [1800000000]
    monkeypatch.setattr(weather.time, 'time', lambda: now[0])
    calls = []

    def request(url, timeout):
        calls.append(url)
        if len(calls) == 2:
            raise TimeoutError
        code = 95 if len(calls) == 1 else 999
        return io.BytesIO(json.dumps(dict(current=dict(time=1800000000, weather_code=code))).encode())

    monkeypatch.setattr(weather, 'urlopen', request)
    cache = tmp_path / 'conditions.json'
    opts = {'conditions_provider': 'open-meteo'}
    assert weather.regional({}, [1,2], cache) is None
    assert weather.regional(opts, None, cache) is None and not calls
    assert weather.regional(opts, [1,2], cache)['kind'] == 'thunder'
    assert 'current=weather_code' in calls[0]
    assert weather.regional(opts, [1,2], cache) and len(calls) == 1
    now[0] += 910
    assert weather.regional(opts, [1,2], cache) and len(calls) == 2
    assert not weather.regional({}, [1,2], cache)
    now[0] += 901
    assert not weather.regional(opts, [1,2], cache)
    assert not weather.regional(opts, [3,4], cache) and len(calls) == 4


def test_motifs():
    astro = dict(rise=3000, sunset=30000)
    data = [dict(usUnits=weewx.METRICWX, dateTime=t, radiation=400, maxSolarRad=500)
            for t in (9000, 9600, 10200)]
    assert weather.local([], astro, 0)['kind'] == 'night'
    assert weather.local([], astro, 29000)['kind'] == 'dusk'
    assert weather.local([], astro, 10200)['kind'] == 'neutral'
    assert weather.local(data, astro, 10200)['kind'] == 'sun'
    for r in data:
        r['radiation'] = 50
    assert weather.local(data, astro, 10200)['kind'] == 'cloud'
    for field, value, kind in [('outTemp', -1, 'frost'), ('windSpeed', 12, 'wind'),
                               ('rainRate', 2, 'rain'), ('rainRate', 12, 'downpour')]:
        data[-1][field] = value
        assert weather.local(data, astro, 10200)['kind'] == kind


def test_almanac():
    station = SimpleNamespace(latitude_f=53.28, longitude_f=9.16,
                              altitude_vt=(20, 'meter', 'group_altitude'))
    phases = [weather.almanac(station,1781880000+i*86400) for i in (0,10,20,25)]
    assert phases[0]['rise'] < 1781880000 < phases[0]['sunset']
    assert phases[0]['phase'] < 4 < phases[2]['phase']
    assert phases[1]['light'] >= 95 and phases[3]['light'] < 5
    station.latitude_f = None
    assert weather.almanac(station,1781880000)['sunset'] is None


def test_sky_details():
    pytest.importorskip('ephem')
    station = SimpleNamespace(latitude_f=53.28, longitude_f=9.16,
                              altitude_vt=(20, 'meter', 'group_altitude'))
    summer = weather.almanac(station, 1781880000)['details']
    assert summer['twilight'][0] == ['04:02', '22:46']
    assert summer['twilight'][1][1].endswith('(+1)')
    assert summer['twilight'][2] == [None, None]
    assert summer['moonSet'] < summer['moonRise'] < summer['moonTransit']
    assert 4 < summer['age'] < 5
    assert [p for p, _ in summer['phases']] == [2, 4, 6, 0]
    assert summer['phases'][1][1].startswith('2026-06-30T01:56')
    winter = weather.almanac(station, 1797422400)['details']
    assert winter['moonSet'] is None
    assert winter['twilight'][2][0] < winter['twilight'][1][0] < winter['twilight'][0][0]
    station.latitude_f = 80
    assert weather.almanac(station, 1781880000)['details']['twilight'] == [[None, None]] * 3
