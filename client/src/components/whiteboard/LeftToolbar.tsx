'use client';

import { LEFT_TOOLBAR_ITEMS } from '@/constants/whiteboard';
import { ShapesPopover } from '@/components/whiteboard/ShapesPopover';
import { ToolIcon } from '@/components/whiteboard/WhiteboardIcons';
import type { ShapeVariant, WhiteboardTool } from '@/types/whiteboard';

interface LeftToolbarProps {
  activeTool: WhiteboardTool;
  activeShape: ShapeVariant;
  isShapesMenuOpen: boolean;
  isCanvasSettingsOpen: boolean;
  onSelectTool: (tool: WhiteboardTool) => void;
  onSelectShape: (shape: ShapeVariant) => void;
}

export function LeftToolbar({
  activeTool,
  activeShape,
  isShapesMenuOpen,
  isCanvasSettingsOpen,
  onSelectTool,
  onSelectShape,
}: LeftToolbarProps) {
  const drawingTools = LEFT_TOOLBAR_ITEMS.slice(0, 5);
  const geometryTools = LEFT_TOOLBAR_ITEMS.slice(5, 9);
  const utilityTools = LEFT_TOOLBAR_ITEMS.slice(9);

  const renderToolButton = (item: (typeof LEFT_TOOLBAR_ITEMS)[number]) => {
    const isActive =
      item.id === 'canvas-settings'
        ? isCanvasSettingsOpen
        : activeTool === item.id;

    const isClearAction = item.id === 'clear-canvas';

    return (
      <div key={item.id} className="relative">
        <button
          type="button"
          onClick={() => onSelectTool(item.id)}
          aria-pressed={item.kind === 'action' ? undefined : isActive}
          aria-label={item.label}
          title={
            item.shortcut ? `${item.label} (${item.shortcut})` : item.label
          }
          className={`group relative flex h-10 w-10 items-center justify-center rounded-xl transition ${
            isActive
              ? 'bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-200'
              : isClearAction
                ? 'text-slate-600 hover:bg-rose-50 hover:text-rose-600'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ToolIcon tool={item.id} className="h-[19px] w-[19px]" />
          {item.id === 'shapes' && (
            <span
              className={`absolute right-1 bottom-1 h-1.5 w-1.5 rounded-full ${
                isActive ? 'bg-indigo-200' : 'bg-slate-400'
              }`}
              aria-hidden="true"
            />
          )}
        </button>
      </div>
    );
  };

  return (
    <aside
      aria-label="Whiteboard tools"
      className="relative z-20 flex shrink-0 flex-col items-center border-r border-slate-200/90 bg-white/95 px-1.5 py-2.5 backdrop-blur-md sm:px-2 sm:py-3"
    >
      <nav className="flex flex-1 flex-col items-center gap-1 overflow-y-auto py-0.5">
        {/* Core Annotation Tools */}
        <div className="flex flex-col items-center gap-1">
          {drawingTools.map(renderToolButton)}
        </div>

        <div className="my-1.5 h-px w-7 bg-slate-200" aria-hidden="true" />

        {/* Geometry Instruments (Compass, Ruler, Protractor, Set Square) */}
        <div className="flex flex-col items-center gap-1">
          {geometryTools.map(renderToolButton)}
        </div>

        <div className="my-1.5 h-px w-7 bg-slate-200" aria-hidden="true" />

        {/* Media, Background & Clear Canvas */}
        <div className="flex flex-col items-center gap-1">
          {utilityTools.map(renderToolButton)}
        </div>
      </nav>

      {/* Educational 2D & 3D Shapes Picker */}
      {isShapesMenuOpen && (
        <ShapesPopover
          activeTool={activeTool}
          activeShape={activeShape}
          onSelectShape={onSelectShape}
        />
      )}
    </aside>
  );
}
