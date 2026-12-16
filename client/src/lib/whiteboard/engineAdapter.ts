import type {
  CanvasBackgroundType,
  ShapeVariant,
  ToolStyleSettings,
  WhiteboardEngineAdapter,
  WhiteboardHistoryState,
  WhiteboardTool,
} from '@/types/whiteboard';

function paintBackgroundOnContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  background: CanvasBackgroundType
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  if (background === 'dotted') {
    const spacing = 24;
    ctx.fillStyle = '#cbd5e1';
    for (let x = spacing; x < width; x += spacing) {
      for (let y = spacing; y < height; y += spacing) {
        ctx.beginPath();
        ctx.arc(x, y, 1.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return;
  }

  if (background === 'graph') {
    const minor = 24;
    const major = 120;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x += minor) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = 0; y <= height; y += minor) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(100, 116, 139, 0.34)';
    ctx.beginPath();
    for (let x = 0; x <= width; x += major) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = 0; y <= height; y += major) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
  }
}

/**
 * UI-stage canvas adapter implementing WhiteboardEngineAdapter.
 * Manages DPI-aware canvas sizing and PNG export while keeping lifecycle
 * hooks clean for replacing with a Fabric.js canvas controller.
 */
export class FabricReadyCanvasAdapter implements WhiteboardEngineAdapter {
  private canvas: HTMLCanvasElement | null = null;
  private width = 0;
  private height = 0;
  private activeTool: WhiteboardTool = 'select';
  private activeShape: ShapeVariant = 'triangle';
  private style: ToolStyleSettings | null = null;
  private background: CanvasBackgroundType = 'graph';

  mount(canvas: HTMLCanvasElement, container: HTMLElement): void {
    this.canvas = canvas;
    const rect = container.getBoundingClientRect();
    this.resize(rect.width, rect.height);
  }

  dispose(): void {
    this.canvas = null;
  }

  resize(width: number, height: number): void {
    if (!this.canvas || width <= 0 || height <= 0) {
      return;
    }

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.width = Math.floor(width);
    this.height = Math.floor(height);

    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  setTool(tool: WhiteboardTool, shape?: ShapeVariant): void {
    this.activeTool = tool;
    if (shape) {
      this.activeShape = shape;
    }
  }

  setStyle(style: ToolStyleSettings): void {
    this.style = style;
  }

  setBackground(background: CanvasBackgroundType): void {
    this.background = background;
  }

  undo(): void {
    // Reserved for Fabric.js command history integration.
  }

  redo(): void {
    // Reserved for Fabric.js command history integration.
  }

  getHistoryState(): WhiteboardHistoryState {
    return {
      canUndo: false,
      canRedo: false,
    };
  }

  getDebugSnapshot(): {
    tool: WhiteboardTool;
    shape: ShapeVariant;
    background: CanvasBackgroundType;
    style: ToolStyleSettings | null;
  } {
    return {
      tool: this.activeTool,
      shape: this.activeShape,
      background: this.background,
      style: this.style,
    };
  }

  exportAsPng(background: CanvasBackgroundType): string | null {
    if (!this.canvas || this.width <= 0 || this.height <= 0) {
      return null;
    }

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = this.width;
    exportCanvas.height = this.height;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    paintBackgroundOnContext(ctx, this.width, this.height, background);
    ctx.drawImage(this.canvas, 0, 0, this.width, this.height);
    return exportCanvas.toDataURL('image/png');
  }
}

export function createWhiteboardEngine(): WhiteboardEngineAdapter {
  return new FabricReadyCanvasAdapter();
}
