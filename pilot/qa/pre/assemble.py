import csv,openpyxl,json,collections
from pathlib import Path
from openpyxl.styles import Font,PatternFill,Alignment
from openpyxl.utils import get_column_letter
p=Path('pilot/qa/pre')
def read(path):return list(csv.DictReader(path.open(encoding='utf-8-sig')))
w=openpyxl.load_workbook('pilot/Sprint_validation.xlsx')
cases=json.loads((p/'inputs.json').read_text())
results=read(p.parent/'sprint/switch-worklist-results.csv')
assert len(cases)==len(results)==84
s=w.create_sheet('Reviewer inputs')
s.append(['Execution row','Backlog','Indication','Dose inputs','Switching inputs','DDI inputs','Profile','Plan','Independent expectation','Actual review','Discrepancy and action','Reviewer / date'])
for i,(x,r) in enumerate(zip(cases,results),2):
 assert (x['backlogId'],x['indication'])==(r['Backlog ID'],r['Executed indication']) and r['Outcome']=='PASS'
 s.append([i,x['backlogId'],x['indication']]+[json.dumps(x['positive'][k],ensure_ascii=False) for k in ('dose','switching','ddi','productProfileOptions','submittedPlan')])
 for j,v in enumerate(r.values(),1):w['Execution results'].cell(i,j).value=v
s.freeze_panes='D2';s.auto_filter.ref=s.dimensions
for j in range(1,13):s.column_dimensions[get_column_letter(j)].width=67 if 4<=j<=8 else 24
for row in s:
 s.row_dimensions[row[0].row].height=330 if row[0].row>1 else 42
 for c in row:
  c.alignment=Alignment(vertical='top',wrap_text=True)
  if c.row==1:c.font=Font(color='FFFFFF',bold=True);c.fill=PatternFill('solid',fgColor='124955')
w.save('pilot/PrePilot_Validation.xlsx')
ledger=read(p.parent/'sprint/ledger.csv')
for r in ledger:
 id=r['ID']
 r['Prepilot delta']={'SW-USA-Apixaban-Warfarin':'Clinician range cessation checkpoint only / switch.md','DOSE-EU-Dabigatran-2':'Older adult single oral verapamil VTE / dabi.md','DOSE-INDIA-Apixaban-2':'Confirmed oral clarithromycin only / ddi.md'}.get(id,'Retain existing adjudication')
 if id.startswith(('DOSE-EU-Rivaroxaban','DOSE-INDIA-Rivaroxaban')):r['Prepilot delta']='First postoperative severe-renal subgroups / riva.md. Other scope unchanged'
with (p/'acceptance.csv').open('w',newline='') as f:
 out=csv.DictWriter(f,fieldnames=ledger[0]);out.writeheader();out.writerows(ledger)
ddi=read(p/'ddi-reconciled.csv')
print(len(ddi),collections.Counter((r['Region'],r['Product']) for r in ddi))
