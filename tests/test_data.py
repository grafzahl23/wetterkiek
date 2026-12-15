import os
import sys
import time
from datetime import datetime
from pathlib import Path

import pytest
import weewx.defaults
from weeutil.config import deep_copy
from weewx.reportengine import merge_unit_system

sys.path.insert(0, str(Path('Wetterkiek/bin').resolve()))
from user.wetterkiek_data import Model, day, language, summarize, value_of

os.environ['TZ'] = 'Europe/Berlin'
time.tzset()


def model(system='metricwx', speed=None):
    skin = deep_copy(weewx.defaults.defaults)
    merge_unit_system(system, skin)
    if speed:
        skin['Units']['Groups']['group_speed'] = speed
    return Model(skin)


def record(t, minutes=5, system=weewx.METRICWX, **fields):
    return dict(dateTime=t, interval=minutes, usUnits=system, **fields)


def test_units():
    m = model(speed='km_per_hour')
    vals = m.normalize(record(600, outTemp=0, windSpeed=5, rain=0, UV=float('nan'),
                              radiation=None, outHumidity=101))['v']
    assert vals == dict(outTemp=0, windSpeed=18, rain=0)
    assert m.normalize(record(900, system=weewx.US, outTemp=32, rain=1))['v'] == pytest.approx(
        dict(outTemp=0, rain=25.4))
    for system, expected in [('us', 1), ('metric', 2.54), ('metricwx', 25.4)]:
        assert model(system).normalize(record(1, rainRate=25.4))['v']['rainRate'] == pytest.approx(expected)
    assert [language(x) for x in ('de', 'en_GB', 'en-US', 'es')] == ['de', 'en', 'en', 'de']


def test_dew():
    m = model()
    assert m.normalize(record(1, outTemp=21.4, outHumidity=68))['v']['dewpoint'] == pytest.approx(15.2, abs=.15)
    assert m.normalize(record(1, outTemp=20, outHumidity=50, dewpoint=8))['v']['dewpoint'] == 8
    assert m.normalize(record(1, rain=2, outTemp=21))['v'] == dict(rain=2, outTemp=21)


def test_stats():
    m = model()
    rows = [m.normalize(record(300, outTemp=10, windSpeed=2, windDir=359, rainRate=4, rain=0)),
            m.normalize(record(900, 10, outTemp=16, windSpeed=1, windDir=1, rainRate=4, rain=2))]
    result = summarize(rows)
    s = result['stats']
    assert value_of('outTemp', s['outTemp']) == 14
    assert s['rainRate']['high'] == rows[0]['time']
    assert value_of('rain', s['rain']) == 2 and result['gap']
    assert round(value_of('windDir', s['windDir'])) % 360 == 0
    assert 'windDir' not in m.normalize(record(1, windSpeed=0, windDir=30))['v']


@pytest.mark.parametrize('date,hours', [('2024-03-31', 23), ('2024-10-27', 25), ('2024-12-31', 24)])
def test_boundaries(date, hours):
    start = int(datetime.fromisoformat(date).timestamp())
    m = model()
    rows = [m.normalize(record(start + 3600*i, 60)) for i in range(1, hours+1)]
    s = summarize(rows)
    assert not s['gap'] and s['stop'] - s['start'] == hours * 3600
    assert day(s['stop']) == date and day(s['stop']+1) != date
    if hours == 25:
        assert rows[1]['time'][11:16] == rows[2]['time'][11:16]
        assert rows[1]['time'] != rows[2]['time']
