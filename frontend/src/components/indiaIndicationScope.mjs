// India-first application scope; underlying international rules remain untouched.
export const INDIA_INDICATIONS = Object.freeze(['NVAF','DVT','PE','LVT']);
export function isIndiaRegion(region) {
 return typeof region === 'string' && ['INDIA','IN'].includes(region.trim().toUpperCase());
}
export function indiaIndicationAllowed(region, indication) {
 return !isIndiaRegion(region) || INDIA_INDICATIONS.includes(indication);
}
export function filterIndiaIndications(region, options) {
 return options.filter(option => indiaIndicationAllowed(region, option.value));
}
export const INDIA_SCOPE_MESSAGE = 'Indian assessment scope: NVAF, venous thromboembolism (DVT or PE), and left ventricular thrombus (LVT). Select a supported diagnosis; do not relabel an out-of-scope condition.';
export const INDIA_LVT_GUIDANCE = Object.freeze({
 status:'SPECIALIST_REVIEW_ONLY', dose:null, frequency:null, switching:null,
 text:'International guidance supports individualized anticoagulation for confirmed LVT, with repeat cardiac imaging, bleeding risk and concomitant antiplatelet therapy considered. Evidence for the optimal agent and regimen is limited. This is not an Indian product authorization or a patient-specific regimen. Specialist review is required; do not extrapolate NVAF or VTE dosing.',
 references:Object.freeze([
  Object.freeze({title:'AHA 2022 scientific statement — ACC summary',url:'https://www.acc.org/latest-in-cardiology/ten-points-to-remember/2022/09/23/13/56/management-of-patients-at-risk'}),
  Object.freeze({title:'ESC 2023 acute coronary syndromes guideline, section 12.2.3',url:'https://academic.oup.com/eurheartj/article/44/38/3720/7243210'}),
  Object.freeze({title:'2025 ACC/AHA acute coronary syndromes guideline',url:'https://www.jacc.org/doi/full/10.1016/j.jacc.2024.11.009'})
 ])
});
