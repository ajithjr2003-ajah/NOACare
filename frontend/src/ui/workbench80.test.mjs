import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const dashboard=read('../Dashboard.jsx'),frame=read('../components/AssessmentFrame.jsx'),review=read('../components/AssessmentReviewResult.jsx');
test('compact dashboard retains workflow handlers',()=>{assert.doesNotMatch(dashboard,/className="welcome-banner"/);assert.match(dashboard,/className="nc80-home"/);assert.ok(dashboard.includes('onClick={startNewAssessment}'));assert.ok(dashboard.includes('navigation.slice(4).map'));});
test('region lock and privacy retained',()=>{assert.ok(frame.includes('disabled={indiaOnly || activeStep === 5}'));assert.ok(frame.includes('inert={saving}'));assert.match(frame,/Do not enter real patient data/);});
test('report navigation and printing',()=>{for(const id of ['dose','rules','ddi','renal','final'])assert.ok(review.includes('id="nc80-'+id+'"'));assert.match(review,/target.open = true/);assert.match(review,/scrollIntoView/);assert.ok(review.includes('installReportPrint(window, document)'));});
test('guarded dose and safety findings precede records',()=>{assert.ok(review.includes('const candidate = savedContextIssue ? null : unboundCandidate'));assert.equal((review.match(/<DoseCandidateReviewPanel /g)||[]).length,1);const main=review.slice(review.indexOf('<main className="review-sections">'));for(const name of ['ClinicalRuleReviewPanel','InteractionReviewPanel'])assert.ok(main.indexOf('<'+name+' ')<main.indexOf('<ReviewSection'));assert.match(review,/Finish recording/);});
