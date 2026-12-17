const FDA = 'https://www.accessdata.fda.gov/drugsatfda_docs/label/2025/022512s049lbl.pdf#page=4';
const EMA = 'https://www.ema.europa.eu/en/documents/product-information/pradaxa-epar-product-information_en.pdf#page=3';

export function assessDabigatranOrthopaedicPlan({ region, age, crcl, plan, capsuleStrength, medicationCount, inhibitor, renalVerapamilSelection }) {
  if (!['USA', 'EU'].includes(region)) return { reason: 'The exact local Pradaxa indication and regimen require verification.' };
  const inhibitorEligible = region === 'EU' && medicationCount === 1 && ['verapamil', 'amiodarone', 'quinidine'].includes(inhibitor);
  if (plan?.confirmed !== true || plan.haemostasisConfirmed !== true || plan.neuraxialSafetyVerified !== true ||
      (medicationCount !== 0 && !inhibitorEligible)) {
    return { reason: 'Verify surgical haemostasis, neuraxial safety, the documented phase, regional product and reconciled medication list with an eligible exposure.' };
  }
  if (!['HIP', 'KNEE'].includes(plan.procedure) || (region === 'USA' && plan.procedure !== 'HIP')) {
    return { reason: 'The selected procedure has no executable Pradaxa prophylaxis pathway for this product and region.' };
  }
  if (region === 'USA' ? crcl <= 30 : crcl < 30) {
    return { reason: 'The recorded renal function is outside the applicable label pathway.' };
  }
  const stage = plan.stage;
  if (stage === 'SURGERY_DAY_START') {
    const hours = plan.hoursAfterSurgery == null || String(plan.hoursAfterSurgery).trim() === '' ? NaN : Number(plan.hoursAfterSurgery);
    if (plan.initialDose !== true || !Number.isFinite(hours) || hours < 1 || hours > 4) {
      return { reason: 'Verify the first dose is on the operation date, 1–4 hours after completed surgery.' };
    }
  } else if (!['LATER_DAY_START', 'MAINTENANCE'].includes(stage) || plan.initialDose !== (stage === 'LATER_DAY_START')) {
    return { reason: 'Confirm the dosing phase and first-dose status against the administration record.' };
  }
  const reducedVerapamil = inhibitorEligible && inhibitor === 'verapamil' && crcl >= 30 && crcl <= 50;
  if (reducedVerapamil && !renalVerapamilSelection) return {
    reason: 'The prescriber must explicitly select the EMA 75 mg daily consideration for moderate renal impairment with verapamil.'
  };
  const capsuleMg = region === 'EU' && (age >= 75 || crcl <= 50 || inhibitorEligible) ? 75 : 110;
  if (capsuleStrength !== `${capsuleMg} mg`) return { reason: 'Verify the exact marketed hard capsule strength for the selected pathway.' };

  const initial = stage === 'SURGERY_DAY_START';
  const duration = plan.procedure === 'KNEE' ? '10 days' : '28–35 days';
  const capsules = initial || reducedVerapamil ? 1 : 2;
  return {
    dose: `${capsuleMg * capsules} mg`,
    frequency: initial ? 'Single initial dose' : 'Once daily',
    ruleId: `DABIGATRAN_${region}_ORTHO_${plan.procedure}_${capsuleMg}_${stage}${inhibitorEligible ? reducedVerapamil ? '_PGP_VERAPAMIL_RENAL' : '_PGP' : ''}`,
    sourceReference: region === 'USA' ? FDA : EMA,
    labelSection: region === 'USA' ? '2.2, 2.4, 5.3' : '4.2 Table 1, 4.3, 4.4',
    instructions: [
      reducedVerapamil ? 'Prescriber-selected 75 mg once-daily consideration with moderate renal impairment and verapamil; confirm the individualized course.' : initial ? `One ${capsuleMg} mg capsule for the verified surgery-day first dose; the label maintenance regimen is two capsules once daily from the next day.`
        : `Two ${capsuleMg} mg capsules for each once-daily dose.`,
      ...(inhibitorEligible ? ['Take at the same time as the verified P-gp inhibitor; review bleeding and renal monitoring with the prescriber.'] : []),
      `Label maintenance duration for elective ${plan.procedure.toLowerCase()} replacement is ${duration}. Confirm the planned stop date with the operating team.`,
      'Swallow capsules whole. Confirm renal function, surgical bleeding and neuraxial safety before initiation and reassess as clinically indicated.'
    ]
  };
}
