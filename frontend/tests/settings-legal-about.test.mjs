import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  LEGAL_DOCUMENTS,
  LEGAL_DOCUMENT_ORDER,
  SUPPORT_CONTACT_EMAIL,
  CDSS_STATEMENT,
} from '../src/components/legalDocuments.mjs';

const read = (rel) => fs.readFileSync(new URL('../' + rel, import.meta.url), 'utf8');

test('Settings workspace exposes all 7 light-only sections and removes technical/duplicate cards', () => {
  const refPages = read('src/components/WorkspaceReferencePages.jsx');
  assert.equal(refPages.includes('Session check'), false);
  assert.equal(refPages.includes('Verify session'), false);
  assert.equal(refPages.includes('Access and deployment status'), false);
  assert.equal(refPages.includes('Frontend assessment scope'), false);
  assert.equal(refPages.includes('Database application'), false);

  const settings = read('src/components/SettingsWorkspace.jsx');
  for (const label of [
    'My Profile',
    'Account & Security',
    'Clinical Preferences',
    'Feedback & Support',
    'Privacy & Legal',
    'About NOACare',
    'Sign out',
  ]) {
    assert.ok(settings.includes(label), `Missing Settings section: ${label}`);
  }
  // Appearance / dark mode removed by product decision
  assert.equal(settings.includes('Dark theme'), false);
  assert.equal(settings.includes('System theme'), false);
  // Duplicate session check button removed
  assert.equal(settings.includes('Verify current session'), false);
  // Clinical preferences saves only clinical_preferences
  assert.match(settings, /body:\s*JSON\.stringify\(\{\s*clinical_preferences:\s*nextUnits\s*\}\)/);
  // No visible application version / build identifier cards inside feedback form
  const feedbackStart = settings.indexOf("activeTab === 'feedback'");
  const legalStart = settings.indexOf("activeTab === 'legal'");
  const feedbackSlice = settings.slice(feedbackStart, legalStart);
  assert.equal(feedbackSlice.includes('nc-meta-dl'), false);
  assert.equal(feedbackSlice.includes('mailto:'), false);
});

test('Privacy & Legal documents contain three complete sections with required disclosures', () => {
  assert.deepEqual([...LEGAL_DOCUMENT_ORDER], ['privacy', 'terms', 'disclaimer']);
  for (const key of LEGAL_DOCUMENT_ORDER) {
    const doc = LEGAL_DOCUMENTS[key];
    assert.ok(doc.title && doc.effectiveDate && doc.sections.length >= 6);
  }
  assert.equal(SUPPORT_CONTACT_EMAIL, 'noacareissue@gmail.com');
  assert.equal(
    CDSS_STATEMENT,
    'This is a clinical decision support tool, not a prescribing order or clinical approval.'
  );
  const termsText = LEGAL_DOCUMENTS.terms.sections.flatMap((s) => s.paragraphs).join(' ');
  const discText = LEGAL_DOCUMENTS.disclaimer.sections.flatMap((s) => s.paragraphs).join(' ');
  assert.ok(termsText.includes(CDSS_STATEMENT));
  assert.ok(discText.includes(CDSS_STATEMENT));
});
