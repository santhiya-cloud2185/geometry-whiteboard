'use client';

import { useEffect, useRef } from 'react';
import {
  BACKGROUND_OPTIONS,
  LEFT_TOOLBAR_ITEMS,
} from '@/constants/whiteboard';
import type {
  CanvasBackgroundType,
  ShapeVariant,
  ToolStyleSettings,
  WhiteboardEngineAdapter,
  WhiteboardTool,
} from '@/types/whiteboard';

interface WhiteboardCanvasProps {
  engine: WhiteboardEngineAdapter;
  activeTool: WhiteboardTool;
  activeShape: ShapeVariant;
  background: CanvasBackgroundType;
  styleSettings: ToolStyleSettings;
  statusNotice: string | null;
  onOpenCanvasSettings: () => void;
}

function getCursorClass(tool: WhiteboardTool): string {
  switch (tool) {
    case 'select':
      return 'cursor-default';
    case 'text':
      return 'cursor-text';
    case 'eraser':
      return 'cursor-cell';
    default:
      return 'cursor-crosshair';
  }
}

function getBackgroundClass(background: CanvasBackgroundType): string {
  switch (background) {
    case 'plain':
      return 'canvas-bg-plain';
    case 'dotted':
      return 'canvas-bg-dotted';
    case 'graph':
      return 'canvas-bg-graph';
  }
}

export function WhiteboardCanvas({
  engine,
  activeTool,
  activeShape,
  background,
  styleSettings,
  statusNotice,
  onOpenCanvasSettings,
}: WhiteboardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return;
    }

    engine.mount(canvas, container);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }
      engine.resize(entry.contentRect.width, entry.contentRect.height);
    });

    observer.observe(container);

    return () => {
      observer.disconnect();
      engine.dispose();
    };
  }, [engine]);

  useEffect(() => {
    engine.setTool(activeTool, activeShape);
  }, [engine, activeTool, activeShape]);

  useEffect(() => {
    engine.setStyle(styleSettings);
  }, [engine, styleSettings]);

  useEffect(() => {
    engine.setBackground(background);
  }, [engine, background]);

  const activeToolDef = LEFT_TOOLBAR_ITEMS.find(
    (item) => item.id === activeTool
  );
  const backgroundDef = BACKGROUND_OPTIONS.find(
    (item) => item.id === background
  );

  const activeToolLabel =
    activeTool === 'shapes'
      ? `Shapes (${activeShape.charAt(0).toUpperCase()}${activeShape.slice(1)})`
      : activeToolDef?.label ?? activeTool;

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full flex-1 overflow-hidden ${getBackgroundClass(background)}`}
    >
      {/* Interactive Canvas Host (ready for Fabric.js attachment) */}
      <canvas
        ref={canvasRef}
        aria-label="Geometry whiteboard drawing canvas"
        className={`block h-full w-full ${getCursorClass(activeTool)}`}
      />

      {/* Transient Notification Banner */}
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute top-4 left-1/2 z-20 -translate-x-1/2 rounded-full border border-slate-200/90 bg-white/95 px-4 py-1.5 text-xs font-medium text-slate-700 shadow-md backdrop-blur-md"
        >
          {statusNotice}
        </div>
      )}

      {/* Subtle Bottom-Right Status Strip */}
      <div className="pointer-events-none absolute right-3 bottom-3 z-10 flex flex-wrap items-center justify-end gap-2 sm:right-4 sm:bottom-4">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/90 px-3 py-1.5 text-xs text-slate-600 shadow-sm backdrop-blur-md">
          <span className="font-medium text-slate-900">{activeToolLabel}</span>
          <span className="text-slate-300" aria-hidden="true">
            |
          </span>
          <button
            type="button"
            onClick={onOpenCanvasSettings}
            className="font-medium text-indigo-600 transition hover:text-indigo-700"
            title="Change canvas background"
          >
            {backgroundDef?.label ?? 'Graph Grid'}
          </button>
        </div>
      </div>
    </div>
  );
}
