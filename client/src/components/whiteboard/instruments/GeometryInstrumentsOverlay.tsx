'use client';

import { CompassInstrument } from '@/components/whiteboard/instruments/CompassInstrument';
import { ProtractorInstrument } from '@/components/whiteboard/instruments/ProtractorInstrument';
import { RulerInstrument } from '@/components/whiteboard/instruments/RulerInstrument';
import { SetSquareInstrument } from '@/components/whiteboard/instruments/SetSquareInstrument';
import type {
  ToolStyleSettings,
  WhiteboardEngineAdapter,
  WhiteboardTool,
} from '@/types/whiteboard';

interface GeometryInstrumentsOverlayProps {
  activeTool: WhiteboardTool;
  engine: WhiteboardEngineAdapter;
  containerRef: React.RefObject<HTMLDivElement | null>;
  canvasWidth: number;
  canvasHeight: number;
  styleSettings: ToolStyleSettings;
  onExitInstrument: () => void;
}

export function GeometryInstrumentsOverlay({
  activeTool,
  engine,
  containerRef,
  canvasWidth,
  canvasHeight,
  styleSettings,
  onExitInstrument,
}: GeometryInstrumentsOverlayProps) {
  switch (activeTool) {
    case 'compass':
      return (
        <CompassInstrument
          engine={engine}
          containerRef={containerRef}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          styleSettings={styleSettings}
          onExit={onExitInstrument}
        />
      );
    case 'ruler':
      return (
        <RulerInstrument
          engine={engine}
          containerRef={containerRef}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          styleSettings={styleSettings}
          onExit={onExitInstrument}
        />
      );
    case 'protractor':
      return (
        <ProtractorInstrument
          engine={engine}
          containerRef={containerRef}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          styleSettings={styleSettings}
          onExit={onExitInstrument}
        />
      );
    case 'set-square':
      return (
        <SetSquareInstrument
          engine={engine}
          containerRef={containerRef}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          styleSettings={styleSettings}
          onExit={onExitInstrument}
        />
      );
    default:
      return null;
  }
}
