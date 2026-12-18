from pathlib import Path
import csv, json
from zipfile import ZipFile
from collections import Counter
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment

pilot=Path('source/pilot')
e=pilot/'evidence'
q=pilot/'qa/systematic'
def read(name): 
    with (e/name).open() as f: return list(csv.DictReader(f))
def write(name, rows):
    with (e/name).open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0].keys()); w.writeheader(); w.writerows(rows)
with ZipFile('comprehensive-deliverables/NOACare_Comprehensive_Functional_Completion.zip') as baseline:
    for name in ['NOACare_168_Regional_Switching_Pathways.csv','NOACare_12_Drug_Region_Clinical_Coverage.csv','NOACare_Clinical_Evidence_Traceability_Matrix.csv']:
        (e/name).write_bytes(baseline.read(f'pilot/evidence/{name}'))
backlog=read('NOACare_Comprehensive_208_Row_Backlog.csv')
switches=read('NOACare_168_Regional_Switching_Pathways.csv')
dosing=read('NOACare_12_Drug_Region_Clinical_Coverage.csv')
trace=read('NOACare_Clinical_Evidence_Traceability_Matrix.csv')
ddi=read('NOACare_Product_Specific_DDI_Coverage.csv')
new={('USA','LMWH','Apixaban'),('USA','LMWH','Rivaroxaban'),('USA','UFH','Rivaroxaban'),
     ('EU','LMWH','Apixaban'),('EU','LMWH','Rivaroxaban'),('EU','UFH','Rivaroxaban'),('INDIA','LMWH','Apixaban')}
base_cases=json.loads((pilot/'qa/comprehensive/label-derived-test-cases.json').read_text())
cases=list(base_cases)
registry=[]
for row in switches:
    region, src, target=(row[k] for k in ['Region','From','To'])
    sid=f'SW-{region}-{src}-{target}'
    changed=(region,src,target) in new
    if changed:
        row['Complete indication scopes']='adult NVAF; '+row['Complete indication scopes']
        policy='Simultaneous stop and start' if src=='UFH' else '0–120 minutes before the omitted next LMWH dose' if target=='Rivaroxaban' else 'At the next scheduled LMWH dose, without overlap'
        title=f'{region} {src} to {target}: NVAF submitted plan and label timing boundaries'
        url=row['Primary source']
        cases.append([sid+'-NVAF',f'{region} | {target}',f'Adult NVAF, verified source and target, {src}, recorded follow-up and resolved DDI screen',
            f'{policy}. Hold for missing confirmations, mismatched dose or unresolved DDI. Obtain prescriber sign-off.',
            'Completed review at matching boundaries. Blocked one-minute timing mismatches. Held on missing source confirmation or high DDI alert.',row['Label section'],url])
        trace.append(dict(zip(trace[0], [sid+'-NVAF',region,target,'Eliquis' if target=='Apixaban' else 'Xarelto','Adult NVAF submitted transition plan',
          'Regional product prescribing information','See exact linked label',row['Label section'],policy,
          'Primary switching criterion checked; software integration tested; independent approval pending',url,'warfarinToNoacPlanReview.test.mjs'])))
        for suffix,criteria,result in [('timing','Verified administration schedule or infusion stop; proposed start time',policy),
            ('regimen','Regional branded adult NVAF candidate, product presentation and source details','Submitted dose and frequency match; confirmed food for Xarelto'),
            ('safety','Resolved DDI screen, no contraindication, source discontinuation confirmed, follow-up documented','Hold or block unsafe/incomplete assessments; clinician approval required')]:
            registry.append(dict(ID=f'{sid}-NVAF-{suffix}',Parent=sid,Domain='Switching',Region=region,Product=target,Indication='Adult NVAF',
              Criteria=criteria,Expected=result,Evidence=url,Implementation='warfarinToNoacPlanReview.js / integratedSwitchingReview.js',Test=title,Status='Executable and tested in this scope',Dependency='Independent clinical validation'))
    for indication, literal in [('NVAF','nvaf'),('Active DVT/PE','dvt/pe')]:
        scopes=row['Complete indication scopes'].lower()
        complete=literal in scopes
        registry.append(dict(ID=f'{sid}-{indication.replace(" ","-").replace("/","-")}',Parent=sid,Domain='Switching',Region=region,Product=f'{src} → {target}',Indication=indication,
         Criteria='Direction, product and indication separately assessed; see matrix',Expected='Complete submitted-plan assessment' if complete else 'Retain existing restriction, conditional reference or partial criterion',
         Evidence=row['Primary source'],Implementation='See switching criteria and scope gate',Test='See linked suite for changed scope' if changed else '',Status='Complete within specified scope' if complete else row['Evidence disposition'] if not row['Complete indication scopes'] else 'No complete assessment in this scope',
         Dependency='Independent clinical validation; remaining scopes reviewed separately' if complete else row['Block condition or remaining clinical gap']))
for row in backlog:
    if row['Domain']=='Switching':
        if tuple([row['Region'],*row['Scope'].split(' to ')]) in new:
            row['Run disposition']='Expanded to adult NVAF; original direction scope remains open'
            row['Verification this run']='Regional prescribing criterion and integrated NVAF test exercised'
        continue
    # Preserve the original scope until primary evidence can be split into individual criteria.
    registry.append(dict(ID=row['ID']+'-SCOPE',Parent=row['ID'],Domain=row['Domain'],Region=row['Region'],Product=row['Scope'],Indication='See original scope',
      Criteria=row['Scope'],Expected='Unresolved parts retain baseline disposition',Evidence=row['Evidence or evidence sought'],Implementation='See clinical coverage matrix',
      Test='',Status='Open parent scope; awaiting atomic breakdown',Dependency=row['Remaining review']))
for row in dosing:
    if any(region==row['Region'].upper() and target==row['Drug'] for region,_,target in new):
        additions=[src for region,src,target in sorted(new) if region==row['Region'].upper() and target==row['Drug']]
        row['Switching handling']+='; Adult NVAF submitted plan also tested from '+', '.join(additions)
assert len(backlog)==208 and len(switches)==168 and len({r['ID'] for r in registry})==len(registry)
write('NOACare_Systematic_208_Row_Backlog.csv',backlog)
dose_trace=read('NOACare_VTE_Dose_Rule_Traceability.csv')
for item in dose_trace:
    rule=item['Rule identifier']
    hits=[p.name for p in Path('source/frontend/src').rglob('*.js') if rule in p.read_text()]
    registry.append(dict(ID='LABEL-'+rule,Parent='',Domain='Dosing',Region=item['Region'],Product=item['Brand'],
      Indication=item['Indication'],Criteria=item['Exact criterion or disposition'],Expected=item['Exact criterion or disposition'],
      Evidence=item['Official URL'],Implementation='; '.join(hits),Test='Baseline trace status: '+item['Verification status'],
      Status='Mapped baseline label rule',Dependency='Independent mapping to original parent scope and case coverage'))
write('NOACare_Atomic_Clinical_Rule_Registry.csv',registry)
write('NOACare_Systematic_DDI_Coverage.csv',[{**row,'Adjustment policy routing':
    'Shared oral exposure policy for existing US Eliquis, US/EU Pradaxa, US Savaysa and EU Lixiana adjustment gates; no new ingredient authorization'} for row in ddi])
write('NOACare_168_Regional_Switching_Pathways.csv',switches)
write('NOACare_12_Drug_Region_Clinical_Coverage.csv',dosing)
write('NOACare_Clinical_Evidence_Traceability_Matrix.csv',trace)
(q/'label-derived-test-cases.json').write_text(json.dumps(cases,indent=2,ensure_ascii=False)+'\n')
wb=Workbook(); sh=wb.active; sh.title='Clinical scenarios'
sh.append(['Case ID','Product','Synthetic scenario','Expected result','Recorded result','Primary label location','Source URL','Independent sign-off'])
for c in cases: sh.append(c+['Pending'])
sh.freeze_panes='C2'; sh.auto_filter.ref=sh.dimensions
for cell in sh[1]:
    cell.fill=PatternFill('solid',fgColor='233B50'); cell.font=Font(color='FFFFFF',bold=True)
for key,width in zip('ABCDEFGH',[32,24,50,57,56,27,48,22]): sh.column_dimensions[key].width=width
for row in sh.iter_rows(min_row=2):
    for cell in row: cell.alignment=Alignment(vertical='top',wrap_text=True)
    sh.row_dimensions[row[0].row].height=60
    if str(row[6].value).startswith('http'): row[6].hyperlink=row[6].value; row[6].style='Hyperlink'
wb.save(pilot/'NOACare_Systematic_Clinical_Validation.xlsx')
print(len(registry),len(cases),Counter((r['Region'],s) for r in switches for s in ['nvaf','dvt/pe'] if s in r['Complete indication scopes'].lower()))
print(Counter(r['Evidence disposition'] for r in switches))
