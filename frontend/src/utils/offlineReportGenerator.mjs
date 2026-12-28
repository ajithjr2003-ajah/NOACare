/**
 * NOACare 1.12 — Zero-Dependency Offline Printable HTML / PDF Report Builder.
 *
 * Uses strictly local system fonts and inline styles — zero external CDN,
 * font, or API requests — so reports generate and print cleanly when
 * completely disconnected from the internet.
 */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildOfflineClinicalReportHtml({
  offlineResult,
  label = 'Synthetic Offline Assessment',
  generatedAt = new Date().toISOString(),
  isFictional = true,
  counsellingCards = [],
} = {}) {
  const evaluation = offlineResult?.evaluation || {};
  const cards = Array.isArray(evaluation.cards) ? evaluation.cards : [];
  const gaps = Array.isArray(offlineResult?.offlineEvidenceGaps) ? offlineResult.offlineEvidenceGaps : [];
  const issues = Array.isArray(offlineResult?.inputValidation?.issues) ? offlineResult.inputValidation.issues : [];
  const counselling = Array.isArray(counsellingCards) ? counsellingCards : [];
  const watermarkText = isFictional
    ? 'SYNTHETIC / RESEARCH ONLY — NOT AUTHORIZED FOR CLINICAL PRESCRIBING'
    : 'CLINICAL RELEASE AUTHORIZATION: NOT ESTABLISHED — VERIFY INDEPENDENTLY';

  const cardRows = cards.map((card) => {
    const regimen = card.status === 'EVIDENCE_SUPPORTED' && card.dose && card.frequency
      ? `${card.dose} — ${card.frequency}`
      : 'No numerical dose issued';
    const ddi = card.ddiSummary?.highestSeverity || 'NOT_EVALUATED';
    const sw = card.switchingSummary?.status || 'NOT_REQUESTED';
    return `<tr>
      <td><strong>${escapeHtml(card.drug)}</strong></td>
      <td>${escapeHtml(card.status)}</td>
      <td>${escapeHtml(regimen)}</td>
      <td>${escapeHtml(ddi)}</td>
      <td>${escapeHtml(sw)}</td>
    </tr>`;
  }).join('\n');

  const issueRows = issues.length
    ? `<ul>${issues.map((i) => `<li><strong>${escapeHtml(i.label)} (Step ${escapeHtml(i.stepNumber)}):</strong> ${escapeHtml(i.message)}</li>`).join('')}</ul>`
    : '<p>No input plausibility errors detected.</p>';

  const gapRows = gaps.map((g) => `<li>${escapeHtml(g)}</li>`).join('');

  const counsellingSection = counselling.length
    ? `<h2>Drug-Specific Patient Counselling</h2>
  <table>
    <thead>
      <tr><th>Drug</th><th>Food</th><th>Missed Dose</th><th>Source / Disclaimer</th></tr>
    </thead>
    <tbody>
      ${counselling.map((c) => `<tr>
        <td><strong>${escapeHtml(c.drug)}</strong></td>
        <td>${escapeHtml(c.foodRequirement)}</td>
        <td>${escapeHtml(c.missedDose)}</td>
        <td>${escapeHtml(c.source)} — ${escapeHtml(c.disclaimer)}</td>
      </tr>`).join('\n')}
    </tbody>
  </table>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>NOACare Offline Report — ${escapeHtml(label)}</title>
<style>
  body { font-family: "Inter", "Segoe UI", Arial, sans-serif; color: #163665; background: #ffffff; margin: 24px; line-height: 1.45; }
  .watermark { border: 2px solid #b42318; background: #fef2f2; color: #b42318; padding: 10px 14px; font-weight: 700; font-size: 13px; text-align: center; margin-bottom: 18px; letter-spacing: 0.03em; }
  h1 { font-size: 20px; margin: 0 0 4px; color: #163665; }
  h2 { font-size: 14px; margin: 18px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #dce4ed; color: #1769aa; text-transform: uppercase; letter-spacing: 0.04em; }
  .meta { font-size: 12px; color: #52647b; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #dce4ed; padding: 7px 9px; text-align: left; }
  th { background: #f5f7fa; color: #163665; }
  ul { margin: 6px 0; padding-left: 18px; font-size: 12px; }
  .disclaimer { margin-top: 22px; padding: 10px 12px; background: #f5f7fa; border-left: 4px solid #1769aa; font-size: 11px; color: #163665; }
  @page { size: A4; margin: 12mm; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  h2 { break-after: avoid; page-break-after: avoid; }
  @media print { body { margin: 0; } }
</style>
</head>
<body>
  <div class="watermark">${escapeHtml(watermarkText)}</div>
  <h1>NOACare — Offline Clinical Decision Support Report</h1>
  <div class="meta">
    Label: ${escapeHtml(label)} · Generated: ${escapeHtml(generatedAt)}<br />
    Engine Version: ${escapeHtml(offlineResult?.engineVersion || evaluation.engineVersion || 'unknown')} ·
    Validation Version: ${escapeHtml(offlineResult?.validationVersion || 'unknown')} ·
    Input Digest: ${escapeHtml(evaluation.inputDigest || 'n/a')} ·
    Normalized CrCl: ${evaluation.normalizedUnits?.crclMlMin != null ? escapeHtml(evaluation.normalizedUnits.crclMlMin.toFixed(1) + ' mL/min') : 'Not computed'}
  </div>

  <h2>Four-NOAC Evaluation Summary</h2>
  <table>
    <thead>
      <tr><th>Drug</th><th>Status</th><th>Regimen</th><th>DDI Highest Severity</th><th>Switching</th></tr>
    </thead>
    <tbody>
      ${cardRows}
    </tbody>
  </table>

  <h2>Input Validation Findings</h2>
  ${issueRows}

  ${counsellingSection}

  <h2>Retained Indian Prescribing Evidence Gaps</h2>
  <ul>${gapRows}</ul>

  <div class="disclaimer">
    This is a clinical decision support tool, not a prescribing order or clinical approval.
    Generated locally in offline mode without external network calls. Always verify against current
    approved prescribing information and independent clinical judgment.
  </div>
</body>
</html>`;
}

export function openOfflineReportPrintPreview(html) {
  if (typeof window === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return false;
  }
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank', 'noopener,noreferrer');
  if (!win) {
    URL.revokeObjectURL(url);
    return false;
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

export function downloadOfflineReportHtml(html, filename = 'noacare-offline-report.html') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return false;
  }
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}
