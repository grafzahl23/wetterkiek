"""Installierbares ZIP aus den im WeeWX-Installer benannten Dateien erzeugen."""
from pathlib import Path
from hashlib import sha256
import os
from runpy import run_path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).parent
source = root / 'Wetterkiek'
installer = run_path(str(source / 'install.py'))['loader']()
filename = Path(os.environ.get('WETTERKIEK_DIST', root)) / f"Wetterkiek-{installer['version']}.zip"
with ZipFile(filename, 'w', compression=ZIP_DEFLATED) as archive:
    for name in ['install.py', 'LICENSE.txt'] + [
            f for _, files in installer['files'] for f in files]:
        archive.write(source / name, 'Wetterkiek/' + name)
    archive.write(root / 'README.md', 'Wetterkiek/README.md')
    for doc in sorted((root / 'docs').rglob('*')):
        if doc.suffix in ('.md','.png'):
            archive.write(doc, 'Wetterkiek/' + doc.relative_to(root).as_posix())
    archive.write(root / 'CHANGELOG.md', 'Wetterkiek/CHANGELOG.md')
filename.with_suffix('.zip.sha256').write_text(f'{sha256(filename.read_bytes()).hexdigest()}  {filename.name}\n')
print(filename)
