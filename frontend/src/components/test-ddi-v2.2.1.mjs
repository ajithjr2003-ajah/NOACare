import assert from 'node:assert/strict';
import {
  analyzeNoacInteractions,
  mergeNoacAlerts
} from './medicationInteractionChecker.js';

const run = (overrides = {}) => analyzeNoacInteractions({
  anticoagulant: 'Edoxaban',
  medications: [{ name: 'verapamil' }],
  crcl: 65,
  indication: 'DVT',
  regulatoryRegion: 'USA',
  ...overrides
});

const find = (result, code) => result.alerts.find(alert => alert.code === code);

// 1. US DVT/PE: verapamil maps to the configured US VTE P-gp criterion.
{
  const result = run();
  const alert = find(result, 'EDOXABAN_PGP_INHIBITOR');
  assert.ok(alert, 'US VTE verapamil alert should be generated');
  assert.equal(alert.severity, 'high');
  assert.match(alert.explanation, /US SAVAYSA DVT\/PE label pathway/i);
}

// 2. US NVAF: do not transfer the VTE dose-reduction pathway.
{
  const result = run({ indication: 'NVAF' });
  const alert = find(result, 'EDOXABAN_PGP_INHIBITOR');
  assert.ok(alert, 'US NVAF verapamil review should be generated');
  assert.equal(alert.severity, 'warning');
  assert.match(alert.explanation, /US SAVAYSA NVAF/i);
}

// 3. EU named P-gp inhibitor: erythromycin is in the configured EU set.
{
  const result = run({
    regulatoryRegion: 'EU',
    indication: 'NVAF',
    medications: [{ name: 'erythromycin' }]
  });
  const alert = find(result, 'EDOXABAN_PGP_INHIBITOR');
  assert.ok(alert, 'EU erythromycin alert should be generated');
  assert.equal(alert.severity, 'high');
  assert.match(alert.explanation, /ciclosporin, dronedarone, erythromycin or ketoconazole/i);
}

// 4. EU verapamil: must not be treated as a named EU dose-reduction agent.
{
  const result = run({
    regulatoryRegion: 'EU',
    indication: 'NVAF',
    medications: [{ name: 'verapamil' }]
  });
  const alert = find(result, 'EDOXABAN_PGP_INHIBITOR');
  assert.ok(alert, 'EU verapamil review should be generated');
  assert.equal(alert.severity, 'warning');
  assert.match(alert.explanation, /do not require dose reduction/i);
}

// 5. India: retain local label verification rather than importing US/EU dose pathways.
{
  const result = run({
    regulatoryRegion: 'India',
    indication: 'DVT',
    medications: [{ name: 'verapamil' }]
  });
  const alert = find(result, 'EDOXABAN_PGP_INHIBITOR');
  assert.ok(alert, 'India edoxaban P-gp review should be generated');
  assert.equal(alert.severity, 'warning');
  assert.match(alert.explanation, /not been verified in this build/i);
}

// 6. US VTE clarithromycin is handled by the explicit exception pathway.
{
  const result = run({
    regulatoryRegion: 'USA',
    indication: 'PE',
    medications: [{ name: 'clarithromycin' }]
  });
  const alert = find(result, 'EDOXABAN_US_VTE_CLARITHROMYCIN_REVIEW');
  assert.ok(alert, 'US VTE clarithromycin-specific alert should be generated');
  assert.equal(alert.severity, 'high');
}

// 7. US NVAF clarithromycin must not be assigned the US VTE pathway.
{
  const result = run({
    regulatoryRegion: 'USA',
    indication: 'NVAF',
    medications: [{ name: 'clarithromycin' }]
  });
  const alert = find(result, 'EDOXABAN_CLARITHROMYCIN_REVIEW');
  assert.ok(alert, 'US NVAF clarithromycin review should be generated');
  assert.equal(alert.severity, 'review');
}

// 8. US VTE azithromycin is included in the configured P-gp list and VTE criterion.
{
  const result = run({
    regulatoryRegion: 'USA',
    indication: 'DVT',
    medications: [{ name: 'azithromycin' }]
  });
  const alert = find(result, 'EDOXABAN_PGP_INHIBITOR');
  assert.ok(alert, 'US VTE azithromycin alert should be generated');
  assert.equal(alert.severity, 'high');
}

// 9. Dabigatran US unsupported indication + P-gp inhibitor remains review-only.
{
  const result = analyzeNoacInteractions({
    anticoagulant: 'Dabigatran',
    medications: [{ name: 'dronedarone' }],
    crcl: 40,
    indication: 'LVT',
    regulatoryRegion: 'USA'
  });
  const alert = find(result, 'DABIGATRAN_PGP_INHIBITOR');
  assert.ok(alert, 'Dabigatran unsupported-indication P-gp review should be generated');
  assert.equal(alert.severity, 'review');
  assert.match(alert.explanation, /cannot be transferred to this indication/i);
}

// 10. Missing/unknown indication should not be silently treated as NVAF or VTE.
{
  const result = analyzeNoacInteractions({
    anticoagulant: 'Dabigatran',
    medications: [{ name: 'dronedarone' }],
    crcl: 40,
    indication: 'unmapped indication',
    regulatoryRegion: 'USA'
  });
  const alert = find(result, 'DABIGATRAN_PGP_INHIBITOR');
  assert.ok(alert);
  assert.equal(alert.severity, 'review');
}

// 11. Duplicate same medicine/mechanism alerts consolidate and preserve strongest severity.
{
  const general = [{
    severity: 'review',
    title: 'Rivaroxaban – strong P-gp/CYP inducer',
    medicine: 'rifampicin',
    code: 'RIFAMPICIN_DDI',
    explanation: 'Exposure may fall.',
    action: 'Review.'
  }];
  const regional = [{
    severity: 'BLOCK',
    title: 'Strong Inducer',
    medicine: 'rifampicin',
    code: 'STRONG_INDUCER',
    message: 'Avoid combination.'
  }];
  const merged = mergeNoacAlerts(general, regional, [{ name: 'rifampicin' }]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].severity, 'high');
  assert.equal(merged[0].clinicalSeverity, 'BLOCK');
  assert.equal(merged[0].sources.length, 2);
  assert.ok(Array.isArray(merged[0].evidenceRefs));
}

// 12. Review maps to warning for UI display.
{
  const merged = mergeNoacAlerts(
    [{ severity: 'review', title: 'Review', medicine: 'drug A', code: 'A' }],
    [],
    []
  );
  assert.equal(merged[0].severity, 'warning');
}

// 13. Info maps to review for UI display.
{
  const merged = mergeNoacAlerts(
    [{ severity: 'info', title: 'Info', medicine: 'drug B', code: 'B' }],
    [],
    []
  );
  assert.equal(merged[0].severity, 'review');
}

// 14. No NOAC selected returns the documented empty screening response.
{
  const result = analyzeNoacInteractions({ anticoagulant: 'None' });
  assert.equal(result.alertCount, 0);
  assert.equal(result.reviewStatus, 'NOAC not selected');
}

console.log('NOACare DDI v2.2.1 regression tests passed: 14 test groups.');
