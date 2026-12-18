from pathlib import Path
from zipfile import ZipFile
from collections import Counter
import csv, json
from openpyxl import load_workbook

pilot=Path('source/pilot'); ev=pilot/'evidence'; qa=pilot/'qa/targeted'
baseline=Path('systematic-deliverables/NOACare_Systematic_Clinical_Closure.zip')
def read(name):
    return list(csv.DictReader(old.read('pilot/evidence/'+name).decode().splitlines()))
def write(name,rows):
    with (ev/name).open('w', newline='') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0]); writer.writeheader(); writer.writerows(rows)
EMA='https://www.ema.europa.eu/en/documents/product-information/'
pradaxa=EMA+'pradaxa-epar-product-information_en.pdf#page=74'
lixiana=EMA+'lixiana-epar-product-information_en.pdf#page=4'
scope='Adult NVAF, active DVT/PE and eligible extended recurrence prevention in assessed scopes'
refs=[
 ('DABIGATRAN_EU_INDIVIDUALIZED_AGE','DOSE-EU-Dabigatran-1','Dosing','Pradaxa',scope,'Age 75–79, CrCl ≥30, verify strength and individualized selection; established screens apply','Compare prescriber-selected 110 or 150 mg twice daily','EMA Pradaxa §4.2 Table 1, PDF pp. 74–76',pradaxa,'eu-dabigatran-candidate.test.mjs','Medication combinations and other individualized populations require separate review'),
 ('DABIGATRAN_EU_INDIVIDUALIZED_RENAL','DOSE-EU-Dabigatran-1','Dosing','Pradaxa',scope,'CrCl 30–50; reduced dose under age 75 requires explicit high bleeding risk confirmation; age ≥80 requires 110 mg strength','150 mg twice daily, or verified eligible 110 mg twice daily; below CrCl 30 blocked','EMA Pradaxa §4.2 Table 1 and renal impairment, PDF pp. 74–76',pradaxa,'eu-dabigatran-candidate.test.mjs','Coadministration with medicines remains held in the new individualized pathway'),
 ('DABIGATRAN_EU_INDIVIDUALIZED_VTE','DOSE-EU-Dabigatran-1','Dosing','Pradaxa','Active DVT/PE and extended recurrence prevention','Before active treatment, documented parenteral lead-in ≥5 days. For extended prevention, documented prior completed treatment. Verify reduced VTE dose evidence separately.','Hold unmet prerequisites; show the PK/PD limitation for a matched reduced VTE dose','EMA Pradaxa §4.2 Tables 1 and 2, PDF pp. 74–75',pradaxa,'eu-dabigatran-candidate.test.mjs','Individual clinician validation and independent sign-off'),
 ('EU_LIXIANA_UFH_NVAF_PLAN','SW-EU-UFH-Edoxaban','Switching','Lixiana','Adult NVAF','Verified continuous IV infusion cessation, no overlap, 4 hours from documented actual stop, eligible dose, DDI screen and planned follow-up','Compare submitted plan; hold for missing details or block timing mismatch','EMA Lixiana §4.2 Table 2, PDF p. 4',lixiana,'warfarinToNoacPlanReview.test.mjs','Integrated VTE and parenteral lead-in plan verification pending'),
 ('EU_LIXIANA_LMWH_NVAF_PLAN','SW-EU-LMWH-Edoxaban','Switching','Lixiana','Adult NVAF','Verified LMWH, source regimen and next scheduled injection; no overlap, eligible dose, DDI screen and planned follow-up','Compare submitted plan; hold for missing details or block timing mismatch','EMA Lixiana §4.2 Table 2, PDF p. 4',lixiana,'warfarinToNoacPlanReview.test.mjs','Integrated VTE and parenteral lead-in plan verification pending')
]
with ZipFile(baseline) as old:
    sw=read('NOACare_168_Regional_Switching_Pathways.csv')
    dose=read('NOACare_12_Drug_Region_Clinical_Coverage.csv')
    ddi=read('NOACare_Systematic_DDI_Coverage.csv')
    backlog=read('NOACare_Systematic_208_Row_Backlog.csv')
    atomic=read('NOACare_Atomic_Clinical_Rule_Registry.csv')
    trace=read('NOACare_Clinical_Evidence_Traceability_Matrix.csv')
for r in sw:
    if r['Region']=='EU' and r['From'] in ('LMWH','UFH') and r['To']=='Edoxaban':
        r.update({'Evidence disposition':'Complete submitted plan in listed indication scope',
                  'Complete indication scopes':'Adult NVAF','Operational status':'Complete NVAF submitted plan; clinician authorization required',
                  'Block condition or remaining clinical gap':'VTE remains partial; missing or conflicting plan or dose inputs hold or block.',
                  'New label rule ID':f"EU_LIXIANA_{r['From']}_NVAF_PLAN",'Primary source':lixiana})
for r in dose:
    if (r['Region'],r['Drug'])==('EU','Dabigatran'):
        r['Executable dose scope (clinician review)']+='; prescriber-submitted, individualized age 75–79 or CrCl 30–50 adult plan with explicit review and reconciled empty medication list'
        r['Unresolved or held']='Below 30 mL/min contraindicated; unverified strength, co-medications in the individualized branch, and unresolved hepatic, bleeding or indication findings hold.'
    if (r['Region'],r['Drug'])==('EU','Edoxaban'):
        r['Switching handling']+='; adult NVAF submitted UFH and LMWH to Lixiana plans'
for r in ddi:
    r['Implementation review']='USA/EU Eliquis pair evidence shares one product/ingredient/route registry with modifier eligibility. Existing supported product rules retained.'
for r in backlog:
    r['Targeted completion status']=('Partially implemented; original scope remains open' if r['ID'] in {v[1] for v in refs}
        else 'Unsupported baseline classification; independent recheck pending' if r['Disposition']=='Unsupported'
        else 'Original scope remains open; baseline disposition retained')
    if r['ID'] in {v[1] for v in refs}:
        r['Run disposition']='Newly implemented and tested in listed subscopes'
        r['Verification this run']='Reviewed primary EMA label and executed targeted software tests'
        r['Remaining review']='; '.join(dict.fromkeys(v[-1] for v in refs if v[1]==r['ID']))
for rule,parent,domain,product,indication,criteria,expected,section,url,test,dependency in refs:
    atomic.append(dict(zip(atomic[0],[rule,parent,domain,'EU',product,indication,criteria,expected,url,
        'dabigatranDoseCandidateEngine.js / noacDoseCandidateEngine.js' if domain=='Dosing' else 'warfarinToNoacPlanReview.js / integratedSwitchingReview.js',
        test,'Executable in listed scope; software tests passed',dependency])))
    trace.append(dict(zip(trace[0],[rule,'EU','Dabigatran' if domain=='Dosing' else 'Edoxaban',product,indication,'EMA product information','EMA public document',
      section,criteria+' → '+expected,'Primary source reviewed; independent clinical sign-off pending',url,test])))
for r in atomic:
    if r['ID'] in ['SW-EU-UFH-Edoxaban-NVAF','SW-EU-LMWH-Edoxaban-NVAF']:
        r['Status']='Complete within specified scope'; r['Test']='warfarinToNoacPlanReview.test.mjs'
        r['Expected']='Complete submitted-plan assessment'; r['Evidence']=lixiana

assert len(backlog)==208 and len(sw)==168 and len(dose)==12
duplicated = Counter(r['ID'] for r in atomic)
for r in atomic:
    if duplicated[r['ID']] > 1: r['ID'] += '-' + r['Region']
assert len({r['ID'] for r in atomic})==len(atomic), Counter(r['ID'] for r in atomic).most_common(8)
print(Counter(r['Evidence disposition'] for r in sw))
print(Counter((r['Region'],s) for r in sw for s in ['nvaf','dvt/pe'] if s in r['Complete indication scopes'].lower()))
write('NOACare_168_Regional_Switching_Pathways.csv',sw)
write('NOACare_12_Drug_Region_Clinical_Coverage.csv',dose)
write('NOACare_Targeted_208_Row_Backlog.csv',backlog)
write('NOACare_Atomic_Clinical_Rule_Registry.csv',atomic)
write('NOACare_Clinical_Evidence_Traceability_Matrix.csv',trace)
write('NOACare_Targeted_DDI_Inventory.csv',ddi)

cases=[
 ['EMA-PRAD-AGE75','Pradaxa EU','Age 75 or 79; verified choice of 110 or 150 mg','Compare both verified strengths at twice daily; hold without selection','Both strengths matched at both ages; absent confirmation held','§4.2 Table 1, PDF p. 74',pradaxa],
 ['EMA-PRAD-RENAL30','Pradaxa EU','CrCl 29.99, 30 and 50 mL/min; age <75','Below 30 blocked. At 30 and 50 assess 150 mg BID, or 110 mg with high bleeding risk confirmed','Matched expected results; missing high bleeding risk confirmation held 110 mg','§4.2 renal impairment, PDF p. 76',pradaxa],
 ['EMA-PRAD-VTE','Pradaxa EU','Age 77, 110 mg, lead-in 4 vs 5 days, or extended prevention with prior treatment','4 days and missing prior treatment hold; otherwise compare verified dose and disclose PK/PD basis','Lead-in and prior treatment gates held; verified 110 mg matched and caveat displayed in result instructions','§4.2 Tables 1–2, PDF pp. 74–75',pradaxa],
 ['EMA-LIX-UFH','Lixiana EU','NVAF, UFH cessation 16:00; plan 19:59, 20:00 or 20:01','Exactly four hours eligible for submitted-plan review; mismatch blocked','Matched at 20:00; blocked at ±1 minute; missing follow-up, wrong strength or unconfirmed plan held','§4.2 Table 2, PDF p. 4',lixiana],
 ['EMA-LIX-LMWH','Lixiana EU','NVAF, LMWH omitted next dose 20:00; plans 19:59, 20:00 or 20:01','Exact next-dose time eligible; no overlap; mismatch blocked','Matched at 20:00; blocked at ±1 minute; high DDI blocked','§4.2 Table 2, PDF p. 4',lixiana],
]
base_cases=json.loads((pilot/'qa/systematic/label-derived-test-cases.json').read_text())
(qa/'label-derived-test-cases.json').write_text(json.dumps(base_cases+cases,indent=2,ensure_ascii=False)+'\n')
wb=load_workbook(pilot/'NOACare_Systematic_Clinical_Validation.xlsx'); sh=wb.active
for case in cases:
    sh.append(case+['Pending']); r=sh.max_row
    sh.cell(r,7).hyperlink=case[-1]; sh.cell(r,7).style='Hyperlink'
sh.auto_filter.ref=sh.dimensions
wb.save(pilot/'NOACare_Integrated_Clinical_Validation.xlsx')
