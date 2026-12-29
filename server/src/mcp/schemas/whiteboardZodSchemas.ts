import * as z from 'zod/v4';
import type { WhiteboardAction } from '@geometry-whiteboard/shared';

/**
 * Shared 2D point schema for geometry tools.
 */
export const point2DSchema = z.object({
  x: z.number().finite().describe('X coordinate on the canvas.'),
  y: z.number().finite().describe('Y coordinate on the canvas.'),
});

/**
 * Zod v4 input schemas for all 10 Geometry Whiteboard tools.
 * Kept in sync with WhiteboardAction in @geometry-whiteboard/shared
 * and validated via defaultWhiteboardToolRegistry.validateAction().
 */
export const whiteboardToolZodSchemas = {
  draw_circle: z.object({
    x: z.number().finite().describe('Center X coordinate.'),
    y: z.number().finite().describe('Center Y coordinate.'),
    radius: z.number().finite().positive().describe('Circle radius (must be > 0).'),
    label: z.string().optional().describe('Optional text label.'),
    color: z.string().optional().describe('Optional stroke or fill color.'),
  }),

  draw_rectangle: z.object({
    x: z.number().finite().describe('Top-left X coordinate.'),
    y: z.number().finite().describe('Top-left Y coordinate.'),
    width: z.number().finite().positive().describe('Rectangle width (must be > 0).'),
    height: z.number().finite().positive().describe('Rectangle height (must be > 0).'),
    label: z.string().optional().describe('Optional text label.'),
    color: z.string().optional().describe('Optional stroke or fill color.'),
  }),

  draw_triangle: z.object({
    points: z
      .array(point2DSchema)
      .length(3)
      .describe('Array of exactly 3 { x, y } vertices.'),
    label: z.string().optional().describe('Optional text label.'),
    color: z.string().optional().describe('Optional stroke or fill color.'),
  }),

  draw_line: z.object({
    x1: z.number().finite().describe('Start X coordinate.'),
    y1: z.number().finite().describe('Start Y coordinate.'),
    x2: z.number().finite().describe('End X coordinate.'),
    y2: z.number().finite().describe('End Y coordinate.'),
    label: z.string().optional().describe('Optional text label.'),
    color: z.string().optional().describe('Optional stroke color.'),
  }),

  draw_polygon: z.object({
    points: z
      .array(point2DSchema)
      .min(3)
      .describe('Array of at least 3 { x, y } vertices.'),
    label: z.string().optional().describe('Optional text label.'),
    color: z.string().optional().describe('Optional stroke or fill color.'),
  }),

  draw_text: z.object({
    x: z.number().finite().describe('Top-left X coordinate of the text annotation.'),
    y: z.number().finite().describe('Top-left Y coordinate of the text annotation.'),
    text: z.string().min(1).describe('Text content to display on the whiteboard.'),
    fontSize: z.number().finite().positive().optional().describe('Optional font size in pixels (must be > 0).'),
    color: z.string().optional().describe('Optional text color.'),
    bold: z.boolean().optional().describe('Whether to render text in bold.'),
  }),

  erase: z.object({
    targetId: z.string().optional().describe('Optional ID of the shape to erase.'),
    x: z.number().finite().optional().describe('Optional erase center X coordinate.'),
    y: z.number().finite().optional().describe('Optional erase center Y coordinate.'),
    radius: z.number().finite().positive().optional().describe('Optional erase radius (must be > 0).'),
  }),

  undo: z.object({}),

  redo: z.object({}),

  clear_canvas: z.object({}),

  draw_freehand: z.object({
    points: z.array(point2DSchema).min(2),
    strokeColor: z.string().optional(),
    strokeWidth: z.number().finite().positive().optional(),
    style: z.enum(['pencil', 'pen', 'brush']).optional(),
    opacity: z.number().finite().min(0).max(1).optional(),
    layer: z.string().optional(),
  }),

  draw_path: z.object({
    pathData: z.string().min(1),
    strokeColor: z.string().optional(),
    fillColor: z.string().optional(),
    strokeWidth: z.number().finite().positive().optional(),
    opacity: z.number().finite().min(0).max(1).optional(),
    style: z.enum(['pencil', 'pen', 'brush']).optional(),
    layer: z.string().optional(),
  }),

  fill_shape: z.object({
    targetId: z.string().optional(),
    fillColor: z.string().min(1),
    opacity: z.number().finite().min(0).max(1).optional(),
  }),

  draw_graph: z.object({
    id: z.string().min(1),
    type: z.enum([
      'linear',
      'quadratic',
      'points',
      'table',
      'line_graph',
      'multi_equation',
      'bar',
      'pie',
      'inequality',
    ]),
    title: z.string(),
    equations: z.array(z.string()),
    xAxis: z.object({
      label: z.string(),
      min: z.number().finite(),
      max: z.number().finite(),
      step: z.number().finite().positive(),
    }),
    yAxis: z.object({
      label: z.string(),
      min: z.number().finite(),
      max: z.number().finite(),
      step: z.number().finite().positive(),
    }),
    gridScale: z.number().finite().positive(),
    series: z.array(
      z.object({
        id: z.string(),
        label: z.string(),
        kind: z.enum(['line', 'curve', 'points', 'bar', 'pie', 'inequality']),
        equation: z.string().optional(),
        color: z.string(),
        points: z.array(
          z.object({
            x: z.number().finite(),
            y: z.number().finite(),
            label: z.string().optional(),
          })
        ),
        curvePoints: z
          .array(
            z.object({
              x: z.number().finite(),
              y: z.number().finite(),
              label: z.string().optional(),
            })
          )
          .optional(),
      })
    ),
    tablePoints: z
      .array(
        z.object({
          x: z.number().finite(),
          y: z.number().finite(),
          label: z.string().optional(),
        })
      )
      .optional(),
    bars: z
      .array(
        z.object({
          label: z.string(),
          value: z.number().finite(),
          color: z.string().optional(),
        })
      )
      .optional(),
    slices: z
      .array(
        z.object({
          label: z.string(),
          value: z.number().finite().nonnegative(),
          percentage: z.number().finite().min(0).max(100),
          angleDeg: z.number().finite().min(0).max(360),
          color: z.string().optional(),
        })
      )
      .optional(),
    inequality: z
      .object({
        operator: z.enum(['<', '<=', '>', '>=']),
        slope: z.number().finite(),
        intercept: z.number().finite(),
        dashed: z.boolean(),
      })
      .optional(),
    intersections: z
      .array(
        z.object({
          x: z.number().finite(),
          y: z.number().finite(),
          label: z.string().optional(),
        })
      )
      .optional(),
  }),

  draw_image: z.object({
    src: z.string().min(1),
    x: z.number().finite().optional(),
    y: z.number().finite().optional(),
    width: z.number().finite().positive().optional(),
    height: z.number().finite().positive().optional(),
    label: z.string().optional(),
    alt: z.string().optional(),
  }),
} as const satisfies Record<WhiteboardAction['type'], z.ZodTypeAny>;

export type WhiteboardToolName = keyof typeof whiteboardToolZodSchemas;
