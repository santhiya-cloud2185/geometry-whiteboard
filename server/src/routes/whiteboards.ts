import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { ApiErrorResponse } from '@geometry-whiteboard/shared';
import { requireAuth } from '../middleware/requireAuth';
type AuthenticatedRequest = Request & { user?: { id: string; email?: string; name?: string } };
import {
  createWhiteboard,
  deleteWhiteboard,
  getConversationHistory,
  getWhiteboardById,
  listWhiteboards,
  saveConversationMessage,
  updateWhiteboard,
} from '../services/whiteboardStore';

const createWhiteboardSchema = z.object({
  title: z.string().max(200).optional().default('Untitled Whiteboard'),
  canvasState: z.record(z.string(), z.unknown()).optional().default({}),
});

const updateWhiteboardSchema = z
  .object({
    title: z.string().max(200).optional(),
    canvasState: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((data) => data.title !== undefined || data.canvasState !== undefined, {
    message: 'At least one of title or canvasState must be provided.',
  });

const createMessageSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string().min(1).max(20000),
});

export function createWhiteboardsRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.post('/', async (req: AuthenticatedRequest, res: Response) => {
    const parsed = createWhiteboardSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Invalid whiteboard payload.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    try {
      const whiteboard = await createWhiteboard(
        req.user!.id,
        parsed.data.title,
        parsed.data.canvasState
      );
      res.status(201).json({ whiteboard });
    } catch (err) {
      console.error('Failed to create whiteboard:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to save whiteboard.',
        statusCode: 500,
      } satisfies ApiErrorResponse);
    }
  });

  router.get('/', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const whiteboards = await listWhiteboards(req.user!.id);
      res.status(200).json({ whiteboards });
    } catch (err) {
      console.error('Failed to list whiteboards:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to load whiteboards.',
        statusCode: 500,
      } satisfies ApiErrorResponse);
    }
  });

  router.get('/:id', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const whiteboard = await getWhiteboardById(req.user!.id, String(req.params.id));
      if (!whiteboard) {
        res.status(404).json({
          error: 'Not Found',
          message: 'Whiteboard not found.',
          statusCode: 404,
        } satisfies ApiErrorResponse);
        return;
      }
      res.status(200).json({ whiteboard });
    } catch (err) {
      console.error('Failed to get whiteboard:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to load whiteboard.',
        statusCode: 500,
      } satisfies ApiErrorResponse);
    }
  });

  router.put('/:id', async (req: AuthenticatedRequest, res: Response) => {
    const parsed = updateWhiteboardSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Invalid whiteboard update payload.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    try {
      const whiteboard = await updateWhiteboard(
        req.user!.id,
        String(req.params.id),
        parsed.data
      );
      if (!whiteboard) {
        res.status(404).json({
          error: 'Not Found',
          message: 'Whiteboard not found.',
          statusCode: 404,
        } satisfies ApiErrorResponse);
        return;
      }
      res.status(200).json({ whiteboard });
    } catch (err) {
      console.error('Failed to update whiteboard:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to update whiteboard.',
        statusCode: 500,
      } satisfies ApiErrorResponse);
    }
  });

  router.delete('/:id', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const deleted = await deleteWhiteboard(req.user!.id, String(req.params.id));
      if (!deleted) {
        res.status(404).json({
          error: 'Not Found',
          message: 'Whiteboard not found.',
          statusCode: 404,
        } satisfies ApiErrorResponse);
        return;
      }
      res.status(200).json({ success: true });
    } catch (err) {
      console.error('Failed to delete whiteboard:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to delete whiteboard.',
        statusCode: 500,
      } satisfies ApiErrorResponse);
    }
  });

  router.post('/:id/messages', async (req: AuthenticatedRequest, res: Response) => {
    const parsed = createMessageSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Invalid conversation message payload.',
        statusCode: 400,
      } satisfies ApiErrorResponse);
      return;
    }

    try {
      const message = await saveConversationMessage(
        req.user!.id,
        String(req.params.id),
        parsed.data.role,
        parsed.data.content
      );
      if (!message) {
        res.status(404).json({
          error: 'Not Found',
          message: 'Whiteboard not found.',
          statusCode: 404,
        } satisfies ApiErrorResponse);
        return;
      }
      res.status(201).json({ message });
    } catch (err) {
      console.error('Failed to save conversation message:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to save message.',
        statusCode: 500,
      } satisfies ApiErrorResponse);
    }
  });

  router.get('/:id/messages', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const history = await getConversationHistory(req.user!.id, String(req.params.id));
      if (!history) {
        res.status(404).json({
          error: 'Not Found',
          message: 'Whiteboard not found.',
          statusCode: 404,
        } satisfies ApiErrorResponse);
        return;
      }
      res.status(200).json(history);
    } catch (err) {
      console.error('Failed to load conversation history:', err);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to load conversation history.',
        statusCode: 500,
      } satisfies ApiErrorResponse);
    }
  });

  return router;
}
