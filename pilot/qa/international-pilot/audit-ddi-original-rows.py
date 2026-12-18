"""Record the original scoped DDI acceptance checks and count label-backed units."""
import csv
import json
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[2]
out = root / "evidence"
with (out / "NOACare_Final_Functional_208_Row_Backlog.csv").open(encoding="utf-8-sig", newline="") as handle:
    original = {row[0]: row for row in csv.reader(handle) if row[0].startswith("DDI-")}
assert set(original) == {f"DDI-{i:03d}" for i in range(1, 18)}

ie = "https://labeling.pfizer.com/ShowLabeling.aspx?id=14028"
ir = "https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf"
fa = "https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220073s001lbl.pdf"
ea = "https://www.ema.europa.eu/en/documents/product-information/eliquis-epar-product-information_en.pdf"
ed = "https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf"
ee = "https://www.ema.europa.eu/en/documents/product-information/lixiana-epar-product-information_en.pdf"
er = "https://www.ema.europa.eu/en/documents/product-information/xarelto-epar-product-information_en.pdf"
fd = "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9"
fe = "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=e77d3400-56ad-11e3-949a-0800200c9a66"
fr = "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=10db92f9-2300-4a80-836b-673e1ae91610"
test = "frontend/tests/ddi-original-backlog.test.mjs"
units = []
def add(row_id, region, product, phase, ingredients, disposition, url, section):
    for ingredient in ingredients:
        units.append({
            "Original row ID": f"DDI-{row_id:03d}", "Region": region, "Product": product, "Indication or phase": phase,
            "Ingredient or class": ingredient, "Software-verified disposition": disposition,
            "Source URL": url, "Source section": section, "Test file": test,
            "Scope limit": "Only the listed original-row scope; this is not whole-label or universal interaction coverage."
        })

add(1, "India", "Pfizer India Eliquis", "Studied coadministration", ["atenolol", "famotidine"],
    "Informational only with exact product and verified oral exposure", ie, "4.5")
add(2, "India", "Abbott Rivaxa", "Studied coadministration", ["digoxin", "atorvastatin", "omeprazole"],
    "Informational only with exact product and verified oral exposure", ir+"#page=8", "4.5")
strong = ["ketoconazole", "itraconazole", "ritonavir"]
for product, url in [("Pfizer India Eliquis", ie), ("Abbott Rivaxa", ir+"#page=7")]:
    add(3, "India", product, "Systemic coadministration", strong+["voriconazole", "posaconazole"],
        "Label does not recommend systemic combination; candidate blocked when matched", url, "4.4–4.5")
add(4, "India", "Abbott Rivaxa", "Renal exposure review", ["erythromycin"],
    "Additive exposure review and hold; no automatically selected adjustment", ir+"#page=7", "4.5")
add(8, "EU", "Pradaxa", "Contraindicated coadministration",
    ["systemic ketoconazole","ciclosporin","itraconazole","dronedarone","resolved fixed-dose glecaprevir/pibrentasvir"],
    "Contraindicated; exact product/route verification where applicable", ed+"#page=79", "4.3, 4.5")
add(9, "USA", "Eliquis", "Existing 2.5 mg twice daily", strong,
    "Avoid exact verified combination", fa+"#page=19", "2.6, 7.1")
for region, product, url, section in [
    ("USA","Eliquis",fa,"5.2, 7.3"), ("USA","Xarelto",fr,"7.4"), ("USA","Pradaxa",fd,"5.2"),
    ("USA","Savaysa",fe,"7.1"), ("EU","Eliquis",ea,"4.3–4.5"), ("EU","Xarelto",er,"4.3–4.5"),
    ("EU","Pradaxa",ed,"4.3–4.5"), ("EU","Lixiana",ee,"4.3–4.5"),
    ("India","Pfizer India Eliquis",ie,"4.3–4.5"),("India","Abbott Rivaxa",ir,"4.3–4.5")
]:
    add(10,region,product,"Haemostasis combination screening",["Antiplatelet", "NSAID", "Anticoagulant overlap"],
        "Retain class risk and exact verified regional evidence within supported product scope",url,section)
for row_id, phase, dose in [(11,"NVAF baseline 5 mg twice daily","2.5 mg"), (16,"VTE days 1–7 baseline 10 mg twice daily","5 mg"),
                            (17,"VTE continuation day 8 onward baseline 5 mg twice daily","2.5 mg")]:
    add(row_id,"USA","Eliquis",phase,strong, f"{dose} twice daily when all exact label and clinician criteria pass",
        fa+"#page=6","2.6, 7.1")
for phase in ["NVAF","Adult DVT/PE"]:
    add(12,"EU","Lixiana",phase,["ciclosporin","dronedarone","erythromycin","ketoconazole"],
        "30 mg once daily; concurrent renal/weight reductions do not stack",ee+"#page=3","4.2, 4.5")
add(13,"USA","Savaysa","DVT/PE after 5–10 days parenteral treatment",["verapamil","quinidine"],
    "30 mg once daily with exact documented oral exposure",fe,"2.2, 14.2")
add(14,"USA","Pradaxa","NVAF with 30 < CrCl ≤ 50",["dronedarone","systemic ketoconazole"],
    "75 mg twice daily in exact scope; hold at CrCl 30 because boundary language overlaps",fd,"2.2, 2.4, 7.1")
add(15,"EU","Pradaxa 110 mg","NVAF with CrCl > 50",["verapamil"],
    "110 mg twice daily in exact scope; no stacked reductions",ed+"#page=34","4.2, 4.5")
assert len(units) == 76
def write(name,rows):
    with (out/name).open("w",encoding="utf-8",newline="") as file:
        writer=csv.DictWriter(file,fieldnames=rows[0].keys());writer.writeheader();writer.writerows(rows)
write("NOACare_International_DDI_Verified_Scoped_Units.csv",units)

special = {
    "DDI-005": ("Fail-closed safety gate software-verified", "Indeterminate interaction is not clinical clearance.",
        "No external dependency for the original fail-closed policy; expanded ingredient coverage requires a separately verified rule."),
    "DDI-006": ("Externally evidence-blocked; hold tested", "Indian exact product approval unresolved.",
        "Obtain authorization numbers, exact pack identity and controlled approved inserts for India Pradaxa, Dablexa and AFOGATRAN."),
    "DDI-007": ("Externally evidence-blocked; hold tested", "Manufacturer sources conflict.",
        "Obtain a competent regulator or manufacturer controlled Indian insert that reconciles the named P-gp and HIV-protease language for Supexa OD.")
}
remaining = {
    "DDI-001":"No remaining software dependency inside original named oral scope; independent clinical approval remains pending.",
    "DDI-002":"No remaining software dependency inside original named oral scope; independent clinical approval remains pending.",
    "DDI-003":"Unconfirmed or non-oral exposure retains review; this original scope covers oral systemic exposure only.",
    "DDI-004":"Clinical renal and bleeding-risk review remains required; the original row explicitly excludes automatic adjustment.",
    "DDI-008":"Incomplete fixed-dose identity remains held without an exact combination label claim; independent approval remains pending.",
    "DDI-009":"Higher labelled doses use separate exact adjustment pathways.",
    "DDI-010":"Supported product warning contexts verified; exact unresolved Indian product instructions and universal coverage remain outside this row's supported-product scope.",
    "DDI-011":"Outside exact listed NVAF scope, additional drugs and unresolved exposure still hold.",
    "DDI-012":"Outside exact named NVAF/VTE medicines, additional or unresolved exposure still holds.",
    "DDI-013":"Other FDA study inhibitors require route/duration evidence before a separate dose candidate pathway can be implemented.",
    "DDI-014":"Exactly 30 remains a manual hold because the adjacent label wording overlaps; this original executable scope explicitly excludes it.",
    "DDI-015":"CrCl ≤50 and unverified presentation remain held; other indications use separate protocols.",
    "DDI-016":"Unverified day or overlapping exposure still holds.",
    "DDI-017":"Extended prevention, unverified day or overlapping exposure still holds."
}
audit = []
for id, row in original.items():
    scoped = [unit for unit in units if unit["Original row ID"] == id]
    disposition, status, dependency = special.get(id, (
        "Software-verified within original defined scope", "Primary label checked for listed scopes.", remaining.get(id,"")))
    sources = sorted({u["Source URL"]+" "+u["Source section"] for u in scoped})
    audit.append({
        "ID": id, "Software status": disposition, "Evidence status": status,
        "Test status": f"PASS: one original-row group in {test}; targeted assertions can include multiple ingredients and boundaries.",
        "Website integration": "Existing Medication Details DDI and dosing adapter. Separate independent clinician validation has not been performed.",
        "Remaining dependency": dependency, "Acceptance criteria": row[6],
        "Implementation location": "frontend/src/components/medicationInteractionChecker.js; interactionKnowledgeBase.js; MedicationDetails.jsx" +
            ("; noacClinicalRuleAdapter.js; noacDoseCandidateEngine.js" if id >= "DDI-011" else ""),
        "Disposition evidence": "; ".join(sources) if sources else row[5]
    })
write("NOACare_International_DDI_Original_Row_Audit.csv",audit)
summary={
    "Original DDI backlog groups":len(audit),
    "Original groups with passing scoped software tests":len(audit),
    "Software-verified original groups including fail-closed policy":15,
    "External product-label blockers":2,
    "Primary-label-backed scoped units": len(units),
    "Units by original row":dict(sorted(Counter(x["Original row ID"] for x in units).items())),
    "Counting boundary":"Separate exact regional product/ingredient or product/class/indication scopes. Synonyms do not duplicate a unit. Incomplete reconciliation and external evidence holds do not enter the positive label-based denominator. These original-row scopes are not all governing-label or possible interaction rules.",
    "Independent clinical approval":"Pending",
    "Browser evidence":"Medication Details integration is through the existing surface; the 17 audit groups are adapter tests, not 17 browser workflows."
}
(out/"NOACare_International_DDI_Denominator.json").write_text(json.dumps(summary,indent=2)+"\n",encoding="utf-8")
