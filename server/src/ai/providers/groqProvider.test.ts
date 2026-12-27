import assert from 'node:assert/strict';
import { GroqProvider } from './groqProvider';
import { mcpToolsToOpenAiDeclarations } from '../../mcp/adapters/mcpToOpenAiAdapter';

async function runTests() {
  // 1. Supported models & allowlist
  const provider = new GroqProvider();
  const models = provider.getModels();
  assert.equal(models.length, 3);
  assert.deepEqual(
    models.map((m) => m.id),
    ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b']
  );

  // 2. MCP to OpenAI/Groq tool adapter
  const adapted = mcpToolsToOpenAiDeclarations([
    {
      name: 'draw_circle',
      description: 'Draw a circle',
      inputSchema: {
        type: 'object',
        properties: {
          x: { type: 'number' },
          y: { type: 'number' },
          radius: { type: 'number' },
        },
        required: ['x', 'y', 'radius'],
      },
    },
  ]);
  assert.equal(adapted.length, 1);
  assert.equal(adapted[0]?.name, 'draw_circle');
  assert.deepEqual((adapted[0]?.parameters as { required?: string[] }).required, [
    'x',
    'y',
    'radius',
  ]);

  // 3. Rejects unsupported modelId in GroqProvider
  process.env.GROQ_API_KEY = 'test-key';
  await assert.rejects(
    () =>
      provider.generate({
        modelId: 'evil/arbitrary-model',
        messages: [{ role: 'user', content: 'Draw a circle' }],
      }),
    /Unsupported Groq model/
  );

  // 4. Rate limit (429) handling with retry-after
  const originalFetch = globalThis.fetch;
  let callCount = 0;
  globalThis.fetch = (async () => {
    callCount++;
    if (callCount === 1) {
      return new Response(
        JSON.stringify({ error: { message: 'Rate limit exceeded' } }),
        { status: 429, headers: { 'retry-after': '0' } }
      );
    }
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: 'Here is your circle!',
              tool_calls: [
                {
                  id: 'call_1',
                  type: 'function',
                  function: {
                    name: 'draw_circle',
                    arguments: JSON.stringify({ x: 200, y: 200, radius: 60 }),
                  },
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const res = await provider.generate({
      modelId: 'openai/gpt-oss-120b',
      messages: [{ role: 'user', content: 'Draw a circle' }],
      tools: adapted,
    });
    assert.equal(callCount, 2);
    assert.equal(res.text, 'Here is your circle!');
    assert.equal(res.toolCalls?.[0]?.name, 'draw_circle');
    assert.deepEqual(res.toolCalls?.[0]?.args, { x: 200, y: 200, radius: 60 });
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.GROQ_API_KEY;
  }

  console.log('All GroqProvider tests passed!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
