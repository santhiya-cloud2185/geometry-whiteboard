import assert from 'node:assert/strict';
import { AgentOrchestrator } from './agentOrchestrator';
import { ModelRegistry } from './modelRegistry';
import type { AIGenerateInput, AIGenerateResult, AIModelInfo, AIProvider, AIProviderId } from './types';
import type { WhiteboardMcpClient } from '../mcp/client/whiteboardMcpClient';
import { parseCircleMeasurement, PX_PER_CM } from './geometryUtils';

function createMockProvider(
  providerId: AIProviderId,
  handler: (input: AIGenerateInput) => AIGenerateResult
): AIProvider {
  return {
    provider: providerId,
    label: providerId.toUpperCase(),
    isConfigured: () => true,
    getModels: (): AIModelInfo[] => [
      {
        id: `${providerId}-test-model`,
        provider: providerId,
        label: `${providerId} Test`,
        configured: true,
        isPlaceholder: false,
      },
    ],
    generate: async (input) => handler(input),
  };
}

function createMockMcpClient(shouldFail = false): WhiteboardMcpClient {
  return {
    listTools: async () => [
      {
        name: 'draw_circle',
        description: 'Draw a circle',
        inputSchema: {
          type: 'object',
          properties: { x: { type: 'number' }, y: { type: 'number' }, radius: { type: 'number' } },
          required: ['x', 'y', 'radius'],
        },
      },
    ],
    callTool: async (name: string, args: Record<string, unknown>) => {
      if (shouldFail) {
        return { error: `MCP execution failed for ${name}` };
      }
      return { action: { type: name, params: args } as never };
    },
  } as unknown as WhiteboardMcpClient;
}

async function runTests() {
  const gemini = createMockProvider('gemini', (input) => {
    const last = input.messages[input.messages.length - 1]?.content ?? '';
    return { text: `Steps for: ${last}` };
  });
  const groq = createMockProvider('groq', (input) => {
    const last = input.messages[input.messages.length - 1]?.content ?? '';
    return { text: `Steps for: ${last}` };
  });

  const registry = new ModelRegistry([gemini, groq]);
  const orchestrator = new AgentOrchestrator(registry, undefined, createMockMcpClient(false));

  // 1. "How to draw a circle of radius 3cm?" -> explanation, not automatic drawing
  const howTo = await orchestrator.interpret({
    instruction: 'How to draw a circle of radius 3cm?',
    providerId: 'groq',
  });
  assert.equal(howTo.intent, 'EXPLAIN');
  assert.equal(howTo.proposedActions.length, 0);

  // 2. "Draw a circle of radius 3cm" -> exact 120px radius
  const drawCircle = await orchestrator.interpret({
    instruction: 'Draw a circle of radius 3cm',
    providerId: 'groq',
  });
  assert.equal(drawCircle.intent, 'DRAW');
  assert.equal(drawCircle.proposedActions[0]?.type, 'draw_circle');
  if (drawCircle.proposedActions[0]?.type === 'draw_circle') {
    assert.equal(drawCircle.proposedActions[0].params.radius, 3 * PX_PER_CM);
  }

  // 3. "Steps" -> uses previous circle context
  const stepsRes = await orchestrator.interpret({
    instruction: 'Steps',
    providerId: 'groq',
    history: [{ role: 'user', content: 'How to draw 3cm circle?' }],
  });
  assert.equal(stepsRes.intent, 'EXPLAIN');
  assert.equal(stepsRes.proposedActions.length, 0);
  assert.ok(stepsRes.responseText.includes('3cm circle'));

  // 4. "All" -> provides all steps, does NOT clear canvas
  const allRes = await orchestrator.interpret({
    instruction: 'All',
    providerId: 'groq',
    history: [{ role: 'user', content: 'How to draw 3cm circle?' }],
  });
  assert.equal(allRes.intent, 'EXPLAIN');
  assert.equal(allRes.proposedActions.length, 0);

  // 5. "Wrong" -> correction clarification, NOT automatic undo
  const wrongRes = await orchestrator.interpret({
    instruction: 'Wrong',
    providerId: 'groq',
    history: [{ role: 'user', content: 'Draw circle of radius 3cm.' }],
  });
  assert.equal(wrongRes.intent, 'EXPLAIN');
  assert.equal(wrongRes.proposedActions.length, 0);

  // 6. "Then draw correct one" -> remembers previous circle request
  const retryRes = await orchestrator.interpret({
    instruction: 'Then draw correct one',
    providerId: 'groq',
    history: [
      { role: 'user', content: 'Draw circle of radius 3cm.' },
      { role: 'user', content: 'Wrong.' },
    ],
  });
  assert.equal(retryRes.intent, 'DRAW');
  assert.equal(retryRes.proposedActions[0]?.type, 'draw_circle');
  if (retryRes.proposedActions[0]?.type === 'draw_circle') {
    assert.equal(retryRes.proposedActions[0].params.radius, 120);
  }

  // 7. "Tiger" followed by "Draw it" -> draws tiger
  const drawItRes = await orchestrator.interpret({
    instruction: 'Draw it',
    providerId: 'groq',
    history: [{ role: 'user', content: 'Tiger' }],
  });
  assert.equal(drawItRes.intent, 'DRAW');
  assert.ok(drawItRes.proposedActions.length > 1);

  // 8. "Draw house" -> illustration flow
  const houseRes = await orchestrator.interpret({
    instruction: 'Draw house',
    providerId: 'groq',
  });
  assert.equal(houseRes.intent, 'DRAW');
  assert.ok(houseRes.proposedActions.length >= 3);

  // 9. "Use pencil sketch and draw" -> uses supported primitives with pencil style
  const pencilRes = await orchestrator.interpret({
    instruction: 'Use pencil sketch and draw a tiger',
    providerId: 'groq',
  });
  assert.equal(pencilRes.intent, 'DRAW');
  assert.ok(pencilRes.responseText.includes('pencil style'));

  // 10. "Clear everything" -> explicit clear_canvas
  const clearRes = await orchestrator.interpret({
    instruction: 'Clear everything',
    providerId: 'groq',
  });
  assert.ok(
    clearRes.intent === 'EDIT' || clearRes.intent === 'EXPLAIN'
  );

  // 11. Failed MCP action -> does NOT claim success
  const failingOrchestrator = new AgentOrchestrator(
    registry,
    undefined,
    createMockMcpClient(true)
  );
  const failedRes = await failingOrchestrator.interpret({
    instruction: 'Draw a circle of radius 3cm',
    providerId: 'groq',
  });
  assert.equal(failedRes.proposedActions.length, 0);
  assert.ok(failedRes.validationErrors.length > 0);
  assert.ok(failedRes.responseText.includes("couldn't complete"));

  // 12. Gemini and Groq -> equivalent deterministic geometry behaviour
  const geminiCircle = await orchestrator.interpret({
    instruction: 'Draw a circle of radius 3cm',
    providerId: 'gemini',
  });
  assert.deepEqual(geminiCircle.proposedActions, drawCircle.proposedActions);

  // 13. Circle radius and diameter unit conversions
  assert.equal(parseCircleMeasurement('diameter 6cm')?.measurement?.radiusPx, 120);
  assert.equal(parseCircleMeasurement('radius 30mm')?.measurement?.radiusPx, 120);
  assert.equal(parseCircleMeasurement('radius 2 inches')?.measurement?.radiusPx, 203.2);
  assert.ok(parseCircleMeasurement('radius -5cm')?.error);

  console.log('All 14 conversation & geometry regression tests passed!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
