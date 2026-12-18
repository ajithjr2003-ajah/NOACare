from pathlib import Path
import csv
from openpyxl import load_workbook

pilot = Path(__file__).resolve().parents[2]
book = load_workbook(pilot / "NOACare_Integrated_Validated_Clinical_Validation.xlsx")
sheet = book.active
assert sheet.max_row == 239
pradaxa = "https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf"
savaysa = "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66"
switch = "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610"


def add(case, product, scenario, expected, observed, label, url):
    sheet.append((case, product, scenario, expected, observed, label, url,
                  "Independent clinical review pending"))


add("DOSE-USA-Edoxaban-1", "FDA Savaysa",
    "Request separate extended recurrence regimen after prior VTE treatment.",
    "Suppress standalone extended pathway in USA product scope.",
    "DVT, PE and explicit extended inputs had no candidate and actionable=false.",
    "FDA §§1.1–1.2, 2.2", savaysa)
add("EU_PRADAXA_HIGH_BLEEDING_RISK", "EMA Pradaxa",
    "Documented high bleeding risk, explicit covered prescriber-selected reduced regimen.",
    "Assess 110 mg twice daily for eligible patients; preserve safety holds.",
    "110 mg candidate observed; absent attestation, wrong strength, bleeding or incomplete reconciliation held.",
    "EMA Annex I §4.2 adult dosing", pradaxa)
add("US_PRADAXA_TO_XARELTO_NVAF_SUBMITTED_PLAN", "FDA Pradaxa to Xarelto",
    "Verified adult NVAF on standard Pradaxa with CrCl above 30, confirmed target regimen and omitted next dose.",
    "Assess within 0–120 min of scheduled omitted dose with no overlap; hold otherwise.",
    "Both window boundaries passed; early/late plan blocked, ineligible source or target held, high DDI blocked.",
    "Pradaxa §2.2; Xarelto §§2.1, 2.3", switch)
add("DDI-008-FIXED-DOSE", "EMA Pradaxa",
    "Exact structured glecaprevir and pibrentasvir combination; compare partial ingredient resolution.",
    "Block confirmed combination; hold incomplete reconciliation.",
    "One contraindicated alert, no dosing candidate; one-ingredient input remained incomplete.",
    "EMA Annex I §§4.3, 4.5", pradaxa)
with (pilot / "evidence/NOACare_Xarelto_Rivaxa_Extended_Moderate_Renal_Traceability.csv").open(
    encoding="utf-8", newline=""
) as source:
    for row in csv.DictReader(source):
        add(row["Rule ID"], row["Brand/Region"], row["Required criteria"], row["Output"],
            "Scoped candidate observed; renal boundaries, evidence prerequisites, missing attestation, bleeding and DDI restrictions tested.",
            row["Official label and pages"], row["Source"])
assert sheet.max_row == 245
book.save(pilot / "NOACare_Clinical_Closure_Validation.xlsx")
print(f"{sheet.max_row - 1} scenarios")
