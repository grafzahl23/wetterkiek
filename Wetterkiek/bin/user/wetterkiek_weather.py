"""Almanach, lokale Motive und optionaler regionaler Wettercode."""
import json
import logging
import http.client
import time
from urllib.parse import urlencode
from urllib.request import urlopen

import weewx.almanac
import weewx.units as units

from .wetterkiek_data import iso, valid

log = logging.getLogger(__name__)
WMO = {code: kind for kind, codes in {
    'sun': (0, 1), 'cloud': (2, 3), 'fog': (45, 48),
    'rain': (51, 53, 55, 56, 57, 61, 63, 66, 67, 80, 81),
    'downpour': (65, 82), 'snow': (71, 73, 75, 77, 85, 86),
    'thunder': (95, 96, 99)
}.items() for code in codes}


def coordinates(station):
    lat, lon = station.latitude_f, station.longitude_f
    if lat is not None and lon is not None and -90 <= lat <= 90 and -180 <= lon <= 180:
        return [lat, lon]


def sky_details(alm, ts):
    """Ortszeiten am Kalendertag der Messung; ein Ereignis kann ganz ausbleiben."""
    date = iso(ts)[:10]

    def clock(event, twilight=False):
        stamp = event.raw
        if stamp is not None:
            local_time = iso(stamp)
            if local_time[:10] == date:
                return local_time[11:16]
            if twilight and abs(stamp - noon.raw) < 13 * 3600:
                return local_time[11:16] + (' (+1)' if stamp > ts else ' (−1)')

    def position(body):
        return dict(alt=round(body.alt, 1), az=round(body.az, 1) % 360)

    noon = alm.sun.transit
    twilight = []
    for angle in (-6, -12, -18):
        # Geometrische Höhe des Sonnenmittelpunkts ohne atmosphärische Refraktion.
        # Vom Sonnenmittag ausgehen: Im Sommer kann der Abend erst nach Mitternacht enden.
        sun = alm(almanac_time=noon.raw, horizon=angle, pressure=0).sun(use_center=True)
        twilight.append([clock(sun.previous_rising, True), clock(sun.next_setting, True)])
    moon = alm.moon
    phases = ('new_moon', 'first_quarter_moon', 'full_moon', 'last_quarter_moon')
    upcoming = sorted((getattr(alm, 'next_' + name).raw, i * 2)
                      for i, name in enumerate(phases))
    return dict(twilight=twilight, noon=clock(noon), sun=position(alm.sun),
                moonRise=clock(moon.rise), moonTransit=clock(moon.transit),
                moonSet=clock(moon.set), moon=position(moon),
                age=round((ts - alm.previous_new_moon.raw) / 86400, 1),
                phases=[[phase, iso(stamp)] for stamp, phase in upcoming])


def almanac(station, ts):
    result = dict(rise=None, sunset=None, phase=None, light=None)
    coords = coordinates(station)
    if coords:
        try:
            alm = weewx.almanac.Almanac(ts, *coords,
                                        altitude=units.convert(station.altitude_vt, 'meter')[0])
            result.update(phase=alm.moon_index, light=round(alm.moon_fullness))
            for name in ('sunrise', 'sunset'):
                stamp = getattr(alm, name).raw
                if stamp and iso(stamp)[:10] == iso(ts)[:10]:
                    result['rise' if name == 'sunrise' else name] = int(stamp)
            if alm.hasExtras:
                result['details'] = sky_details(alm, ts)
        except (ValueError, TypeError, ArithmeticError, AttributeError):
            log.warning('Almanach unvollständig', exc_info=True)
    return result


def regional(options, coords, path):
    provider = options.get('conditions_provider')
    if provider != 'open-meteo' or not coords:
        return None
    try:
        interval = int(options.get('conditions_refresh_minutes', 15)) * 60
        age = int(options.get('conditions_max_age_minutes', 30)) * 60
        if min(interval, age) <= 0:
            return None
    except (ValueError, TypeError):
        return None
    now = int(time.time())
    key = [provider, *coords]
    cache = {'key': key}
    try:
        saved = json.loads(path.read_text())
        if isinstance(saved, dict) and saved.get('key') == key and isinstance(saved.get('attempt'), int):
            cache = saved
    except (OSError, ValueError):
        pass
    if not 0 <= now - cache.get('attempt', 0) < interval:
        cache['attempt'] = now
        query = urlencode(dict(latitude=coords[0], longitude=coords[1],
                               current='weather_code', timeformat='unixtime'))
        try:
            with urlopen('https://api.open-meteo.com/v1/forecast?' + query, timeout=4) as response:
                data = json.loads(response.read(32768))['current']
            code, stamp = data['weather_code'], data['time']
            if type(code) is int and code in WMO and type(stamp) is int and 0 <= now - stamp <= age:
                cache.update(code=code, stamp=stamp)
        except (OSError, KeyError, TypeError, ValueError, EOFError, http.client.HTTPException):
            log.warning('Open-Meteo: keine verwertbare Antwort')
        try:
            tmp = path.with_suffix('.tmp')
            tmp.write_text(json.dumps(cache))
            tmp.replace(path)
        except OSError:
            log.warning('Wettercode konnte nicht gespeichert werden')
    stamp, code = cache.get('stamp'), cache.get('code')
    if type(stamp) is int and 0 <= now - stamp <= age and type(code) is int and code in WMO:
        return {'kind': WMO[code], 'time': iso(stamp)}


def local(records, astro, ts):
    rise, sunset = astro['rise'], astro['sunset']
    night = bool(rise and sunset and not rise <= ts < sunset)
    kind = 'night' if night else 'neutral'
    if rise and sunset and min(abs(ts-rise), abs(ts-sunset)) < 1800:
        kind = 'dusk'
    elif rise and sunset and not night and len(records) >= 3:
        ratios = []
        for r in records[-3:]:
            measured = valid('radiation', r.get('radiation'))
            clear = valid('radiation', r.get('maxSolarRad'))
            if measured is not None and clear and clear >= 150 and ts - r['dateTime'] <= 3600:
                ratios.append(measured / clear)
        if len(ratios) == 3:
            if min(ratios) >= .75:
                kind = 'sun'
            elif max(ratios) <= .3:
                kind = 'cloud'
    if records:
        last = records[-1]

        def metric(name, unit):
            if valid(name, last.get(name)) is None:
                return 0
            return units.convert(units.as_value_tuple(last, name), unit)[0]

        rate = metric('rainRate', 'mm_per_hour')
        if rate > 0:
            kind = 'downpour' if rate >= 10 else 'rain'
        elif metric('windSpeed', 'km_per_hour') >= 30 or metric('windGust', 'km_per_hour') >= 50:
            kind = 'wind'
        elif metric('outTemp', 'degree_C') < 0:
            kind = 'frost'
    return dict(kind=kind, night=night)
