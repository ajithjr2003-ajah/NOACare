"""Compute the reproducible coverage denominators supported by the registries."""
from collections import Counter
from pathlib import Path
import csv
import json

evidence = Path(__file__).resolve().parents[2] / "evidence"


def read(name):
    with (evidence / name).open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


regimens = read("NOACare_Eliquis_Xarelto_Rivaxa_Adult_Regimen_Denominator.csv")
partners = read("Dabigatran_Edoxaban_Adult_Denominator_Audit.csv")
probes = read("NOACare_Pilot_DDI_Executable_Probe_Matrix.csv")
switches = read("NOACare_168_Regional_Switching_Pathways.csv")
acceptance = read("NOACare_Clinical_Closure_208_Row_Acceptance.csv")
assert len(regimens) == len({r["Regimen pathway ID"] for r in regimens}) == 64
assert len(partners) == len({(r["Drug"], r["Region"]) for r in partners}) == 6
assert len({(r["Drug"], r["Region"]) for r in regimens}) == 6
assert len(probes) == len({(r["Drug"], r["Region"], r["Indication"]) for r in probes}) == 24
assert len(switches) == len({(r["Region"], r["From"], r["To"]) for r in switches}) == 168
assert len(acceptance) == len({r["ID"] for r in acceptance}) == 208
n = sum(int(r["Number of canonical ingredient probes"]) for r in probes)
completed = sum(int(r["Screen completed"]) for r in probes)
incomplete = sum(int(r["Screen incomplete"]) for r in probes)
assert n == completed + incomplete
result = {
    "Dosing": {
        "Named adult regimen episodes for the six apixaban or rivaroxaban product-region pairs": len(regimens),
        "Episode states": Counter(row["State"] for row in regimens),
        "Dabigatran or edoxaban product-region indication-family reviews": len(partners),
        "Comprehensive actionable adult dosing rule denominator": None
    },
    "DDI": {
        "Fixed-context software probes": n,
        "Primary-label-backed units in original DDI row scopes": len(read("NOACare_International_DDI_Verified_Scoped_Units.csv")),
        "Probes completing screening": completed,
        "Probes requiring more information": incomplete,
        "Comprehensive clinical DDI denominator": None
    },
    "Switching direction dispositions": Counter(row["Evidence disposition"] for row in switches),
    "Original backlog rows": len(acceptance),
    "Whole original row software or unsupported-scope closures": [
        r["ID"] for r in acceptance if r["Original entry closed"] == "yes"
    ]
}
with (evidence / "NOACare_Clinical_Closure_Coverage_Denominators.json").open("w",encoding="utf-8") as f:
    json.dump(result, f, indent=2)
    f.write("\n")
print(json.dumps(result, indent=2))
