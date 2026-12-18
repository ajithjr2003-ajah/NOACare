"""Reconcile the persisted 168-direction inventory against the runtime exporter."""
from collections import Counter
from csv import DictReader, DictWriter
from io import StringIO
from pathlib import Path
from subprocess import run

PILOT = Path(__file__).resolve().parents[2]
REGISTRY = PILOT / 'evidence' / 'NOACare_168_Regional_Switching_Pathways.csv'
EXPORTER = PILOT / 'qa' / 'integrated-engine' / 'export-switching-coverage.mjs'
AUDIT = PILOT / 'evidence' / 'NOACare_168_Switching_Direction_Audit.csv'

COMPLETE = 'Complete submitted plan in listed indication scope'
PARTIAL = 'Partial executable criterion'
DOCUMENTARY = 'Conditional reference'
UNSUPPORTED = 'Unsupported'
UNRESOLVED = 'Unresolved evidence'


def key(row):
    return row['Region'], row['From'], row['To']


with REGISTRY.open(newline='', encoding='utf-8') as matrix:
    persisted = list(DictReader(matrix))
runtime = list(DictReader(StringIO(run(
    ['node', str(EXPORTER)], check=True, capture_output=True, text=True
).stdout)))
runtime_by_direction = {key(row): row for row in runtime}
assert len(persisted) == len(runtime) == len(runtime_by_direction) == 168
assert len({key(row) for row in persisted}) == 168
assert Counter(row['Region'] for row in persisted) == {'USA': 56, 'EU': 56, 'INDIA': 56}


def acceptance_scope(row):
    scopes = row['Complete indication scopes'].lower()
    return ('nvaf' in scopes, 'dvt/pe' in scopes)


INDIAN_PRODUCTS = {
    'Apixaban': 'Pfizer India Eliquis pack identity, locally authorized presentation and applicable indication',
    'Rivaroxaban': 'Abbott Rivaxa pack identity and locally authorized presentation for the actual indication',
    'Dabigatran': 'current locally approved insert and pack authorization for the named Pradaxa, Dablexa or AFOGATRAN product',
    'Edoxaban': 'controlled current Supexa OD insert and authoritative reconciliation of the conflicting dose and interaction instructions',
    'Fondaparinux': 'exact locally authorized fondaparinux treatment product, strength, route, indication and renal limits',
    'LMWH': 'named locally authorized LMWH ingredient and pack, therapeutic or prophylactic indication, last dose and renal/weight-adjusted schedule',
    'UFH': 'locally authorized UFH formulation, concentration, route, infusion versus intermittent use and the documented administration record',
    'Warfarin': 'locally authorized warfarin regimen, indication, last administration and contemporaneous INR record'
}
VKA_MODES = {
    'warfarinBridge': ('Verify a prescriber-authored VKA/parenteral regimen and route-specific therapeutic monitoring. '
                       'No autonomous dose. For edoxaban oral overlap, document the adjusted outgoing dose, serial INR and stable cessation endpoint.'),
    'warfarinRenal': ('Verify unrounded Cockcroft–Gault CrCl, the applicable renal-dependent VKA lead time, actual serial INR and appropriate cessation. '
                      'Prescriber must verify the authored warfarin regimen and interpret INR interference from residual dabigatran.'),
    'warfarinEliquis': ('Verify actual co-therapy, pre-dose INR after the appropriate overlap, serial monitoring and exact cessation. '
                         'Prescriber must verify the authored warfarin regimen and clinically adequate anticoagulation.'),
    'warfarinXarelto': ('Verify actual co-therapy, pre-dose INR with the product-specific elapsed-time requirement, stable endpoint and subsequent INR. '
                         'Prescriber must verify the authored warfarin regimen and continued anticoagulation.')
}


def particular_vka_requirement(row):
    identifier = row['New label rule ID']
    if identifier == 'US_ELIQUIS_TO_VKA_BRIDGE':
        return ('Bridge cessation compares a verified post-initiation INR against clinician-authored bounds, '
                'with explicitly confirmed sample reliability and documented follow-up. The clinician must '
                'independently choose the VKA and bridge regimens, determine the acceptable range and review bleeding risk.')
    if identifier in ('US_SAVAYSA_TO_VKA_BRIDGE', 'EU_LIXIANA_TO_VKA_BRIDGE'):
        return ('Bridge initiation now has a submitted cessation checkpoint for documented stable INR ≥2 and '
                'continued VKA monitoring. The responsible clinician must author and verify the VKA and '
                'parenteral regimens, confirm INR stability, and independently assess interactions and bleeding risk. '
                'The oral overlap option remains a separate partial check.')
    if 'RENAL' in identifier:
        mode = 'warfarinRenal'
    elif 'ELIQUIS' in identifier and identifier.endswith('_INR'):
        mode = 'warfarinEliquis'
    elif ('XARELTO' in identifier and identifier.endswith('_INR')) or 'RIVAXA_TO_VKA_INR' in identifier:
        mode = 'warfarinXarelto'
    else:
        mode = 'warfarinBridge'
    return VKA_MODES[mode]


def particular_parenteral_requirement(origin, target, identifier):
    timing = ('the EMA adult NVAF/DVT/PE interval of at least 12 hours with current CrCl ≥30 mL/min'
              if identifier == 'EU_PRADAXA_PARENTERAL' else
              'the label renal-dependent interval after the last dabigatran dose' if 'PRADAXA' in identifier else
              'the label next-dose timing relative to the documented scheduled outgoing administration')
    if target == 'UFH':
        regimen = ('Confirm exact independently prescribed IV UFH regimen, indication, bolus decision, '
                   'concentration/rate, monitoring assay and first reassessment time.')
    else:
        regimen = ('Confirm exact independently prescribed LMWH ingredient, therapeutic versus prophylactic '
                   'intent, renal/weight-based dose and schedule, and first reassessment.')
    return f'For {origin} to {target}, verify {timing}, no unintended overlap or coverage gap. {regimen}'


def local_india_gap(origin, target):
    eligibility = f'Outgoing: {INDIAN_PRODUCTS[origin]}. Incoming: {INDIAN_PRODUCTS[target]}. '
    if target == 'Warfarin':
        direction = ('Need direction-specific overlap or bridging, when to measure INR relative to both doses, '
                     'cessation endpoint and a dated local monitoring plan.')
    elif origin == 'Warfarin':
        direction = 'Need an approved direction-specific INR threshold and a contemporaneous INR before target eligibility can be evaluated.'
    elif origin == 'UFH' and target == 'Apixaban':
        direction = ('Pfizer India §4.2 has general next-scheduled-dose/no-overlap language. '
                     'It does not establish an initiation time after stopping a continuous UFH infusion in this scope.')
    elif 'Fondaparinux' in (origin, target) and ('Apixaban' in (origin, target) or 'Rivaroxaban' in (origin, target)):
        direction = ('Available Pfizer India Eliquis or Abbott Rivaxa §4.2 describes class-level parenteral wording. '
                     'Need verified applicability to the specific local fondaparinux product, treatment phase, renal status, '
                     'dosing schedule and no overlap.')
    elif target in ('UFH', 'LMWH', 'Fondaparinux'):
        direction = 'Need same-indication direction-specific timing, independently authored injectable dose and monitoring.'
    elif origin in ('UFH', 'LMWH', 'Fondaparinux'):
        direction = 'Need same-indication direction-specific source cessation/omission, target initiation window and required therapeutic lead-in.'
    else:
        direction = 'Need an exact local oral-to-oral timing policy with next source dose, appropriate target phase and no unintended overlap.'
    return eligibility + direction


audit = []
for row in persisted:
    reg, origin, target = key(row)
    live = runtime_by_direction[(reg, origin, target)]
    status = row['Evidence disposition']
    assert status == live['Evidence disposition'], key(row)
    assert row['Executable criterion coverage'] == live['Executable criterion coverage'], key(row)
    assert acceptance_scope(row) == acceptance_scope(live), key(row)
    assert live['DVT default status'] == 'MANUAL_REVIEW_REQUIRED', key(row)
    assert all(row[col] == live[col] == 'false' for col in
               ('Automatic start time', 'Automatic dose', 'Automatic bridging')), key(row)
    scope_nvaf, scope_vte = acceptance_scope(row)
    mode = row['Executable criterion coverage']
    identifier = row['New label rule ID']
    secondary_source = ''
    if status == COMPLETE:
        audit_group = 'Clinician-submitted plan checks'
        unresolved = ('No automated treatment order. Verify exact products, indication, source timing/cessation, '
                      'target dose, DDI, and follow-up. Outside the listed indications a full plan is unavailable. '
                      'Independent clinical approval remains pending.')
        primary_review = ('FDA Pradaxa §2.2 and FDA Xarelto §2.3 directly checked for this submitted plan.'
                          if (reg, origin, target) == ('USA', 'Dabigatran', 'Rivaroxaban') else
                          'Regional primary label mapped; independent clinical validation has not been inferred from software tests.')
        if (reg, origin, target) == ('USA', 'Dabigatran', 'Rivaroxaban'):
            secondary_source = 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=ba74e3cd-b06f-4145-b284-5fd6b84ff3c9'
        tests = 'warfarinToNoacPlanReview.test.mjs; test-switching-coverage-matrix.mjs'
    elif status == PARTIAL:
        primary_review = 'A label criterion is mapped. This is not a verified complete treatment plan.'
        if target == 'Warfarin' and '_INR' not in mode:
            audit_group = 'VKA initiation, overlap or cessation'
            unresolved = particular_vka_requirement(row)
            tests = 'warfarinTransitionReview.test.mjs (scope depends on criterion); test-switching-coverage-matrix.mjs'
            if identifier == 'US_ELIQUIS_TO_VKA_BRIDGE':
                primary_review = ('FDA Eliquis §2.5 checked directly for next-dose initiation and INR-dependent '
                                  'cessation. Acceptable INR range and sample reliability are clinician-authored.')
            if identifier in ('US_SAVAYSA_TO_VKA_BRIDGE', 'EU_LIXIANA_TO_VKA_BRIDGE'):
                primary_review = ('Savaysa §2.4 or Lixiana §4.2 Table 2 directly checked for next-dose parenteral/VKA '
                                  'initiation and parenteral cessation once stable INR ≥2. No weight-based or INR-titrated regimen generated.')
        elif '_INR' in mode:
            audit_group = 'INR threshold only'
            unresolved = ('Needs full indication and phase-specific target assessment and review of active bleeding, '
                          'interactions, source history, contemporaneous INR, target regimen and follow-up.')
            tests = 'test-anticoagulantSwitchRules.mjs / euLixianaInrAssessment.test.mjs (scoped boundaries); test-switching-coverage-matrix.mjs'
        else:
            audit_group = 'Switch timing criterion only'
            if identifier == 'EU_PRADAXA_PARENTERAL':
                primary_review = ('EMA Pradaxa §4.2 adult NVAF/DVT/PE timing and §4.3 severe renal impairment restriction '
                                  'checked directly. The orthopedic interval is outside this assessed scope.')
            unresolved = (particular_parenteral_requirement(origin, target, identifier) if target in ('UFH', 'LMWH') else
                          'Needs verified source treatment, target phase and renal dosing, and interaction/monitoring review.')
            tests = 'warfarinTransitionReview.test.mjs / test-closure-switching.mjs (scoped timelines); test-switching-coverage-matrix.mjs'
    elif status == DOCUMENTARY:
        audit_group = 'Conditional reference only'
        primary_review = 'Documentary label reference, with no patient-specific criterion evaluation.'
        unresolved = 'Map exact product, indication and direction-specific criterion, then validate the full submitted-plan workflow.'
        tests = 'test-switching-coverage-matrix.mjs (fail-closed default)'
    elif status in (UNSUPPORTED, UNRESOLVED):
        audit_group = 'Local product or direction evidence unresolved' if status == UNRESOLVED else 'No configured direction'
        primary_review = ('No applicable direction-specific primary evidence mapped. Operational status is a product '
                          'coverage limit, not a claim of clinical contraindication or impossibility.')
        unresolved = local_india_gap(origin, target) if status == UNRESOLVED and reg == 'INDIA' else row['Block condition or remaining clinical gap']
        if status == UNRESOLVED and reg == 'INDIA':
            if ('Apixaban' in (origin, target)) and (('Fondaparinux' in (origin, target)) or (origin == 'UFH' and target == 'Apixaban')):
                secondary_source = 'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=3'
            elif ('Rivaroxaban' in (origin, target)) and ('Fondaparinux' in (origin, target)):
                secondary_source = 'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf#page=3'
            if secondary_source:
                primary_review = 'Related local class-level label wording reviewed; it does not verify an executable exact product/direction workflow.'
        tests = 'test-switching-coverage-matrix.mjs (fail-closed default)'
    else:
        raise AssertionError(status)
    audit.append({
        'Direction ID': f'SW-{reg}-{origin}-{target}',
        'Region': reg, 'From': origin, 'To': target,
        'Current disposition': status, 'Audit classification': audit_group,
        'Full submitted NVAF plan in scope': str(scope_nvaf).lower(),
        'Full submitted adult DVT or PE plan in scope': str(scope_vte).lower(),
        'Executable criterion': mode,
        'Rule ID': identifier,
        'Primary source URL': row['Primary source'] or live['Primary source'],
        'Label section': row['Label section'] or live['Label section'],
        'Secondary or class-level evidence URL': secondary_source,
        'Evidence qualification': primary_review,
        'Runtime default': 'Holds without confirmed inputs; no order, start time, dose or bridge generated.',
        'Shared clock-change safety gate': (
            'Local timestamps near a clock change require offset verification for affected interval, bridge or follow-up checks.'
            if status in (COMPLETE, PARTIAL) else ''
        ),
        'Test evidence': tests,
        'Remaining requirement': unresolved,
        'Baseline remaining gap': row['Block condition or remaining clinical gap']
    })

with AUDIT.open('w', newline='', encoding='utf-8') as output:
    writer = DictWriter(output, fieldnames=list(audit[0]))
    writer.writeheader()
    writer.writerows(audit)
for status, count in sorted(Counter(row['Current disposition'] for row in audit).items()):
    print(f'{status}: {count}')
print('Verified 168 unique directional records with runtime classification, clinical scope and fail-closed defaults.')
