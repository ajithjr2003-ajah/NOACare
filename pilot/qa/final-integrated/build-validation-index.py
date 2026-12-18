from collections import Counter
from pathlib import Path
import csv

evidence = Path(__file__).resolve().parents[2] / "evidence"


def read(name):
    with (evidence / name).open(newline="", encoding="utf-8-sig") as handle:
        return list(csv.DictReader(handle))


catalogs = [
    ("Dosing product and phase", "NOACare_Eliquis_Xarelto_Rivaxa_Adult_Regimen_Denominator.csv",
     "Regimen pathway ID", ("Named product", "Population", "Phase"), "State", ("Official source", "Source sections"),
     ("Limitation or gate", "Test reference")),
    ("Dosing population", "Dabigatran_Edoxaban_Detailed_Regimen_Inventory.csv",
     None, ("Product", "Adult indication or phase", "Applicability criterion"), "Software status",
     ("Label",), ("Dose or disposition",)),
    ("Interaction", "NOACare_International_DDI_Verified_Scoped_Units.csv",
     "Original row ID", ("Product", "Indication or phase", "Ingredient or class"), "Software-verified disposition",
     ("Source URL", "Source section"), ("Scope limit", "Test file")),
    ("Switching", "NOACare_168_Switching_Direction_Audit.csv",
     "Direction ID", ("From", "To", "Audit classification"), "Current disposition",
     ("Primary source URL", "Label section"), ("Remaining requirement", "Test evidence"))
]
out = []
for domain, filename, id_field, scope, status, sources, boundaries in catalogs:
    for index, row in enumerate(read(filename), 2):
        combine = lambda keys: " | ".join(row[k] for k in keys if row[k])
        out.append([domain, row[id_field] if id_field else f"{filename}:{index}", row["Region"],
                    combine(scope), row[status], combine(sources), combine(boundaries), filename, index,
                    "", "", "", "Pending"])
with (evidence / "NOACare_Final_Integrated_Independent_Validation_Index.csv").open("w", newline="", encoding="utf-8") as f:
    writer = csv.writer(f)
    writer.writerow(["Domain", "Scope identifier", "Region", "Exact scope", "Software disposition", "Evidence",
                     "Review limits and existing tests", "Source registry", "CSV line", "Reviewer",
                     "Expected result before run", "Observed result and discrepancy", "Independent status"])
    writer.writerows(out)
print(Counter(row[0] for row in out))
backlog = read("NOACare_Pilot_Release_Candidate_208_Entry_Acceptance.csv")
assert len(backlog) == len({r["ID"] for r in backlog}) == 208
print(Counter(row["Readiness primary classification"] for row in backlog))
