const profiles = {
  PFIZER_INDIA_PI: {
    drug:'apixaban', initialDays:7, revision:'LPDELI042025',
    url:'https://labeling.pfizer.com/ShowLabeling.aspx?id=14028#page=3',
    section:'4.2, pp. 2–3 and 6'
  },
  RIVAXA: {
    drug:'rivaroxaban', initialDays:21, revision:'5.0, 30 May 2024',
    url:'https://www.abbottsmartpack.in/wp-content/uploads/2024/06/65_Rivaxa101520_PI_v5_300524-1.pdf#page=2',
    section:'4.2, pp. 2–4 and patient instructions p. 14'
  }
};

export function indiaTreatmentWindow(candidate, profile, clinical = {}) {
  if (!candidate || !Object.hasOwn(profiles,profile)) return null;
  const source = profiles[profile];
  if (candidate.drug?.toLowerCase()!==source.drug) return null;
  if (clinical.cardioversionRequested==='Yes') return null;
  // Only attach guidance for a dose/frequency that matches the recorded indication and phase.
  const dose = candidate.dose;
  const frequency = candidate.frequency;
  const twice = frequency === 'Twice daily';
  const initialTwice = twice || (source.drug==='rivaroxaban' && frequency==='Twice daily for 21 days') || (source.drug==='apixaban' && frequency==='Twice daily for 7 days');
  const once = frequency === 'Once daily' || frequency === 'Once daily with the evening meal';
  const apixaban = source.drug==='apixaban';
  if (clinical.indication==='NVAF' && !(apixaban ? twice && ['2.5 mg','5 mg'].includes(dose) : once && ['15 mg','20 mg'].includes(dose))) return null;
  if (['DVT','PE'].includes(clinical.indication) && clinical.treatmentPhase==='EXTENDED') {
    const raw=clinical.completedTreatmentMonths;
    if(clinical.priorVteTreatmentCompleted!=='Yes'||!['string','number'].includes(typeof raw)||!/^\d+(?:\.\d+)?$/.test(String(raw).trim())||Number(raw)<6||!Number.isFinite(Number(raw)))return null;
    if(!(apixaban ? twice && dose==='2.5 mg' : once && ['10 mg','20 mg'].includes(dose)))return null;
  }
  let duration;
  if (clinical.indication==='NVAF') {
    duration='Review long-term stroke prevention and bleeding risk periodically.';
  } else if (['DVT','PE'].includes(clinical.indication) && clinical.treatmentPhase==='EXTENDED') {
    duration='Extended prevention after at least six months of treatment. Review ongoing recurrence and bleeding risk.';
  } else if (['DVT','PE'].includes(clinical.indication) && clinical.treatmentPhase==='TREATMENT') {
    const rawDay=clinical[source.drug+'TreatmentDay'];
    if (!['string','number'].includes(typeof rawDay)||!/^\d+$/.test(String(rawDay).trim())) return null;
    const currentDay=Number(rawDay);
    if (!Number.isSafeInteger(currentDay)||currentDay<1) return null;
    if(currentDay<=source.initialDays ? !(initialTwice&&dose===(apixaban?'10 mg':'15 mg')) : !(apixaban?twice&&dose==='5 mg':once&&['15 mg','20 mg'].includes(dose)))return null;
    duration=currentDay<=source.initialDays
      ? 'Initial regimen through day '+source.initialDays+' of this regimen. Review the continuation plan before the phase changes.'
      : 'Continuation after day '+source.initialDays+'. Review total duration based on recurrence and bleeding risk.';
  }
  if (!duration) return null;
  const administration=apixaban ? 'May be taken with or without food.' : dose==='10 mg' ? 'Rivaxa extended-prevention counseling permits food or no food (p. 14); the general administration section says take with food (p. 4). Confirm the exact instruction with the prescriber.' : clinical.indication==='NVAF' ? 'Take with the evening meal, per Rivaxa patient counseling.' : 'Take with food.';
  return { duration, administration, source: {url:source.url,revision:source.revision,section:source.section} };
}
