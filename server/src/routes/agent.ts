import { Router, type Request, type Response } from 'express';
import type {
  AgentOrchestrationRequest,
  AgentOrchestrationResponse,
  ApiErrorResponse,
} from '@geometry-whiteboard/shared';
import {
  defaultAgentOrchestrator,
  type AgentOrchestrator,
} from '../ai/agentOrchestrator';
import { requireAuth } from '../middleware/requireAuth';
import { runWithAiUserCredentials } from '../services/aiCredentialsStore';

/**
 * Creates the Express router for AI agent orchestration endpoints.
 */
export function createAgentRouter(
  orchestrator: AgentOrchestrator = defaultAgentOrchestrator
): Router {
  const router = Router();

  router.post(
    '/interpret',
    requireAuth,
    async (
      req: Request<unknown, AgentOrchestrationResponse | ApiErrorResponse, Partial<AgentOrchestrationRequest>>,
      res: Response<AgentOrchestrationResponse | ApiErrorResponse>
    ) => {
      const { instruction, providerId, modelId, history } = req.body ?? {};

      if (typeof instruction !== 'string' || !instruction.trim()) {
        res.status(400).json({
          error: 'Bad Request',
          message: 'A non-empty "instruction" string is required.',
          statusCode: 400,
        });
        return;
      }

      try {
        const userId = (req as Request & { user?: { id?: string } }).user?.id;
        const runInterpret = () =>
          orchestrator.interpret({
            instruction,
            providerId,
            modelId,
            history: Array.isArray(history) ? history : undefined,
          });
        const result = userId ? await runWithAiUserCredentials(userId, runInterpret) : await runInterpret();
        res.status(200).json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Agent orchestration failed.';
        res.status(502).json({
          error: 'Bad Gateway',
          message,
          statusCode: 502,
        });
      }
    }
  );

  return router;
}
