"""Gesamtprüfung mit einer privaten Kopie der mehrjährigen Teststation."""
import json
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory

from configobj import ConfigObj
import weecfg
import weewx.manager
from station import ROOT, END, records


def report(output):
    html = (output / 'index.html').read_text()
    assert 'Wetterbeispiel' not in html and 'Design 05' not in html
    data = json.loads(re.search('id="weather-data">(.*?)</script>', html)[1])
    index = json.loads((output / data['index']).read_text())
    return data, index


def verify_reports():
    base = ROOT / 'public_html'
    for site in ('wetterkiek', 'en', 'us'):
        output = base / site
        data, index = report(output)
        assert len(index['reports']) == 32 and '2025-03' not in index['reports']
        for key, info in index['reports'].items():
            path = output / info['url']
            lines = path.read_text().splitlines()
            reference = (base/'NOAA'/path.name).read_text().splitlines()
            rows = [(a,b) for a,b in zip(lines,reference) if re.match(r'^ *[0-9-]',b)]
            assert len(lines)==len(reference) and all(len(a)==len(b) for a,b in rows)
            if site == 'en':
                assert all(a==b for a,b in rows),key
            if key=='2024-02':
                assert any(line.startswith(' 29 ') for line in lines)
                assert data['units']['windSpeed'] in lines[7]
                assert data['units']['outTemp'] in lines[7]
                if site=='wetterkiek':
                    assert 'HÖHE:' in lines[4] and 'für Februar' in lines[0]
    print('NOAA: alle 32 Perioden in drei Konfigurationen geprüft')


def verify_run(root):
    for folder in ('bin','skins','archive'):
        shutil.copytree(ROOT/folder, root/folder)
    config = root/'weewx.conf'
    shutil.copyfile(ROOT/'weewx.conf', config)
    output = root/'public_html/wetterkiek'
    cli = Path(sys.executable).with_name('weectl')

    def run():
        result = subprocess.run([cli,'report','run','WetterkiekReport',
                                 '--config='+str(config)], capture_output=True, text=True, check=True)
        print('\n'.join(line.strip() for line in result.stderr.splitlines()
                        if 'real ' in line or 'maximum resident' in line))
        return report(output)

    first, old = run()
    assert first['rows'][-1]['t']==END
    assert old['last']==END
    state = next((root/'wetterkiek-work').glob('*/state.json'))
    cfg = weecfg.read_config(str(config))[1]
    with weewx.manager.open_manager_with_config(cfg,'wx_binding') as db:
        db.addRecord(dict(next(records(END,END+1200)), outTemp=38.7, rain=0, rainRate=0))
    changed, index = run()
    assert index['last']==changed['rows'][-1]['t']==END+1200
    assert changed['rows'][-1]['v']['outTemp']==38.7
    assert old['years']['2024']==index['years']['2024']
    year = json.loads((output/index['years']['2026']['url']).read_text())
    today = changed['today']
    assert changed['end'] not in year and today['stats']['outTemp']['max']==38.7
    assert json.loads((output/today['parts'][-1].split('?')[0]).read_text())[-1]==changed['rows'][-1]
    for key in ('2026','2026-06'):
        assert index['reports'][key]['url']!=old['reports'][key]['url']
        assert '38.7' in (output/index['reports'][key]['url']).read_text()
    # Gültiger Wettercode aus einem simulierten privaten Cache; kein externer Dienst nötig.
    now=int(time.time())
    (state.parent/'conditions.json').write_text(json.dumps(dict(
        key=['open-meteo',53.28,9.16],attempt=now,stamp=now,code=95)))
    cfg=ConfigObj(str(config),interpolation=False,encoding='utf-8')
    cfg['StdReport']['WetterkiekReport']['Extras']['conditions_provider']='open-meteo'
    cfg.write()
    with_code, same_index=run()
    assert with_code.pop('weather')['kind']=='thunder'
    changed.pop('weather')
    assert with_code==changed and same_index==index
    print('Gemeinsamer Datenstand und Unabhängigkeit vom Wettercode bestätigt')


if __name__=='__main__':
    verify_reports()
    with TemporaryDirectory() as tmp:
        verify_run(Path(tmp))
