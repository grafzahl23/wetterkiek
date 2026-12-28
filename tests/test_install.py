"""Installation, Jahreswechsel und Neuaufbau mit echtem weectl."""
import json
import os
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path

import weecfg
import weewx.manager
from configobj import ConfigObj
from PIL import Image
from station import records


def test_install(tmp_path):
    root = tmp_path / 'Station mit Leerzeichen'
    config = root / 'weewx.conf'
    output = root / 'public_html/wetterkiek'
    cli = Path(sys.executable).with_name('weectl')

    def command(*args):
        subprocess.run([cli, *args], check=True, env={**os.environ, 'TZ':'Europe/Berlin'})

    def run(*args):
        command(*args, f'--config={config}')

    def generate():
        run('report', 'run', 'WetterkiekReport')
        html = (output / 'index.html').read_text()
        data = json.loads(re.search('id="weather-data">(.*?)</script>', html)[1])
        index = json.loads((output / data['index']).read_text())
        for info in index['reports'].values():
            assert (output / info['url']).is_file()
        return data, index

    def configure(**values):
        cfg = ConfigObj(str(config), interpolation=False, encoding='utf-8')
        cfg['StdReport']['WetterkiekReport'].merge(values)
        cfg.write()

    def database():
        cfg = weecfg.read_config(str(config))[1]
        return weewx.manager.open_manager_with_config(cfg, 'wx_binding', initialize=True)

    command('station','create',str(root),'--no-prompt','--latitude=53.28','--longitude=9.16',
            '--location=Mein Ort','--units=metricwx')
    package = os.getenv('WETTERKIEK_PACKAGE','Wetterkiek')
    run('extension','install',package,'--yes')
    configure(lang='fr', report_timing='*/30 * * * *',
              Extras={'station_name':'Ä & </script><test>', 'station_location':'',
                      'diagnostics':'off', 'report_interval_minutes':'30'})
    with database() as db:
        assert db.lastGoodStamp() is None
    data,index = generate()
    assert not (output/'ipad').exists()
    assert data['lang'] == 'de' and data['name']=='Ä & </script><test>'
    assert data['location']=='Mein Ort' and not data['rows'] and not index['reports']
    assert '</script><test>' not in (output/'index.html').read_text()
    manifest = output/'manifest.webmanifest'
    app = json.loads(manifest.read_text())
    assert app['name'] == data['name'] and app['short_name'] == 'WS ' + data['name']
    assert app['lang'] == 'de' and data['appHomeMinutes'] == 30
    with Image.open(output/'favicon.ico') as ico:
        assert ico.ico.sizes() == {(16,16), (32,32), (48,48)}
        for size in ico.ico.sizes():
            assert ico.ico.getimage(size).convert('RGBA').getextrema()[3] == (255,255)
    with Image.open(output/'apple-touch-icon.png') as icon:
        assert icon.size == (180,180) and icon.getpixel((0,0)) == (255,255,255)
    for image in app['icons']:
        with Image.open(output/image['src']) as icon:
            assert image['sizes'] == '%dx%d' % icon.size
    app_files = [manifest, output/'favicon.ico', output/'favicon.svg', output/'apple-touch-icon.png']
    app_files.extend(output/i['src'] for i in app['icons'])
    written = {f:f.stat().st_mtime_ns for f in app_files}
    start = int(datetime(2024,12,30).timestamp())
    with database() as db:
        # Erstes Intervall endet exakt am Jahreswechsel.
        boundary = int(datetime(2024,1,1).timestamp())
        db.addRecord(records(boundary-1200,boundary))
        db.addRecord(records(start, start+86400))
    data,first = generate()
    assert data['end']==data['cutoff']=='2024-12-30' and len(data['rows'])==1
    assert data['stale']==90 and not data['diagnostics']
    assert sum(len(json.loads((output/p.split('?')[0]).read_text())) for p in data['parts'])==72
    assert set(first['reports'])=={'2023','2023-12','2024','2024-12'}
    # Das Update darf die bestehende Konfiguration nicht ersetzen und
    # wegen neuer Bedientexte keinen Neuaufbau des Archivs auslösen.
    state = next((root/'wetterkiek-work').glob('*/state.json'))
    signature = json.loads(state.read_text())['signature']
    run('extension','install',package,'--yes')
    updated_data, unchanged = generate()
    assert all(f.stat().st_mtime_ns == mtime for f, mtime in written.items())
    assert updated_data['name'] == data['name'] and unchanged == first
    assert updated_data['text']['reset'] == 'Zoom zurücksetzen'
    assert json.loads(state.read_text())['signature'] == signature
    before = {p:p.read_bytes() for p in output.rglob('*') if p.is_file()}
    configure(Extras={'ipad_enabled':'true', 'ipad_refresh_seconds':'10'})
    assert generate() == (updated_data, unchanged)
    assert all(p.read_bytes() == v for p,v in before.items())
    tablet = output/'ipad'
    assert '&lt;/script&gt;&lt;test&gt;' in (tablet/'index.html').read_text()
    def status():
        return json.loads((tablet/'v1/status.json').read_text())
    assert status()['refresh'] == 1800
    assert all(status()[k] == updated_data['astro'][k] for k in ('rise', 'sunset'))
    assert status()['row']['t'] < status()['rise'] < status()['sunset']
    assert all(status()[k] == updated_data[k] for k in ('units','digits','fields','lang','name'))
    assert status()['row'] == updated_data['rows'][0]
    assert status()['rain'] == updated_data['today']['stats']['rain']['total']
    first_status = status()
    foreign = tablet/'not-owned.txt'
    foreign.write_text('privat')
    with database() as db:
        db.addRecord(records(start+86400,start+2*86400+1200))
    data,updated = generate()
    assert foreign.read_text() == 'privat' and status() == first_status
    foreign.unlink()
    assert generate()[0] == data
    assert status()['row'] == data['rows'][0]
    assert data['end']=='2025-01-01'
    assert set(updated['reports'])=={'2023','2023-12','2024','2024-12','2025','2025-01'}
    for key in ['2024','2024-12']:
        assert not updated['reports'][key]['ongoing']
        assert updated['reports'][key]['url']!=first['reports'][key]['url']
    for key in ['2025','2025-01']:
        assert updated['reports'][key]['ongoing']
    state.unlink()
    assert generate()[1]==updated
    with database() as db:
        db.updateValue(start+1200,'outTemp',39.5)
    run('database','rebuild-daily','--date=2024-12-30','--yes')
    state.unlink()
    _,fixed=generate()
    for key in ['2024','2024-12']:
        assert '39.5' in (output/fixed['reports'][key]['url']).read_text()
    configure(lang='en',unit_system='us', Extras={'station_location':'A'*100,
              'app_short_name':'A & "B"', 'app_home_minutes':'12'})
    data,us = generate()
    assert data['appHomeMinutes'] == 12 and json.loads(manifest.read_text())['short_name'] == 'A & "B"'
    assert 'apple-mobile-web-app-title" content="A &amp; &quot;B&quot;"' in (output/'index.html').read_text()
    assert data['location']=='A'*100 and data['units']['outTemp']=='°F'
    assert status()['lang']=='en' and status()['units']['outTemp']=='°F'
    assert status()['row'] == data['rows'][0]
    assert '103.1' in (output/us['reports']['2024']['url']).read_text()
    state.unlink()
    assert generate()[1]==us
    run('extension','uninstall','Wetterkiek','--yes')
    assert not (root/'skins/Wetterkiek/skin.conf').exists()
    assert (root/'skins/Standard/skin.conf').exists()
    with database() as db:
        assert db.lastGoodStamp()==start+2*86400+1200
