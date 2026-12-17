function parsePositiveLabValue(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;

  const raw = String(value).trim();

  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) return null;

  const parsed = Number(raw);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function calculateChildPugh(v = {}) {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) v = {};
  const bilirubin = parsePositiveLabValue(v.bilirubin);
  const albumin = parsePositiveLabValue(v.albumin);
  const inr = parsePositiveLabValue(v.inr);

  const encephalopathy = v.encephalopathy;
  const ascites = v.ascites;

  const validEncephalopathy = ['No', 'Grade 1–2', 'Grade 3–4'].includes(encephalopathy);
  const validAscites = ['No', 'Mild', 'Moderate–severe'].includes(ascites);

  const items = [
    {
      name: 'Encephalopathy',
      value: encephalopathy || 'Not entered',
      points: encephalopathy === 'No' ? 1 :
        encephalopathy === 'Grade 1–2' ? 2 :
        encephalopathy === 'Grade 3–4' ? 3 : null,
      criteria: 'No = 1; Grade 1–2 = 2; Grade 3–4 = 3'
    },
    {
      name: 'Ascites',
      value: ascites || 'Not entered',
      points: ascites === 'No' ? 1 :
        ascites === 'Mild' ? 2 :
        ascites === 'Moderate–severe' ? 3 : null,
      criteria: 'None = 1; Mild = 2; Moderate–severe = 3'
    },
    {
      name: 'Total bilirubin',
      value: bilirubin === null ? 'Invalid or not entered' : `${bilirubin} mg/dL`,
      points: bilirubin === null ? null :
        bilirubin < 2 ? 1 :
        bilirubin <= 3 ? 2 : 3,
      criteria: '<2 = 1; 2–3 = 2; >3 mg/dL = 3'
    },
    {
      name: 'Albumin',
      value: albumin === null ? 'Invalid or not entered' : `${albumin} g/dL`,
      points: albumin === null ? null :
        albumin > 3.5 ? 1 :
        albumin >= 2.8 ? 2 : 3,
      criteria: '>3.5 = 1; 2.8–3.5 = 2; <2.8 g/dL = 3'
    },
    {
      name: 'INR',
      value: inr === null ? 'Invalid or not entered' : inr,
      points: inr === null ? null :
        inr < 1.7 ? 1 :
        inr <= 2.3 ? 2 : 3,
      criteria: '<1.7 = 1; 1.7–2.3 = 2; >2.3 = 3'
    }
  ];

  const complete =
    bilirubin !== null &&
    albumin !== null &&
    inr !== null &&
    validEncephalopathy &&
    validAscites;

  if (!complete) {
    return {
      complete: false,
      total: null,
      category: 'Incomplete',
      items,
      message: 'Complete all five components using valid laboratory values and explicit clinical selections. Missing or invalid values are not scored as normal.'
    };
  }

  const total = items.reduce((sum, item) => sum + item.points, 0);
  const category = total <= 6 ? 'A' : total <= 9 ? 'B' : 'C';

  return {
    complete: true,
    total,
    category,
    items,
    message: `Child–Pugh class ${category} (${total} points).`
  };
}
