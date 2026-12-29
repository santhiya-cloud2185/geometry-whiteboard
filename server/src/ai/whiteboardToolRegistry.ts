import type {
  ClearCanvasAction,
  DrawCircleAction,
  DrawFreehandAction,
  DrawGraphAction,
  DrawImageAction,
  DrawLineAction,
  DrawPathAction,
  DrawPolygonAction,
  DrawRectangleAction,
  DrawTextAction,
  DrawTriangleAction,
  EraseAction,
  FillShapeAction,
  Point2D,
  RedoAction,
  UndoAction,
  WhiteboardAction,
} from '@geometry-whiteboard/shared';

export interface GeminiSchemaProperty {
  type: 'STRING' | 'NUMBER' | 'INTEGER' | 'BOOLEAN' | 'ARRAY' | 'OBJECT';
  description?: string;
  items?: GeminiSchemaProperty;
  properties?: Record<string, GeminiSchemaProperty>;
  required?: string[];
}

export interface GeminiFunctionDeclaration {
  name: string;
  description: string;
  parameters: {
    type: 'OBJECT';
    properties: Record<string, GeminiSchemaProperty>;
    required?: string[];
  };
}

export interface WhiteboardToolValidationResult<TAction extends WhiteboardAction = WhiteboardAction> {
  action?: TAction;
  error?: string;
}

export interface WhiteboardToolDefinition<TAction extends WhiteboardAction = WhiteboardAction> {
  readonly name: TAction['type'];
  readonly description: string;
  readonly parameters: GeminiFunctionDeclaration['parameters'];
  validate(rawParams: Record<string, unknown>, index: number): WhiteboardToolValidationResult<TAction>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPoint2D(value: unknown): value is Point2D {
  return isPlainObject(value) && isFiniteNumber(value.x) && isFiniteNumber(value.y);
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string';
}

const POINT_2D_SCHEMA: GeminiSchemaProperty = {
  type: 'OBJECT',
  properties: {
    x: { type: 'NUMBER', description: 'X coordinate on the canvas.' },
    y: { type: 'NUMBER', description: 'Y coordinate on the canvas.' },
  },
  required: ['x', 'y'],
};

const drawCircleTool: WhiteboardToolDefinition<DrawCircleAction> = {
  name: 'draw_circle',
  description: 'Draw a circle on the whiteboard at (x, y) with a positive radius.',
  parameters: {
    type: 'OBJECT',
    properties: {
      x: { type: 'NUMBER', description: 'Center X coordinate.' },
      y: { type: 'NUMBER', description: 'Center Y coordinate.' },
      radius: { type: 'NUMBER', description: 'Circle radius (must be > 0).' },
      label: { type: 'STRING', description: 'Optional text label.' },
      color: { type: 'STRING', description: 'Optional stroke or fill color.' },
    },
    required: ['x', 'y', 'radius'],
  },
  validate(params, index) {
    if (
      !isFiniteNumber(params.x) ||
      !isFiniteNumber(params.y) ||
      !isFiniteNumber(params.radius) ||
      params.radius <= 0 ||
      !isOptionalString(params.label) ||
      !isOptionalString(params.color)
    ) {
      return { error: `Action[${index}] (draw_circle) requires finite x, y, and radius > 0.` };
    }
    return {
      action: {
        type: 'draw_circle',
        params: {
          x: params.x,
          y: params.y,
          radius: params.radius,
          ...(params.label !== undefined ? { label: params.label } : {}),
          ...(params.color !== undefined ? { color: params.color } : {}),
        },
      },
    };
  },
};

const drawRectangleTool: WhiteboardToolDefinition<DrawRectangleAction> = {
  name: 'draw_rectangle',
  description: 'Draw a rectangle on the whiteboard at (x, y) with positive width and height.',
  parameters: {
    type: 'OBJECT',
    properties: {
      x: { type: 'NUMBER', description: 'Top-left X coordinate.' },
      y: { type: 'NUMBER', description: 'Top-left Y coordinate.' },
      width: { type: 'NUMBER', description: 'Rectangle width (must be > 0).' },
      height: { type: 'NUMBER', description: 'Rectangle height (must be > 0).' },
      label: { type: 'STRING', description: 'Optional text label.' },
      color: { type: 'STRING', description: 'Optional stroke or fill color.' },
    },
    required: ['x', 'y', 'width', 'height'],
  },
  validate(params, index) {
    if (
      !isFiniteNumber(params.x) ||
      !isFiniteNumber(params.y) ||
      !isFiniteNumber(params.width) ||
      params.width <= 0 ||
      !isFiniteNumber(params.height) ||
      params.height <= 0 ||
      !isOptionalString(params.label) ||
      !isOptionalString(params.color)
    ) {
      return {
        error: `Action[${index}] (draw_rectangle) requires finite x, y, width > 0, and height > 0.`,
      };
    }
    return {
      action: {
        type: 'draw_rectangle',
        params: {
          x: params.x,
          y: params.y,
          width: params.width,
          height: params.height,
          ...(params.label !== undefined ? { label: params.label } : {}),
          ...(params.color !== undefined ? { color: params.color } : {}),
        },
      },
    };
  },
};

const drawTriangleTool: WhiteboardToolDefinition<DrawTriangleAction> = {
  name: 'draw_triangle',
  description: 'Draw a triangle on the whiteboard defined by 3 2D vertices.',
  parameters: {
    type: 'OBJECT',
    properties: {
      points: {
        type: 'ARRAY',
        description: 'Array of exactly 3 {x, y} vertex coordinates.',
        items: POINT_2D_SCHEMA,
      },
      label: { type: 'STRING', description: 'Optional text label.' },
      color: { type: 'STRING', description: 'Optional stroke or fill color.' },
    },
    required: ['points'],
  },
  validate(params, index) {
    if (
      !Array.isArray(params.points) ||
      params.points.length !== 3 ||
      !params.points.every(isPoint2D) ||
      !isOptionalString(params.label) ||
      !isOptionalString(params.color)
    ) {
      return { error: `Action[${index}] (draw_triangle) requires exactly 3 valid 2D points.` };
    }
    const [p1, p2, p3] = params.points as [Point2D, Point2D, Point2D];
    return {
      action: {
        type: 'draw_triangle',
        params: {
          points: [p1, p2, p3],
          ...(params.label !== undefined ? { label: params.label } : {}),
          ...(params.color !== undefined ? { color: params.color } : {}),
        },
      },
    };
  },
};

const drawLineTool: WhiteboardToolDefinition<DrawLineAction> = {
  name: 'draw_line',
  description: 'Draw a straight line segment from (x1, y1) to (x2, y2).',
  parameters: {
    type: 'OBJECT',
    properties: {
      x1: { type: 'NUMBER', description: 'Start X coordinate.' },
      y1: { type: 'NUMBER', description: 'Start Y coordinate.' },
      x2: { type: 'NUMBER', description: 'End X coordinate.' },
      y2: { type: 'NUMBER', description: 'End Y coordinate.' },
      label: { type: 'STRING', description: 'Optional text label.' },
      color: { type: 'STRING', description: 'Optional stroke color.' },
    },
    required: ['x1', 'y1', 'x2', 'y2'],
  },
  validate(params, index) {
    if (
      !isFiniteNumber(params.x1) ||
      !isFiniteNumber(params.y1) ||
      !isFiniteNumber(params.x2) ||
      !isFiniteNumber(params.y2) ||
      !isOptionalString(params.label) ||
      !isOptionalString(params.color)
    ) {
      return { error: `Action[${index}] (draw_line) requires finite x1, y1, x2, y2.` };
    }
    return {
      action: {
        type: 'draw_line',
        params: {
          x1: params.x1,
          y1: params.y1,
          x2: params.x2,
          y2: params.y2,
          ...(params.label !== undefined ? { label: params.label } : {}),
          ...(params.color !== undefined ? { color: params.color } : {}),
        },
      },
    };
  },
};

const drawPolygonTool: WhiteboardToolDefinition<DrawPolygonAction> = {
  name: 'draw_polygon',
  description: 'Draw a closed polygon defined by 3 or more 2D vertices.',
  parameters: {
    type: 'OBJECT',
    properties: {
      points: {
        type: 'ARRAY',
        description: 'Array of 3 or more {x, y} vertex coordinates.',
        items: POINT_2D_SCHEMA,
      },
      label: { type: 'STRING', description: 'Optional text label.' },
      color: { type: 'STRING', description: 'Optional stroke or fill color.' },
    },
    required: ['points'],
  },
  validate(params, index) {
    if (
      !Array.isArray(params.points) ||
      params.points.length < 3 ||
      !params.points.every(isPoint2D) ||
      !isOptionalString(params.label) ||
      !isOptionalString(params.color)
    ) {
      return { error: `Action[${index}] (draw_polygon) requires at least 3 valid 2D points.` };
    }
    return {
      action: {
        type: 'draw_polygon',
        params: {
          points: params.points,
          ...(params.label !== undefined ? { label: params.label } : {}),
          ...(params.color !== undefined ? { color: params.color } : {}),
        },
      },
    };
  },
};

const eraseTool: WhiteboardToolDefinition<EraseAction> = {
  name: 'erase',
  description: 'Erase an element by targetId or by (x, y) coordinates with optional radius.',
  parameters: {
    type: 'OBJECT',
    properties: {
      targetId: { type: 'STRING', description: 'Optional ID of the shape to erase.' },
      x: { type: 'NUMBER', description: 'Optional X coordinate to erase at.' },
      y: { type: 'NUMBER', description: 'Optional Y coordinate to erase at.' },
      radius: { type: 'NUMBER', description: 'Optional eraser radius (must be > 0).' },
    },
  },
  validate(params, index) {
    const hasTargetId = typeof params.targetId === 'string' && params.targetId.trim().length > 0;
    const hasCoords = isFiniteNumber(params.x) && isFiniteNumber(params.y);
    const validRadius =
      params.radius === undefined || (isFiniteNumber(params.radius) && params.radius > 0);
    if ((!hasTargetId && !hasCoords) || !validRadius) {
      return {
        error: `Action[${index}] (erase) requires targetId or finite (x, y) coordinates, with optional radius > 0.`,
      };
    }
    return {
      action: {
        type: 'erase',
        params: {
          ...(hasTargetId ? { targetId: (params.targetId as string).trim() } : {}),
          ...(hasCoords ? { x: params.x as number, y: params.y as number } : {}),
          ...(params.radius !== undefined ? { radius: params.radius as number } : {}),
        },
      },
    };
  },
};

const undoTool: WhiteboardToolDefinition<UndoAction> = {
  name: 'undo',
  description: 'Undo the last whiteboard action.',
  parameters: {
    type: 'OBJECT',
    properties: {},
  },
  validate() {
    return { action: { type: 'undo', params: {} } };
  },
};

const redoTool: WhiteboardToolDefinition<RedoAction> = {
  name: 'redo',
  description: 'Redo the last undone whiteboard action.',
  parameters: {
    type: 'OBJECT',
    properties: {},
  },
  validate() {
    return { action: { type: 'redo', params: {} } };
  },
};

const drawTextTool: WhiteboardToolDefinition<DrawTextAction> = {
  name: 'draw_text',
  description: 'Draw text, a title, an equation, or an annotation at (x, y) on the whiteboard.',
  parameters: {
    type: 'OBJECT',
    properties: {
      x: { type: 'NUMBER', description: 'X coordinate of the text.' },
      y: { type: 'NUMBER', description: 'Y coordinate of the text.' },
      text: { type: 'STRING', description: 'Non-empty text content to render.' },
      fontSize: { type: 'NUMBER', description: 'Optional font size in pixels (> 0).' },
      color: { type: 'STRING', description: 'Optional CSS color string.' },
      bold: { type: 'BOOLEAN', description: 'Optional bold flag.' },
    },
    required: ['x', 'y', 'text'],
  },
  validate(rawParams, index) {
    if (
      !isFiniteNumber(rawParams.x) ||
      !isFiniteNumber(rawParams.y) ||
      typeof rawParams.text !== 'string' ||
      !rawParams.text.trim()
    ) {
      return {
        error: `Action[${index}] (draw_text): requires finite x, y, and non-empty text.`,
      };
    }
    if (
      rawParams.fontSize !== undefined &&
      (!isFiniteNumber(rawParams.fontSize) || rawParams.fontSize <= 0)
    ) {
      return {
        error: `Action[${index}] (draw_text): fontSize must be a positive number.`,
      };
    }
    if (!isOptionalString(rawParams.color)) {
      return {
        error: `Action[${index}] (draw_text): color must be a string.`,
      };
    }
    if (rawParams.bold !== undefined && typeof rawParams.bold !== 'boolean') {
      return {
        error: `Action[${index}] (draw_text): bold must be a boolean.`,
      };
    }
    return {
      action: {
        type: 'draw_text',
        params: {
          x: rawParams.x,
          y: rawParams.y,
          text: rawParams.text.trim(),
          ...(rawParams.fontSize !== undefined ? { fontSize: rawParams.fontSize } : {}),
          ...(rawParams.color !== undefined ? { color: rawParams.color } : {}),
          ...(rawParams.bold !== undefined ? { bold: rawParams.bold } : {}),
        },
      },
    };
  },
};

const clearCanvasTool: WhiteboardToolDefinition<ClearCanvasAction> = {
  name: 'clear_canvas',
  description: 'Clear all shapes from the whiteboard canvas.',
  parameters: {
    type: 'OBJECT',
    properties: {},
  },
  validate() {
    return { action: { type: 'clear_canvas', params: {} } };
  },
};

/**
 * Single source of truth for whiteboard tool definitions, Gemini function declarations,
 * and strict parameter validation.
 */
export class WhiteboardToolRegistry {
  private readonly tools = new Map<string, WhiteboardToolDefinition>();

  constructor(initialTools: WhiteboardToolDefinition[] = []) {
    for (const tool of initialTools) {
      this.register(tool);
    }
  }

  register<TAction extends WhiteboardAction>(tool: WhiteboardToolDefinition<TAction>): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Whiteboard tool "${tool.name}" is already registered.`);
    }
    this.tools.set(tool.name, tool as unknown as WhiteboardToolDefinition);
  }

  getTool(name: string): WhiteboardToolDefinition | undefined {
    return this.tools.get(name);
  }

  listTools(): WhiteboardToolDefinition[] {
    return Array.from(this.tools.values());
  }

  toGeminiFunctionDeclarations(): GeminiFunctionDeclaration[] {
    return this.listTools().map((tool) => ({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    }));
  }

  validateAction(raw: unknown, index: number): WhiteboardToolValidationResult {
    if (!isPlainObject(raw) || typeof raw.type !== 'string' || !isPlainObject(raw.params)) {
      return {
        error: `Action[${index}] must be an object with string "type" and object "params".`,
      };
    }

    const tool = this.tools.get(raw.type);
    if (!tool) {
      return { error: `Action[${index}] has unsupported type "${raw.type}".` };
    }

    return tool.validate(raw.params, index);
  }
}

const VALID_STYLES = new Set(['pencil', 'pen', 'brush']);

const drawFreehandTool: WhiteboardToolDefinition<DrawFreehandAction> = {
  name: 'draw_freehand',
  description: 'Draw a freehand pencil, pen, or brush stroke using a sequence of 2D points.',
  parameters: {
    type: 'OBJECT',
    properties: {
      points: {
        type: 'ARRAY',
        description: 'Array of {x, y} points (>= 2 points).',
        items: POINT_2D_SCHEMA,
      },
      strokeColor: { type: 'STRING', description: 'Optional stroke color.' },
      strokeWidth: { type: 'NUMBER', description: 'Optional stroke width (> 0).' },
      style: { type: 'STRING', description: 'Drawing style: pencil, pen, or brush.' },
      opacity: { type: 'NUMBER', description: 'Optional opacity between 0 and 1.' },
      layer: { type: 'STRING', description: 'Optional layer name.' },
    },
    required: ['points'],
  },
  validate(params, index) {
    if (!Array.isArray(params.points) || params.points.length < 2 || !params.points.every(isPoint2D)) {
      return { error: `Action[${index}] (draw_freehand) requires at least 2 valid {x, y} points.` };
    }
    if (
      !isOptionalString(params.strokeColor) ||
      !isOptionalString(params.layer) ||
      (params.strokeWidth !== undefined && (!isFiniteNumber(params.strokeWidth) || params.strokeWidth <= 0)) ||
      (params.opacity !== undefined && (!isFiniteNumber(params.opacity) || params.opacity < 0 || params.opacity > 1)) ||
      (params.style !== undefined && (typeof params.style !== 'string' || !VALID_STYLES.has(params.style)))
    ) {
      return { error: `Action[${index}] (draw_freehand) has invalid style or stroke parameters.` };
    }
    return {
      action: {
        type: 'draw_freehand',
        params: {
          points: params.points.map((p) => ({ x: p.x, y: p.y })),
          ...(params.strokeColor !== undefined ? { strokeColor: params.strokeColor } : {}),
          ...(params.strokeWidth !== undefined ? { strokeWidth: params.strokeWidth } : {}),
          ...(params.style !== undefined ? { style: params.style as 'pencil' | 'pen' | 'brush' } : {}),
          ...(params.opacity !== undefined ? { opacity: params.opacity } : {}),
          ...(params.layer !== undefined ? { layer: params.layer } : {}),
        },
      },
    };
  },
};

const drawPathTool: WhiteboardToolDefinition<DrawPathAction> = {
  name: 'draw_path',
  description: 'Draw a smooth SVG-style Bezier path with independent stroke and fill colors.',
  parameters: {
    type: 'OBJECT',
    properties: {
      pathData: { type: 'STRING', description: 'SVG path data string (e.g. "M 100 100 Q 150 50 200 100").' },
      strokeColor: { type: 'STRING', description: 'Optional stroke color.' },
      fillColor: { type: 'STRING', description: 'Optional fill color.' },
      strokeWidth: { type: 'NUMBER', description: 'Optional stroke width (> 0).' },
      opacity: { type: 'NUMBER', description: 'Optional opacity between 0 and 1.' },
      style: { type: 'STRING', description: 'Drawing style: pencil, pen, or brush.' },
      layer: { type: 'STRING', description: 'Optional layer name.' },
    },
    required: ['pathData'],
  },
  validate(params, index) {
    if (typeof params.pathData !== 'string' || !params.pathData.trim()) {
      return { error: `Action[${index}] (draw_path) requires a non-empty "pathData" string.` };
    }
    if (
      !isOptionalString(params.strokeColor) ||
      !isOptionalString(params.fillColor) ||
      !isOptionalString(params.layer) ||
      (params.strokeWidth !== undefined && (!isFiniteNumber(params.strokeWidth) || params.strokeWidth <= 0)) ||
      (params.opacity !== undefined && (!isFiniteNumber(params.opacity) || params.opacity < 0 || params.opacity > 1)) ||
      (params.style !== undefined && (typeof params.style !== 'string' || !VALID_STYLES.has(params.style)))
    ) {
      return { error: `Action[${index}] (draw_path) has invalid style or color parameters.` };
    }
    return {
      action: {
        type: 'draw_path',
        params: {
          pathData: params.pathData.trim(),
          ...(params.strokeColor !== undefined ? { strokeColor: params.strokeColor } : {}),
          ...(params.fillColor !== undefined ? { fillColor: params.fillColor } : {}),
          ...(params.strokeWidth !== undefined ? { strokeWidth: params.strokeWidth } : {}),
          ...(params.opacity !== undefined ? { opacity: params.opacity } : {}),
          ...(params.style !== undefined ? { style: params.style as 'pencil' | 'pen' | 'brush' } : {}),
          ...(params.layer !== undefined ? { layer: params.layer } : {}),
        },
      },
    };
  },
};

const fillShapeTool: WhiteboardToolDefinition<FillShapeAction> = {
  name: 'fill_shape',
  description: 'Apply a solid fill color to an existing closed shape on the whiteboard.',
  parameters: {
    type: 'OBJECT',
    properties: {
      targetId: { type: 'STRING', description: 'Optional target object ID; defaults to the most recent closed shape.' },
      fillColor: { type: 'STRING', description: 'Fill color (e.g. "#ea580c").' },
      opacity: { type: 'NUMBER', description: 'Optional opacity between 0 and 1.' },
    },
    required: ['fillColor'],
  },
  validate(params, index) {
    if (
      typeof params.fillColor !== 'string' ||
      !params.fillColor.trim() ||
      !isOptionalString(params.targetId) ||
      (params.opacity !== undefined && (!isFiniteNumber(params.opacity) || params.opacity < 0 || params.opacity > 1))
    ) {
      return { error: `Action[${index}] (fill_shape) requires a non-empty "fillColor" string.` };
    }
    return {
      action: {
        type: 'fill_shape',
        params: {
          fillColor: params.fillColor.trim(),
          ...(params.targetId !== undefined ? { targetId: params.targetId } : {}),
          ...(params.opacity !== undefined ? { opacity: params.opacity } : {}),
        },
      },
    };
  },
};

const drawImageTool: WhiteboardToolDefinition<DrawImageAction> = {
  name: 'draw_image',
  description: 'Insert a generated raster illustration or image onto the whiteboard.',
  parameters: {
    type: 'OBJECT',
    properties: {
      src: { type: 'STRING', description: 'Image data URL or HTTPS URL.' },
      x: { type: 'NUMBER', description: 'Optional center X coordinate on canvas.' },
      y: { type: 'NUMBER', description: 'Optional center Y coordinate on canvas.' },
      width: { type: 'NUMBER', description: 'Optional target max width in pixels.' },
      height: { type: 'NUMBER', description: 'Optional target max height in pixels.' },
      label: { type: 'STRING', description: 'Optional label for the image.' },
      alt: { type: 'STRING', description: 'Optional alt description.' },
    },
    required: ['src'],
  },
  validate(params, index) {
    if (
      typeof params.src !== 'string' ||
      !params.src.trim() ||
      (params.x !== undefined && !isFiniteNumber(params.x)) ||
      (params.y !== undefined && !isFiniteNumber(params.y)) ||
      (params.width !== undefined && (!isFiniteNumber(params.width) || params.width <= 0)) ||
      (params.height !== undefined && (!isFiniteNumber(params.height) || params.height <= 0)) ||
      !isOptionalString(params.label) ||
      !isOptionalString(params.alt)
    ) {
      return { error: `Action[${index}] (draw_image) requires a non-empty "src" string.` };
    }
    return {
      action: {
        type: 'draw_image',
        params: {
          src: params.src.trim(),
          ...(params.x !== undefined ? { x: params.x } : {}),
          ...(params.y !== undefined ? { y: params.y } : {}),
          ...(params.width !== undefined ? { width: params.width } : {}),
          ...(params.height !== undefined ? { height: params.height } : {}),
          ...(params.label !== undefined ? { label: params.label } : {}),
          ...(params.alt !== undefined ? { alt: params.alt } : {}),
        },
      },
    };
  },
};

const drawGraphTool: WhiteboardToolDefinition<DrawGraphAction> = {
  name: 'draw_graph',
  description: 'Draw a structured mathematical graph (axes, grid, equations, and plotted points) on the whiteboard.',
  parameters: {
    type: 'OBJECT',
    properties: {
      id: { type: 'STRING', description: 'Deterministic graph identifier for deduplication.' },
      type: { type: 'STRING', description: 'Graph type: linear, quadratic, points, table, or multi_equation.' },
      title: { type: 'STRING', description: 'Graph title.' },
    },
    required: ['id', 'type', 'title'],
  },
  validate(params, index) {
    const validTypes = new Set([
      'linear',
      'quadratic',
      'points',
      'table',
      'line_graph',
      'multi_equation',
      'bar',
      'pie',
      'inequality',
    ]);
    if (
      typeof params.id !== 'string' ||
      !params.id.trim() ||
      typeof params.type !== 'string' ||
      !validTypes.has(params.type) ||
      typeof params.title !== 'string' ||
      !Array.isArray(params.series) ||
      !isPlainObject(params.xAxis) ||
      !isPlainObject(params.yAxis) ||
      !isFiniteNumber(params.gridScale) ||
      params.gridScale <= 0
    ) {
      return { error: `Action[${index}] (draw_graph) requires a valid GraphSpec.` };
    }
    const xAxis = params.xAxis;
    const yAxis = params.yAxis;
    if (
      !isFiniteNumber(xAxis.min) ||
      !isFiniteNumber(xAxis.max) ||
      !isFiniteNumber(xAxis.step) ||
      xAxis.max <= xAxis.min ||
      xAxis.step <= 0 ||
      !isFiniteNumber(yAxis.min) ||
      !isFiniteNumber(yAxis.max) ||
      !isFiniteNumber(yAxis.step) ||
      yAxis.max <= yAxis.min ||
      yAxis.step <= 0
    ) {
      return { error: `Action[${index}] (draw_graph) has invalid axis configuration.` };
    }
    return {
      action: {
        type: 'draw_graph',
        params: params as unknown as DrawGraphAction['params'],
      },
    };
  },
};

export const defaultWhiteboardToolRegistry = new WhiteboardToolRegistry([
  drawCircleTool,
  drawRectangleTool,
  drawTriangleTool,
  drawLineTool,
  drawPolygonTool,
  drawGraphTool,
  drawImageTool,
  drawTextTool,
  drawFreehandTool,
  drawPathTool,
  fillShapeTool,
  eraseTool,
  undoTool,
  redoTool,
  clearCanvasTool,
]);
