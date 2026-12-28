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
export type SharedAIProviderId = 'gemini' | 'groq' | 'openai' | 'claude';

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

export interface DrawImageAction {
  type: 'draw_image';
  params: {
    src: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    label?: string;
    alt?: string;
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

export interface DrawFreehandAction {
  type: 'draw_freehand';
  params: {
    points: Point2D[];
    strokeColor?: string;
    strokeWidth?: number;
    style?: 'pencil' | 'pen' | 'brush';
    opacity?: number;
    layer?: string;
  };
}

export interface DrawPathAction {
  type: 'draw_path';
  params: {
    pathData: string;
    strokeColor?: string;
    fillColor?: string;
    strokeWidth?: number;
    opacity?: number;
    style?: 'pencil' | 'pen' | 'brush';
    layer?: string;
  };
}

export interface FillShapeAction {
  type: 'fill_shape';
  params: {
    targetId?: string;
    fillColor: string;
    opacity?: number;
  };
}

export type GraphType =
  | 'linear'
  | 'quadratic'
  | 'points'
  | 'table'
  | 'multi_equation';

export type GraphSeriesKind = 'line' | 'curve' | 'points';

export interface GraphPoint {
  x: number;
  y: number;
  label?: string;
}

export interface GraphAxisConfig {
  label: string;
  min: number;
  max: number;
  step: number;
}

export interface GraphSeries {
  id: string;
  label: string;
  kind: GraphSeriesKind;
  equation?: string;
  color: string;
  points: GraphPoint[];
  curvePoints?: GraphPoint[];
}

export interface GraphSpec {
  id: string;
  type: GraphType;
  title: string;
  equations: string[];
  xAxis: GraphAxisConfig;
  yAxis: GraphAxisConfig;
  gridScale: number;
  series: GraphSeries[];
  tablePoints?: GraphPoint[];
}

export interface DrawGraphAction {
  type: 'draw_graph';
  params: GraphSpec;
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
  | DrawFreehandAction
  | DrawPathAction
  | FillShapeAction
  | DrawGraphAction
  | DrawImageAction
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

export interface AgentConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * Request payload for the AI agent interpretation endpoint.
 */
export type AskAiMode = 'geometry' | 'realistic_drawing' | 'learning';

export interface AgentOrchestrationRequest {
  instruction: string;
  providerId?: SharedAIProviderId;
  modelId?: string;
  mode?: AskAiMode;
  history?: AgentConversationMessage[];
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
  graph?: GraphSpec;
}
