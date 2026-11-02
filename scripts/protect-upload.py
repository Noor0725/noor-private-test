"""Read-only byte audit; writes evidence only inside this isolated deliverable."""
import hashlib, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT.parent.parent
HOME = Path('/Users/caoyuxuan')
TREES = {
    'formal_v050_source': WORK / 'outputs/NOOR_cloud_sync',
    'v048_candidate': WORK / 'outputs/NOOR_v0.4.8_library_restore_candidate',
    'v047_candidate': WORK / 'outputs/NOOR_v0.4.7_personal_workspace_candidate',
    'desktop_4173': HOME / 'Desktop/noor-control-center',
    'r16_candidate': WORK / 'outputs/NOOR_v0.4.4_candidate',
    'private_v4_source': WORK / 'outputs/NOOR_private_site',
}
FILES = {
    'codex_global_config': HOME / '.codex/config.toml',
    'codex_workspace_config': WORK / '.codex/config.toml',
    'hermes_config': HOME / '.hermes/config.yaml',
}
OTEL = HOME / 'Documents/Codex/2026-10-24/task/otel-local-check'
for name in ('receiver.py', 'run_trial.py', 'test_receiver.py', 'test_trial.py', 'TERMINAL-START.md'):
    FILES['otel_' + name] = OTEL / name
EXCLUDED = {'.git', 'node_modules', '.wrangler', '.next', 'dist', '__pycache__'}

def record(p):
    if p.is_symlink():
        return {'kind': 'symlink', 'target': str(p.readlink())}
    if not p.exists():
        return {'kind': 'absent'}
    return {'kind': 'file', 'bytes': p.stat().st_size,
            'sha256': hashlib.sha256(p.read_bytes()).hexdigest()}

def scan():
    result = {'excluded_directory_names': sorted(EXCLUDED), 'trees': {}, 'files': {}}
    for label, root in TREES.items():
        if not root.is_dir():
            raise RuntimeError('Missing protected tree: ' + label)
        entries = {}
        for p in sorted(root.rglob('*')):
            rel = p.relative_to(root)
            if any(part in EXCLUDED for part in rel.parts):
                continue
            if p.is_symlink() or p.is_file():
                entries[str(rel)] = record(p)
        result['trees'][label] = {'path': str(root), 'entries': entries}
    for label, p in FILES.items():
        result['files'][label] = {'path': str(p), **record(p)}
    return result

mode = sys.argv[1]
before = ROOT / 'qa/protected-before.json'
if mode == 'before':
    with before.open('x') as f:
        json.dump(scan(), f, indent=2, ensure_ascii=False)
    print('Protected baseline recorded.')
elif mode == 'after':
    old, new = json.loads(before.read_text()), scan()
    (ROOT / 'qa/protected-after.json').write_text(json.dumps(new, indent=2, ensure_ascii=False))
    changed = []
    for section in ('trees', 'files'):
        for key in old[section].keys() | new[section].keys():
            if old[section].get(key) != new[section].get(key):
                changed.append(section + '/' + key)
    report = {'unchanged': not changed, 'changed_groups': changed,
              'tree_file_counts': {k: len(v['entries']) for k, v in new['trees'].items()},
              'individual_files_checked': len(new['files']),
              'scope': 'Local bytes only; no live Site or database access.'}
    (ROOT / 'qa/protection-result.json').write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
    sys.exit(bool(changed))
else:
    raise ValueError('Use before or after')
