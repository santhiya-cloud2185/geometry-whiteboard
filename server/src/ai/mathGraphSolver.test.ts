import assert from 'node:assert/strict';
import { parseEquation, solveMathGraph } from './mathGraphSolver';
import { defaultWhiteboardToolRegistry } from './whiteboardToolRegistry';
import { AgentOrchestrator } from './agentOrchestrator';
import { ModelRegistry } from './modelRegistry';
import type { AIModelInfo, AIProvider, AIProviderId } from './types';
import type { WhiteboardMcpClient } from '../mcp/client/whiteboardMcpClient';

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
    generate: async () => ({ text: 'LLM fallback explanation' }),
  };
}

function createMockMcpClient(): WhiteboardMcpClient {
  return {
    listTools: async () => [],
    callTool: async (name: string, args: Record<string, unknown>) => ({
      action: { type: name, params: args } as never,
    }),
  } as unknown as WhiteboardMcpClient;
}

async function runTests() {
  // 1. Straight-line equation: y = 2x + 1
  {
    const parsed = parseEquation('y = 2x + 1');
    assert.ok(parsed && parsed.kind === 'linear');
    assert.equal(parsed.display, 'y = 2x + 1');

    const res = solveMathGraph('Plot y = 2x + 1');
    assert.equal(res.status, 'solved');
    assert.equal(res.graph.type, 'linear');
    assert.deepEqual(res.graph.equations, ['y = 2x + 1']);
    const pts = res.graph.series[0]!.points;
    const p0 = pts.find((p) => p.x === 0);
    const p2 = pts.find((p) => p.x === 2);
    assert.equal(p0?.y, 1);
    assert.equal(p2?.y, 5);
    assert.ok(res.explanation.includes('**Given:**'));
    assert.ok(res.explanation.includes('**Calculation:**'));
    assert.ok(res.explanation.includes('**Coordinate Table:**'));
    assert.ok(res.explanation.includes('**How the graph is formed:**'));
  }

  // 2. General linear equation involving x and y: 2x + y = 6
  {
    const res = solveMathGraph('Graph 2x + y = 6');
    assert.equal(res.status, 'solved');
    assert.equal(res.graph.type, 'linear');
    const pts = res.graph.series[0]!.points;
    assert.equal(pts.find((p) => p.x === 0)?.y, 6);
    assert.equal(pts.find((p) => p.x === 1)?.y, 4);
    assert.equal(pts.find((p) => p.x === 2)?.y, 2);
  }

  // 3. Quadratic equation: y = x²
  {
    const res = solveMathGraph('Draw the graph of y = x²');
    assert.equal(res.status, 'solved');
    assert.equal(res.graph.type, 'quadratic');
    assert.equal(res.graph.series[0]!.kind, 'curve');
    assert.ok((res.graph.series[0]!.curvePoints?.length ?? 0) >= 20);
    const pts = res.graph.series[0]!.points;
    assert.equal(pts.find((p) => p.x === 0)?.y, 0);
    assert.equal(pts.find((p) => p.x === 2)?.y, 4);
    assert.equal(pts.find((p) => p.x === -2)?.y, 4);
  }

  // 4. Explicitly provided coordinates
  {
    const res = solveMathGraph('Plot points (1, 2), (3, 4), (-2, 5)');
    assert.equal(res.status, 'solved');
    assert.equal(res.graph.type, 'points');
    assert.equal(res.graph.series[0]!.kind, 'points');
    assert.equal(res.graph.series[0]!.points.length, 3);
    assert.deepEqual(
      res.graph.series[0]!.points.map((p) => [p.x, p.y]),
      [
        [1, 2],
        [3, 4],
        [-2, 5],
      ]
    );
  }

  // 5. Table of values (x: ...; y: ...)
  {
    const res = solveMathGraph('Graph this table: x: -2, -1, 0, 1, 2; y: -3, -1, 1, 3, 5');
    assert.equal(res.status, 'solved');
    assert.equal(res.graph.type, 'table');
    assert.equal(res.graph.series[0]!.points.length, 5);
    assert.equal(res.graph.series[0]!.points[0]!.x, -2);
    assert.equal(res.graph.series[0]!.points[0]!.y, -3);
  }

  // 5b. Pipe table of values
  {
    const res = solveMathGraph('Plot table:\nx | y\n0 | 1\n1 | 3\n2 | 5');
    assert.equal(res.status, 'solved');
    assert.equal(res.graph.type, 'table');
    assert.equal(res.graph.series[0]!.points.length, 3);
  }

  // 6. Multiple equations on the same coordinate plane
  {
    const res = solveMathGraph('Plot y = 2x + 1 and y = -x + 4');
    assert.equal(res.status, 'solved');
    assert.equal(res.graph.type, 'multi_equation');
    assert.equal(res.graph.series.length, 2);
    assert.equal(res.graph.equations.length, 2);
    assert.notEqual(res.graph.series[0]!.color, res.graph.series[1]!.color);
  }

  // 7. Non-graph ordinary math questions must NOT generate a graph
  for (const prompt of [
    'What is 25% of 80?',
    'Explain the Pythagorean theorem',
    'Solve 2x + 5 = 11',
    'Find the area of a circle with radius 5',
    'How do I construct a 60° angle?',
  ]) {
    const res = solveMathGraph(prompt);
    assert.equal(res.status, 'none', `Expected 'none' for "${prompt}"`);
  }

  // 8. Unclear / invalid graph requests must clarify, never guess
  for (const prompt of [
    'Draw a graph',
    'Plot points (1, abc)',
    'x: 1, 2, 3; y: 4, 5',
    'Plot y = sin(x)',
  ]) {
    const res = solveMathGraph(prompt);
    assert.equal(res.status, 'clarify', `Expected 'clarify' for "${prompt}"`);
  }

  // 9. Deterministic graph ID prevents duplicates on repeated requests
  {
    const r1 = solveMathGraph('Plot y = 2x + 1');
    const r2 = solveMathGraph('Graph y = 2x + 1');
    assert.equal(r1.status, 'solved');
    assert.equal(r2.status, 'solved');
    assert.equal(r1.graph.id, r2.graph.id);
  }

  // 10. Tool registry validation for draw_graph
  {
    const solved = solveMathGraph('Plot y = x²');
    assert.equal(solved.status, 'solved');
    const ok = defaultWhiteboardToolRegistry.validateAction(
      { type: 'draw_graph', params: solved.graph },
      0
    );
    assert.ok(ok.action && ok.action.type === 'draw_graph');
    assert.equal(ok.error, undefined);

    const bad = defaultWhiteboardToolRegistry.validateAction(
      { type: 'draw_graph', params: { id: '', type: 'linear', title: 'Bad' } },
      0
    );
    assert.ok(bad.error);
  }

  // 11. End-to-end AgentOrchestrator integration
  {
    const orchestrator = new AgentOrchestrator(
      new ModelRegistry([createMockProvider('gemini')]),
      defaultWhiteboardToolRegistry,
      createMockMcpClient()
    );
    const out = await orchestrator.interpret({
      instruction: 'Plot y = 2x + 1',
      mode: 'learning',
    });
    assert.equal(out.intent, 'DRAW');
    assert.ok(out.graph);
    assert.equal(out.proposedActions.length, 1);
    assert.equal(out.proposedActions[0]!.type, 'draw_graph');
    assert.equal(out.validationErrors.length, 0);
    assert.ok(out.responseText.includes('y = 2x + 1'));

    // Non-graph math falls through to LLM without drawing
    const nonGraph = await orchestrator.interpret({
      instruction: 'What is 25% of 80?',
      mode: 'learning',
    });
    assert.equal(nonGraph.graph, undefined);
    assert.equal(nonGraph.proposedActions.length, 0);
  }

  console.log('All mathGraphSolver tests passed!');
}

void runTests().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
