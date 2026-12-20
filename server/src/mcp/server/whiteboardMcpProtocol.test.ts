import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const EXPECTED_TOOLS = [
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

test('MCP protocol: tools/list, tools/call (valid & invalid), and graceful shutdown', async () => {
  const entryPath = path.resolve(process.cwd(), 'server/src/mcp/server/stdioEntry.ts');
  const tsxCli = path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [tsxCli, entryPath],
  });

  const client = new Client({
    name: 'whiteboard-mcp-verifier',
    version: '0.1.0',
  });

  await client.connect(transport);

  try {
    // 1. tools/list
    const listResult = await client.listTools();
    const names = listResult.tools.map((t) => t.name).sort();
    assert.deepEqual(names, [...EXPECTED_TOOLS].sort());

    // 2. tools/call with valid draw_circle
    const callResult = await client.callTool({
      name: 'draw_circle',
      arguments: { x: 100, y: 120, radius: 50, label: 'C1' },
    });
    assert.notEqual(callResult.isError, true);
    assert.ok(Array.isArray(callResult.content));
    const firstContent = callResult.content[0] as { type?: string; text?: string } | undefined;
    assert.equal(firstContent?.type, 'text');
    const action = JSON.parse(firstContent?.text ?? '');
    assert.deepEqual(action, {
      type: 'draw_circle',
      params: { x: 100, y: 120, radius: 50, label: 'C1' },
    });

    // 3. tools/call with invalid arguments (negative radius)
    const invalidResult = await client.callTool({
      name: 'draw_circle',
      arguments: { x: 100, y: 120, radius: -10 },
    });
    assert.equal(invalidResult.isError, true);
  } finally {
    // 4. Graceful shutdown
    await client.close();
  }
});
