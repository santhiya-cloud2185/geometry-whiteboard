import assert from 'node:assert/strict';
import { createIllustrationPlan, flattenIllustrationPlan } from './illustrationEngine';
import { defaultWhiteboardToolRegistry } from '../whiteboardToolRegistry';

async function runTests() {
  // 1. Ordered illustration plan creation
  const plan = createIllustrationPlan('tiger', 'pencil', '#ea580c');
  assert.equal(plan.subject, 'tiger');
  assert.equal(plan.style, 'pencil');
  assert.equal(plan.steps.length, 2);
  assert.equal(plan.steps[0]?.layer, 'outline');
  assert.equal(plan.steps[1]?.layer, 'features');

  // 2. Flattened actions validate through MCP tool registry
  const actions = flattenIllustrationPlan(plan);
  assert.equal(actions.length, 2);
  for (let i = 0; i < actions.length; i++) {
    const res = defaultWhiteboardToolRegistry.validateAction(actions[i], i);
    assert.ok(res.action, `Expected valid action at index ${i}, got error: ${res.error}`);
  }

  // 3. Invalid inputs are rejected
  const badFreehand = defaultWhiteboardToolRegistry.validateAction(
    { type: 'draw_freehand', params: { points: [{ x: 10, y: 10 }] } },
    0
  );
  assert.ok(badFreehand.error);

  const badPath = defaultWhiteboardToolRegistry.validateAction(
    { type: 'draw_path', params: { pathData: '' } },
    0
  );
  assert.ok(badPath.error);

  const badFill = defaultWhiteboardToolRegistry.validateAction(
    { type: 'fill_shape', params: { fillColor: '' } },
    0
  );
  assert.ok(badFill.error);

  // 4. Valid fill_shape
  const goodFill = defaultWhiteboardToolRegistry.validateAction(
    { type: 'fill_shape', params: { fillColor: '#dc2626', opacity: 0.9 } },
    0
  );
  assert.equal(goodFill.action?.type, 'fill_shape');

  console.log('All IllustrationEngine tests passed!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
