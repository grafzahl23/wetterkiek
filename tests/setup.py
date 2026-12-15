"""Drei Sprach- und Einheitenvarianten der lokalen Teststation einrichten."""
from configobj import ConfigObj
from station import ROOT

cfg = ConfigObj(str(ROOT / 'weewx.conf'), interpolation=False, encoding='utf-8', file_error=True)
reports = cfg['StdReport']
reports['WetterkiekReport'].update({
    'lang': 'de', 'Extras': {'diagnostics': 'meteostick'},
    'Units': {'Groups': {'group_speed': 'km_per_hour', 'group_pressure': 'hPa'}},
})
for site, lang, units in [('en', 'en', 'metricwx'), ('us', 'en_US', 'us')]:
    reports['Wetterkiek' + site.upper()] = {
        'skin': 'Wetterkiek', 'HTML_ROOT': 'public_html/' + site, 'enable': 'true',
        'lang': lang, 'unit_system': units,
    }
reports['StandardReport']['enable'] = 'true'
cfg.write()
