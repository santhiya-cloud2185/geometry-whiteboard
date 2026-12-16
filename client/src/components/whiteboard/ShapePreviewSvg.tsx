import type { ShapeVariant } from '@/types/whiteboard';

interface ShapePreviewSvgProps {
  shape: ShapeVariant;
  className?: string;
}

export function ShapePreviewSvg({
  shape,
  className = 'h-6 w-6',
}: ShapePreviewSvgProps) {
  const baseProps = {
    viewBox: '0 0 100 100',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 5.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true as const,
  };

  switch (shape) {
    case 'line':
      return (
        <svg {...baseProps}>
          <line x1="16" y1="82" x2="84" y2="18" />
        </svg>
      );
    case 'circle':
      return (
        <svg {...baseProps}>
          <circle cx="50" cy="50" r="36" />
        </svg>
      );
    case 'oval':
      return (
        <svg {...baseProps}>
          <ellipse cx="50" cy="50" rx="40" ry="25" />
        </svg>
      );
    case 'square':
      return (
        <svg {...baseProps}>
          <rect x="18" y="18" width="64" height="64" rx="2" />
        </svg>
      );
    case 'rectangle':
      return (
        <svg {...baseProps}>
          <rect x="10" y="24" width="80" height="52" rx="2" />
        </svg>
      );
    case 'triangle':
      return (
        <svg {...baseProps}>
          <polygon points="50,14 88,84 12,84" />
        </svg>
      );
    case 'equilateral-triangle':
      return (
        <svg {...baseProps}>
          <polygon points="50,16 88,82 12,82" />
          <line x1="45" y1="56" x2="55" y2="56" strokeWidth={4} />
        </svg>
      );
    case 'isosceles-triangle':
      return (
        <svg {...baseProps}>
          <polygon points="50,10 78,88 22,88" />
        </svg>
      );
    case 'scalene-triangle':
      return (
        <svg {...baseProps}>
          <polygon points="28,16 90,76 12,86" />
        </svg>
      );
    case 'right-triangle':
      return (
        <svg {...baseProps}>
          <polygon points="18,16 84,84 18,84" />
          <polyline points="18,68 34,68 34,84" strokeWidth={4} />
        </svg>
      );
    case 'parallelogram':
      return (
        <svg {...baseProps}>
          <polygon points="26,24 90,24 74,76 10,76" />
        </svg>
      );
    case 'rhombus':
      return (
        <svg {...baseProps}>
          <polygon points="50,12 88,50 50,88 12,50" />
        </svg>
      );
    case 'trapezoid':
      return (
        <svg {...baseProps}>
          <polygon points="26,22 74,22 90,78 10,78" />
        </svg>
      );
    case 'kite':
      return (
        <svg {...baseProps}>
          <polygon points="50,10 84,38 50,90 16,38" />
        </svg>
      );
    case 'pentagon':
      return (
        <svg {...baseProps}>
          <polygon points="50,12 86,38 72,82 28,82 14,38" />
        </svg>
      );
    case 'hexagon':
      return (
        <svg {...baseProps}>
          <polygon points="50,12 83,31 83,69 50,88 17,69 17,31" />
        </svg>
      );
    case 'heptagon':
      return (
        <svg {...baseProps}>
          <polygon points="50,12 80,26 87,59 66,85 34,85 13,59 20,26" />
        </svg>
      );
    case 'octagon':
      return (
        <svg {...baseProps}>
          <polygon points="35,12 65,12 88,35 88,65 65,88 35,88 12,65 12,35" />
        </svg>
      );
    case 'regular-polygon':
      return (
        <svg {...baseProps}>
          <polygon points="50,12 72,19 86,38 86,62 72,81 50,88 28,81 14,62 14,38 28,19" />
        </svg>
      );
    case 'semicircle':
      return (
        <svg {...baseProps}>
          <path d="M 12 68 A 38 38 0 0 1 88 68 Z" />
        </svg>
      );
    case 'sector':
      return (
        <svg {...baseProps}>
          <path d="M 22 78 L 54 22 A 64 64 0 0 1 86 78 Z" />
        </svg>
      );
    case 'arc':
      return (
        <svg {...baseProps}>
          <path d="M 12 68 A 38 38 0 0 1 88 68" />
        </svg>
      );

    // 3D Shapes with hidden dashed back edges for clear educational depth
    case 'cube':
      return (
        <svg {...baseProps}>
          <g strokeDasharray="6 6" opacity="0.5">
            <line x1="34" y1="14" x2="34" y2="72" />
            <line x1="34" y1="72" x2="92" y2="72" />
            <line x1="14" y1="92" x2="34" y2="72" />
          </g>
          <rect x="14" y="34" width="58" height="58" />
          <polyline points="14,34 34,14 92,14 92,72 72,92" />
          <line x1="72" y1="34" x2="92" y2="14" />
        </svg>
      );
    case 'cuboid':
      return (
        <svg {...baseProps}>
          <g strokeDasharray="6 6" opacity="0.5">
            <line x1="28" y1="16" x2="28" y2="64" />
            <line x1="28" y1="64" x2="92" y2="64" />
            <line x1="8" y1="82" x2="28" y2="64" />
          </g>
          <rect x="8" y="34" width="64" height="48" />
          <polyline points="8,34 28,16 92,16 92,64 72,82" />
          <line x1="72" y1="34" x2="92" y2="16" />
        </svg>
      );
    case 'sphere':
      return (
        <svg {...baseProps}>
          <path
            d="M 10 50 A 40 14 0 0 1 90 50"
            strokeDasharray="6 6"
            opacity="0.5"
          />
          <circle cx="50" cy="50" r="40" />
          <path d="M 10 50 A 40 14 0 0 0 90 50" />
        </svg>
      );
    case 'cylinder':
      return (
        <svg {...baseProps}>
          <path
            d="M 18 76 A 32 11 0 0 1 82 76"
            strokeDasharray="6 6"
            opacity="0.5"
          />
          <ellipse cx="50" cy="24" rx="32" ry="11" />
          <line x1="18" y1="24" x2="18" y2="76" />
          <line x1="82" y1="24" x2="82" y2="76" />
          <path d="M 18 76 A 32 11 0 0 0 82 76" />
        </svg>
      );
    case 'cone':
      return (
        <svg {...baseProps}>
          <path
            d="M 16 78 A 34 11 0 0 1 84 78"
            strokeDasharray="6 6"
            opacity="0.5"
          />
          <line x1="50" y1="12" x2="16" y2="78" />
          <line x1="50" y1="12" x2="84" y2="78" />
          <path d="M 16 78 A 34 11 0 0 0 84 78" />
        </svg>
      );
    case 'triangular-prism':
      return (
        <svg {...baseProps}>
          <g strokeDasharray="6 6" opacity="0.5">
            <line x1="12" y1="82" x2="40" y2="66" />
            <line x1="40" y1="66" x2="64" y2="12" />
            <line x1="40" y1="66" x2="88" y2="66" />
          </g>
          <polygon points="12,82 36,28 60,82" />
          <polyline points="36,28 64,12 88,66 60,82" />
        </svg>
      );
    case 'square-pyramid':
      return (
        <svg {...baseProps}>
          <g strokeDasharray="6 6" opacity="0.5">
            <line x1="50" y1="12" x2="34" y2="64" />
            <line x1="14" y1="84" x2="34" y2="64" />
            <line x1="34" y1="64" x2="86" y2="64" />
          </g>
          <polyline points="14,84 50,12 68,84 14,84" />
          <polyline points="50,12 86,64 68,84" />
        </svg>
      );
    case 'tetrahedron':
      return (
        <svg {...baseProps}>
          <line
            x1="16"
            y1="80"
            x2="84"
            y2="68"
            strokeDasharray="6 6"
            opacity="0.5"
          />
          <polyline points="16,80 50,12 56,88 16,80" />
          <polyline points="50,12 84,68 56,88" />
        </svg>
      );
  }
}
