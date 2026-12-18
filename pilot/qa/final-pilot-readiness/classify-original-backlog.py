"""Build the original-scope ledger from the pinned release and current domain audits."""
from collections import Counter
from pathlib import Path
import csv
import json

EVIDENCE = Path(__file__).resolve().parents[2] / "evidence"

EVIDENCE_HOLD = "Dependent on external clinical evidence"
VALIDATION = "Dependent on independent clinical validation"
UNSUPPORTED = "Unsupported with documented justification"
CLOSED = "Closed under original acceptance criteria"


def read(name):
    with (EVIDENCE / name).open(newline="", encoding="utf-8-sig") as f:
        r = csv.DictReader(f)
        return r.fieldnames, list(r)


def index(name, key):
    _, rows = read(name)
    mapped = {r[key]: r for r in rows}
    assert len(mapped) == len(rows), name
    return mapped


fields, rows = read("NOACare_Clinical_Closure_208_Row_Acceptance.csv")
switches = index("NOACare_168_Switching_Direction_Audit.csv", "Direction ID")
dose_ar = index("NOACare_Apixaban_Rivaroxaban_Original_Dose_Acceptance.csv", "Original row ID")
dose_de = index("Dabigatran_Edoxaban_Original_Dose_Backlog_Review.csv", "Original row")
ddi = index("NOACare_International_DDI_Original_Row_Audit.csv", "ID")
assert len(rows) == len({r["ID"] for r in rows}) == 208
assert sum(map(len, [switches, dose_ar, dose_de, ddi])) == 208
assert set(switches) | set(dose_ar) | set(dose_de) | set(ddi) == {r["ID"] for r in rows}

new_fields = [
    "Readiness primary classification", "Readiness secondary dependency",
    "Current software coverage", "Exact remaining requirement", "Verification location",
    "Whole original entry accepted"
]
for row in rows:
    item = row["ID"]
    was_closed = row["Original entry closed"] == "yes"
    secondary = ""
    if item in switches:
        d = switches[item]
        status = d["Current disposition"]
        coverage = (f'{status}. {d["Audit classification"]}. '
                    f'NVAF in verified scope: {d["Full submitted NVAF plan in scope"]}; '
                    f'adult DVT/PE in verified scope: {d["Full submitted adult DVT or PE plan in scope"]}.')
        remaining, test = d["Remaining requirement"], d["Test evidence"]
        if status == "Unsupported":
            primary = UNSUPPORTED
        elif status == "Unresolved evidence":
            primary = EVIDENCE_HOLD
        elif status == "Partial executable criterion":
            primary = EVIDENCE_HOLD
            secondary = "Verify the applicable target regimen and operational monitoring standard before scope closure."
        else:
            primary = VALIDATION
            secondary = "Any indication beyond the software-verified scope requires separate evidence and acceptance."
    elif item in dose_ar:
        d = dose_ar[item]
        coverage, remaining, test = (
            d["Supported software scope"], d["Unresolved dependency or deliberate hold"], d["Test file"]
        )
        primary = EVIDENCE_HOLD
        secondary = "Independent clinical validation of any executable scope."
    elif item in dose_de:
        d = dose_de[item]
        coverage, remaining = d["Scope confirmed"], d["Residual"]
        test = "Dabigatran_Edoxaban_Executable_Traceability.csv and detailed regimen registry"
        primary = EVIDENCE_HOLD
        secondary = "Independent clinical validation of any executable scope."
    else:
        d = ddi[item]
        coverage, remaining = d["Software status"], d["Remaining dependency"]
        test = "NOACare_International_DDI_Original_Row_Audit.csv and ddi-original-backlog.test.mjs"
        primary = EVIDENCE_HOLD
    if was_closed:
        primary = CLOSED
    assert all((primary, coverage, remaining, test)), item
    row.update(dict(zip(new_fields, [primary, secondary, coverage, remaining, test, "yes" if was_closed else "no"])))

with (EVIDENCE / "NOACare_Final_Pilot_208_Entry_Acceptance.csv").open("w", encoding="utf-8", newline="") as f:
    writer = csv.DictWriter(f, fieldnames=fields + new_fields)
    writer.writeheader()
    writer.writerows(rows)

classifications = Counter(r[new_fields[0]] for r in rows)
assert sum(classifications.values()) == 208
assert classifications[CLOSED] == sum(r["Original entry closed"] == "yes" for r in rows)
print(json.dumps(classifications, indent=2))
