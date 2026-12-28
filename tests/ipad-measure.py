"""Reproduzierbarer iPad-Messlauf mit synthetischem Minutenarchiv ohne Netz."""
import json
import math
import subprocess
import tracemalloc
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
from unittest.mock import patch

from test_ipad import Archive, START, ipad, record, report


def sample(t):
    minute = t // 60
    rain = .2 if minute % 1097 in (0, 3, 5, 11) else 0
    speed = 3 + math.sin(minute / 70) + .6 * math.cos(minute / 6)
    return record(t, 1, outTemp=5 + 2.6 * math.sin(minute / 229),
                  outHumidity=80 - 12 * math.sin(minute / 229),
                  barometer=1013 + 5 * math.sin(minute / 535),
                  windSpeed=speed, windDir=(minute / 18 + 22 * math.sin(minute / 41)) % 360,
                  windGust=1.5 * speed, rain=rain, rainRate=1.6 if rain else 0)


def measure(root):
    db = Archive()
    hour = START + 31 * 86400 + 15 * 3600
    db.data = [sample(t) for t in range(hour - 31 * 86400, hour - 120, 60)]
    web = root / 'web/ipad'
    snapshots = []
    original = ipad.publish
    previous = {}
    for label, delta in [('Erstlauf', -120), ('Wiederholung', -120), ('Folgeminute', -60),
                         ('Stundenschluss', 0), ('Erste Minute', 60)]:
        if db.data[-1]['dateTime'] < hour + delta:
            db.data.append(sample(hour + delta))

        def timed(*args):
            data = args[2]
            data['fields'] = [f for f in data['fields'] if f not in ('radiation', 'UV')]
            data['names'].update(outTemp='Temperatur', dewpoint='Taupunkt', rainRate='Regenrate')
            # Nur die Zusatzarbeit nach dem Hauptbericht; Zeit inklusive Speicherinstrumentierung.
            if previous:
                tracemalloc.start()
            start = perf_counter()
            try:
                original(*args)
                duration = perf_counter() - start
                peak = tracemalloc.get_traced_memory()[1]
            finally:
                tracemalloc.stop()
            print(f'{label}: {duration:.3f} s, Python-Spitze {peak or "nicht gemessen"} B')
            if previous:
                assert duration < (5 if delta == 0 else 1)
                assert peak <= 16 * 1024**2

        with patch.object(ipad, 'publish', timed):
            status = report(root, db, name='Wetterstation Musterort · Test')
        files = {f: f.stat().st_mtime_ns for f in web.rglob('*') if f.is_file()}
        changed = [f for f in files if previous.get(f) != files[f]]
        print(f'{len(files)} Dateien, {sum(f.stat().st_size for f in files)} B; '
              f'{len(changed)} geschrieben, {sum(f.stat().st_size for f in changed)} B')
        if label == 'Wiederholung':
            assert files == previous
        if label in ('Folgeminute', 'Erste Minute'):
            assert changed == [web / 'v1/status.json']
        previous = files
        snapshots.append(status)
    assert max(f.stat().st_size for f in files) <= 65536
    history = root / 'history.json'
    history.write_text(json.dumps(snapshots))
    subprocess.run(['node', 'tests/ipad-data.cjs', str(web), str(history)], check=True)


if __name__ == '__main__':
    with TemporaryDirectory() as tmp:
        measure(Path(tmp))
