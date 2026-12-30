import { Router, type Request, type Response } from 'express';
import { requireAuth } from '../middleware/requireAuth';
import {
  getAiProvidersStatus,
  removeAiProviderCredentials,
  saveAiProviderCredentials,
  type AiCredentialKey,
  type AiSettingsProviderId,
} from '../services/aiCredentialsStore';

const VALID_PROVIDERS = new Set<AiSettingsProviderId>(['gemini', 'groq', 'cloudflare']);

function parseProviderId(raw: unknown): AiSettingsProviderId | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim() as AiSettingsProviderId;
  return VALID_PROVIDERS.has(trimmed) ? trimmed : null;
}

type AuthenticatedRequest = Request & { user?: { id: string } };

function getAuthenticatedUserId(req: Request): string | null {
  const userId = (req as AuthenticatedRequest).user?.id;
  return typeof userId === 'string' && userId ? userId : null;
}

export function createSettingsRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/ai', (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized', message: 'Authentication is required.', statusCode: 401 });
      return;
    }
    res.status(200).json({
      providers: getAiProvidersStatus(userId),
    });
  });

  router.put('/ai/:provider', (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized', message: 'Authentication is required.', statusCode: 401 });
      return;
    }
    const providerId = parseProviderId(req.params.provider);
    if (!providerId) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Unsupported AI provider.',
        statusCode: 400,
      });
      return;
    }

    const body = req.body as { values?: Record<string, unknown> } | undefined;
    const rawValues = body?.values;
    if (!rawValues || typeof rawValues !== 'object') {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Please provide credential values to save.',
        statusCode: 400,
      });
      return;
    }

    const sanitized: Partial<Record<AiCredentialKey, string>> = {};
    for (const [key, val] of Object.entries(rawValues)) {
      if (typeof val === 'string' && val.trim().length > 0) {
        sanitized[key as AiCredentialKey] = val.trim();
      }
    }

    if (Object.keys(sanitized).length === 0) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Please enter at least one credential value before saving.',
        statusCode: 400,
      });
      return;
    }

    const updated = saveAiProviderCredentials(userId, providerId, sanitized);
    res.status(200).json({ provider: updated });
  });

  router.delete('/ai/:provider', (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized', message: 'Authentication is required.', statusCode: 401 });
      return;
    }
    const providerId = parseProviderId(req.params.provider);
    if (!providerId) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Unsupported AI provider.',
        statusCode: 400,
      });
      return;
    }

    const updated = removeAiProviderCredentials(userId, providerId);
    res.status(200).json({ provider: updated });
  });

  return router;
}
