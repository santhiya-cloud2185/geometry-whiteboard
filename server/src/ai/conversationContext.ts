import type { AgentConversationMessage } from '@geometry-whiteboard/shared';

export type DetailedIntent =
  | 'EXPLAIN'
  | 'TEACH'
  | 'DRAW_GEOMETRY'
  | 'DRAW_ILLUSTRATION'
  | 'EDIT'
  | 'UNDO'
  | 'REDO'
  | 'CLEAR_CANVAS'
  | 'CLARIFY'
  | 'GENERAL_CHAT';

export type ExecutionMode = 'GEOMETRY_MODE' | 'REALISTIC_DRAWING_MODE' | 'CHAT_LEARNING_MODE';

export type DrawingStyle = 'standard' | 'pencil';

export interface ResolvedConversationIntent {
  intent: DetailedIntent;
  executionMode: ExecutionMode;
  subject?: string;
  style: DrawingStyle;
  resolvedInstruction: string;
  isFollowUp: boolean;
}

export function resolveExecutionMode(intent: DetailedIntent): ExecutionMode {
  switch (intent) {
    case 'DRAW_GEOMETRY':
    case 'EDIT':
    case 'UNDO':
    case 'REDO':
    case 'CLEAR_CANVAS':
      return 'GEOMETRY_MODE';
    case 'DRAW_ILLUSTRATION':
      return 'REALISTIC_DRAWING_MODE';
    case 'EXPLAIN':
    case 'TEACH':
    case 'CLARIFY':
    case 'GENERAL_CHAT':
    default:
      return 'CHAT_LEARNING_MODE';
  }
}

export const ILLUSTRATION_SUBJECTS = [
  'peacock',
  'house',
  'ice cream',
  'tiger',
  'tree',
  'flower',
  'bird',
  'car',
] as const;

export type IllustrationSubject = (typeof ILLUSTRATION_SUBJECTS)[number];

const HOW_TO_PATTERN = /^\s*(how\s+(to|do\s+i|can\s+i)|explain|teach|steps\s+to|guide\s+to)\b/i;
const EXPLICIT_CLEAR_PATTERN =
  /\b(clear\s+(the\s+)?(canvas|whiteboard|board|everything|all)|erase\s+(everything|all)|reset\s+(the\s+)?(canvas|whiteboard))\b/i;
const EXPLICIT_UNDO_PATTERN = /^\s*(undo(\s+that|\s+last)?)\s*[.!?]*$/i;
const EXPLICIT_REDO_PATTERN = /^\s*(redo(\s+that)?)\s*[.!?]*$/i;
const DELETE_TARGET_PATTERN =
  /^\s*(remove|delete|erase)\s+(it|that|this|the\s+(last\s+)?(one|image|picture|drawing|shape|circle|square|rectangle|triangle|tiger|flower|ice\s+cream))\s*[.!?]*$/i;
const FOLLOW_UP_STEPS_PATTERN =
  /^\s*((give|show|list|tell(\s+me)?|provide|explain)\s+(all\s+|the\s+|full\s+)?(steps|procedure|instructions|details)|explain\s+fully|where\s+are\s+the\s+steps|steps|all|continue|more|full\s+steps|all\s+steps)\s*[.!?]*$/i;
const CORRECTION_REPORT_PATTERN =
  /^\s*(wrong|not\s+correct|incorrect|that'?s\s+wrong|incorrect\s+measurement)\s*[.!?]*$/i;
const CORRECTION_RETRY_PATTERN =
  /\b(draw\s+correct\s+one|then\s+draw\s+correct\s+one|fix\s+it|try\s+again|draw\s+again)\b/i;
const DRAW_IT_PATTERN = /^\s*(draw\s+it|do\s+it|sketch\s+it|draw\s+that)\s*[.!?]*$/i;
const MAKE_REALISTIC_PATTERN = /^\s*(make\s+it\s+realistic|realistic\s+version|draw\s+it\s+realistically)\s*[.!?]*$/i;
const EXPLAIN_THIS_PATTERN = /^\s*(explain\s+(this|that|it)|what\s+is\s+(this|that))\s*[.!?]*$/i;
const REALISTIC_STYLE_PATTERN =
  /\b(realistic|photorealistic|portrait|landscape|watercolou?r|colou?red\s+pencil|digital\s+painting|oil\s+painting|line\s+art)\b/i;
const PENCIL_STYLE_PATTERN = /\b(pencil\s+sketch|use\s+pencil|pencil|sketch\s+style)\b/i;
const DRAW_VERB_PATTERN = /\b(draw|sketch|plot|create|construct)\b/i;
const GEOMETRY_SHAPE_PATTERN =
  /\b(circle|triangle|rectangle|square|pentagon|hexagon|heptagon|octagon|rhombus|parallelogram|trapezoid|ellipse|oval|line|polygon|angle|radius|diameter)\b/i;

export function findIllustrationSubject(text: string): IllustrationSubject | undefined {
  const lower = text.toLowerCase();
  return ILLUSTRATION_SUBJECTS.find((s) => new RegExp(`\\b${s}\\b`, 'i').test(lower));
}

function findLastUserSubject(history: AgentConversationMessage[]): string | undefined {
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (!msg || msg.role !== 'user') continue;
    const content = msg.content.trim();
    if (
      !content ||
      FOLLOW_UP_STEPS_PATTERN.test(content) ||
      CORRECTION_REPORT_PATTERN.test(content) ||
      CORRECTION_RETRY_PATTERN.test(content) ||
      DRAW_IT_PATTERN.test(content)
    ) {
      continue;
    }
    return content;
  }
  return undefined;
}

function findLastDrawingRequest(history: AgentConversationMessage[]): string | undefined {
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (!msg || msg.role !== 'user') continue;
    const content = msg.content.trim();
    if (
      DRAW_VERB_PATTERN.test(content) &&
      !HOW_TO_PATTERN.test(content) &&
      !CORRECTION_RETRY_PATTERN.test(content)
    ) {
      return content;
    }
  }
  return undefined;
}

export function classifyIntentAndContext(
  instruction: string,
  history: AgentConversationMessage[] = []
): ResolvedConversationIntent {
  const result = classifyDetailedIntent(instruction, history);
  return {
    ...result,
    executionMode: resolveExecutionMode(result.intent),
  };
}

function classifyDetailedIntent(
  instruction: string,
  history: AgentConversationMessage[] = []
): Omit<ResolvedConversationIntent, 'executionMode'> {
  const trimmed = instruction.trim();
  const style: DrawingStyle = PENCIL_STYLE_PATTERN.test(trimmed) ? 'pencil' : 'standard';

  // 1. Explicit clear / undo / redo
  if (EXPLICIT_CLEAR_PATTERN.test(trimmed)) {
    return { intent: 'CLEAR_CANVAS', style, resolvedInstruction: trimmed, isFollowUp: false };
  }
  if (EXPLICIT_UNDO_PATTERN.test(trimmed)) {
    return { intent: 'UNDO', style, resolvedInstruction: trimmed, isFollowUp: false };
  }
  if (EXPLICIT_REDO_PATTERN.test(trimmed)) {
    return { intent: 'REDO', style, resolvedInstruction: trimmed, isFollowUp: false };
  }
  if (DELETE_TARGET_PATTERN.test(trimmed)) {
    return {
      intent: 'EDIT',
      subject: findLastUserSubject(history),
      style,
      resolvedInstruction: trimmed,
      isFollowUp: true,
    };
  }

  // 2. Correction report ("Wrong", "Not correct") -> CLARIFY, never auto-undo
  if (CORRECTION_REPORT_PATTERN.test(trimmed)) {
    const subject = findLastDrawingRequest(history) ?? findLastUserSubject(history);
    return {
      intent: 'CLARIFY',
      subject,
      style,
      resolvedInstruction: trimmed,
      isFollowUp: true,
    };
  }

  // 3. Correction retry ("Then draw correct one", "Fix it")
  if (CORRECTION_RETRY_PATTERN.test(trimmed)) {
    const lastDraw = findLastDrawingRequest(history) ?? findLastUserSubject(history);
    if (lastDraw) {
      const illu = findIllustrationSubject(lastDraw);
      return {
        intent: illu ? 'DRAW_ILLUSTRATION' : 'DRAW_GEOMETRY',
        subject: illu ?? lastDraw,
        style,
        resolvedInstruction: lastDraw,
        isFollowUp: true,
      };
    }
    return { intent: 'CLARIFY', style, resolvedInstruction: trimmed, isFollowUp: true };
  }

  // 4. Follow-up "Steps" / "All" / "Continue" -> TEACH using previous subject, never CLEAR_CANVAS
  if (FOLLOW_UP_STEPS_PATTERN.test(trimmed)) {
    const subject = findLastUserSubject(history);
    return {
      intent: 'TEACH',
      subject,
      style,
      resolvedInstruction: subject ? `Provide complete steps for: ${subject}` : trimmed,
      isFollowUp: true,
    };
  }

  // 5. Educational "How to draw..." / "Explain..." -> TEACH (never auto-draw)
  if (HOW_TO_PATTERN.test(trimmed)) {
    return {
      intent: 'TEACH',
      subject: trimmed,
      style,
      resolvedInstruction: trimmed,
      isFollowUp: false,
    };
  }

  // 6. Follow-up "Make it realistic" -> REALISTIC_DRAWING_MODE
  if (MAKE_REALISTIC_PATTERN.test(trimmed)) {
    const subject = findLastUserSubject(history);
    if (subject) {
      return {
        intent: 'DRAW_ILLUSTRATION',
        subject,
        style,
        resolvedInstruction: `Draw a realistic ${subject}`,
        isFollowUp: true,
      };
    }
    return { intent: 'CLARIFY', style, resolvedInstruction: trimmed, isFollowUp: true };
  }

  // 6b. Follow-up "Explain this" -> CHAT_LEARNING_MODE
  if (EXPLAIN_THIS_PATTERN.test(trimmed)) {
    const subject = findLastUserSubject(history);
    return {
      intent: 'TEACH',
      subject,
      style,
      resolvedInstruction: subject ? `Explain ${subject}` : trimmed,
      isFollowUp: true,
    };
  }

  // 6c. Follow-up "Draw it" / "Do it"
  if (DRAW_IT_PATTERN.test(trimmed)) {
    const subject = findLastUserSubject(history);
    if (subject) {
      const illu = findIllustrationSubject(subject);
      return {
        intent: illu ? 'DRAW_ILLUSTRATION' : 'DRAW_GEOMETRY',
        subject: illu ?? subject,
        style,
        resolvedInstruction: `Draw ${subject}`,
        isFollowUp: true,
      };
    }
    return { intent: 'CLARIFY', style, resolvedInstruction: trimmed, isFollowUp: true };
  }

  // 7. Pencil sketch without explicit subject -> check history
  if (style === 'pencil' && !findIllustrationSubject(trimmed) && !GEOMETRY_SHAPE_PATTERN.test(trimmed)) {
    const subject = findLastUserSubject(history);
    if (subject) {
      const illu = findIllustrationSubject(subject);
      return {
        intent: illu ? 'DRAW_ILLUSTRATION' : 'DRAW_GEOMETRY',
        subject: illu ?? subject,
        style: 'pencil',
        resolvedInstruction: `Draw ${subject} in pencil sketch style`,
        isFollowUp: true,
      };
    }
  }

  // 8. Illustration request (known subject OR realistic/artistic style OR non-geometry draw request)
  const illuSubject = findIllustrationSubject(trimmed);
  if (
    (illuSubject && (DRAW_VERB_PATTERN.test(trimmed) || style === 'pencil')) ||
    (DRAW_VERB_PATTERN.test(trimmed) &&
      (REALISTIC_STYLE_PATTERN.test(trimmed) || !GEOMETRY_SHAPE_PATTERN.test(trimmed)))
  ) {
    return {
      intent: 'DRAW_ILLUSTRATION',
      subject: illuSubject ?? trimmed,
      style,
      resolvedInstruction: trimmed,
      isFollowUp: false,
    };
  }

  // 9. Geometry drawing request
  if (DRAW_VERB_PATTERN.test(trimmed) && GEOMETRY_SHAPE_PATTERN.test(trimmed)) {
    return {
      intent: 'DRAW_GEOMETRY',
      subject: trimmed,
      style,
      resolvedInstruction: trimmed,
      isFollowUp: false,
    };
  }

  // 10. Default conversational / general chat
  return {
    intent: 'GENERAL_CHAT',
    style,
    resolvedInstruction: trimmed,
    isFollowUp: false,
  };
}
