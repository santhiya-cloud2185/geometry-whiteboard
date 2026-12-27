import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentOrchestrator } from '../agentOrchestrator';
import { ModelRegistry } from '../modelRegistry';
import { defaultWhiteboardToolRegistry } from '../whiteboardToolRegistry';
import { ImageGenerationRegistry } from './imageGenerationRegistry';
import { CloudflareImageProvider } from './providers/cloudflareImageProvider';
import { buildStyledImagePrompt, GeminiImageProvider } from './providers/geminiImageProvider';
import type { ImageGenerationProvider, ImageGenerationRequest, ImageGenerationResult } from './types';

function createMockImageProvider(
  overrides: Partial<ImageGenerationProvider> = {}
): ImageGenerationProvider {
  return {
    provider: 'gemini',
    label: 'Mock Gemini Image',
    isConfigured: () => true,
    getDefaultModelId: () => 'gemini-2.5-flash-image',
    generateImage: async (request: ImageGenerationRequest): Promise<ImageGenerationResult> => ({
      mimeType: 'image/png',
      base64Data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      dataUrl:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      provider: 'gemini',
      modelId: 'gemini-2.5-flash-image',
      revisedPrompt: request.prompt,
    }),
    ...overrides,
  };
}

function createMockModelRegistry(): ModelRegistry {
  return new ModelRegistry([
    {
      provider: 'gemini',
      label: 'Mock Gemini',
      isConfigured: () => true,
      getModels: () => [{ id: 'gemini-2.5-flash', provider: 'gemini', label: 'Gemini', configured: true, isPlaceholder: false }],
      generate: async () => ({
        text: JSON.stringify({
          intent: 'DRAW',
          responseText: 'Drawn!',
          proposedActions: [],
        }),
      }),
    },
  ]);
}

test('buildStyledImagePrompt applies requested drawing styles', () => {
  const graphite = buildStyledImagePrompt('human portrait', 'graphite_pencil');
  assert.match(graphite, /graphite pencil sketch/i);
  assert.match(graphite, /human portrait/i);

  const coloured = buildStyledImagePrompt('peacock', 'coloured_pencil');
  assert.match(coloured, /coloured pencil/i);
});

test('GeminiImageProvider reports unconfigured when GEMINI_API_KEY is missing', async () => {
  const prev = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const provider = new GeminiImageProvider();
    assert.equal(provider.isConfigured(), false);
    await assert.rejects(() => provider.generateImage({ prompt: 'a tiger' }), /GEMINI_API_KEY is not configured/);
  } finally {
    if (prev !== undefined) process.env.GEMINI_API_KEY = prev;
  }
});

test('AgentOrchestrator routes realistic illustrations to ImageGenerationRegistry', async () => {
  const capturedRequests: ImageGenerationRequest[] = [];
  const imageRegistry = new ImageGenerationRegistry([
    createMockImageProvider({
      generateImage: async (req) => {
        capturedRequests.push(req);
        return {
          mimeType: 'image/png',
          base64Data: 'AAAA',
          dataUrl: 'data:image/png;base64,AAAA',
          provider: 'gemini',
          modelId: 'gemini-2.5-flash-image',
        };
      },
    }),
  ]);

  const orchestrator = new AgentOrchestrator(
    createMockModelRegistry(),
    defaultWhiteboardToolRegistry,
    undefined,
    imageRegistry
  );

  for (const subject of ['Draw a realistic tiger', 'Draw a realistic peacock', 'Draw a realistic flower']) {
    const res = await orchestrator.interpret({ instruction: subject });
    assert.equal(res.intent, 'DRAW');
    assert.equal(res.validationErrors.length, 0);
    assert.equal(res.proposedActions.length, 1);
    assert.equal(res.proposedActions[0]?.type, 'draw_image');
  }

  await orchestrator.interpret({ instruction: 'Draw a graphite pencil sketch of a tiger' });
  assert.equal(capturedRequests[capturedRequests.length - 1]?.style, 'graphite_pencil');

  await orchestrator.interpret({ instruction: 'Draw a coloured pencil artwork of a flower' });
  assert.equal(capturedRequests[capturedRequests.length - 1]?.style, 'coloured_pencil');
});

test('AgentOrchestrator preserves deterministic geometry for mathematical shapes', async () => {
  let imageCalled = false;
  const imageRegistry = new ImageGenerationRegistry([
    createMockImageProvider({
      generateImage: async () => {
        imageCalled = true;
        throw new Error('Should not be called for geometry');
      },
    }),
  ]);

  const orchestrator = new AgentOrchestrator(
    createMockModelRegistry(),
    defaultWhiteboardToolRegistry,
    undefined,
    imageRegistry
  );

  const circleRes = await orchestrator.interpret({ instruction: 'Draw a circle of radius 3cm' });
  assert.equal(imageCalled, false);
  assert.equal(circleRes.intent, 'DRAW');
  assert.equal(circleRes.proposedActions[0]?.type, 'draw_circle');
});

test('AgentOrchestrator returns clear error when image generation fails', async () => {
  const imageRegistry = new ImageGenerationRegistry([
    createMockImageProvider({
      generateImage: async () => {
        throw new Error('Quota exceeded for gemini-2.5-flash-image');
      },
    }),
  ]);

  const orchestrator = new AgentOrchestrator(
    createMockModelRegistry(),
    defaultWhiteboardToolRegistry,
    undefined,
    imageRegistry
  );

  const res = await orchestrator.interpret({ instruction: 'Draw a realistic tiger' });
  assert.equal(res.intent, 'EXPLAIN');
  assert.equal(res.proposedActions.length, 0);
  assert.ok(res.validationErrors[0]?.includes('Quota exceeded'));
});

test('defaultWhiteboardToolRegistry validates draw_image actions', () => {
  const valid = defaultWhiteboardToolRegistry.validateAction(
    { type: 'draw_image', params: { src: 'data:image/png;base64,AAAA', x: 400, y: 300 } },
    0
  );
  assert.equal(valid.error, undefined);
  assert.equal(valid.action?.type, 'draw_image');

  const invalid = defaultWhiteboardToolRegistry.validateAction({ type: 'draw_image', params: { src: '' } }, 0);
  assert.ok(invalid.error);
});

test('CloudflareImageProvider handles unconfigured, JSON success, auth error, and quota error', async () => {
  const prevAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
  const prevToken = process.env.CLOUDFLARE_API_TOKEN;
  const origFetch = globalThis.fetch;

  try {
    delete process.env.CLOUDFLARE_ACCOUNT_ID;
    delete process.env.CLOUDFLARE_API_TOKEN;
    const provider = new CloudflareImageProvider();
    assert.equal(provider.isConfigured(), false);
    await assert.rejects(() => provider.generateImage({ prompt: 'tiger' }), /must be configured/);

    process.env.CLOUDFLARE_ACCOUNT_ID = 'acct_test';
    process.env.CLOUDFLARE_API_TOKEN = 'tok_test';
    assert.equal(provider.isConfigured(), true);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: true, result: { image: 'QUFBQQ==' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch;

    const okResult = await provider.generateImage({ prompt: 'realistic tiger', style: 'realistic' });
    assert.equal(okResult.provider, 'cloudflare');
    assert.equal(okResult.dataUrl, 'data:image/png;base64,QUFBQQ==');

    globalThis.fetch = (async () =>
      new Response('Unauthorized', { status: 401 })) as typeof fetch;
    await assert.rejects(() => provider.generateImage({ prompt: 'tiger' }), /authentication failed/i);

    globalThis.fetch = (async () =>
      new Response('Rate limited', { status: 429 })) as typeof fetch;
    await assert.rejects(() => provider.generateImage({ prompt: 'tiger' }), /quota or rate limit exceeded/i);
  } finally {
    globalThis.fetch = origFetch;
    if (prevAccount !== undefined) process.env.CLOUDFLARE_ACCOUNT_ID = prevAccount;
    else delete process.env.CLOUDFLARE_ACCOUNT_ID;
    if (prevToken !== undefined) process.env.CLOUDFLARE_API_TOKEN = prevToken;
    else delete process.env.CLOUDFLARE_API_TOKEN;
  }
});
