import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultWhiteboardToolRegistry } from '../../ai/whiteboardToolRegistry';
import { whiteboardToolZodSchemas, type WhiteboardToolName } from '../schemas/whiteboardZodSchemas';
import { createWhiteboardMcpServer } from './whiteboardMcpServer';

const EXPECTED_TOOLS: WhiteboardToolName[] = [
  'draw_circle',
  'draw_rectangle',
  'draw_triangle',
  'draw_line',
  'draw_polygon',
  'draw_text',
  'erase',
  'undo',
  'redo',
  'clear_canvas',
];

test('createWhiteboardMcpServer registers all 10 whiteboard tools', () => {
  const server = createWhiteboardMcpServer(defaultWhiteboardToolRegistry);
  assert.ok(server);

  const registeredNames = defaultWhiteboardToolRegistry.listTools().map((t) => t.name);
  assert.deepEqual(registeredNames.sort(), [...EXPECTED_TOOLS].sort());
  for (const name of EXPECTED_TOOLS) {
    assert.ok(whiteboardToolZodSchemas[name], `Missing Zod schema for ${name}`);
  }
});

test('Zod schemas and WhiteboardToolRegistry validate valid inputs for all 10 tools', () => {
  const validCases: Array<{ name: WhiteboardToolName; args: Record<string, unknown> }> = [
    { name: 'draw_circle', args: { x: 100, y: 120, radius: 50, label: 'C1', color: '#2563eb' } },
    { name: 'draw_rectangle', args: { x: 10, y: 20, width: 80, height: 40 } },
    {
      name: 'draw_triangle',
      args: {
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 50, y: 80 },
        ],
      },
    },
    { name: 'draw_line', args: { x1: 0, y1: 0, x2: 100, y2: 100 } },
    {
      name: 'draw_polygon',
      args: {
        points: [
          { x: 0, y: 0 },
          { x: 50, y: 0 },
          { x: 60, y: 40 },
          { x: 10, y: 40 },
        ],
      },
    },
    { name: 'draw_text', args: { x: 50, y: 60, text: 'Pythagoras', fontSize: 18, bold: true } },
    { name: 'erase', args: { targetId: 'shape-1' } },
    { name: 'undo', args: {} },
    { name: 'redo', args: {} },
    { name: 'clear_canvas', args: {} },
  ];

  for (const { name, args } of validCases) {
    const schema = whiteboardToolZodSchemas[name];
    const zodResult = schema.safeParse(args);
    assert.equal(zodResult.success, true, `Zod failed for ${name}`);

    const registryResult = defaultWhiteboardToolRegistry.validateAction(
      { type: name, params: zodResult.data as Record<string, unknown> },
      0
    );
    assert.equal(registryResult.error, undefined, `Registry failed for ${name}: ${registryResult.error}`);
    assert.equal(registryResult.action?.type, name);
  }
});

test('Zod schemas and WhiteboardToolRegistry reject invalid inputs', () => {
  const invalidCircle = whiteboardToolZodSchemas.draw_circle.safeParse({
    x: 10,
    y: 20,
    radius: -5,
  });
  assert.equal(invalidCircle.success, false);

  const invalidPolygon = whiteboardToolZodSchemas.draw_polygon.safeParse({
    points: [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ],
  });
  assert.equal(invalidPolygon.success, false);

  const invalidText = whiteboardToolZodSchemas.draw_text.safeParse({
    x: 10,
    y: 20,
    text: '',
  });
  assert.equal(invalidText.success, false);

  const invalidEraseRegistry = defaultWhiteboardToolRegistry.validateAction(
    { type: 'erase', params: {} },
    0
  );
  assert.ok(invalidEraseRegistry.error);
});
