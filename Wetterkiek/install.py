"""Installation des Wetterkiek-Skins für WeeWX 5."""
import weewx
from weecfg.extension import ExtensionInstaller


def loader():
    if int(weewx.__version__.split('.')[0]) < 5:
        raise weewx.UnsupportedFeature("Wetterkiek benötigt WeeWX 5")
    return ExtensionInstaller(
        name='Wetterkiek', version='1.5.0', description='Wetterkiek – Wetter und Klima für WeeWX',
        author='grafzahl23', author_email='',
        config={'StdReport': {'WetterkiekReport': {
            'skin': 'Wetterkiek', 'enable': 'true', 'HTML_ROOT': 'wetterkiek',
            'report_timing': '* * * * *'}}},
        files=[
            ('bin/user', ['bin/user/' + f for f in (
                'wetterkiek.py', 'wetterkiek_data.py', 'wetterkiek_weather.py')]),
            ('skins/Wetterkiek', ['skins/Wetterkiek/' + f for f in (
                'skin.conf', 'index.html.tmpl', 'manrope.woff2', 'OFL.txt', 'landscape.js',
                'app.js', 'data.js', 'charts.js', 'links.js', 'live.js', 'icons.js', 'style.css')]),
            ('skins/Wetterkiek/lang', ['skins/Wetterkiek/lang/de.conf', 'skins/Wetterkiek/lang/en.conf']),
            ('skins/Wetterkiek/NOAA', ['skins/Wetterkiek/NOAA/NOAA-%Y-%m.txt.tmpl',
                                   'skins/Wetterkiek/NOAA/NOAA-%Y.txt.tmpl']),
            ('skins/Wetterkiek/vendor', ['skins/Wetterkiek/vendor/' + f for f in (
                'd3-7.9.0.min.js', 'plot-0.6.17.min.js', 'D3-LICENSE.txt', 'Plot-LICENSE.txt')]),
        ])
