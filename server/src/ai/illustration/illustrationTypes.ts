import type { WhiteboardAction } from '@geometry-whiteboard/shared';

export type IllustrationLayer = 'background' | 'outline' | 'features' | 'color' | 'shading';

export interface IllustrationPlanStep {
  stepNumber: number;
  layer: IllustrationLayer;
  description: string;
  actions: WhiteboardAction[];
}

export interface IllustrationPlan {
  subject: string;
  style: 'pencil' | 'pen' | 'brush';
  steps: IllustrationPlanStep[];
}
