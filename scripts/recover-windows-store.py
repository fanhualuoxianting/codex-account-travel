"""Merge Windows normal and MSIX-virtualized stores. Copies encrypted blobs only.
Run from Explorer's unpackaged context so normal AppData is read without redirection.
Never reads auth.json, decrypts credentials, or deletes a source store.
"""
import copy
import datetime
import json
import os
import pathlib
import shutil
import uuid

home = pathlib.Path.home()
target = home / '.codex-account-travel'
assert target.resolve().parent == home.resolve()
target.mkdir(exist_ok=True)
stamp = datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
backup = target / 'backups' / ('store-merge-' + stamp)
backup.mkdir(parents=True, exist_ok=False)
sources = [home / 'AppData' / 'Roaming' / 'codex-account-travel']
packages = home / 'AppData' / 'Local' / 'Packages'
if packages.exists():
    sources.extend(p / 'LocalCache' / 'Roaming' / 'codex-account-travel' for p in packages.glob('OpenAI.Codex_*'))
if (target / 'accounts.json').exists():
    sources.append(target)

def key(account):
    identity = account.get('identity') or {}
    person = identity.get('subject') or identity.get('email')
    workspace = identity.get('userId')
    return f'{person}::{workspace}' if person and workspace else person or workspace

def freshness(account):
    values = []
    for field in ['lastRefresh', 'lastSyncedAt', 'updatedAt', 'createdAt']:
        try:
            values.append(datetime.datetime.fromisoformat(str(account.get(field, '')).replace('Z', '+00:00')).timestamp())
        except (ValueError, TypeError):
            pass
    return max(values, default=0)

merged = {}
reports = []
preferred_active = None
settings = None
for number, source in enumerate(sources):
    index_path = source / 'accounts.json'
    if not index_path.exists():
        continue
    data = json.loads(index_path.read_text(encoding='utf-8-sig'))
    saved = data.get('accounts') or []
    assert isinstance(saved, list)
    snapshot = backup / f'source-{number}'
    snapshot.mkdir()
    shutil.copy2(index_path, snapshot / 'accounts.json')
    if (source / 'accounts').exists():
        shutil.copytree(source / 'accounts', snapshot / 'accounts')
    missing = 0
    for account in saved:
        identifier = str(uuid.UUID(account['id']))
        assert identifier == account['id']
        blob = source / 'accounts' / (identifier + '.dpapi')
        if not blob.is_file():
            missing += 1
            continue
        identity = key(account)
        if not identity:
            missing += 1
            continue
        if account['id'] == data.get('activeAccountId') and preferred_active is None:
            preferred_active = identity
        if identity not in merged or freshness(account) > freshness(merged[identity][0]):
            merged[identity] = (copy.deepcopy(account), blob)
    if settings is None:
        settings = data.get('settings')
    reports.append({'source': str(source), 'accounts': len(saved), 'missingOrInvalidBlobs': missing})

if not merged:
    raise RuntimeError('No recoverable encrypted accounts found. Source stores untouched.')
accounts_dir = target / 'accounts'
accounts_dir.mkdir(exist_ok=True)
ids = set()
accounts = []
for account, blob in merged.values():
    if account['id'] in ids:
        account['id'] = str(uuid.uuid4())
    ids.add(account['id'])
    destination = accounts_dir / (account['id'] + '.dpapi')
    temporary = destination.with_suffix('.dpapi.merge-new')
    shutil.copy2(blob, temporary)
    os.replace(temporary, destination)
    accounts.append(account)
active = next((a['id'] for a in accounts if key(a) == preferred_active), None)
index = {'version': 1, 'accounts': accounts, 'activeAccountId': active, 'deletedIdentityKeys': [], 'settings': settings or {}}
temporary = target / 'accounts.merge-new.json'
temporary.write_text(json.dumps(index, ensure_ascii=False, indent=2), encoding='utf-8')
os.replace(temporary, target / 'accounts.json')
report = {'ok': True, 'mergedAccounts': len(accounts), 'sources': reports, 'backup': str(backup), 'store': str(target)}
(target / 'migration-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
