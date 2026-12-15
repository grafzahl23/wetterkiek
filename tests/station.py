"""Reproduzierbares Testarchiv für eine isolierte WeeWX-Teststation."""
import math
import os
import time
from datetime import datetime
from pathlib import Path

import weecfg
import weewx
import weewx.manager

os.environ['TZ'] = 'Europe/Berlin'
time.tzset()
ROOT = Path('.station').resolve()
START = int(datetime(2024, 1, 1).timestamp())
END = int(datetime(2026, 6, 19, 16, 40).timestamp())


def records(start, stop):
    for ts in range(start + 1200, stop + 1, 1200):
        dt = datetime.fromtimestamp(ts)
        i = (ts - START) // 1200
        if datetime.fromtimestamp(ts - 1).strftime('%Y-%m') == '2025-03' or i == 301:
            continue
        day = math.cos((dt.hour + dt.minute/60 - 15) * math.pi / 12)
        season = math.cos((dt.month - 7) * math.pi / 6)
        speed = 4 + 2 * math.sin(i / 5)
        rain = .2 if i % 47 < 2 else 0
        yield dict(dateTime=ts, usUnits=weewx.METRICWX, interval=20,
                   outTemp=21.4 if ts == END else 10 + 9 * season + day * 4,
                   outHumidity=68 if ts == END else 75 - 15 * day,
                   rain=rain, rainRate=rain * 6, barometer=1014 + 6 * math.cos(i / 14),
                   windSpeed=speed, windGust=1.6 * speed, windDir=(i * 3) % 360,
                   windGustDir=(i * 3) % 360, UV=max(0, day * 4),
                   rxCheckPercent=None if i % 53 == 2 else 0 if i % 71 == 0 else 96 + i % 5,
                   txBatteryStatus=None if ts == END else 0,
                   supplyVoltage=2.2 + day * .2, referenceVoltage=max(0, day * 3),
                   radiation=max(0, day * 680), maxSolarRad=max(0, day * 810))


def manager():
    _, config = weecfg.read_config(str(ROOT / 'weewx.conf'))
    return weewx.manager.open_manager_with_config(config, 'wx_binding', initialize=True)


if __name__ == '__main__':
    with manager() as db:
        if not db.lastGoodStamp():
            db.addRecord(records(START, END))
        assert db.firstGoodStamp() == START + 1200 and db.lastGoodStamp() == END
        assert db.getRecord(START + 1200)['rain'] == .2
        assert db.getRecord(END)['outTemp'] == 21.4
        print(db.firstGoodStamp(), db.lastGoodStamp(), db.getSql('SELECT COUNT(*) FROM archive'))
