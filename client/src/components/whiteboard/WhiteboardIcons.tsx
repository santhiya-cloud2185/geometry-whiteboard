import type { SVGProps } from 'react';
import type { ShapeVariant, WhiteboardTool } from '@/types/whiteboard';

type IconProps = SVGProps<SVGSVGElement>;

export function AcademyLogoIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M12 3L3.5 18.5h17L12 3z" />
      <circle cx="12" cy="13.5" r="3" />
    </svg>
  );
}

export function UndoIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
    </svg>
  );
}

export function RedoIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M15 14l5-5-5-5" />
      <path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13" />
    </svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M12 3v12" />
      <path d="M7 10l5 5 5-5" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  );
}

export function FullscreenEnterIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M4 9V4h5" />
      <path d="M20 9V4h-5" />
      <path d="M4 15v5h5" />
      <path d="M20 15v5h-5" />
    </svg>
  );
}

export function FullscreenExitIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M9 4v5H4" />
      <path d="M15 4v5h5" />
      <path d="M9 20v-5H4" />
      <path d="M15 20v-5h5" />
    </svg>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M4 21v-7" />
      <path d="M4 10V3" />
      <path d="M12 21v-9" />
      <path d="M12 8V3" />
      <path d="M20 21v-5" />
      <path d="M20 12V3" />
      <path d="M2 14h4" />
      <path d="M10 8h4" />
      <path d="M18 16h4" />
    </svg>
  );
}

export function SelectToolIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M5 3l14 7.5-6.2 1.8L10 18.5 5 3z" />
      <path d="M12.8 12.3L18 17.5" />
    </svg>
  );
}

export function PenToolIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
      <path d="M14 6l4 4" />
    </svg>
  );
}

export function EraserToolIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M20 20H8.5l-5-5a2.1 2.1 0 0 1 0-3L12.5 3a2.1 2.1 0 0 1 3 0l5 5a2.1 2.1 0 0 1 0 3l-8.5 9" />
      <path d="M7.5 8.5l8 8" />
    </svg>
  );
}

export function ShapesToolIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M12 3l5.5 9h-11L12 3z" />
      <circle cx="8" cy="17" r="3.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1" />
    </svg>
  );
}

export function TextToolIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M5 6V4h14v2" />
      <path d="M12 4v16" />
      <path d="M9 20h6" />
    </svg>
  );
}

export function CompassToolIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M12 2v3" />
      <circle cx="12" cy="7" r="2" />
      <path d="M10.7 8.6L5.5 21" />
      <path d="M13.3 8.6L18.5 21" />
      <path d="M7 15.5a9.5 9.5 0 0 0 10 0" />
    </svg>
  );
}

export function RulerToolIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M16.2 3.2l4.6 4.6a1 1 0 0 1 0 1.4L9.2 20.8a1 1 0 0 1-1.4 0l-4.6-4.6a1 1 0 0 1 0-1.4L14.8 3.2a1 1 0 0 1 1.4 0z" />
      <path d="M13 6.5l2 2" />
      <path d="M10 9.5l2 2" />
      <path d="M7 12.5l2 2" />
    </svg>
  );
}

export function ProtractorToolIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M3 17a9 9 0 0 1 18 0H3z" />
      <path d="M7.5 17a4.5 4.5 0 0 1 9 0" />
      <path d="M12 8v2" />
      <path d="M7.5 9.3l1 1.7" />
      <path d="M16.5 9.3l-1 1.7" />
    </svg>
  );
}

export function ImageToolIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="M21 16l-5-5-4.5 4.5-2.5-2.5L3 19" />
    </svg>
  );
}

export function CanvasSettingsIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18" />
      <path d="M3 15h18" />
      <path d="M9 3v18" />
      <path d="M15 3v18" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M18 6L6 18" />
      <path d="M6 6l12 12" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

export function ToolIcon({
  tool,
  className = 'h-5 w-5',
}: {
  tool: WhiteboardTool;
  className?: string;
}) {
  switch (tool) {
    case 'select':
      return <SelectToolIcon className={className} />;
    case 'pen':
      return <PenToolIcon className={className} />;
    case 'eraser':
      return <EraserToolIcon className={className} />;
    case 'shapes':
      return <ShapesToolIcon className={className} />;
    case 'text':
      return <TextToolIcon className={className} />;
    case 'compass':
      return <CompassToolIcon className={className} />;
    case 'ruler':
      return <RulerToolIcon className={className} />;
    case 'protractor':
      return <ProtractorToolIcon className={className} />;
    case 'image':
      return <ImageToolIcon className={className} />;
    case 'canvas-settings':
      return <CanvasSettingsIcon className={className} />;
  }
}

export function ShapeVariantIcon({
  shape,
  className = 'h-4 w-4',
}: {
  shape: ShapeVariant;
  className?: string;
}) {
  switch (shape) {
    case 'line':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M4 19L20 5" />
        </svg>
      );
    case 'rectangle':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          className={className}
          aria-hidden="true"
        >
          <rect x="4" y="5" width="16" height="14" rx="1.5" />
        </svg>
      );
    case 'circle':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8" />
        </svg>
      );
    case 'triangle':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M12 4L4 19h16L12 4z" />
        </svg>
      );
    case 'polygon':
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M12 3l8 5.5-3 9.5H7L4 8.5 12 3z" />
        </svg>
      );
  }
}
