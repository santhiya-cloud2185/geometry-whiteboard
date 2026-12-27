import type { WhiteboardAction } from '@geometry-whiteboard/shared';
import type { DrawingStyle, IllustrationSubject } from './conversationContext';
import { extractColor } from './geometryUtils';

export interface IllustrationStyleOptions {
  style?: DrawingStyle;
  fillColor?: string;
  instruction?: string;
}

export function buildIllustrationActions(
  subject: IllustrationSubject,
  options: DrawingStyle | IllustrationStyleOptions = 'standard'
): WhiteboardAction[] {
  const opts: IllustrationStyleOptions =
    typeof options === 'string' ? { style: options } : options;
  const style = opts.style ?? 'standard';
  const stroke = style === 'pencil' ? '#334155' : opts.fillColor;
  const accent = opts.fillColor ?? (style === 'pencil' ? '#475569' : undefined);

  switch (subject) {
    case 'house': {
      const instr = opts.instruction ?? '';
      const roofMatch = /\b(red|blue|green|orange|yellow|purple|pink|brown|black|gray|grey|teal)\s+roof\b/i.exec(instr);
      const wallMatch = /\b(red|blue|green|orange|yellow|purple|pink|brown|black|gray|grey|teal)\s+walls?\b/i.exec(instr);
      const roofColor = (roofMatch ? extractColor(roofMatch[1]!) : undefined) ?? accent ?? '#dc2626';
      const wallColor = (wallMatch ? extractColor(wallMatch[1]!) : undefined) ?? stroke ?? '#2563eb';
      return [
        { type: 'draw_rectangle', params: { x: 240, y: 240, width: 220, height: 160, color: wallColor } },
        { type: 'draw_triangle', params: { points: [{ x: 220, y: 240 }, { x: 350, y: 140 }, { x: 480, y: 240 }], color: roofColor } },
        { type: 'draw_rectangle', params: { x: 325, y: 310, width: 50, height: 90, color: stroke ?? '#92400e' } },
        { type: 'draw_rectangle', params: { x: 265, y: 270, width: 40, height: 40, color: accent ?? '#0284c7' } },
      ];
    }
    case 'ice cream':
      return [
        { type: 'draw_triangle', params: { points: [{ x: 300, y: 260 }, { x: 400, y: 260 }, { x: 350, y: 410 }], color: stroke ?? '#d97706' } },
        { type: 'draw_circle', params: { x: 350, y: 225, radius: 52, color: accent ?? '#ec4899' } },
        { type: 'draw_circle', params: { x: 350, y: 165, radius: 14, color: accent ?? '#dc2626' } },
      ];
    case 'tiger':
      return [
        { type: 'draw_circle', params: { x: 350, y: 260, radius: 75, color: stroke ?? '#ea580c' } },
        { type: 'draw_circle', params: { x: 295, y: 195, radius: 22, color: stroke ?? '#ea580c' } },
        { type: 'draw_circle', params: { x: 405, y: 195, radius: 22, color: stroke ?? '#ea580c' } },
        { type: 'draw_circle', params: { x: 325, y: 245, radius: 8, color: accent ?? '#1e293b' } },
        { type: 'draw_circle', params: { x: 375, y: 245, radius: 8, color: accent ?? '#1e293b' } },
        { type: 'draw_triangle', params: { points: [{ x: 340, y: 270 }, { x: 360, y: 270 }, { x: 350, y: 285 }], color: accent ?? '#1e293b' } },
        { type: 'draw_line', params: { x1: 285, y1: 255, x2: 310, y2: 260, color: accent ?? '#1e293b' } },
        { type: 'draw_line', params: { x1: 390, y1: 260, x2: 415, y2: 255, color: accent ?? '#1e293b' } },
      ];
    case 'peacock':
      return [
        { type: 'draw_circle', params: { x: 350, y: 260, radius: 95, color: accent ?? '#0d9488' } },
        { type: 'draw_circle', params: { x: 350, y: 290, radius: 38, color: stroke ?? '#1d4ed8' } },
        { type: 'draw_circle', params: { x: 350, y: 235, radius: 20, color: stroke ?? '#1d4ed8' } },
        { type: 'draw_triangle', params: { points: [{ x: 344, y: 240 }, { x: 356, y: 240 }, { x: 350, y: 252 }], color: accent ?? '#f59e0b' } },
      ];
    case 'tree':
      return [
        { type: 'draw_rectangle', params: { x: 330, y: 280, width: 40, height: 120, color: stroke ?? '#92400e' } },
        { type: 'draw_circle', params: { x: 350, y: 220, radius: 70, color: accent ?? '#16a34a' } },
      ];
    case 'flower':
      return [
        { type: 'draw_line', params: { x1: 350, y1: 270, x2: 350, y2: 410, color: stroke ?? '#16a34a' } },
        { type: 'draw_circle', params: { x: 350, y: 195, radius: 26, color: accent ?? '#ec4899' } },
        { type: 'draw_circle', params: { x: 385, y: 230, radius: 26, color: accent ?? '#ec4899' } },
        { type: 'draw_circle', params: { x: 315, y: 230, radius: 26, color: accent ?? '#ec4899' } },
        { type: 'draw_circle', params: { x: 350, y: 265, radius: 26, color: accent ?? '#ec4899' } },
        { type: 'draw_circle', params: { x: 350, y: 230, radius: 20, color: stroke ?? '#f59e0b' } },
      ];
    case 'bird':
      return [
        { type: 'draw_circle', params: { x: 350, y: 260, radius: 45, color: stroke ?? '#0284c7' } },
        { type: 'draw_circle', params: { x: 395, y: 230, radius: 22, color: stroke ?? '#0284c7' } },
        { type: 'draw_triangle', params: { points: [{ x: 415, y: 226 }, { x: 415, y: 236 }, { x: 435, y: 231 }], color: accent ?? '#f59e0b' } },
      ];
    case 'car':
      return [
        { type: 'draw_rectangle', params: { x: 230, y: 260, width: 240, height: 65, color: stroke ?? '#2563eb' } },
        { type: 'draw_rectangle', params: { x: 280, y: 210, width: 130, height: 50, color: stroke ?? '#2563eb' } },
        { type: 'draw_circle', params: { x: 280, y: 330, radius: 26, color: accent ?? '#1e293b' } },
        { type: 'draw_circle', params: { x: 420, y: 330, radius: 26, color: accent ?? '#1e293b' } },
      ];
  }
}
