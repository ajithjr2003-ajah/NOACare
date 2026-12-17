// Presentation only: no clinical decision, state, status, or persistence changes.
export function reportSections(switchRequested) {
  return [['nc80-dose','Dose & evidence'],['nc80-rules','Rule findings'],
    ...(switchRequested ? [['nc81-switch','Switching']] : []),['nc80-ddi','Interactions'],
    ['nc80-renal','Renal'],['nc81-vitals','Vitals'],['nc80-record-01','Patient'],
    ['nc80-record-02','Diagnosis'],['nc80-record-03','Laboratory'],['nc80-record-04','Medicines'],['nc80-final','Final review']];
}
export function groupExactMessages(messages) {
  const seen = new Map();
  for (const message of messages) seen.set(message,(seen.get(message)||0)+1);
  return Array.from(seen,([message,count])=>({message,count}));
}
export function setRecordedSections(doc, open) {
  for (const node of doc.querySelectorAll('.review-page details.review-section')) node.open = open;
}
export function installReportPrint(win, doc) {
  let changed = null;
  const before = () => {
    if (changed !== null) return;
    changed = Array.from(doc.querySelectorAll('.review-page details:not([open])'));
    for (const node of changed) node.open = true;
  };
  const after = () => {
    if (changed === null) return;
    for (const node of changed) node.open = false;
    changed = null;
  };
  win.addEventListener('beforeprint',before);
  win.addEventListener('afterprint',after);
  return () => { win.removeEventListener('beforeprint',before);win.removeEventListener('afterprint',after);after(); };
}
