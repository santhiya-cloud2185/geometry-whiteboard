import type { WhiteboardAction } from '@geometry-whiteboard/shared';
import type { IllustrationPlan } from './illustrationTypes';

/**
 * Builds an ordered multi-layer illustration plan using freehand strokes,
 * smooth Bezier paths, and independent stroke/fill colors.
 */
export function createIllustrationPlan(
  subject: string,
  style: 'pencil' | 'pen' | 'brush' = 'pencil',
  fillColor?: string
): IllustrationPlan {
  const strokeColor = style === 'pencil' ? '#334155' : '#1e293b';
  const strokeWidth = style === 'brush' ? 4 : style === 'pencil' ? 2 : 2.5;
  const opacity = style === 'pencil' ? 0.85 : 1;

  const outlinePath: WhiteboardAction = {
    type: 'draw_path',
    params: {
      pathData: 'M 280 240 Q 350 160 420 240 Q 430 330 350 350 Q 270 330 280 240 Z',
      strokeColor,
      ...(fillColor ? { fillColor } : {}),
      strokeWidth,
      opacity,
      style,
      layer: 'outline',
    },
  };

  const detailStroke: WhiteboardAction = {
    type: 'draw_freehand',
    params: {
      points: [
        { x: 310, y: 245 },
        { x: 325, y: 240 },
        { x: 340, y: 245 },
      ],
      strokeColor,
      strokeWidth: Math.max(1.5, strokeWidth - 0.5),
      opacity,
      style,
      layer: 'features',
    },
  };

  return {
    subject,
    style,
    steps: [
      {
        stepNumber: 1,
        layer: 'outline',
        description: `Sketch base outline for ${subject}`,
        actions: [outlinePath],
      },
      {
        stepNumber: 2,
        layer: 'features',
        description: `Add ${style} feature strokes for ${subject}`,
        actions: [detailStroke],
      },
    ],
  };
}

export function flattenIllustrationPlan(plan: IllustrationPlan): WhiteboardAction[] {
  return plan.steps.flatMap((step) => step.actions);
}
