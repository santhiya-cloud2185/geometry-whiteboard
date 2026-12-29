import assert from 'node:assert/strict';
import { parseEquation, solveMathGraph } from './mathGraphSolver';
import { defaultWhiteboardToolRegistry } from './whiteboardToolRegistry';
import { AgentOrchestrator } from './agentOrchestrator';
import { ModelRegistry } from './modelRegistry';
import { ImageGenerationRegistry } from './image/imageGenerationRegistry';
import type { ImageGenerationProvider } from './image/types';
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

  // 12. All required prompt variations: y = x² - 4, 2x + y = 6, y = 2x + 1 and y = x - 2, points (1,2),(2,4),(3,6),(4,8)
  {
    const q = solveMathGraph('Draw y = x² - 4');
    assert.equal(q.status, 'solved');
    assert.equal(q.graph.type, 'quadratic');
    assert.equal(q.graph.series[0]!.points.find((p) => p.x === 0)?.y, -4);
    assert.equal(q.graph.series[0]!.points.find((p) => p.x === 2)?.y, 0);

    const multi = solveMathGraph('Draw y = 2x + 1 and y = x - 2');
    assert.equal(multi.status, 'solved');
    assert.equal(multi.graph.type, 'multi_equation');
    assert.equal(multi.graph.series.length, 2);

    const pts = solveMathGraph('Plot (1,2), (2,4), (3,6), and (4,8)');
    assert.equal(pts.status, 'solved');
    assert.equal(pts.graph.type, 'points');
    assert.equal(pts.graph.series[0]!.points.length, 4);

    // Explicit multiplication y = 2*x + 1
    const mul = solveMathGraph('Plot y = 2*x + 1');
    assert.equal(mul.status, 'solved');
    assert.equal(mul.graph.equations[0], 'y = 2x + 1');

    // Tick density cap on large range
    const big = solveMathGraph('Plot y = 10x + 100');
    assert.equal(big.status, 'solved');
    const yTickCount = (big.graph.yAxis.max - big.graph.yAxis.min) / big.graph.yAxis.step;
    assert.ok(yTickCount <= 12, `Expected <= 12 ticks, got ${yTickCount}`);
  }

  // 13. Bar graphs
  {
    const bar1 = solveMathGraph('Draw a bar graph: Apples 10, Bananas 15, Oranges 8');
    assert.equal(bar1.status, 'solved');
    assert.equal(bar1.graph.type, 'bar');
    assert.equal(bar1.graph.bars?.length, 3);
    assert.equal(bar1.graph.bars?.[0]?.label, 'Apples');
    assert.equal(bar1.graph.bars?.[0]?.value, 10);

    const bar2 = solveMathGraph('Create a bar chart categories: Math, Science, English; values: 80, 90, 75');
    assert.equal(bar2.status, 'solved');
    assert.equal(bar2.graph.type, 'bar');
    assert.equal(bar2.graph.bars?.length, 3);

    const barValidation = defaultWhiteboardToolRegistry.validateAction(
      { type: 'draw_graph', params: bar1.graph },
      0
    );
    assert.equal(barValidation.error, undefined);
    assert.ok(barValidation.action && barValidation.action.type === 'draw_graph');
  }

  // 14. Regression tests: simultaneous linear equations + image-generation routing guardrails
  {
    let imageGenCalls = 0;
    const mockImageProvider: ImageGenerationProvider = {
      provider: 'gemini',
      label: 'Mock Image Provider',
      isConfigured: () => true,
      getDefaultModelId: () => 'mock-image-model',
      generateImage: async () => {
        imageGenCalls += 1;
        return {
          provider: 'gemini',
          modelId: 'mock-image-model',
          mimeType: 'image/png',
          base64Data: 'iVBORw0KGgo=',
          dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        };
      },
    };
    const guardedOrchestrator = new AgentOrchestrator(
      new ModelRegistry([createMockProvider('gemini')]),
      defaultWhiteboardToolRegistry,
      createMockMcpClient(),
      new ImageGenerationRegistry([mockImageProvider])
    );

    // 1. Draw y = 2x + 1 in Geometry mode
    const g1 = await guardedOrchestrator.interpret({
      instruction: 'Draw y = 2x + 1',
      mode: 'geometry',
    });
    assert.equal(g1.intent, 'DRAW');
    assert.equal(g1.proposedActions[0]?.type, 'draw_graph');
    assert.equal(imageGenCalls, 0);

    // 2. Draw x + y = 6 and x - y = 4 in Geometry mode
    const g2 = await guardedOrchestrator.interpret({
      instruction: 'Draw the graphs of x + y = 6 and x - y = 4 and find their solution.',
      mode: 'geometry',
    });
    assert.equal(g2.intent, 'DRAW');
    assert.equal(g2.proposedActions[0]?.type, 'draw_graph');
    assert.ok(g2.graph);
    assert.equal(g2.graph.type, 'multi_equation');
    assert.equal(g2.graph.series.length, 2);
    assert.notEqual(g2.graph.series[0]!.color, g2.graph.series[1]!.color);
    assert.ok(g2.graph.intersections && g2.graph.intersections.length === 1);
    assert.equal(g2.graph.intersections[0]!.x, 5);
    assert.equal(g2.graph.intersections[0]!.y, 1);
    assert.ok(g2.graph.xAxis.min <= 5 && g2.graph.xAxis.max >= 5, 'xAxis must contain intersection x=5');
    assert.ok(g2.graph.yAxis.min <= 1 && g2.graph.yAxis.max >= 1, 'yAxis must contain intersection y=1');
    assert.ok(g2.responseText.includes('5') && g2.responseText.includes('1'));
    assert.equal(imageGenCalls, 0);

    // 3. Find the intersection of x + y = 6 and x - y = 4
    const g3 = await guardedOrchestrator.interpret({
      instruction: 'Find the intersection of x + y = 6 and x - y = 4',
      mode: 'geometry',
    });
    assert.equal(g3.intent, 'DRAW');
    assert.equal(g3.proposedActions[0]?.type, 'draw_graph');
    assert.equal(g3.graph?.intersections?.[0]?.x, 5);
    assert.equal(g3.graph?.intersections?.[0]?.y, 1);
    assert.equal(imageGenCalls, 0);

    // 4. Quadratic graph in Geometry mode
    const g4 = await guardedOrchestrator.interpret({
      instruction: 'Draw y = x² - 4',
      mode: 'geometry',
    });
    assert.equal(g4.proposedActions[0]?.type, 'draw_graph');
    assert.equal(g4.graph?.type, 'quadratic');
    assert.equal(imageGenCalls, 0);

    // 5. Explicit coordinates in Geometry mode
    const g5 = await guardedOrchestrator.interpret({
      instruction: 'Plot (1,2), (2,4), (3,6), and (4,8)',
      mode: 'geometry',
    });
    assert.equal(g5.proposedActions[0]?.type, 'draw_graph');
    assert.equal(g5.graph?.type, 'points');
    assert.equal(imageGenCalls, 0);

    // 6. Normal math question without graph must NOT invoke image generation or draw_graph
    const g6 = await guardedOrchestrator.interpret({
      instruction: 'What is 25% of 80?',
      mode: 'learning',
    });
    assert.equal(g6.graph, undefined);
    assert.equal(g6.proposedActions.length, 0);
    assert.equal(imageGenCalls, 0);

    // 7. Genuine realistic illustration in Realistic Drawing mode STILL calls image generation
    const g7 = await guardedOrchestrator.interpret({
      instruction: 'Draw a realistic dinosaur illustration',
      mode: 'realistic_drawing',
    });
    assert.equal(g7.intent, 'DRAW');
    assert.equal(g7.proposedActions[0]?.type, 'draw_image');
    assert.equal(imageGenCalls, 1);
  }

  // 15. School-level graph distinction: 4 quadrants, line graph, distance/speed-time, line through 2 points, pie, inequality
  {
    // 4-quadrant negative coordinates remain unconnected when plotting points only
    const q4 = solveMathGraph('Plot points (-3, -2), (-1, 4), (2, -5), (4, 3)');
    assert.equal(q4.status, 'solved');
    assert.equal(q4.graph.type, 'points');
    assert.equal(q4.graph.series[0]!.kind, 'points');
    assert.equal(q4.graph.series[0]!.curvePoints, undefined);
    assert.ok(q4.graph.xAxis.min <= -3 && q4.graph.xAxis.max >= 4);
    assert.ok(q4.graph.yAxis.min <= -5 && q4.graph.yAxis.max >= 4);

    // Line graph orders points by x and connects them
    const lg = solveMathGraph('Draw a line graph: (2, 5), (0, 1), (1, 3)');
    assert.equal(lg.status, 'solved');
    assert.equal(lg.graph.type, 'line_graph');
    assert.equal(lg.graph.series[0]!.kind, 'line');
    assert.deepEqual(
      lg.graph.series[0]!.points.map((p) => p.x),
      [0, 1, 2]
    );

    // Distance-time and speed-time graphs get proper axis labels
    const dt = solveMathGraph('Distance-time graph: (0, 0), (2, 10), (4, 20)');
    assert.equal(dt.status, 'solved');
    assert.equal(dt.graph.type, 'line_graph');
    assert.equal(dt.graph.xAxis.label, 'Time (s)');
    assert.equal(dt.graph.yAxis.label, 'Distance (m)');

    const st = solveMathGraph('Speed-time graph: (0, 0), (5, 20), (10, 20)');
    assert.equal(st.status, 'solved');
    assert.equal(st.graph.yAxis.label, 'Speed (m/s)');

    // Straight line through two points derives exact equation y = 2x
    const l2 = solveMathGraph('Draw a straight line passing through (0, 0) and (2, 4)');
    assert.equal(l2.status, 'solved');
    assert.equal(l2.graph.type, 'linear');
    assert.equal(l2.graph.equations[0], 'y = 2x');

    // Pie chart computes exact percentages & angles
    const pie = solveMathGraph('Draw a pie chart: Apples 50, Bananas 25, Oranges 25');
    assert.equal(pie.status, 'solved');
    assert.equal(pie.graph.type, 'pie');
    assert.equal(pie.graph.slices?.length, 3);
    assert.equal(pie.graph.slices?.[0]?.percentage, 50);
    assert.equal(pie.graph.slices?.[0]?.angleDeg, 180);
    assert.equal(pie.graph.slices?.[1]?.percentage, 25);
    assert.equal(pie.graph.slices?.[1]?.angleDeg, 90);
    assert.equal(
      defaultWhiteboardToolRegistry.validateAction({ type: 'draw_graph', params: pie.graph }, 0).error,
      undefined
    );

    // Negative pie chart value prompts for clarification
    const badPie = solveMathGraph('Draw a pie chart: Apples -10, Bananas 20');
    assert.equal(badPie.status, 'clarify');

    // Basic linear inequalities
    const ineqStrict = solveMathGraph('Graph y > 2x + 1');
    assert.equal(ineqStrict.status, 'solved');
    assert.equal(ineqStrict.graph.type, 'inequality');
    assert.equal(ineqStrict.graph.inequality?.operator, '>');
    assert.equal(ineqStrict.graph.inequality?.dashed, true);
    assert.equal(
      defaultWhiteboardToolRegistry.validateAction({ type: 'draw_graph', params: ineqStrict.graph }, 0).error,
      undefined
    );

    const ineqInclusive = solveMathGraph('Plot y <= -x + 3');
    assert.equal(ineqInclusive.status, 'solved');
    assert.equal(ineqInclusive.graph.inequality?.operator, '<=');
    assert.equal(ineqInclusive.graph.inequality?.dashed, false);
  }

  // 16. Tamil response language instruction forwarding
  {
    let capturedSystemInstruction = '';
    const langSpyProvider: AIProvider = {
      ...createMockProvider('gemini'),
      generate: async (params) => {
        capturedSystemInstruction = params.systemInstruction ?? '';
        return { text: 'வணக்கம்' };
      },
    };
    const langOrchestrator = new AgentOrchestrator(
      new ModelRegistry([langSpyProvider]),
      defaultWhiteboardToolRegistry,
      createMockMcpClient()
    );
    await langOrchestrator.interpret({
      instruction: 'What is a triangle?',
      mode: 'learning',
      language: 'ta-IN',
    });
    assert.ok(capturedSystemInstruction.includes('Tamil'));

    await langOrchestrator.interpret({
      instruction: 'What is a triangle?',
      mode: 'learning',
      language: 'en-IN',
    });
    assert.ok(!capturedSystemInstruction.includes('Respond clearly in Tamil'));
  }

  console.log('All mathGraphSolver tests passed!');
}

void runTests().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
