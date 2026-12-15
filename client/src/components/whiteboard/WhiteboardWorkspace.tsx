'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_TOOL_STYLE } from '@/constants/whiteboard';
import { createWhiteboardEngine } from '@/lib/whiteboard/engineAdapter';
import { TopToolbar } from '@/components/whiteboard/TopToolbar';
import { LeftToolbar } from '@/components/whiteboard/LeftToolbar';
import { WhiteboardCanvas } from '@/components/whiteboard/WhiteboardCanvas';
import { FloatingStylePanel } from '@/components/whiteboard/FloatingStylePanel';
import { CanvasSettingsPopover } from '@/components/whiteboard/CanvasSettingsPopover';
import type {
  CanvasBackgroundType,
  ShapeVariant,
  ToolStyleSettings,
  WhiteboardHistoryState,
  WhiteboardTool,
} from '@/types/whiteboard';

const TOOL_SHORTCUTS: Record<string, WhiteboardTool> = {
  v: 'select',
  p: 'pen',
  e: 'eraser',
  s: 'shapes',
  t: 'text',
  c: 'compass',
  r: 'ruler',
  g: 'protractor',
};

export function WhiteboardWorkspace() {
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const engine = useMemo(() => createWhiteboardEngine(), []);

  const [activeTool, setActiveTool] = useState<WhiteboardTool>('pen');
  const [activeShape, setActiveShape] = useState<ShapeVariant>('triangle');
  const [styleSettings, setStyleSettings] =
    useState<ToolStyleSettings>(DEFAULT_TOOL_STYLE);
  const [background, setBackground] = useState<CanvasBackgroundType>('graph');

  const [isStylePanelOpen, setIsStylePanelOpen] = useState(true);
  const [isShapesMenuOpen, setIsShapesMenuOpen] = useState(false);
  const [isCanvasSettingsOpen, setIsCanvasSettingsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [historyState, setHistoryState] = useState<WhiteboardHistoryState>(() =>
    engine.getHistoryState()
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const showNotice = useCallback((message: string) => {
    setStatusNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setStatusNotice(null);
      noticeTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        const target = workspaceRef.current ?? document.documentElement;
        await target.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      showNotice('Fullscreen mode is not available in this browser context');
    }
  }, [showNotice]);

  const handleUndo = useCallback(() => {
    engine.undo();
    setHistoryState(engine.getHistoryState());
  }, [engine]);

  const handleRedo = useCallback(() => {
    engine.redo();
    setHistoryState(engine.getHistoryState());
  }, [engine]);

  const handleExport = useCallback(() => {
    const dataUrl = engine.exportAsPng(background);
    if (!dataUrl) {
      showNotice('Canvas is not ready to export yet');
      return;
    }

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `geometry-whiteboard-${background}.png`;
    link.click();
    showNotice('Exported whiteboard PNG');
  }, [background, engine, showNotice]);

  const handleSelectTool = useCallback(
    (tool: WhiteboardTool) => {
      if (tool === 'image') {
        setIsShapesMenuOpen(false);
        setIsCanvasSettingsOpen(false);
        fileInputRef.current?.click();
        return;
      }

      if (tool === 'canvas-settings') {
        setIsShapesMenuOpen(false);
        setIsCanvasSettingsOpen((prev) => !prev);
        return;
      }

      if (tool === 'shapes') {
        setIsCanvasSettingsOpen(false);
        setIsShapesMenuOpen((prev) =>
          activeTool === 'shapes' ? !prev : true
        );
        setActiveTool('shapes');
        return;
      }

      setIsShapesMenuOpen(false);
      setIsCanvasSettingsOpen(false);
      setActiveTool(tool);
    },
    [activeTool]
  );

  const handleSelectShape = useCallback((shape: ShapeVariant) => {
    setActiveShape(shape);
    setActiveTool('shapes');
    setIsShapesMenuOpen(false);
  }, []);

  const handleChangeStyle = useCallback((next: Partial<ToolStyleSettings>) => {
    setStyleSettings((prev) => ({ ...prev, ...next }));
  }, []);

  const handleSelectBackground = useCallback((next: CanvasBackgroundType) => {
    setBackground(next);
  }, []);

  const handleImageSelected = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) {
        showNotice(`Image selected: ${file.name} (ready for canvas placement)`);
      }
      event.target.value = '';
    },
    [showNotice]
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'Escape') {
        setIsShapesMenuOpen(false);
        setIsCanvasSettingsOpen(false);
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        handleRedo();
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === 'i') {
        event.preventDefault();
        handleSelectTool('image');
        return;
      }

      const mappedTool = TOOL_SHORTCUTS[key];
      if (mappedTool) {
        event.preventDefault();
        handleSelectTool(mappedTool);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleRedo, handleSelectTool, handleUndo]);

  return (
    <div
      ref={workspaceRef}
      className="flex h-dvh w-screen flex-col overflow-hidden bg-slate-50 text-slate-900 select-none"
    >
      <TopToolbar
        historyState={historyState}
        isFullscreen={isFullscreen}
        isStylePanelOpen={isStylePanelOpen}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onExport={handleExport}
        onToggleFullscreen={handleToggleFullscreen}
        onToggleStylePanel={() => setIsStylePanelOpen((prev) => !prev)}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <LeftToolbar
          activeTool={activeTool}
          activeShape={activeShape}
          isShapesMenuOpen={isShapesMenuOpen}
          isCanvasSettingsOpen={isCanvasSettingsOpen}
          onSelectTool={handleSelectTool}
          onSelectShape={handleSelectShape}
        />

        <main className="relative flex min-w-0 flex-1 overflow-hidden">
          <WhiteboardCanvas
            engine={engine}
            activeTool={activeTool}
            activeShape={activeShape}
            background={background}
            styleSettings={styleSettings}
            statusNotice={statusNotice}
            onOpenCanvasSettings={() => {
              setIsShapesMenuOpen(false);
              setIsCanvasSettingsOpen(true);
            }}
          />

          <FloatingStylePanel
            isOpen={isStylePanelOpen}
            activeTool={activeTool}
            activeShape={activeShape}
            styleSettings={styleSettings}
            onChangeStyle={handleChangeStyle}
            onClose={() => setIsStylePanelOpen(false)}
          />

          <CanvasSettingsPopover
            isOpen={isCanvasSettingsOpen}
            background={background}
            onSelectBackground={handleSelectBackground}
            onClose={() => setIsCanvasSettingsOpen(false)}
          />
        </main>
      </div>

      {/* Hidden file picker for Image Insertion tool */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageSelected}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />
    </div>
  );
}
