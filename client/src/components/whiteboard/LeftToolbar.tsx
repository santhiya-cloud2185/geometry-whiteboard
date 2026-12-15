'use client';

import {
  LEFT_TOOLBAR_ITEMS,
  SHAPE_OPTIONS,
} from '@/constants/whiteboard';
import {
  ShapeVariantIcon,
  ToolIcon,
} from '@/components/whiteboard/WhiteboardIcons';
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
  const geometryTools = LEFT_TOOLBAR_ITEMS.slice(5, 8);
  const utilityTools = LEFT_TOOLBAR_ITEMS.slice(8);

  const renderToolButton = (item: (typeof LEFT_TOOLBAR_ITEMS)[number]) => {
    const isActive =
      item.id === 'canvas-settings'
        ? isCanvasSettingsOpen
        : activeTool === item.id;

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

        {/* Geometry Instruments */}
        <div className="flex flex-col items-center gap-1">
          {geometryTools.map(renderToolButton)}
        </div>

        <div className="my-1.5 h-px w-7 bg-slate-200" aria-hidden="true" />

        {/* Media & Canvas Settings */}
        <div className="flex flex-col items-center gap-1">
          {utilityTools.map(renderToolButton)}
        </div>
      </nav>

      {/* Shapes Picker Submenu */}
      {isShapesMenuOpen && (
        <div
          role="menu"
          aria-label="Shape options"
          className="absolute top-32 left-full z-40 ml-2.5 w-44 rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xl shadow-slate-900/10 backdrop-blur-md"
        >
          <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Shapes
          </div>
          <div className="space-y-0.5">
            {SHAPE_OPTIONS.map((shape) => {
              const selected =
                activeTool === 'shapes' && activeShape === shape.id;
              return (
                <button
                  key={shape.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => onSelectShape(shape.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition ${
                    selected
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <ShapeVariantIcon shape={shape.id} className="h-4 w-4" />
                  <span>{shape.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
