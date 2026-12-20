"""Assemble unsigned Mac test packages while preserving official Unix metadata.

This doesn't invoke a Mac signer or claim Mac runtime acceptance. Signing is
performed by the explicit one-app preparation script on the destination Mac.
"""
import copy
import json
import plistlib
import posixpath
import stat
import struct
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = Path(r'D:\codex\output')
VERSION = '0.2.4'
asar = (ROOT / 'travel-mac-runtime' / f'app-{VERSION}.asar').read_bytes()
icon_png = (ROOT / 'src/ui/assets/codex-color.png').read_bytes()
width, height = struct.unpack('>II', icon_png[16:24])
icon_kind = {128: b'ic07', 256: b'ic08', 512: b'ic09', 1024: b'ic10'}.get(width) if width == height else None
icon = None
if icon_kind:
    chunk = icon_kind + struct.pack('>I', len(icon_png) + 8) + icon_png
    icon = b'icns' + struct.pack('>I', len(chunk) + 8) + chunk

def add_file(target, name, data, mode=0o100644):
    entry = zipfile.ZipInfo(name)
    entry.create_system = 3
    entry.external_attr = mode << 16
    entry.compress_type = zipfile.ZIP_DEFLATED
    target.writestr(entry, data)

reports = []
for arch, cpu in [('arm64', 0x0100000c), ('x64', 0x01000007)]:
    runtime = ROOT / 'travel-mac-runtime' / f'electron-39.8.10-darwin-{arch}.zip'
    label = f'账号随行-Mac-{arch}-v{VERSION}'
    app = label + '/Codex Account Travel.app/'
    package = OUTPUT / (label + '.zip')
    with zipfile.ZipFile(runtime) as source, zipfile.ZipFile(package, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as target:
        for entry in source.infolist():
            if not entry.filename.startswith('Electron.app/'):
                continue
            relative = entry.filename[len('Electron.app/'):]
            if '_CodeSignature' in relative.split('/') or relative == 'Contents/Resources/default_app.asar':
                continue
            data = source.read(entry)
            if relative == 'Contents/Info.plist':
                info = plistlib.loads(data)
                info.update(CFBundleIdentifier='local.codex.account.travel', CFBundleName='Codex Account Travel',
                            CFBundleDisplayName='账号随行', CFBundleExecutable='Codex Account Travel',
                            CFBundleShortVersionString=VERSION, CFBundleVersion=VERSION)
                if icon:
                    info['CFBundleIconFile'] = 'travel.icns'
                # The original executable's signature no longer covers the new
                # Info.plist; destination-local preparation signs this bundle.
                info.pop('ElectronAsarIntegrity', None)
                data = plistlib.dumps(info)
            if relative == 'Contents/MacOS/Electron':
                relative = 'Contents/MacOS/Codex Account Travel'
                assert struct.unpack('<I', data[4:8])[0] == cpu
            updated = copy.copy(entry)
            updated.filename = app + relative
            updated.orig_filename = updated.filename
            target.writestr(updated, data)
        add_file(target, app + 'Contents/Resources/app.asar', asar)
        if icon:
            add_file(target, app + 'Contents/Resources/travel.icns', icon)
        add_file(target, label + '/首次准备.command', (ROOT / 'scripts/prepare-mac.command').read_bytes(), 0o100755)
        add_file(target, label + '/local-entitlements.plist', (ROOT / 'build/local-entitlements.plist').read_bytes())
        for filename in ['使用说明-Mac.txt', 'LICENSE', 'NOTICE-TRAVEL.txt']:
            add_file(target, label + '/' + filename, (ROOT / filename).read_bytes())
    with zipfile.ZipFile(package) as built:
        assert built.testzip() is None
        names = set(built.namelist())
        executable = built.getinfo(app + 'Contents/MacOS/Codex Account Travel')
        assert (executable.external_attr >> 16) & 0o111
        assert (built.getinfo(label + '/首次准备.command').external_attr >> 16) & 0o111
        assert built.read(app + 'Contents/Resources/app.asar') == asar
        symlinks = []
        link_targets = {entry.filename: built.read(entry).decode('utf8') for entry in built.infolist()
                        if stat.S_ISLNK(entry.external_attr >> 16)}
        for entry in built.infolist():
            if stat.S_ISLNK(entry.external_attr >> 16):
                link = built.read(entry).decode('utf8')
                resolved = posixpath.normpath(posixpath.join(posixpath.dirname(entry.filename), link))
                assert resolved.startswith(app.rstrip('/') + '/'), 'Symlink escaped app bundle'
                # Framework links go through Versions/Current -> A. Resolve
                # directory links too, without extracting or following host links.
                for _ in range(40):
                    parts = resolved.split('/')
                    changed = False
                    for count in range(len(parts), 0, -1):
                        prefix = '/'.join(parts[:count])
                        if prefix in link_targets:
                            resolved = posixpath.normpath(posixpath.join(posixpath.dirname(prefix), link_targets[prefix], *parts[count:]))
                            assert resolved.startswith(app.rstrip('/') + '/'), 'Symlink escaped app bundle'
                            changed = True
                            break
                    if not changed:
                        break
                else:
                    raise AssertionError('Symlink cycle')
                assert resolved in names or resolved + '/' in names or any(n.startswith(resolved + '/') for n in names), 'Broken symlink'
                symlinks.append(entry.filename)
        assert len(symlinks) == 14
        assert not any('/_CodeSignature/' in n for n in names)
        plist = plistlib.loads(built.read(app + 'Contents/Info.plist'))
        assert plist['CFBundleIdentifier'] == 'local.codex.account.travel'
        assert plist['CFBundleExecutable'] == 'Codex Account Travel'
        reports.append({'architecture': arch, 'archive': str(package), 'size': package.stat().st_size,
                        'minimumMacOS': plist.get('LSMinimumSystemVersion'), 'symlinksPreserved': len(symlinks),
                        'archiveIntegrity': 'PASS', 'executablePermissions': 'PASS', 'signature': 'requires destination-local preparation',
                        'macRuntimeAcceptance': 'not tested'})
(OUTPUT / '账号随行-Mac-v0.2.4-验证.json').write_text(json.dumps(reports, ensure_ascii=False, indent=2), encoding='utf8')
for report in reports:
    print(json.dumps(report, ensure_ascii=True))
