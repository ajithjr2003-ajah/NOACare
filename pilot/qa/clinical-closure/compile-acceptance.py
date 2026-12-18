"""Consolidate domain reviews without changing the original backlog scopes."""
from collections import Counter
import csv
from pathlib import Path

EVIDENCE = Path(__file__).resolve().parents[2] / "evidence"


def load(name):
    with (EVIDENCE / name).open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        return reader.fieldnames, list(reader)


def keyed(name, column):
    _, rows = load(name)
    index = {row[column]: row for row in rows}
    if len(index) != len(rows):
        raise ValueError(f"Duplicate IDs in {name}")
    return index


def compile_review(ddi_file, ddi_id, ddi_status, ddi_scope, ddi_residual):
    base_fields, backlog = load("NOACare_Integrated_Validated_208_Row_Backlog.csv")
    switches = keyed("NOACare_168_Switching_Direction_Audit.csv", "Direction ID")
    ar = keyed("NOACare_Apixaban_Rivaroxaban_Original_Dose_Acceptance.csv", "Original row ID")
    de = keyed("Dabigatran_Edoxaban_Original_Dose_Backlog_Review.csv", "Original row")
    ddi = keyed(ddi_file, ddi_id)
    domains = [switches, ar, de, ddi]
    assert len(backlog) == len({row["ID"] for row in backlog}) == 208
    assert sum(map(len, domains)) == 208
    assert set().union(*domains) == {row["ID"] for row in backlog}
    fields = [
        "Acceptance status", "Verified scope", "Residual requirement",
        "Validation evidence", "Original entry closed"
    ]
    for row in backlog:
        key = row["ID"]
        closed = False
        if key in switches:
            item = switches[key]
            status, scope, residual, verification = (
                item["Current disposition"], item["Audit classification"],
                item["Remaining requirement"], item["Test evidence"]
            )
        elif key in ar:
            item = ar[key]
            status, scope, residual, verification = (
                item["Whole-row status"], item["Supported software scope"],
                item["Unresolved dependency or deliberate hold"], item["Test file"]
            )
            closed = status == "EXACT_SCOPED_SOFTWARE_ACCEPTANCE"
        elif key in de:
            item = de[key]
            status, scope, residual, verification = (
                item["Technical disposition"], item["Scope confirmed"], item["Residual"],
                "Dabigatran_Edoxaban_Executable_Traceability.csv"
            )
            if key == "DOSE-USA-Edoxaban-1":
                status = "Closed with explicit unsupported scope"
                verification = "FDA Savaysa §§1.1–1.2 and 2.2; eu-edoxaban-extended-candidate.test.mjs"
                closed = True
        else:
            item = ddi[key]
            status, scope, residual, verification = (
                item[ddi_status], item[ddi_scope], item[ddi_residual], ddi_file
            )
            closed = status in {"Software-verified within original defined scope", "Fail-closed safety gate software-verified"}
        assert status and scope and residual and verification, key
        row.update(dict(zip(fields, [status, scope, residual, verification, "yes" if closed else "no"])))
    with (EVIDENCE / "NOACare_Clinical_Closure_208_Row_Acceptance.csv").open("w", newline="", encoding="utf-8") as handle:
        out = csv.DictWriter(handle, base_fields + fields)
        out.writeheader()
        out.writerows(backlog)
    print(Counter((item["Domain"], item["Original entry closed"]) for item in backlog))
    print("Closures:", ", ".join(row["ID"] for row in backlog if row["Original entry closed"] == "yes"))


if __name__ == "__main__":
    import sys
    compile_review(*sys.argv[1:])
