'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_TOOL_STYLE } from '@/constants/whiteboard';
import { createWhiteboardEngine } from '@/lib/whiteboard/engineAdapter';
import { TopToolbar, type SaveStatus } from '@/components/whiteboard/TopToolbar';
import { LeftToolbar } from '@/components/whiteboard/LeftToolbar';
import { WhiteboardCanvas } from '@/components/whiteboard/WhiteboardCanvas';
import { SelectionStyleBar } from '@/components/whiteboard/SelectionStyleBar';
import { CanvasSettingsPopover } from '@/components/whiteboard/CanvasSettingsPopover';
import { AskAiAssistant, type ChatMessage } from '@/components/whiteboard/AskAiAssistant';
import { MyWorkModal } from '@/components/whiteboard/MyWorkModal';
import {
  createSavedWhiteboard,
  getSavedWhiteboard,
  getWhiteboardMessages,
  saveWhiteboardMessage,
  updateSavedWhiteboard,
} from '@/lib/whiteboard/whiteboardApi';
import { ClearCanvasDialog } from '@/components/whiteboard/ClearCanvasDialog';
import { NewWhiteboardDialog } from '@/components/whiteboard/NewWhiteboardDialog';
import { ExportPngDialog } from '@/components/whiteboard/ExportPngDialog';
import {
  savePngWithFilePicker,
  triggerFallbackPngDownload,
} from '@/lib/whiteboard/exportPng';
import type {
  TeachingLesson,
  WhiteboardAction,
} from '@geometry-whiteboard/shared';
import type { LessonAlignment } from '@/types/whiteboard';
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
  q: 'set-square',
};

function isInstrumentTool(tool: WhiteboardTool): boolean {
  return (
    tool === 'compass' ||
    tool === 'ruler' ||
    tool === 'protractor' ||
    tool === 'set-square'
  );
}

function createSessionId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `wb-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function WhiteboardWorkspace() {
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const hasAiContentRef = useRef(false);
  const isDirtyRef = useRef(false);

  const engine = useMemo(() => createWhiteboardEngine(), []);

  const [sessionId, setSessionId] = useState<string>(() => createSessionId());
  const [activeTool, setActiveTool] = useState<WhiteboardTool>('pen');
  const [activeShape, setActiveShape] = useState<ShapeVariant>('triangle');
  const [styleSettings, setStyleSettings] =
    useState<ToolStyleSettings>(DEFAULT_TOOL_STYLE);
  const [background, setBackground] = useState<CanvasBackgroundType>('plain');

  const [isStylePanelOpen, setIsStylePanelOpen] = useState(false);
  const [isShapesMenuOpen, setIsShapesMenuOpen] = useState(false);
  const [isCanvasSettingsOpen, setIsCanvasSettingsOpen] = useState(false);
  const [isClearDialogOpen, setIsClearDialogOpen] = useState(false);
  const [isNewBoardDialogOpen, setIsNewBoardDialogOpen] = useState(false);
  const [isSavingForNewBoard, setIsSavingForNewBoard] = useState(false);
  const [pendingExportDataUrl, setPendingExportDataUrl] = useState<string | null>(
    null
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);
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
    return engine.subscribeHistory((nextHistory) => {
      isDirtyRef.current = true;
      setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev));
      setHistoryState(nextHistory);
    });
  }, [engine]);

  useEffect(() => {
    return engine.subscribeSelection(setHasSelection);
  }, [engine]);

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

  const defaultExportFilename = `geometry-whiteboard-${background}.png`;

  const handleExport = useCallback(async () => {
    const dataUrl = engine.exportAsPng(background);
    if (!dataUrl) {
      showNotice('Canvas is not ready to export yet');
      return;
    }

    try {
      const result = await savePngWithFilePicker(dataUrl, defaultExportFilename);
      if (result.status === 'saved') {
        showNotice(`Exported ${result.filename}`);
        return;
      }
      if (result.status === 'cancelled') {
        return;
      }
      setPendingExportDataUrl(dataUrl);
    } catch {
      showNotice('Could not save exported PNG');
    }
  }, [background, defaultExportFilename, engine, showNotice]);

  const handleConfirmFallbackExport = useCallback(
    (filename: string) => {
      if (!pendingExportDataUrl) {
        return;
      }
      const savedName = triggerFallbackPngDownload(
        pendingExportDataUrl,
        filename
      );
      setPendingExportDataUrl(null);
      showNotice(`Exported ${savedName}`);
    },
    [pendingExportDataUrl, showNotice]
  );

  const handleSelectTool = useCallback(
    (tool: WhiteboardTool) => {
      if (tool === 'image') {
        setIsShapesMenuOpen(false);
        setIsCanvasSettingsOpen(false);
        setIsStylePanelOpen(false);
        fileInputRef.current?.click();
        return;
      }

      if (tool === 'clear-canvas') {
        setIsShapesMenuOpen(false);
        setIsCanvasSettingsOpen(false);
        setIsStylePanelOpen(false);
        setIsClearDialogOpen(true);
        return;
      }

      if (tool === 'canvas-settings') {
        setIsShapesMenuOpen(false);
        setIsStylePanelOpen(false);
        setIsCanvasSettingsOpen((prev) => !prev);
        return;
      }

      if (tool === 'shapes') {
        setIsCanvasSettingsOpen(false);
        setIsStylePanelOpen(false);
        setIsShapesMenuOpen((prev) =>
          activeTool === 'shapes' ? !prev : true
        );
        setActiveTool('shapes');
        return;
      }

      if (tool === 'pen') {
        setIsShapesMenuOpen(false);
        setIsCanvasSettingsOpen(false);
        setIsStylePanelOpen((prev) => (activeTool === 'pen' ? !prev : true));
        setActiveTool('pen');
        return;
      }

      setIsShapesMenuOpen(false);
      setIsCanvasSettingsOpen(false);
      setIsStylePanelOpen(false);
      setActiveTool(tool);
    },
    [activeTool]
  );

  const handleSelectShape = useCallback((shape: ShapeVariant) => {
    setActiveShape(shape);
    setActiveTool('shapes');
    setIsShapesMenuOpen(false);
    setIsStylePanelOpen(false);
  }, []);

  const handleChangeStyle = useCallback(
    (next: Partial<ToolStyleSettings>) => {
      setStyleSettings((prev) => ({ ...prev, ...next }));
      engine.applyStyleToSelection(next);
    },
    [engine]
  );

  const handleSelectBackground = useCallback((next: CanvasBackgroundType) => {
    setBackground(next);
  }, []);

  const handleConfirmClearCanvas = useCallback(() => {
    engine.clearCanvas();
    setIsClearDialogOpen(false);
    showNotice('Whiteboard cleared (use Undo to restore)');
  }, [engine, showNotice]);

  const handleDeleteSelected = useCallback(() => {
    engine.deleteSelected();
  }, [engine]);

  const handleExecuteAiActions = useCallback(
    (actions: WhiteboardAction[]) => {
      return engine.executeAiActions(actions);
    },
    [engine]
  );

  const handleRenderLessonStep = useCallback(
    (
      lesson: TeachingLesson,
      stepIndex: number,
      showAll: boolean,
      alignment?: LessonAlignment
    ) => {
      return engine.renderLessonStep(lesson, stepIndex, showAll, alignment);
    },
    [engine]
  );

  const handleRenderAnswer = useCallback(
    (question: string, answer: string) => {
      return engine.renderAiAnswer(question, answer);
    },
    [engine]
  );

  const handleSetLessonAlignment = useCallback(
    (alignment: LessonAlignment) => {
      engine.setLessonAlignment(alignment);
    },
    [engine]
  );

  const handleImageSelected = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) {
        event.target.value = '';
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : null;
        if (!dataUrl) {
          showNotice(`Could not read image: ${file.name}`);
          return;
        }
        void engine
          .insertImage(dataUrl)
          .then((inserted) => {
            if (inserted) {
              showNotice(`Inserted image: ${file.name}`);
            }
          })
          .catch(() => {
            showNotice(`Failed to load image: ${file.name}`);
          });
      };
      reader.readAsDataURL(file);
      event.target.value = '';
    },
    [engine, showNotice]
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
        if (pendingExportDataUrl) {
          setPendingExportDataUrl(null);
          return;
        }
        if (isClearDialogOpen) {
          setIsClearDialogOpen(false);
          return;
        }
        if (isNewBoardDialogOpen) {
          if (!isSavingForNewBoard) {
            setIsNewBoardDialogOpen(false);
          }
          return;
        }
        setIsShapesMenuOpen(false);
        setIsCanvasSettingsOpen(false);
        setIsStylePanelOpen(false);
        if (isInstrumentTool(activeTool)) {
          setActiveTool('select');
        }
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (engine.deleteSelected()) {
          event.preventDefault();
        }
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
  }, [
    activeTool,
    engine,
    handleRedo,
    handleSelectTool,
    handleUndo,
    isClearDialogOpen,
    isNewBoardDialogOpen,
    isSavingForNewBoard,
    pendingExportDataUrl,
  ]);

  const [activeWhiteboardId, setActiveWhiteboardId] = useState<string | null>(null);
  const [whiteboardTitle, setWhiteboardTitle] = useState('Untitled Whiteboard');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [isMyWorkOpen, setIsMyWorkOpen] = useState(false);
  const [loadedMessages, setLoadedMessages] = useState<ChatMessage[] | undefined>(undefined);
  const loadRequestIdRef = useRef(0);

  const handleSaveWhiteboard = useCallback(async (): Promise<boolean> => {
    const canvasState = engine.exportJson();
    if (!canvasState) return false;
    setSaveStatus('saving');
    try {
      if (activeWhiteboardId) {
        const updated = await updateSavedWhiteboard(activeWhiteboardId, {
          title: whiteboardTitle,
          canvasState,
        });
        setWhiteboardTitle(updated.title);
      } else {
        const created = await createSavedWhiteboard(whiteboardTitle, canvasState);
        setActiveWhiteboardId(created.id);
        setWhiteboardTitle(created.title);
      }
      isDirtyRef.current = false;
      setSaveStatus('saved');
      return true;
    } catch {
      setSaveStatus('error');
      return false;
    }
  }, [activeWhiteboardId, engine, whiteboardTitle]);

  const startFreshSession = useCallback(() => {
    loadRequestIdRef.current += 1;
    engine.resetSession();
    setBackground('plain');
    setActiveWhiteboardId(null);
    setWhiteboardTitle('Untitled Whiteboard');
    setSaveStatus('idle');
    setLoadedMessages(undefined);
    setIsShapesMenuOpen(false);
    setIsCanvasSettingsOpen(false);
    setIsStylePanelOpen(false);
    setIsNewBoardDialogOpen(false);
    hasAiContentRef.current = false;
    isDirtyRef.current = false;
    setSessionId(createSessionId());
  }, [engine]);

  const handleTitleChange = useCallback((nextTitle: string) => {
    isDirtyRef.current = true;
    setWhiteboardTitle(nextTitle);
    setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev));
  }, []);

  const handleAskAiContentChange = useCallback((hasContent: boolean) => {
    hasAiContentRef.current = hasContent;
  }, []);

  const hasUnsavedWork = useCallback(() => {
    return isDirtyRef.current && (engine.hasContent() || hasAiContentRef.current);
  }, [engine]);

  const handleRequestNewWhiteboard = useCallback(() => {
    setIsShapesMenuOpen(false);
    setIsCanvasSettingsOpen(false);
    setIsStylePanelOpen(false);

    if (!hasUnsavedWork()) {
      startFreshSession();
      showNotice('Started a new whiteboard');
      return;
    }

    setIsNewBoardDialogOpen(true);
  }, [hasUnsavedWork, showNotice, startFreshSession]);

  const handleSaveAndStartNewWhiteboard = useCallback(async () => {
    setIsSavingForNewBoard(true);
    try {
      const saved = await handleSaveWhiteboard();
      if (!saved) {
        setIsNewBoardDialogOpen(false);
        showNotice('Could not save whiteboard. Current session was kept.');
        return;
      }
      startFreshSession();
      showNotice('Whiteboard saved. Started a new whiteboard.');
    } finally {
      setIsSavingForNewBoard(false);
    }
  }, [handleSaveWhiteboard, showNotice, startFreshSession]);

  const handleDontSaveAndStartNewWhiteboard = useCallback(() => {
    startFreshSession();
    showNotice('Started a new whiteboard');
  }, [showNotice, startFreshSession]);

  const handleCancelNewWhiteboard = useCallback(() => {
    if (!isSavingForNewBoard) {
      setIsNewBoardDialogOpen(false);
    }
  }, [isSavingForNewBoard]);

  const handleOpenWhiteboard = useCallback(
    async (id: string) => {
      const requestId = ++loadRequestIdRef.current;
      try {
        const [wb, history] = await Promise.all([
          getSavedWhiteboard(id),
          getWhiteboardMessages(id),
        ]);
        if (requestId !== loadRequestIdRef.current) return;

        await engine.loadJson(wb.canvasState ?? {});

        setActiveWhiteboardId(wb.id);
        setWhiteboardTitle(wb.title);
        setSaveStatus('saved');
        isDirtyRef.current = false;
        setSessionId(createSessionId());
        const mappedMessages = history.messages
          .filter((m): m is typeof m & { role: 'user' | 'assistant' } => m.role !== 'system')
          .map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            createdAt: new Date(m.createdAt).getTime(),
          }));
        hasAiContentRef.current = mappedMessages.length > 0;
        setLoadedMessages(mappedMessages);
      } catch {
        setSaveStatus('error');
      }
    },
    [engine]
  );

  const handlePersistMessage = useCallback(
    (role: 'user' | 'assistant', content: string) => {
      isDirtyRef.current = true;
      setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev));
      if (!activeWhiteboardId) return;
      void saveWhiteboardMessage(activeWhiteboardId, role, content).catch(() => {
        // Non-blocking persistence error
      });
    },
    [activeWhiteboardId]
  );

  return (
    <div
      ref={workspaceRef}
      className="flex h-dvh w-screen flex-col overflow-hidden bg-slate-50 text-slate-900 select-none"
    >
      <TopToolbar
        historyState={historyState}
        isFullscreen={isFullscreen}
        whiteboardTitle={whiteboardTitle}
        saveStatus={saveStatus}
        onTitleChange={handleTitleChange}
        onNewWhiteboard={handleRequestNewWhiteboard}
        onSave={() => void handleSaveWhiteboard()}
        onOpenMyWork={() => setIsMyWorkOpen(true)}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onExport={handleExport}
        onToggleFullscreen={handleToggleFullscreen}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <LeftToolbar
          activeTool={activeTool}
          activeShape={activeShape}
          isStylePanelOpen={isStylePanelOpen}
          isShapesMenuOpen={isShapesMenuOpen}
          isCanvasSettingsOpen={isCanvasSettingsOpen}
          styleSettings={styleSettings}
          onSelectTool={handleSelectTool}
          onSelectShape={handleSelectShape}
          onChangeStyle={handleChangeStyle}
          onCloseStylePanel={() => setIsStylePanelOpen(false)}
        />

        <main className="relative flex min-w-0 flex-1 overflow-hidden">
          <WhiteboardCanvas
            engine={engine}
            activeTool={activeTool}
            activeShape={activeShape}
            background={background}
            styleSettings={styleSettings}
            statusNotice={statusNotice}
            onCanvasInteract={() => {
              setIsShapesMenuOpen(false);
              setIsCanvasSettingsOpen(false);
              setIsStylePanelOpen(false);
            }}
            onExitInstrument={() => setActiveTool('select')}
          />

          <SelectionStyleBar
            visible={activeTool === 'select' && hasSelection}
            styleSettings={styleSettings}
            onChangeStyle={handleChangeStyle}
            onDeleteSelected={handleDeleteSelected}
          />

          <CanvasSettingsPopover
            isOpen={isCanvasSettingsOpen}
            background={background}
            onSelectBackground={handleSelectBackground}
            onClose={() => setIsCanvasSettingsOpen(false)}
          />

          <AskAiAssistant
            sessionId={sessionId}
            onExecuteActions={handleExecuteAiActions}
            onRenderLessonStep={handleRenderLessonStep}
            onRenderAnswer={handleRenderAnswer}
            onSetLessonAlignment={handleSetLessonAlignment}
            initialMessages={loadedMessages}
            onPersistMessage={handlePersistMessage}
            onContentChange={handleAskAiContentChange}
          />
        </main>
      </div>

      <MyWorkModal
        isOpen={isMyWorkOpen}
        activeWhiteboardId={activeWhiteboardId}
        onClose={() => setIsMyWorkOpen(false)}
        onOpenWhiteboard={(id) => void handleOpenWhiteboard(id)}
      />

      <ClearCanvasDialog
        isOpen={isClearDialogOpen}
        onCancel={() => setIsClearDialogOpen(false)}
        onConfirm={handleConfirmClearCanvas}
      />

      <NewWhiteboardDialog
        open={isNewBoardDialogOpen}
        isSaving={isSavingForNewBoard}
        onSave={() => void handleSaveAndStartNewWhiteboard()}
        onDontSave={handleDontSaveAndStartNewWhiteboard}
        onCancel={handleCancelNewWhiteboard}
      />

      <ExportPngDialog
        isOpen={Boolean(pendingExportDataUrl)}
        defaultFilename={defaultExportFilename}
        previewDataUrl={pendingExportDataUrl}
        onCancel={() => setPendingExportDataUrl(null)}
        onConfirm={handleConfirmFallbackExport}
      />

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
