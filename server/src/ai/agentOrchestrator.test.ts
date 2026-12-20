import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentOrchestrator } from './agentOrchestrator';
import { ModelRegistry } from './modelRegistry';
import { defaultWhiteboardMcpClient } from '../mcp/client/whiteboardMcpClient';
import type { AIGenerateInput, AIGenerateResult, AIModelInfo, AIProvider } from './types';

function createMockProvider(
  handler: (input: AIGenerateInput) => Promise<AIGenerateResult>
): AIProvider {
  return {
    provider: 'gemini',
    label: 'Mock Gemini',
    isConfigured: () => true,
    getModels: (): AIModelInfo[] => [
      {
        id: 'gemini-test',
        provider: 'gemini',
        label: 'Gemini Test',
        configured: true,
        isPlaceholder: false,
      },
    ],
    generate: handler,
  };
}

test('DRAW: validates and returns draw_circle tool call', async () => {
  const provider = createMockProvider(async (input) => {
    assert.ok(Array.isArray(input.tools) && input.tools.length === 10);
    return {
      text: 'Drawing a circle at (100, 100) with radius 50.',
      toolCalls: [{ name: 'draw_circle', args: { x: 100, y: 100, radius: 50 } }],
    };
  });

  const orchestrator = new AgentOrchestrator(new ModelRegistry([provider]));
  const result = await orchestrator.interpret({ instruction: 'Draw a circle at 100, 100 radius 50' });

  assert.equal(result.intent, 'DRAW');
  assert.equal(result.validationErrors.length, 0);
  assert.deepEqual(result.proposedActions, [
    { type: 'draw_circle', params: { x: 100, y: 100, radius: 50 } },
  ]);
});

test('EDIT: validates and returns clear_canvas tool call', async () => {
  const provider = createMockProvider(async () => ({
    text: 'Clearing the canvas.',
    toolCalls: [{ name: 'clear_canvas', args: {} }],
  }));

  const orchestrator = new AgentOrchestrator(new ModelRegistry([provider]));
  const result = await orchestrator.interpret({ instruction: 'Clear the whiteboard' });

  assert.equal(result.intent, 'EDIT');
  assert.equal(result.validationErrors.length, 0);
  assert.deepEqual(result.proposedActions, [{ type: 'clear_canvas', params: {} }]);
});

test('EXPLAIN: returns explanation text with empty proposedActions', async () => {
  const provider = createMockProvider(async () => ({
    text: 'The Pythagorean theorem states that a^2 + b^2 = c^2.',
  }));

  const orchestrator = new AgentOrchestrator(new ModelRegistry([provider]));
  const result = await orchestrator.interpret({
    instruction: 'What is the Pythagorean theorem?',
  });

  assert.equal(result.intent, 'EXPLAIN');
  assert.equal(result.validationErrors.length, 0);
  assert.deepEqual(result.proposedActions, []);
  assert.match(result.responseText, /Pythagorean theorem/);
});

test('Mixed DRAW and EDIT actions preserve original order', async () => {
  const provider = createMockProvider(async () => ({
    text: 'Cleared canvas and drew a line.',
    toolCalls: [
      { name: 'clear_canvas', args: {} },
      { name: 'draw_line', args: { x1: 0, y1: 0, x2: 100, y2: 100 } },
    ],
  }));

  const orchestrator = new AgentOrchestrator(new ModelRegistry([provider]));
  const result = await orchestrator.interpret({
    instruction: 'Clear the canvas and draw a line from 0,0 to 100,100',
  });

  assert.equal(result.intent, 'DRAW');
  assert.equal(result.validationErrors.length, 0);
  assert.deepEqual(result.proposedActions, [
    { type: 'clear_canvas', params: {} },
    { type: 'draw_line', params: { x1: 0, y1: 0, x2: 100, y2: 100 } },
  ]);
});

test('Rejects unknown tools and malformed parameters', async () => {
  const provider = createMockProvider(async () => ({
    text: '',
    toolCalls: [
      { name: 'draw_hexagon', args: { x: 10, y: 10 } },
      { name: 'draw_circle', args: { x: 10, y: 10, radius: -5 } },
      { name: 'undo', args: {} },
    ],
  }));

  const orchestrator = new AgentOrchestrator(new ModelRegistry([provider]));
  const result = await orchestrator.interpret({ instruction: 'Draw shapes and undo' });

  assert.equal(result.intent, 'EDIT');
  assert.equal(result.proposedActions.length, 1);
  assert.deepEqual(result.proposedActions, [{ type: 'undo', params: {} }]);
  assert.equal(result.validationErrors.length, 2);
});

test('Handles empty AI response with validation error', async () => {
  const provider = createMockProvider(async () => ({
    text: '   ',
  }));

  const orchestrator = new AgentOrchestrator(new ModelRegistry([provider]));
  const result = await orchestrator.interpret({ instruction: 'Explain triangles' });

  assert.deepEqual(result.proposedActions, []);
  assert.equal(result.validationErrors.length, 1);
  assert.match(result.validationErrors[0] ?? '', /empty response/i);
});

test('Distinguishes ambiguous DRAW request without tool calls from EXPLAIN', async () => {
  const provider = createMockProvider(async () => ({
    text: 'Where would you like me to draw the circle and with what radius?',
  }));

  const orchestrator = new AgentOrchestrator(new ModelRegistry([provider]));
  const result = await orchestrator.interpret({ instruction: 'Draw a circle' });

  assert.equal(result.intent, 'DRAW');
  assert.deepEqual(result.proposedActions, []);
  assert.equal(result.validationErrors.length, 1);
  assert.match(result.validationErrors[0] ?? '', /No valid tool calls/i);
});

test.after(async () => {
  await defaultWhiteboardMcpClient.close();
});
