"""Compare approved-review inputs and parse new proposals offline. Requires pglast."""
from argparse import ArgumentParser
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile

from pglast import ast, parse_plpgsql, parse_sql

if not __debug__:
    raise SystemExit("Run verification with Python assertions enabled.")

parser = ArgumentParser()
parser.add_argument("integrated_build", type=Path)
parser.add_argument("prior_review", type=Path)
parser.add_argument("source_root", type=Path)
args = parser.parse_args()

def digest(blob):
    return sha256(blob).hexdigest()

def archived(zipfile):
    return {name: zipfile.read(name) for name in zipfile.namelist() if not name.endswith("/")}

def watched(path):
    return (
        path.startswith(("backend/migrations/", "backend/scripts/", "backend/config/",
                         "backend/routes/", "backend/middleware/", "backend/security/",
                         "backend/tests/", "pilot/database-remediation/", "pilot/database-proposals/"))
        or path in {"backend/server.js", "backend/start-isolated.js", "backend/package.json", "backend/package-lock.json"}
    )

with ZipFile(args.integrated_build) as base_zip, ZipFile(args.prior_review) as prior_zip:
    baseline = {name: base_zip.read(name) for name in base_zip.namelist() if watched(name) and not name.endswith("/")}
    prior = archived(prior_zip)

current = {
    path.relative_to(args.source_root).as_posix(): path.read_bytes()
    for folder in ("backend/migrations", "backend/scripts", "backend/config", "backend/routes", "backend/middleware",
                   "backend/security", "backend/tests", "pilot/database-remediation", "pilot/database-proposals")
    for path in (args.source_root / folder).rglob("*") if path.is_file()
}
for path in ("backend/server.js", "backend/start-isolated.js", "backend/package.json", "backend/package-lock.json"):
    current[path] = (args.source_root / path).read_bytes()

pins = {
    name for name in baseline if name.startswith(("backend/migrations/", "pilot/database-remediation/"))
    or (name.startswith("backend/scripts/fresh-install") and name.endswith(".cjs"))
    or name in {"backend/scripts/migrate.cjs"}
    or (name.startswith("pilot/database-proposals/clinical-authorization.") and name.endswith(".sql"))
}
for name in sorted(pins):
    assert current.get(name) == baseline[name], f"Pinned input changed: {name}"
    prior_name = name.removeprefix("pilot/")
    if prior_name in prior:
        assert prior[prior_name] == baseline[name], f"Prior review and integrated archive disagree: {name}"
prior_manifest = json.loads(prior["qa/schema-verification/CANONICAL_SCHEMA_STATIC_MANIFEST.json"])
for filename, expected in prior_manifest["sources"].items():
    name = "backend/migrations/" + filename
    assert digest(current[name]) == expected, f"Canonical source differs from prior review manifest: {name}"

for name in current:
    if name.startswith("backend/migrations/") and name.endswith(".sql"):
        assert name in pins, f"New canonical migration is outside this approval delta: {name}"

changed = []
for name in sorted(set(current) | set(baseline)):
    before = baseline.get(name)
    after = current.get(name)
    if before == after:
        continue
    changed.append({
        "path": name,
        "status": "modified" if before is not None and after is not None else "added" if after is not None else "removed",
        "integratedSha256": None if before is None else digest(before),
        "candidateSha256": None if after is None else digest(after),
    })

def parse_proposal(path, blob):
    statements = parse_sql(blob.decode("utf-8"))
    assert statements[0].stmt.kind.name == "TRANS_STMT_BEGIN", path
    assert statements[-1].stmt.kind.name == "TRANS_STMT_COMMIT", path
    blocks = 0
    new_tables = []
    for statement in statements:
        node = statement.stmt
        if isinstance(node, ast.CreateStmt):
            columns = [item for item in node.tableElts if isinstance(item, ast.ColumnDef)]
            checks = [item for item in node.tableElts if isinstance(item, ast.Constraint)]
            checks.extend(check for column in columns for check in (column.constraints or ()))
            new_tables.append({
                "relation": f"{node.relation.schemaname}.{node.relation.relname}",
                "columns": [column.colname for column in columns],
                "constraintTypes": dict(sorted(Counter(check.contype.name for check in checks).items())),
            })
        if isinstance(node, (ast.CreateFunctionStmt, ast.DoStmt)):
            start = statement.stmt_location
            end = start + statement.stmt_len
            assert parse_plpgsql(blob[start:end].decode("utf-8")), path
            blocks += 1
    return {
        "path": path, "sha256": digest(blob), "statements": len(statements),
        "plpgsqlBlocks": blocks, "newTables": new_tables,
    }

proposals = [
    parse_proposal(path, blob) for path, blob in sorted(current.items())
    if path.startswith(("pilot/database-proposals/", "pilot/database-remediation/")) and path.endswith(".sql")
]

print(json.dumps({
    "integratedBuild": {"filename": args.integrated_build.name, "sha256": digest(args.integrated_build.read_bytes())},
    "priorReview": {"filename": args.prior_review.name, "sha256": digest(args.prior_review.read_bytes())},
    "method": "Byte comparison and offline PostgreSQL grammar parsing. No SQL execution or catalog parity claims.",
    "pinnedUnchanged": [
        {"path": name, "sha256": digest(current[name]), "matchedPriorReview": name.removeprefix("pilot/") in prior}
        for name in sorted(pins)
    ],
    "priorManifestCanonicalInputCount": len(prior_manifest["sources"]),
    "changes": changed,
    "proposalParse": proposals,
}, indent=2))
