import {
  Circle,
  FabricObject,
  Group,
  IText,
  Line,
  Path,
  Polygon,
  Rect,
} from 'fabric';

import {
  TEACHING_BODY_FONT,
  TEACHING_HEADING_FONT,
} from '@/lib/whiteboard/teachingFonts';

export type EducationalIllustrationId =
  | 'crow'
  | 'heart'
  | 'plant-photosynthesis'
  | 'light-reflection'
  | 'binary-tree'
  | 'geometry-construction';

const FONT_FAMILY = TEACHING_BODY_FONT;

interface TopicMatcher {
  id: EducationalIllustrationId;
  pattern: RegExp;
}

const TOPIC_MATCHERS: TopicMatcher[] = [
  {
    id: 'light-reflection',
    pattern:
      /\b(reflection of light|law of reflection|light ray|incident ray|reflected ray|plane mirror|angle of incidence|angle of reflection|snell|optics)\b/i,
  },
  {
    id: 'plant-photosynthesis',
    pattern:
      /\b(photosynthesis|chlorophyll|plant cell|sunlight.*plant|how plants make food|parts of a plant|leaf.*diagram)\b/i,
  },
  {
    id: 'heart',
    pattern:
      /\b(human heart|heart diagram|cardiac|atrium|ventricle|aorta|vena cava|pulmonary artery|blood circulation)\b/i,
  },
  {
    id: 'binary-tree',
    pattern:
      /\b(binary tree|binary search tree|bst\b|tree traversal|root node|leaf node|left subtree|right subtree)\b/i,
  },
  {
    id: 'crow',
    pattern: /\b(crow|raven|bird anatomy|parts of a bird|draw a bird|bird diagram)\b/i,
  },
  {
    id: 'geometry-construction',
    pattern:
      /\b(perpendicular bisector|angle bisector|construct.*triangle|construct.*angle|compass.*construction|equilateral triangle construction|right triangle diagram|pythagorean theorem)\b/i,
  },
];

/**
 * Determines whether a question/answer pair warrants an educational vector illustration.
 * Prioritizes the student's question to avoid false positives from passing mentions.
 */
export function detectIllustrationTopic(
  question: string,
  answer = ''
): EducationalIllustrationId | null {
  for (const matcher of TOPIC_MATCHERS) {
    if (matcher.pattern.test(question)) {
      return matcher.id;
    }
  }
  for (const matcher of TOPIC_MATCHERS) {
    if (matcher.pattern.test(answer)) {
      return matcher.id;
    }
  }
  return null;
}

function makeLabel(
  text: string,
  left: number,
  top: number,
  options?: {
    fontSize?: number;
    fill?: string;
    fontWeight?: 'normal' | 'bold';
    originX?: 'left' | 'center' | 'right';
    originY?: 'top' | 'center' | 'bottom';
  }
): IText {
  return new IText(text, {
    left,
    top,
    originX: options?.originX ?? 'left',
    originY: options?.originY ?? 'top',
    fontSize: options?.fontSize ?? 12,
    fontWeight: options?.fontWeight ?? 'normal',
    fontFamily: FONT_FAMILY,
    fill: options?.fill ?? '#334155',
  });
}

function makeArrow(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  strokeWidth = 2,
  headSize = 8
): FabricObject[] {
  const line = new Line([x1, y1, x2, y2], {
    stroke: color,
    strokeWidth,
    strokeUniform: true,
  });
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const p1 = { x: x2, y: y2 };
  const p2 = {
    x: x2 - headSize * Math.cos(angle - Math.PI / 6),
    y: y2 - headSize * Math.sin(angle - Math.PI / 6),
  };
  const p3 = {
    x: x2 - headSize * Math.cos(angle + Math.PI / 6),
    y: y2 - headSize * Math.sin(angle + Math.PI / 6),
  };
  const head = new Polygon([p1, p2, p3], {
    fill: color,
    stroke: color,
    strokeWidth: 1,
  });
  return [line, head];
}

function makeCallout(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  text: string,
  align: 'left' | 'right' = 'left',
  color = '#475569'
): FabricObject[] {
  const line = new Line([x1, y1, x2, y2], {
    stroke: '#94a3b8',
    strokeWidth: 1,
    strokeDashArray: [3, 2],
  });
  const label = makeLabel(text, x2 + (align === 'left' ? 5 : -5), y2, {
    fontSize: 11,
    fill: color,
    originX: align === 'left' ? 'left' : 'right',
    originY: 'center',
  });
  return [line, label];
}

function wrapDiagramCard(
  title: string,
  diagramObjects: FabricObject[],
  width: number,
  height: number,
  originLeft: number,
  originTop: number,
  selectable: boolean,
  evented: boolean
): { group: Group; width: number; height: number; title: string } {
  const bg = new Rect({
    originX: 'left',
    originY: 'top',
    left: 0,
    top: 0,
    width,
    height,
    rx: 12,
    ry: 12,
    fill: '#ffffff',
    stroke: '#cbd5e1',
    strokeWidth: 1.5,
  });

  const headerBar = new Rect({
    originX: 'left',
    originY: 'top',
    left: 0,
    top: 0,
    width,
    height: 32,
    rx: 12,
    ry: 12,
    fill: '#f1f5f9',
  });

  const headerMask = new Rect({
    originX: 'left',
    originY: 'top',
    left: 0,
    top: 18,
    width,
    height: 14,
    fill: '#f1f5f9',
  });

  const headerLine = new Line([0, 32, width, 32], {
    stroke: '#e2e8f0',
    strokeWidth: 1,
  });

  const titleText = makeLabel(title, 14, 16, {
    fontSize: 15,
    fontWeight: 'bold',
    fill: '#0f172a',
    originY: 'center',
  });
  titleText.set({ fontFamily: TEACHING_HEADING_FONT });

  const group = new Group(
    [bg, headerBar, headerMask, headerLine, titleText, ...diagramObjects],
    {
      originX: 'left',
      originY: 'top',
      left: originLeft,
      top: originTop,
      subTargetCheck: true,
      selectable,
      evented,
      hasControls: true,
      lockScalingFlip: true,
    }
  );

  return { group, width, height, title };
}

function buildCrowObjects(): FabricObject[] {
  const objects: FabricObject[] = [];

  // Branch
  objects.push(
    new Path('M 80 232 Q 210 220 340 230', {
      fill: 'transparent',
      stroke: '#78350f',
      strokeWidth: 7,
      strokeLineCap: 'round',
    })
  );

  // Legs & claws
  objects.push(
    new Line([195, 194, 190, 224], { stroke: '#1e293b', strokeWidth: 3 }),
    new Line([218, 194, 222, 224], { stroke: '#1e293b', strokeWidth: 3 }),
    new Line([190, 224, 180, 229], { stroke: '#1e293b', strokeWidth: 2 }),
    new Line([190, 224, 199, 228], { stroke: '#1e293b', strokeWidth: 2 }),
    new Line([222, 224, 214, 229], { stroke: '#1e293b', strokeWidth: 2 }),
    new Line([222, 224, 232, 227], { stroke: '#1e293b', strokeWidth: 2 })
  );

  // Tail feathers
  objects.push(
    new Path('M 145 158 L 86 196 L 98 205 L 154 176 Z', {
      fill: '#0f172a',
      stroke: '#020617',
      strokeWidth: 1.5,
    })
  );

  // Body
  objects.push(
    new Path(
      'M 140 160 C 148 115, 200 95, 240 112 C 258 119, 266 135, 262 152 C 255 184, 212 204, 168 194 C 150 189, 138 175, 140 160 Z',
      {
        fill: '#1e293b',
        stroke: '#0f172a',
        strokeWidth: 2,
      }
    )
  );

  // Wing highlight
  objects.push(
    new Path(
      'M 154 150 C 175 128, 214 126, 230 144 C 218 166, 186 178, 154 170 Z',
      {
        fill: '#334155',
        stroke: '#0f172a',
        strokeWidth: 1.5,
      }
    )
  );

  // Head
  objects.push(
    new Circle({
      left: 226,
      top: 76,
      radius: 26,
      fill: '#1e293b',
      stroke: '#0f172a',
      strokeWidth: 2,
    })
  );

  // Beak
  objects.push(
    new Polygon(
      [
        { x: 274, y: 92 },
        { x: 318, y: 102 },
        { x: 273, y: 112 },
      ],
      {
        fill: '#334155',
        stroke: '#0f172a',
        strokeWidth: 1.5,
      }
    )
  );

  // Eye
  objects.push(
    new Circle({
      left: 256,
      top: 89,
      radius: 4.5,
      fill: '#ffffff',
    }),
    new Circle({
      left: 258.5,
      top: 91,
      radius: 2.3,
      fill: '#020617',
    })
  );

  // Callout labels
  objects.push(
    ...makeCallout(262, 92, 315, 70, 'Eye', 'left'),
    ...makeCallout(305, 102, 336, 114, 'Beak', 'left'),
    ...makeCallout(192, 148, 130, 96, 'Wing', 'right'),
    ...makeCallout(104, 194, 80, 148, 'Tail', 'right'),
    ...makeCallout(222, 224, 305, 200, 'Claws', 'left')
  );

  return objects;
}

function buildHeartObjects(): FabricObject[] {
  const objects: FabricObject[] = [];

  // Superior Vena Cava (blue - deoxygenated)
  objects.push(
    new Rect({
      left: 148,
      top: 52,
      width: 26,
      height: 52,
      rx: 6,
      ry: 6,
      fill: '#60a5fa',
      stroke: '#1d4ed8',
      strokeWidth: 1.5,
    })
  );

  // Aorta (red - oxygenated)
  objects.push(
    new Path('M 205 110 L 205 64 C 205 46, 250 46, 250 70 L 250 100', {
      fill: 'transparent',
      stroke: '#dc2626',
      strokeWidth: 18,
      strokeLineCap: 'round',
    })
  );

  // Pulmonary artery (blue)
  objects.push(
    new Path('M 192 126 L 192 84 L 238 84', {
      fill: 'transparent',
      stroke: '#2563eb',
      strokeWidth: 12,
      strokeLineJoin: 'round',
      strokeLineCap: 'round',
    })
  );

  // Outer heart chambers (Left side blue = Right side of body, Right side red = Left side of body)
  objects.push(
    // Right atrium/ventricle (viewer's left - blue)
    new Path(
      'M 210 106 C 170 86, 128 110, 132 152 C 136 196, 180 226, 210 242 Z',
      {
        fill: '#93c5fd',
        stroke: '#1e40af',
        strokeWidth: 2,
      }
    ),
    // Left atrium/ventricle (viewer's right - red)
    new Path(
      'M 210 106 C 250 86, 292 110, 288 152 C 284 196, 240 226, 210 242 Z',
      {
        fill: '#fca5a5',
        stroke: '#991b1b',
        strokeWidth: 2,
      }
    )
  );

  // Septum divider & atrium/ventricle valves
  objects.push(
    new Line([210, 108, 210, 240], { stroke: '#7f1d1d', strokeWidth: 3 }),
    new Line([136, 152, 208, 152], {
      stroke: '#1e40af',
      strokeWidth: 2,
      strokeDashArray: [4, 3],
    }),
    new Line([212, 152, 284, 152], {
      stroke: '#991b1b',
      strokeWidth: 2,
      strokeDashArray: [4, 3],
    })
  );

  // Flow arrows
  objects.push(
    ...makeArrow(161, 64, 161, 98, '#1e3a8a', 2, 6),
    ...makeArrow(232, 180, 232, 138, '#7f1d1d', 2, 6)
  );

  // Chamber labels inside
  objects.push(
    makeLabel('RA', 168, 132, { fontSize: 11, fontWeight: 'bold', fill: '#1e3a8a', originX: 'center', originY: 'center' }),
    makeLabel('RV', 176, 188, { fontSize: 11, fontWeight: 'bold', fill: '#1e3a8a', originX: 'center', originY: 'center' }),
    makeLabel('LA', 250, 132, { fontSize: 11, fontWeight: 'bold', fill: '#7f1d1d', originX: 'center', originY: 'center' }),
    makeLabel('LV', 244, 188, { fontSize: 11, fontWeight: 'bold', fill: '#7f1d1d', originX: 'center', originY: 'center' })
  );

  // Callouts
  objects.push(
    ...makeCallout(148, 72, 92, 68, 'Vena Cava', 'right', '#1d4ed8'),
    ...makeCallout(252, 60, 310, 62, 'Aorta', 'left', '#b91c1c'),
    ...makeCallout(136, 136, 98, 128, 'Right Atrium', 'right', '#1e3a8a'),
    ...makeCallout(150, 198, 98, 200, 'Right Ventricle', 'right', '#1e3a8a'),
    ...makeCallout(284, 136, 322, 128, 'Left Atrium', 'left', '#991b1b'),
    ...makeCallout(270, 198, 322, 200, 'Left Ventricle', 'left', '#991b1b')
  );

  return objects;
}

function buildPhotosynthesisObjects(): FabricObject[] {
  const objects: FabricObject[] = [];

  // Sun
  objects.push(
    new Circle({
      left: 48,
      top: 50,
      radius: 22,
      fill: '#fde047',
      stroke: '#eab308',
      strokeWidth: 2,
    })
  );
  // Sun rays toward leaf
  objects.push(
    ...makeArrow(98, 86, 178, 126, '#ca8a04', 2, 8),
    makeLabel('Sunlight', 102, 74, { fontSize: 11, fontWeight: 'bold', fill: '#a16207' })
  );

  // Soil ground
  objects.push(
    new Rect({
      left: 120,
      top: 214,
      width: 190,
      height: 36,
      rx: 6,
      ry: 6,
      fill: '#d6d3d1',
      stroke: '#a8a29e',
      strokeWidth: 1,
    }),
    new Line([100, 214, 330, 214], { stroke: '#78350f', strokeWidth: 2.5 })
  );

  // Roots
  objects.push(
    new Path('M 215 214 C 210 226, 196 234, 184 242', {
      fill: 'transparent',
      stroke: '#78350f',
      strokeWidth: 2.5,
    }),
    new Path('M 215 214 L 215 244', {
      fill: 'transparent',
      stroke: '#78350f',
      strokeWidth: 2.5,
    }),
    new Path('M 215 214 C 224 226, 238 232, 248 242', {
      fill: 'transparent',
      stroke: '#78350f',
      strokeWidth: 2.5,
    })
  );

  // Stem
  objects.push(
    new Line([215, 214, 215, 110], { stroke: '#15803d', strokeWidth: 6 })
  );

  // Leaves
  objects.push(
    new Path('M 215 156 C 170 144, 148 118, 172 104 C 194 114, 206 134, 215 156 Z', {
      fill: '#4ade80',
      stroke: '#166534',
      strokeWidth: 2,
    }),
    new Path('M 215 142 C 260 128, 286 106, 260 92 C 238 102, 224 122, 215 142 Z', {
      fill: '#22c55e',
      stroke: '#166534',
      strokeWidth: 2,
    }),
    new Path('M 215 112 C 202 82, 228 82, 215 112 Z', {
      fill: '#4ade80',
      stroke: '#166534',
      strokeWidth: 1.5,
    })
  );

  // Inputs & outputs
  objects.push(
    ...makeArrow(90, 152, 152, 142, '#475569', 2, 7),
    makeLabel('CO₂ (in)', 38, 144, { fontSize: 11, fontWeight: 'bold', fill: '#334155' }),

    ...makeArrow(268, 116, 336, 98, '#0284c7', 2, 7),
    makeLabel('O₂ (out)', 340, 88, { fontSize: 11, fontWeight: 'bold', fill: '#0369a1' }),

    ...makeArrow(260, 158, 330, 168, '#15803d', 2, 7),
    makeLabel('Glucose (C₆H₁₂O₆)', 302, 174, { fontSize: 10.5, fontWeight: 'bold', fill: '#166534', originX: 'center' }),

    ...makeArrow(170, 232, 200, 196, '#2563eb', 2, 7),
    makeLabel('H₂O (water)', 50, 222, { fontSize: 11, fontWeight: 'bold', fill: '#1d4ed8' })
  );

  return objects;
}

function buildLightReflectionObjects(): FabricObject[] {
  const objects: FabricObject[] = [];

  const mirrorY = 205;
  const hitX = 210;

  // Plane mirror surface
  objects.push(
    new Line([70, mirrorY, 350, mirrorY], {
      stroke: '#0f172a',
      strokeWidth: 4,
    })
  );
  // Hatch marks below mirror
  for (let x = 80; x <= 340; x += 20) {
    objects.push(
      new Line([x, mirrorY, x - 10, mirrorY + 14], {
        stroke: '#64748b',
        strokeWidth: 1.5,
      })
    );
  }
  objects.push(
    makeLabel('Plane Mirror', 210, mirrorY + 26, {
      fontSize: 12,
      fontWeight: 'bold',
      fill: '#334155',
      originX: 'center',
    })
  );

  // Normal line (dashed)
  objects.push(
    new Line([hitX, 68, hitX, mirrorY], {
      stroke: '#64748b',
      strokeWidth: 1.5,
      strokeDashArray: [6, 4],
    }),
    makeLabel('Normal', hitX, 52, {
      fontSize: 11,
      fontWeight: 'bold',
      fill: '#475569',
      originX: 'center',
    })
  );

  // Incident ray (amber/orange)
  objects.push(
    ...makeArrow(95, 86, hitX, mirrorY, '#d97706', 2.5, 9),
    makeLabel('Incident Ray', 76, 72, {
      fontSize: 11,
      fontWeight: 'bold',
      fill: '#b45309',
    })
  );

  // Reflected ray (blue)
  objects.push(
    ...makeArrow(hitX, mirrorY, 325, 86, '#0284c7', 2.5, 9),
    makeLabel('Reflected Ray', 294, 72, {
      fontSize: 11,
      fontWeight: 'bold',
      fill: '#0369a1',
    })
  );

  // Angle arcs (theta_i and theta_r)
  objects.push(
    new Path(`M ${hitX - 30} ${mirrorY - 31} A 42 42 0 0 1 ${hitX} ${mirrorY - 42}`, {
      fill: 'transparent',
      stroke: '#d97706',
      strokeWidth: 1.8,
    }),
    new Path(`M ${hitX} ${mirrorY - 42} A 42 42 0 0 1 ${hitX + 30} ${mirrorY - 31}`, {
      fill: 'transparent',
      stroke: '#0284c7',
      strokeWidth: 1.8,
    }),
    makeLabel('θᵢ', hitX - 24, mirrorY - 58, {
      fontSize: 13,
      fontWeight: 'bold',
      fill: '#b45309',
    }),
    makeLabel('θᵣ', hitX + 12, mirrorY - 58, {
      fontSize: 13,
      fontWeight: 'bold',
      fill: '#0369a1',
    }),
    makeLabel('Law: θᵢ = θᵣ', 210, 246, {
      fontSize: 12,
      fontWeight: 'bold',
      fill: '#0f172a',
      originX: 'center',
    })
  );

  return objects;
}

function buildBinaryTreeObjects(): FabricObject[] {
  const objects: FabricObject[] = [];

  const nodes = [
    { id: '10', x: 210, y: 76, color: '#4f46e5', tag: 'Root' },
    { id: '5', x: 130, y: 142, color: '#0284c7' },
    { id: '15', x: 290, y: 142, color: '#0284c7' },
    { id: '2', x: 85, y: 210, color: '#059669' },
    { id: '7', x: 175, y: 210, color: '#059669' },
    { id: '12', x: 245, y: 210, color: '#059669' },
    { id: '20', x: 335, y: 210, color: '#059669' },
  ];

  const edges: Array<[number, number]> = [
    [0, 1],
    [0, 2],
    [1, 3],
    [1, 4],
    [2, 5],
    [2, 6],
  ];

  // Edges first (underneath nodes)
  for (const [fromIdx, toIdx] of edges) {
    const a = nodes[fromIdx]!;
    const b = nodes[toIdx]!;
    objects.push(
      new Line([a.x, a.y, b.x, b.y], {
        stroke: '#64748b',
        strokeWidth: 2,
      })
    );
  }

  // Nodes
  const radius = 19;
  for (const node of nodes) {
    objects.push(
      new Circle({
        left: node.x - radius,
        top: node.y - radius,
        radius,
        fill: node.color,
        stroke: '#ffffff',
        strokeWidth: 2,
      }),
      makeLabel(node.id, node.x, node.y, {
        fontSize: 13,
        fontWeight: 'bold',
        fill: '#ffffff',
        originX: 'center',
        originY: 'center',
      })
    );
  }

  // Annotations
  objects.push(
    makeLabel('Root Node', 240, 72, {
      fontSize: 11,
      fontWeight: 'bold',
      fill: '#4338ca',
    }),
    makeLabel('Left Subtree', 108, 112, {
      fontSize: 10.5,
      fill: '#0369a1',
      originX: 'center',
    }),
    makeLabel('Right Subtree', 312, 112, {
      fontSize: 10.5,
      fill: '#0369a1',
      originX: 'center',
    }),
    makeLabel('Leaf Nodes (no children)', 210, 244, {
      fontSize: 11,
      fontWeight: 'bold',
      fill: '#047857',
      originX: 'center',
    })
  );

  return objects;
}

function buildGeometryConstructionObjects(): FabricObject[] {
  const objects: FabricObject[] = [];

  const ax = 110;
  const ay = 165;
  const bx = 310;
  const by = 165;
  const mx = (ax + bx) / 2;

  // Base segment AB
  objects.push(
    new Line([ax, ay, bx, by], { stroke: '#0f172a', strokeWidth: 2.5 }),
    new Circle({ left: ax - 4, top: ay - 4, radius: 4, fill: '#0f172a' }),
    new Circle({ left: bx - 4, top: by - 4, radius: 4, fill: '#0f172a' }),
    new Circle({ left: mx - 4, top: ay - 4, radius: 4, fill: '#dc2626' }),
    makeLabel('A', ax - 14, ay - 6, { fontSize: 13, fontWeight: 'bold', fill: '#0f172a' }),
    makeLabel('B', bx + 8, by - 6, { fontSize: 13, fontWeight: 'bold', fill: '#0f172a' }),
    makeLabel('M', mx + 8, ay + 6, { fontSize: 12, fontWeight: 'bold', fill: '#dc2626' })
  );

  // Compass construction arcs
  objects.push(
    new Path(`M ${mx - 22} ${ay - 84} A 118 118 0 0 1 ${mx + 22} ${ay - 84}`, {
      fill: 'transparent',
      stroke: '#6366f1',
      strokeWidth: 1.5,
      strokeDashArray: [4, 3],
    }),
    new Path(`M ${mx - 22} ${ay + 84} A 118 118 0 0 0 ${mx + 22} ${ay + 84}`, {
      fill: 'transparent',
      stroke: '#6366f1',
      strokeWidth: 1.5,
      strokeDashArray: [4, 3],
    }),
    new Circle({ left: mx - 3.5, top: ay - 87, radius: 3.5, fill: '#4f46e5' }),
    new Circle({ left: mx - 3.5, top: ay + 80, radius: 3.5, fill: '#4f46e5' }),
    makeLabel('P', mx + 8, ay - 94, { fontSize: 12, fontWeight: 'bold', fill: '#4f46e5' }),
    makeLabel('Q', mx + 8, ay + 76, { fontSize: 12, fontWeight: 'bold', fill: '#4f46e5' })
  );

  // Perpendicular bisector line PQ
  objects.push(
    new Line([mx, 58, mx, 256], {
      stroke: '#dc2626',
      strokeWidth: 2,
    }),
    // Right angle marker at M
    new Path(`M ${mx} ${ay - 14} L ${mx + 14} ${ay - 14} L ${mx + 14} ${ay}`, {
      fill: 'transparent',
      stroke: '#dc2626',
      strokeWidth: 1.5,
    })
  );

  // Auxiliary triangle edges (PA, PB)
  objects.push(
    new Line([ax, ay, mx, ay - 84], {
      stroke: '#0ea5e9',
      strokeWidth: 1.3,
      strokeDashArray: [4, 3],
    }),
    new Line([bx, by, mx, ay - 84], {
      stroke: '#0ea5e9',
      strokeWidth: 1.3,
      strokeDashArray: [4, 3],
    }),
    makeLabel('AM = MB  •  ∠PMB = 90°', 210, 246, {
      fontSize: 11.5,
      fontWeight: 'bold',
      fill: '#334155',
      originX: 'center',
    })
  );

  return objects;
}

/**
 * Creates a grouped, movable, editable Fabric.js vector illustration card.
 */
export function buildEducationalIllustration(
  topic: EducationalIllustrationId,
  originLeft: number,
  originTop: number,
  selectable = true,
  evented = true
): { group: Group; width: number; height: number; title: string } {
  const width = 420;
  const height = 272;

  switch (topic) {
    case 'crow':
      return wrapDiagramCard(
        'Bird (Crow) Illustration',
        buildCrowObjects(),
        width,
        height,
        originLeft,
        originTop,
        selectable,
        evented
      );
    case 'heart':
      return wrapDiagramCard(
        'Human Heart Diagram',
        buildHeartObjects(),
        width,
        height,
        originLeft,
        originTop,
        selectable,
        evented
      );
    case 'plant-photosynthesis':
      return wrapDiagramCard(
        'Photosynthesis Diagram',
        buildPhotosynthesisObjects(),
        width,
        height,
        originLeft,
        originTop,
        selectable,
        evented
      );
    case 'light-reflection':
      return wrapDiagramCard(
        'Reflection of Light Ray Diagram',
        buildLightReflectionObjects(),
        width,
        height,
        originLeft,
        originTop,
        selectable,
        evented
      );
    case 'binary-tree':
      return wrapDiagramCard(
        'Binary Tree Structure',
        buildBinaryTreeObjects(),
        width,
        height,
        originLeft,
        originTop,
        selectable,
        evented
      );
    case 'geometry-construction':
      return wrapDiagramCard(
        'Perpendicular Bisector Construction',
        buildGeometryConstructionObjects(),
        width,
        height,
        originLeft,
        originTop,
        selectable,
        evented
      );
  }
}
