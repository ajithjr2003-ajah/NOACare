import test from 'node:test';
import assert from 'node:assert/strict';
import { eligibleInteractionModifier } from './interactionAdjustmentPolicy.js';

const oral = (...ingredients) => ({ ingredients, route: 'oral', routeConfirmed: true });

test('the exact Eliquis modifier is independent of the order of screened companion medicines', () => {
  for (const entries of [
    [oral('Ritonavir')],
    [oral('Ritonavir'), oral('famotidine'), oral('atenolol')],
    [oral('atenolol'), oral('Ritonavir'), oral('famotidine')]
  ]) assert.equal(eligibleInteractionModifier('US_ELIQUIS', entries), 'ritonavir');
});

test('exposure restrictions hold duplicates, second modifiers, unknowns and combined formulations', () => {
  for (const entries of [
    [oral('atenolol')], [oral('ritonavir'), oral('ketoconazole')],
    [oral('ritonavir'), oral('atenolol'), oral('Atenolol')],
    [oral('ritonavir'), oral('ibuprofen')], [oral('ritonavir', 'famotidine')],
    [oral('ritonavir'), oral()], [{ ...oral('ritonavir'), routeConfirmed: false }],
    [{ ...oral('ritonavir'), route: 'topical' }]
  ]) assert.equal(eligibleInteractionModifier('US_ELIQUIS', entries), null);
});

test('policies preserve product boundaries, including ciclosporin alias and no approved companions in these scopes', () => {
  const supported = [
    ['US_PRADAXA', 'dronedarone', 'dronedarone'], ['EU_PRADAXA', 'verapamil', 'verapamil'],
    ['US_SAVAYSA', 'quinidine', 'quinidine'], ['EU_LIXIANA', 'cyclosporine', 'ciclosporin']
  ];
  for (const [policy, ingredient, expected] of supported) {
    assert.equal(eligibleInteractionModifier(policy, [oral(ingredient)]), expected);
    assert.equal(eligibleInteractionModifier(policy, [oral(ingredient), oral('atenolol')]), null);
  }
  assert.equal(eligibleInteractionModifier('INDIA_PRADAXA', [oral('verapamil')]), null);
  assert.equal(eligibleInteractionModifier('EU_PRADAXA', [oral('dronedarone')]), null);
});

test('malformed exposure entries are ineligible', () => {
  for (const missing of [null, {}, { routeConfirmed: true, route: 'oral' }]) {
    assert.equal(eligibleInteractionModifier('US_ELIQUIS', [oral('ritonavir'), missing]), null);
  }
});
