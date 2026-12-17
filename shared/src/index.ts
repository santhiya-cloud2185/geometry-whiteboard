/**
 * Service health states returned by the backend health-check endpoint.
 */
export type HealthStatus = 'ok' | 'degraded' | 'error';

/**
 * Payload returned by GET /api/health.
 */
export interface HealthCheckResponse {
  status: HealthStatus;
  service: string;
  timestamp: string;
  uptimeSeconds: number;
  environment: string;
}

/**
 * Standard JSON error structure returned by backend API routes.
 */
export interface ApiErrorResponse {
  error: string;
  message: string;
  statusCode: number;
}

/**
 * Supported high-level intents for natural-language whiteboard instructions.
 */
export type AgentIntent = 'DRAW' | 'EDIT' | 'EXPLAIN';

/**
 * Supported AI provider identifiers.
 */
export type SharedAIProviderId = 'gemini' | 'openai' | 'claude';

/**
 * 2D coordinate on the whiteboard canvas.
 */
export interface Point2D {
  x: number;
  y: number;
}

export interface DrawCircleAction {
  type: 'draw_circle';
  params: {
    x: number;
    y: number;
    radius: number;
    label?: string;
    color?: string;
  };
}

export interface DrawRectangleAction {
  type: 'draw_rectangle';
  params: {
    x: number;
    y: number;
    width: number;
    height: number;
    label?: string;
    color?: string;
  };
}

export interface DrawTriangleAction {
  type: 'draw_triangle';
  params: {
    points: [Point2D, Point2D, Point2D];
    label?: string;
    color?: string;
  };
}

export interface DrawLineAction {
  type: 'draw_line';
  params: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    label?: string;
    color?: string;
  };
}

export interface DrawPolygonAction {
  type: 'draw_polygon';
  params: {
    points: Point2D[];
    label?: string;
    color?: string;
  };
}

export interface EraseAction {
  type: 'erase';
  params: {
    targetId?: string;
    x?: number;
    y?: number;
    radius?: number;
  };
}

export interface UndoAction {
  type: 'undo';
  params: Record<string, never>;
}

export interface RedoAction {
  type: 'redo';
  params: Record<string, never>;
}

export interface ClearCanvasAction {
  type: 'clear_canvas';
  params: Record<string, never>;
}

export interface DrawTextAction {
  type: 'draw_text';
  params: {
    x: number;
    y: number;
    text: string;
    fontSize?: number;
    color?: string;
    bold?: boolean;
  };
}

/**
 * Strongly typed whiteboard actions proposed by the AI Agent Orchestrator.
 */
export type WhiteboardAction =
  | DrawCircleAction
  | DrawRectangleAction
  | DrawTriangleAction
  | DrawLineAction
  | DrawPolygonAction
  | DrawTextAction
  | EraseAction
  | UndoAction
  | RedoAction
  | ClearCanvasAction;

export interface TeachingStep {
  stepNumber: number;
  title: string;
  explanation?: string;
  equation?: string;
  actions: WhiteboardAction[];
}

export interface TeachingLesson {
  topic: string;
  summary: string;
  steps: TeachingStep[];
  conclusion?: string;
}

/**
 * Request payload for the AI agent interpretation endpoint.
 */
export interface AgentOrchestrationRequest {
  instruction: string;
  providerId?: SharedAIProviderId;
  modelId?: string;
}

/**
 * Structured response returned by the AI agent orchestration service.
 */
export interface AgentOrchestrationResponse {
  intent: AgentIntent;
  responseText: string;
  proposedActions: WhiteboardAction[];
  validationErrors: string[];
  lesson?: TeachingLesson;
}
