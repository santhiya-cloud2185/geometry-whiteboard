'use client';

import { useEffect, useRef, useState } from 'react';
import { getEraserDiameter } from '@/constants/whiteboard';
import { GeometryInstrumentsOverlay } from '@/components/whiteboard/instruments/GeometryInstrumentsOverlay';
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
  onCanvasInteract?: () => void;
  onExitInstrument: () => void;
}

function getCursorClass(tool: WhiteboardTool): string {
  switch (tool) {
    case 'select':
      return 'cursor-default';
    case 'text':
      return 'cursor-text';
    case 'eraser':
      return 'cursor-none';
    case 'compass':
    case 'ruler':
    case 'protractor':
    case 'set-square':
      return 'cursor-default';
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
  onCanvasInteract,
  onExitInstrument,
}: WhiteboardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [eraserCursorPos, setEraserCursorPos] = useState<{
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return;
    }

    const rect = container.getBoundingClientRect();
    setCanvasSize({
      width: Math.floor(rect.width),
      height: Math.floor(rect.height),
    });

    engine.mount(canvas, container);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }
      const nextWidth = Math.floor(entry.contentRect.width);
      const nextHeight = Math.floor(entry.contentRect.height);
      setCanvasSize({ width: nextWidth, height: nextHeight });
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
    if (activeTool !== 'eraser') {
      setEraserCursorPos(null);
    }
  }, [engine, activeTool, activeShape]);

  useEffect(() => {
    engine.setStyle(styleSettings);
  }, [engine, styleSettings]);

  useEffect(() => {
    engine.setBackground(background);
  }, [engine, background]);

  const eraserDiameter = getEraserDiameter(styleSettings.strokeWidth);

  const updateEraserCursor = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'eraser') {
      return;
    }
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const rect = container.getBoundingClientRect();
    setEraserCursorPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    updateEraserCursor(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTool !== 'eraser') {
      return;
    }
    if (e.pointerType === 'touch' && e.buttons === 0) {
      return;
    }
    updateEraserCursor(e);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      setEraserCursorPos(null);
    }
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerLeave={() => setEraserCursorPos(null)}
      className={`relative h-full w-full flex-1 overflow-hidden ${getBackgroundClass(background)}`}
    >
      {/* Interactive Fabric.js Canvas Host (isolated from React overlay siblings) */}
      <div
        className="absolute inset-0 touch-none"
        onPointerDownCapture={onCanvasInteract}
      >
        <canvas
          ref={canvasRef}
          aria-label="Geometry whiteboard drawing canvas"
          className={`block h-full w-full ${getCursorClass(activeTool)}`}
        />
      </div>

      {/* Interactive Geometry Instruments Overlay */}
      <GeometryInstrumentsOverlay
        activeTool={activeTool}
        engine={engine}
        containerRef={containerRef}
        canvasWidth={canvasSize.width}
        canvasHeight={canvasSize.height}
        styleSettings={styleSettings}
        onExitInstrument={onExitInstrument}
      />

      {/* Circular Size-Accurate Eraser Cursor */}
      {activeTool === 'eraser' && eraserCursorPos && (
        <div
          data-testid="eraser-cursor"
          aria-hidden="true"
          className="pointer-events-none absolute z-30 rounded-full border-[1.5px] border-slate-900 bg-white/40 ring-1 ring-white/90 transition-[width,height] duration-75"
          style={{
            left: eraserCursorPos.x,
            top: eraserCursorPos.y,
            width: eraserDiameter,
            height: eraserDiameter,
            transform: 'translate(-50%, -50%)',
          }}
        />
      )}

      {/* Transient Notification Banner */}
      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute top-4 left-1/2 z-30 -translate-x-1/2 rounded-full border border-slate-200/90 bg-white/95 px-4 py-1.5 text-xs font-medium text-slate-700 shadow-md backdrop-blur-md"
        >
          {statusNotice}
        </div>
      )}
    </div>
  );
}
