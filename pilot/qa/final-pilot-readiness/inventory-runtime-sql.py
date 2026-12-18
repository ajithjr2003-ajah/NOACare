"""Inventory SQL-shaped JavaScript literals for reproducible offline reviewer inspection."""
import json
import re
from hashlib import sha256
from pathlib import Path

src = Path(__file__).resolve().parents[3]
backend = src / "backend"
file_paths = [backend / "server.js", *sorted((backend / "routes").glob("*.js")),
              *sorted((backend / "middleware").glob("*.js")), backend / "config/db.js"]
prefix = r"(?:SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|WITH\s+\w+\s+AS|BEGIN|ROLLBACK|COMMIT|SET\s+(?:LOCAL|SESSION))\b"
guard = rf"(?=\s*{prefix})"
quoted = re.compile(
    rf"""(?:`{guard}([\s\S]*?)`|"{guard}((?:\\.|[^"\\\r\n])*)"|'{guard}((?:\\.|[^'\\\r\n])*)')""",
    re.I
)
result = []
for path in file_paths:
    source = path.read_text(encoding="utf-8")
    for match in quoted.finditer(source):
        statement = next(value for value in match.groups() if value is not None)
        result.append({
            "file": str(path.relative_to(src)),
            "line": source.count("\n", 0, match.start()) + 1,
            "sql": statement.strip(),
            "containsTemplateExpressions": '${' in statement
        })
assert any("FROM public.correction_authorization_events" in q["sql"] for q in result)
assert any("INSERT INTO public.correction_authorization_events" in q["sql"] for q in result)
assert any("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY" in q["sql"] for q in result)
assert any("INSERT INTO assessment_amendments" in q["sql"] for q in result)
document = {
    "method": "Static SQL-shaped literal inventory for active runtime files, including alternative branches. Inspect template expressions and dynamic SQL in source.",
    "queryCount": len(result),
    "scope": {str(p.relative_to(src)): sha256(p.read_bytes()).hexdigest() for p in file_paths},
    "statements": result
}
target = src / "pilot/qa/final-pilot-readiness/BACKEND_SQL_QUERY_INVENTORY_CURRENT.json"
target.write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")
print(f"{len(result)} SQL-shaped literals inventoried")
