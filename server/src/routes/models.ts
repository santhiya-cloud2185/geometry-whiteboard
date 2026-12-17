import { Router, type Request, type Response } from 'express';
import { defaultModelRegistry, type ModelRegistry } from '../ai/modelRegistry';

// Public endpoint: only exposes supported providers, placeholder models, and config status.
export function createModelsRouter(registry: ModelRegistry = defaultModelRegistry): Router {
  const router = Router();

  router.get('/', (_req: Request, res: Response) => {
    res.status(200).json({
      providers: registry.getProviders(),
      models: registry.getModels(),
    });
  });

  return router;
}