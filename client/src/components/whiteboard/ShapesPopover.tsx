'use client';

import { SHAPE_2D_OPTIONS, SHAPE_3D_OPTIONS } from '@/constants/whiteboard';
import { ShapePreviewSvg } from '@/components/whiteboard/ShapePreviewSvg';
import type { ShapeVariant, WhiteboardTool } from '@/types/whiteboard';

interface ShapesPopoverProps {
  activeTool: WhiteboardTool;
  activeShape: ShapeVariant;
  onSelectShape: (shape: ShapeVariant) => void;
}

export function ShapesPopover({
  activeTool,
  activeShape,
  onSelectShape,
}: ShapesPopoverProps) {
  const renderSection = (
    title: string,
    options: typeof SHAPE_2D_OPTIONS
  ) => (
    <div>
      <div className="px-1.5 py-1 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
        {title}
      </div>
      <div className="mt-1 grid grid-cols-3 gap-1 sm:grid-cols-4">
        {options.map((shape) => {
          const selected =
            activeTool === 'shapes' && activeShape === shape.id;
          return (
            <button
              key={shape.id}
              type="button"
              role="menuitemradio"
              aria-checked={selected}
              title={shape.label}
              onClick={() => onSelectShape(shape.id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-center transition ${
                selected
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                  : 'border-transparent text-slate-700 hover:border-slate-200 hover:bg-slate-50'
              }`}
            >
              <ShapePreviewSvg shape={shape.id} className="h-6 w-6 shrink-0" />
              <span className="line-clamp-1 w-full text-[10px] font-medium leading-tight">
                {shape.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      role="menu"
      aria-label="Shape options"
      className="absolute top-12 left-full z-40 ml-2.5 max-h-[min(74vh,540px)] w-76 overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/95 p-3 shadow-xl shadow-slate-900/10 backdrop-blur-md sm:w-96"
    >
      <div className="space-y-3">
        {renderSection('2D Shapes', SHAPE_2D_OPTIONS)}
        <div className="h-px bg-slate-100" aria-hidden="true" />
        {renderSection('3D Shapes', SHAPE_3D_OPTIONS)}
      </div>
      <p className="mt-2.5 border-t border-slate-100 pt-2 text-[10px] text-slate-400">
        Click canvas to place or drag to size · Hold Shift for proportions
      </p>
    </div>
  );
}
