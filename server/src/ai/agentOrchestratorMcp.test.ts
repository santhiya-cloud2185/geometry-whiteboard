import test from 'node:test';
import assert from 'node:assert/strict';
import { AgentOrchestrator } from './agentOrchestrator';
import { ModelRegistry } from './modelRegistry';
import { defaultWhiteboardToolRegistry } from './whiteboardToolRegistry';
import { WhiteboardMcpClient } from '../mcp/client/whiteboardMcpClient';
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

test('AgentOrchestrator discovers and invokes tools via WhiteboardMcpClient', async () => {
  const mcpClient = new WhiteboardMcpClient();
  const provider = createMockProvider(async (input) => {
    assert.equal(input.tools?.length, 10);
    return {
      text: 'Drawing circle via MCP.',
      toolCalls: [{ name: 'draw_circle', args: { x: 100, y: 120, radius: 50 } }],
    };
  });

  const orchestrator = new AgentOrchestrator(
    new ModelRegistry([provider]),
    defaultWhiteboardToolRegistry,
    mcpClient
  );

  try {
    const result = await orchestrator.interpret({
      instruction: 'Draw a circle at (100, 120) with radius 50',
    });

    assert.equal(result.intent, 'DRAW');
    assert.equal(result.validationErrors.length, 0);
    assert.deepEqual(result.proposedActions, [
      { type: 'draw_circle', params: { x: 100, y: 120, radius: 50 } },
    ]);
  } finally {
    await mcpClient.close();
  }
});

test('AgentOrchestrator falls back gracefully when MCP client fails', async () => {
  const brokenMcpClient = new WhiteboardMcpClient('/nonexistent/mcp-entry.ts');
  const provider = createMockProvider(async (input) => {
    assert.equal(input.tools?.length, 10);
    return {
      text: 'Drawing circle via fallback.',
      toolCalls: [{ name: 'draw_circle', args: { x: 10, y: 20, radius: 30 } }],
    };
  });

  const orchestrator = new AgentOrchestrator(
    new ModelRegistry([provider]),
    defaultWhiteboardToolRegistry,
    brokenMcpClient
  );

  const result = await orchestrator.interpret({
    instruction: 'Draw a circle at (10, 20) with radius 30',
  });

  assert.equal(result.intent, 'DRAW');
  assert.equal(result.validationErrors.length, 0);
  assert.deepEqual(result.proposedActions, [
    { type: 'draw_circle', params: { x: 10, y: 20, radius: 30 } },
  ]);
});
