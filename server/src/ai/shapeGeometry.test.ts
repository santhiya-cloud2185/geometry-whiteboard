import assert from 'node:assert/strict';
import { AgentOrchestrator } from './agentOrchestrator';
import { ModelRegistry } from './modelRegistry';
import type { AIModelInfo, AIProvider, AIProviderId } from './types';
import type { WhiteboardMcpClient } from '../mcp/client/whiteboardMcpClient';
import { validateShapeMatchesAction } from './geometryUtils';

function createMockProvider(providerId: AIProviderId): AIProvider {
  return {
    provider: providerId,
    label: providerId.toUpperCase(),
    isConfigured: () => true,
    getModels: (): AIModelInfo[] => [
      {
        id: `${providerId}-test`,
        provider: providerId,
        label: `${providerId} Test`,
        configured: true,
        isPlaceholder: false,
      },
    ],
    generate: async () => ({ text: 'Fallback response' }),
  };
}

function createMockMcpClient(shouldFail = false): WhiteboardMcpClient {
  return {
    listTools: async () => [],
    callTool: async (name: string, args: Record<string, unknown>) => {
      if (shouldFail) return { error: `MCP failed for ${name}` };
      return { action: { type: name, params: args } as never };
    },
  } as unknown as WhiteboardMcpClient;
}

async function runTests() {
  const registry = new ModelRegistry([
    createMockProvider('gemini'),
    createMockProvider('groq'),
  ]);
  const orchestrator = new AgentOrchestrator(registry, undefined, createMockMcpClient(false));

  // 1. Draw a circle of radius 3cm -> draw_circle, radius 120
  const r1 = await orchestrator.interpret({ instruction: 'Draw a circle of radius 3cm', providerId: 'groq' });
  assert.equal(r1.proposedActions[0]?.type, 'draw_circle');
  if (r1.proposedActions[0]?.type === 'draw_circle') {
    assert.equal(r1.proposedActions[0].params.radius, 120);
  }

  // 2. Draw a circle of diameter 6cm -> draw_circle, radius 120
  const r2 = await orchestrator.interpret({ instruction: 'Draw a circle of diameter 6cm', providerId: 'groq' });
  assert.equal(r2.proposedActions[0]?.type, 'draw_circle');
  if (r2.proposedActions[0]?.type === 'draw_circle') {
    assert.equal(r2.proposedActions[0].params.radius, 120);
  }

  // 3. Draw a square of side 4cm -> draw_rectangle 160x160 (NEVER draw_circle!)
  const r3 = await orchestrator.interpret({ instruction: 'Draw a square of side 4cm', providerId: 'groq' });
  assert.equal(r3.proposedActions[0]?.type, 'draw_rectangle');
  if (r3.proposedActions[0]?.type === 'draw_rectangle') {
    assert.equal(r3.proposedActions[0].params.width, 160);
    assert.equal(r3.proposedActions[0].params.height, 160);
  }
  assert.ok(r3.responseText.includes('square'));

  // 4. Draw a square of side 6cm -> draw_rectangle 240x240
  const r4 = await orchestrator.interpret({ instruction: 'Draw a square of side 6cm', providerId: 'gemini' });
  assert.equal(r4.proposedActions[0]?.type, 'draw_rectangle');
  if (r4.proposedActions[0]?.type === 'draw_rectangle') {
    assert.equal(r4.proposedActions[0].params.width, 240);
    assert.equal(r4.proposedActions[0].params.height, 240);
  }

  // 5. Draw a square of side 30mm -> draw_rectangle 120x120
  const r5 = await orchestrator.interpret({ instruction: 'Draw a square of side 30mm', providerId: 'groq' });
  assert.equal(r5.proposedActions[0]?.type, 'draw_rectangle');
  if (r5.proposedActions[0]?.type === 'draw_rectangle') {
    assert.equal(r5.proposedActions[0].params.width, 120);
    assert.equal(r5.proposedActions[0].params.height, 120);
  }

  // 6. Draw a rectangle of width 5cm and height 3cm -> 200x120
  const r6 = await orchestrator.interpret({ instruction: 'Draw a rectangle of width 5cm and height 3cm', providerId: 'groq' });
  assert.equal(r6.proposedActions[0]?.type, 'draw_rectangle');
  if (r6.proposedActions[0]?.type === 'draw_rectangle') {
    assert.equal(r6.proposedActions[0].params.width, 200);
    assert.equal(r6.proposedActions[0].params.height, 120);
  }

  // 7. Draw a triangle
  const r7 = await orchestrator.interpret({ instruction: 'Draw a triangle', providerId: 'groq' });
  assert.equal(r7.proposedActions[0]?.type, 'draw_triangle');

  // 8. Draw a flower using pencil sketch and fill colour
  const r8 = await orchestrator.interpret({ instruction: 'Draw a flower using pencil sketch and fill color', providerId: 'groq' });
  assert.ok(r8.proposedActions.length >= 5);
  assert.ok(r8.responseText.includes('pencil style'));
  assert.ok(r8.responseText.includes('solid interior fill is not supported'));

  // 9. Draw a tiger using pencil sketch and fill colour
  const r9 = await orchestrator.interpret({ instruction: 'Use pencil sketch and draw a tiger and fill color', providerId: 'groq' });
  assert.ok(r9.proposedActions.length >= 5);
  assert.ok(r9.responseText.includes('pencil style'));

  // 10. Draw a blue square
  const r10 = await orchestrator.interpret({ instruction: 'Draw a blue square of side 4cm', providerId: 'groq' });
  assert.equal(r10.proposedActions[0]?.type, 'draw_rectangle');
  if (r10.proposedActions[0]?.type === 'draw_rectangle') {
    assert.equal(r10.proposedActions[0].params.color, '#2563eb');
  }

  // 11. Draw a red circle
  const r11 = await orchestrator.interpret({ instruction: 'Draw a red circle of radius 3cm', providerId: 'groq' });
  assert.equal(r11.proposedActions[0]?.type, 'draw_circle');
  if (r11.proposedActions[0]?.type === 'draw_circle') {
    assert.equal(r11.proposedActions[0].params.color, '#dc2626');
  }

  // 12. Draw a house with a blue roof and brown walls
  const r12 = await orchestrator.interpret({ instruction: 'Draw a house with a blue roof and brown walls', providerId: 'groq' });
  assert.equal(r12.proposedActions[0]?.type, 'draw_rectangle');
  assert.equal(r12.proposedActions[1]?.type, 'draw_triangle');
  if (r12.proposedActions[0]?.type === 'draw_rectangle') {
    assert.equal(r12.proposedActions[0].params.color, '#92400e');
  }
  if (r12.proposedActions[1]?.type === 'draw_triangle') {
    assert.equal(r12.proposedActions[1].params.color, '#2563eb');
  }

  // Negative tests:
  assert.equal(
    validateShapeMatchesAction('square', { type: 'draw_circle', params: { x: 0, y: 0, radius: 10 } }).valid,
    false
  );
  assert.equal(
    validateShapeMatchesAction('circle', { type: 'draw_rectangle', params: { x: 0, y: 0, width: 10, height: 10 } }).valid,
    false
  );
  assert.equal(
    validateShapeMatchesAction('square', { type: 'draw_rectangle', params: { x: 0, y: 0, width: 200, height: 120 } }).valid,
    false
  );

  const failingOrch = new AgentOrchestrator(registry, undefined, createMockMcpClient(true));
  const failRes = await failingOrch.interpret({ instruction: 'Draw a square of side 4cm', providerId: 'groq' });
  assert.equal(failRes.proposedActions.length, 0);
  assert.ok(failRes.validationErrors.length > 0);

  console.log('All 12 positive + 4 negative shape/geometry tests passed!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
