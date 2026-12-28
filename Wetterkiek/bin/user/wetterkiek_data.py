"""Einheiten, Stationszeit und zusammensetzbare Archivkennzahlen."""
import math
import re
from datetime import datetime

import weewx
import weewx.units as units
from weeutil.weeutil import archiveDaySpan
from weewx.wxformulas import apptempC, dewpointC

FIELDS = ('outTemp', 'dewpoint', 'outHumidity', 'barometer', 'windSpeed',
          'windDir', 'windGust', 'rain', 'rainRate', 'radiation', 'UV')
NONNEGATIVE = set(FIELDS[4:])


def language(code):
    return 'en' if re.split(r'[-_.]', str(code).lower())[0] == 'en' else 'de'


def iso(ts):
    return datetime.fromtimestamp(ts).astimezone().isoformat(timespec='seconds')


def day(ts):
    return datetime.fromtimestamp(ts - 1).date().isoformat()


def valid(field, value):
    if not isinstance(value, (int, float)) or not math.isfinite(value):
        return None
    if field in NONNEGATIVE and value < 0:
        return None
    if field == 'outHumidity' and not 0 <= value <= 100:
        return None
    if field == 'windDir':
        return value % 360 if value <= 360 else None
    if field == 'barometer' and value <= 0:
        return None
    return value


class Model:
    def __init__(self, skin):
        self.converter = units.Converter.fromSkinDict(skin)
        formatter = units.Formatter.fromSkinDict(skin)
        self.labels = {}
        self.digits = {}
        for field in FIELDS:
            self.labels[field] = units.get_label_string(formatter, self.converter, field).strip()
            fmt = units.get_format_string(formatter, self.converter, field)
            digits = re.search(r'\.(\d+)f', fmt)
            self.digits[field] = int(digits[1]) if digits else 0

    def apparent_temperature(self, record):
        """Aktueller Schattenwert; die Berechnung erwartet °C und m/s."""
        if any(valid(k, record.get(k)) is None for k in ('outTemp', 'outHumidity', 'windSpeed')):
            return None
        temp = units.convert(units.as_value_tuple(record, 'outTemp'), 'degree_C')[0]
        wind = units.convert(units.as_value_tuple(record, 'windSpeed'), 'meter_per_second')[0]
        apparent = valid('outTemp', apptempC(temp, record['outHumidity'], wind))
        if apparent is not None:
            return self.converter.convert((apparent, 'degree_C', 'group_temperature'))[0]

    def normalize(self, record):
        values = {}
        for field in FIELDS:
            value = valid(field, record.get(field))
            if value is not None:
                values[field] = self.converter.convert(units.as_value_tuple(record, field))[0]
        if 'dewpoint' not in values and 'outTemp' in values and values.get('outHumidity'):
            temp = units.convert(units.as_value_tuple(record, 'outTemp'), 'degree_C')[0]
            dew = dewpointC(temp, record['outHumidity'])
            if valid('dewpoint', dew) is not None:
                values['dewpoint'] = self.converter.convert((dew, 'degree_C', 'group_temperature'))[0]
        if not values.get('windSpeed'):
            values.pop('windDir', None)
        ts = int(record['dateTime'])
        return dict(t=ts, time=iso(ts), seconds=int(record['interval'] * 60), v=values)


def summarize(rows):
    start, stop = archiveDaySpan(rows[0]['t'])
    return summarize_span(rows, start, stop)


def summarize_span(rows, start, stop):
    """Intervallenden in (start, stop]; die Auswahl trifft der Aufrufer."""
    stats = {}
    cursor = start
    gap = False
    for row in rows:
        sec, ts, when = row['seconds'], row['t'], row['time']
        gap |= ts - sec != cursor or sec <= 0
        cursor = ts
        for field, value in row['v'].items():
            stat = stats.setdefault(field, dict(n=0, total=0, min=value, max=value,
                                                low=when, high=when))
            stat['n'] += sec
            stat['total'] += value if field == 'rain' else value * sec
            if value < stat['min']:
                stat.update(min=value, low=when)
            if value > stat['max']:
                stat.update(max=value, high=when)
            if field == 'windDir':
                weight = row['v']['windSpeed'] * sec
                angle = math.radians(value)
                stat['x'] = stat.get('x', 0) + math.cos(angle) * weight
                stat['y'] = stat.get('y', 0) + math.sin(angle) * weight
                stat['weight'] = stat.get('weight', 0) + weight
    return dict(start=start, stop=stop, gap=gap or cursor != stop, stats=stats)


def value_of(field, stat):
    if not stat or not stat['n']:
        return None
    if field == 'windDir':
        if math.hypot(stat['x'], stat['y']) <= stat['weight'] * 1e-10:
            return None
        return math.degrees(math.atan2(stat['y'], stat['x'])) % 360
    if field == 'rain':
        return stat['total']
    if field in ('windGust', 'rainRate'):
        return stat['max']
    return stat['total'] / stat['n']
