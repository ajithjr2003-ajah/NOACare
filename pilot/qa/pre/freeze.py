"""Read-only authorization-package reconciliation. Run from extracted source root."""
from pathlib import Path
import sys,hashlib,zipfile,json
def sha(b):return hashlib.sha256(b).hexdigest()
archive=Path(sys.argv[1])
if sha(archive.read_bytes())!='54063eb8320bb30ddcd12c68c9d3c241372fe30ff867a369788bf2d6c4d8bfc7':raise SystemExit('Existing authorization ZIP mismatch')
with zipfile.ZipFile(archive) as z:
 inventory=json.loads(z.read('Technical_Hash_Inventory.json'))
 for name,pin in inventory['files'].items():
  if sha(Path(name).read_bytes())!=pin or sha(z.read('Review/'+name))!=pin:raise SystemExit('Changed review input '+name)
additional={str(p):sha(p.read_bytes()) for base in ('backend/scripts','backend/migrations','pilot/database-remediation','pilot/qa/schema-verification') for p in sorted(Path(base).rglob('*')) if p.suffix in ('.sql','.js','.cjs','.json')}
print(json.dumps(dict(existingApprovalInventory=inventory['files'],additionalFrozenReferences=additional,priorReceiptArchiveReference=inventory['updatedReleaseArchiveSha256'],sourceBaseline='ce88f8d78f456936f7b47dfa263e98dbfc58c6d683ae5865bebd3570138c7d70',approvedRunner=None,approvedBinary=None,fixtureIdentity=None,adopted=False),indent=2))
