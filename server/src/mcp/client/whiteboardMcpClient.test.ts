import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WhiteboardMcpClient,
  resolveMcpServerLaunchConfig,
} from './whiteboardMcpClient';
import { mcpToolsToGeminiDeclarations } from '../adapters/mcpToGeminiAdapter';

test('resolveMcpServerLaunchConfig: development uses tsx and stdioEntry.ts relative to module', () => {
  const baseDir = path.resolve('/app/server/src/mcp/client');
  const config = resolveMcpServerLaunchConfig({
    nodeEnv: 'development',
    baseDir,
  });

  assert.equal(config.command, process.execPath);
  assert.equal(config.args.length, 2);
  assert.match(config.args[0] ?? '', /tsx[\\/]dist[\\/]cli\.mjs$/);
  assert.equal(config.args[1], path.resolve(baseDir, '../server/stdioEntry.ts'));
});

test('resolveMcpServerLaunchConfig: production uses process.execPath and stdioEntry.js directly', () => {
  const baseDir = path.resolve('/app/server/dist/mcp/client');
  const config = resolveMcpServerLaunchConfig({
    nodeEnv: 'production',
    baseDir,
  });

  assert.equal(config.command, process.execPath);
  assert.deepEqual(config.args, [path.resolve(baseDir, '../server/stdioEntry.js')]);
});

test('WhiteboardMcpClient: persistent connection, tools/list, Gemini adapter, tools/call, and close', async () => {
  const client = new WhiteboardMcpClient();
  await client.connect();

  try {
    // 1. Dynamic tool discovery
    const tools = await client.listTools();
    assert.equal(tools.length, 10);

    // 2. Convert to Gemini function declarations
    const declarations = mcpToolsToGeminiDeclarations(tools);
    assert.equal(declarations.length, 10);

    const circleDecl = declarations.find((d) => d.name === 'draw_circle');
    assert.ok(circleDecl);
    assert.equal(circleDecl.parameters.type, 'OBJECT');
    assert.equal(circleDecl.parameters.properties.x?.type, 'NUMBER');
    assert.deepEqual(circleDecl.parameters.required?.sort(), ['radius', 'x', 'y']);

    // 3. Valid tools/call
    const validRes = await client.callTool('draw_circle', { x: 50, y: 60, radius: 25 });
    assert.equal(validRes.error, undefined);
    assert.deepEqual(validRes.action, {
      type: 'draw_circle',
      params: { x: 50, y: 60, radius: 25 },
    });

    // 4. Invalid tools/call
    const invalidRes = await client.callTool('draw_circle', { x: 50, y: 60, radius: -5 });
    assert.ok(invalidRes.error);
    assert.equal(invalidRes.action, undefined);
  } finally {
    await client.close();
  }
});
