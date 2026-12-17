import assert from 'node:assert/strict';
import { analyzeNoacInteractions } from './medicationInteractionChecker.js';

const findAlert = (result, code) =>
  result.alerts.find((alert) => alert.code === code);

const regions = ['India', 'USA', 'EU'];

for (const region of regions) {
  for (const [medicine, code] of [
    ['aspirin', 'ANTIPLATELET_BLEEDING_RISK'],
    ['clopidogrel', 'ANTIPLATELET_BLEEDING_RISK'],
    ['ibuprofen', 'NSAID_BLEEDING_RISK']
  ]) {
    const result = analyzeNoacInteractions({
      anticoagulant: 'Apixaban',
      medications: [{ name: medicine }],
      crcl: 75,
      indication: 'NVAF',
      regulatoryRegion: region
    });

    const alert = findAlert(result, code);

    assert.ok(alert, `${region}: ${medicine} alert should remain present`);
    assert.equal(alert.severity, 'warning');
    assert.ok(Array.isArray(alert.evidenceRefs));
    assert.ok(alert.evidenceRefs.length >= 2);
    assert.equal(alert.evidence, alert.evidenceRefs[0]);

    const refs = alert.evidenceRefs;
    const titles = refs.map((item) => item.documentTitle);

    assert.ok(
      refs.some((item) =>
        item.documentTitle?.includes('Drug-Drug Interactions of Direct Oral Anticoagulants') &&
        item.note?.includes('Ferri et al.')
      ),
      `${region}: Ferri review reference missing`
    );

    assert.ok(
      refs.some((item) =>
        item.documentTitle?.includes('Drug-Drug Interactions with Direct Oral Anticoagulants') &&
        item.note?.includes('Foerster et al.')
      ),
      `${region}: Foerster review reference missing`
    );

    assert.ok(
      !titles.some((title) => /2024 ESC AF guideline|NOAC product information and 2024 ESC/i.test(title)),
      `${region}: misleading combined ESC citation must not remain`
    );

    for (const reference of refs) {
      assert.ok(reference.documentType);
      assert.ok(reference.verificationStatus);
      const isRegulatory = ['regulatory_label', 'regulatory_product_information'].includes(reference.documentType);
      if (isRegulatory) {
        assert.equal(reference.verificationStatus, 'primary_label_checked');
        assert.equal(reference.region, region);
        assert.match(reference.url, /^https:\/\/(www\.accessdata\.fda\.gov|www\.ema\.europa\.eu)\//);
        assert.doesNotMatch(reference.documentTitle, /Ferri|Foerster|EHRA|expert recommendations/i);
      } else {
        assert.notEqual(reference.verificationStatus, 'primary_label_checked',
          'Secondary literature must not be classified as a verified regulatory label');
      }
    }

    if (region === 'India' && code === 'ANTIPLATELET_BLEEDING_RISK') {
      assert.ok(
        refs.some((item) =>
          item.documentType === 'indian_expert_recommendation' &&
          item.note?.includes('Singh et al.')
        ),
        'Indian antiplatelet evidence missing'
      );
    }

    if (region === 'EU') {
      assert.ok(
        refs.some((item) =>
          item.documentType === 'professional_practical_guide' &&
          item.note?.includes('Steffel et al.')
        ),
        'EU EHRA practical guide evidence missing'
      );
    }

    assert.match(
      alert.action,
      /Do not discontinue indicated therapy solely because of this alert|monitor renal function/i
    );
  }
}

console.log('PASS: Phase21M DDI evidence provenance tests');
