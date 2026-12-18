// India-only development scope. Archived evidence is retained, not presented as active scope.
export const INDIA_FOCUSED_THERAPEUTIC_SCOPES = Object.freeze(['NVAF','DVT_INITIAL','DVT_CONTINUATION','PE_INITIAL','PE_CONTINUATION','VTE_EXTENDED','LVT']);
export const INDIA_FOCUSED_BAYER_SCOPES = Object.freeze(INDIA_FOCUSED_THERAPEUTIC_SCOPES.filter(s=>s!=='LVT'));
export const INDIA_FOCUSED_COMPARISONS = Object.freeze(['NVAF','VTE_AFTER_LEAD_IN','VTE_RECURRENCE','VKA_TO_DABLEXA','DABLEXA_TO_VKA','LMWH_TO_DABLEXA','UFH_TO_DABLEXA','DABLEXA_TO_LMWH','DABLEXA_TO_UFH','DABLEXA_POST_STOP_INR']);
export function focusedTherapeuticRows(rows){return rows.filter(r=>INDIA_FOCUSED_THERAPEUTIC_SCOPES.includes(r.scope));}
export function focusedComparisonOptions(options){return (options??[]).filter(s=>INDIA_FOCUSED_COMPARISONS.includes(s));}
export const INDIA_LVT_RESEARCH_98 = Object.freeze({title:'2025 randomized-trial meta-analysis of DOACs versus warfarin for LVT',url:'https://openheart.bmj.com/content/12/2/e003542',limitation:'Supports specialist consideration of DOACs; small trials and imprecise clinical endpoints do not establish an Indian product-specific dose or switching rule.'});
export const INDIA_VTE_RESEARCH_98 = Object.freeze({title:'ASH 2020 DVT/PE treatment guidelines',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC7556153/',limitation:'Distinguish primary treatment from secondary prevention; do not treat VTE as a separate interchangeable diagnosis or automatically select extended therapy.'});
