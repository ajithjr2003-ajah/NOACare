"""Parse reviewed proposals offline. Requires pglast. Never connects to PostgreSQL."""
from pathlib import Path
from hashlib import sha256
from pglast import parse_sql, parse_plpgsql
from pglast import ast

root = Path(__file__).resolve().parents[2] / "database-remediation"
paths = sorted(root.glob("*.sql"))
assert len(paths) == 4
for path in paths:
    blob = path.read_bytes()
    stmts = parse_sql(blob.decode())
    assert len(stmts) > 2
    assert isinstance(stmts[0].stmt, ast.TransactionStmt)
    assert stmts[0].stmt.kind.name == "TRANS_STMT_BEGIN"
    assert isinstance(stmts[-1].stmt, ast.TransactionStmt)
    assert stmts[-1].stmt.kind.name == "TRANS_STMT_COMMIT"
    functions = 0
    for stmt in stmts:
        if isinstance(stmt.stmt, ast.CreateFunctionStmt):
            sql = blob[stmt.stmt_location:stmt.stmt_location + stmt.stmt_len].decode()
            assert parse_plpgsql(sql)
            functions += 1
    print(f"PASS {path.name}: {len(stmts)} SQL statements, {functions} PL/pgSQL bodies, {sha256(blob).hexdigest()}")
print("Static syntax only. No database connection or DDL.")
