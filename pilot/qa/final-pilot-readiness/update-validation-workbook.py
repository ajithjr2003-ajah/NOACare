import csv
from pathlib import Path
from openpyxl import load_workbook

pilot = Path(__file__).resolve().parents[2]
book = load_workbook(pilot / "NOACare_Clinical_Closure_Validation.xlsx")
sheet = book.active
assert sheet.max_row == 245


def add(case, product, patient, expected, observed, source, url):
    sheet.append([case, product, patient, expected, observed, source, url,
                  "Independent clinical validation pending"])


with (pilot / "evidence/NOACare_Xarelto_NVAF_Severe_Renal_Traceability.csv").open(encoding="utf-8", newline="") as f:
    for r in csv.DictReader(f):
        add(r["Rule ID"], f'{r["Product"]}/{r["Region"]}', r["Required evidence and review"],
            r["Candidate output"],
            "Scoped candidate and boundary holds passed; absent surveillance, unstable renal function and dialysis held.",
            r["Source sections"], r["Official source"])

with (pilot / "evidence/NOACare_Switching_DDI_Rule_Traceability.csv").open(encoding="utf-8", newline="") as f:
    for r in csv.DictReader(f):
        if r["Rule identifier"] in {"US_SAVAYSA_TO_VKA_BRIDGE", "EU_LIXIANA_TO_VKA_BRIDGE"}:
            add(r["Rule identifier"] + "_CESSATION", r["Brand"],
                "Submitted parenteral option with verified actual start, source dose omission, timed INR and proposed cessation.",
                "Assess cessation after documented stable INR at least 2; continue VKA monitoring and clinician review.",
                "Matching checkpoint passed; early cessation, unreliable chronology and unstable INR held. Output stayed non-actionable.",
                r["Section"], r["Official URL"])

add("EU_PRADAXA_LOW_WEIGHT_SURVEILLANCE", "EMA Pradaxa", "Otherwise eligible adult at 49.99 kg and then at 50 kg.",
    "Add close surveillance below 50 kg without a weight-only dose change.",
    "Surveillance at 49.99 kg and absent weight-specific note at 50 kg; dose unchanged.",
    "EMA Annex I §§4.2, 4.4",
    "https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=76")
add("EU_LIXIANA_HEPATIC_MONITORING", "EMA Lixiana", "Otherwise eligible adult candidate.",
    "Baseline liver testing before treatment and periodic monitoring for courses beyond one year.",
    "Monitoring appeared without changing the eligible regimen; unresolved hepatic disease still held.",
    "EMA Annex I §§4.2, 4.4",
    "https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf#page=9")
assert sheet.max_row == 251
book.save(pilot / "NOACare_Final_Pilot_Validation.xlsx")
print("250 software validation scenarios")
