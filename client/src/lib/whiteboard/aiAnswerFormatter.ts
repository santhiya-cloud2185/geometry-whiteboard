export type AiAnswerBlockKind =
  | 'question'
  | 'heading'
  | 'step'
  | 'definition'
  | 'bullet'
  | 'equation'
  | 'paragraph';

export interface AiAnswerBlock {
  kind: AiAnswerBlockKind;
  text: string;
  level?: 1 | 2 | 3;
  prefix?: string;
}

const LATEX_SYMBOLS: Array<[RegExp, string]> = [
  [/\\pi\b/g, 'π'],
  [/\\theta\b/g, 'θ'],
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\delta\b/g, 'δ'],
  [/\\Delta\b/g, 'Δ'],
  [/\\sigma\b/g, 'σ'],
  [/\\phi\b/g, 'φ'],
  [/\\omega\b/g, 'ω'],
  [/\\angle\b/g, '∠'],
  [/\\triangle\b/g, '△'],
  [/\\perp\b/g, '⊥'],
  [/\\parallel\b/g, '∥'],
  [/\\cong\b/g, '≅'],
  [/\\sim\b/g, '∼'],
  [/\\approx\b/g, '≈'],
  [/\\neq\b/g, '≠'],
  [/\\leq\b/g, '≤'],
  [/\\geq\b/g, '≥'],
  [/\\times\b/g, '×'],
  [/\\div\b/g, '÷'],
  [/\\cdot\b/g, '·'],
  [/\\pm\b/g, '±'],
  [/\\infty\b/g, '∞'],
  [/\\rightarrow\b/g, '→'],
  [/\\Rightarrow\b/g, '⇒'],
  [/\\circ\b/g, '°'],
  [/\\degree\b/g, '°'],
  [/\\therefore\b/g, '∴'],
  [/\\because\b/g, '∵'],
];

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
  i: 'ⁱ',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
};

function toUnicodeScript(value: string, map: Record<string, string>): string | null {
  let out = '';
  for (const ch of value) {
    const mapped = map[ch];
    if (!mapped) {
      return null;
    }
    out += mapped;
  }
  return out;
}

export function normalizeMathForCanvas(expr: string): string {
  let text = expr.trim();
  for (const [pattern, replacement] of LATEX_SYMBOLS) {
    text = text.replace(pattern, replacement);
  }
  text = text.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1) / ($2)');
  text = text.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
  text = text.replace(/\\text\{([^{}]+)\}/g, '$1');
  text = text.replace(/\\left|\\right/g, '');
  text = text.replace(/\^\{([^{}]+)\}|\^([0-9+\-=()ni])/g, (match, g1, g2) => {
    const raw = (g1 ?? g2 ?? '') as string;
    return toUnicodeScript(raw, SUPERSCRIPT_MAP) ?? match;
  });
  text = text.replace(/_\{([^{}]+)\}|_([0-9+\-=()])/g, (match, g1, g2) => {
    const raw = (g1 ?? g2 ?? '') as string;
    return toUnicodeScript(raw, SUBSCRIPT_MAP) ?? match;
  });
  return text;
}

function cleanInlineFormatting(raw: string): string {
  let text = raw;
  // Convert inline display/math delimiters
  text = text.replace(/\$\$([^$]+)\$\$/g, (_, expr: string) =>
    normalizeMathForCanvas(expr)
  );
  text = text.replace(/\$([^$\n]+)\$/g, (_, expr: string) =>
    normalizeMathForCanvas(expr)
  );
  text = text.replace(/\\\(([^)]+)\\\)/g, (_, expr: string) =>
    normalizeMathForCanvas(expr)
  );
  // Strip inline markdown emphasis and code backticks
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/\*([^*\n]+)\*/g, '$1');
  text = text.replace(/`([^`\n]+)`/g, '$1');
  // Normalize any remaining standalone LaTeX commands
  for (const [pattern, replacement] of LATEX_SYMBOLS) {
    text = text.replace(pattern, replacement);
  }
  return text.replace(/[ \t]+/g, ' ').trim();
}

const DEFINITION_PREFIX_REGEX =
  /^\*\*(Definition|Important|Key Point|Note|Tip|Formula|Theorem|Rule|Summary|Example|Conclusion):?\*\*:?\s*(.+)$/i;

const PLAIN_DEFINITION_REGEX =
  /^(Definition|Important|Key Point|Note|Tip|Formula|Theorem|Rule|Summary|Conclusion):\s*(.+)$/i;

/**
 * Parses an AI text answer (Markdown + basic LaTeX) into structured blocks
 * suitable for rendering cleanly on a Fabric.js canvas.
 */
export function parseAiAnswerBlocks(
  question: string,
  answer: string
): AiAnswerBlock[] {
  const blocks: AiAnswerBlock[] = [];
  const cleanQuestion = question.trim();
  if (cleanQuestion) {
    blocks.push({
      kind: 'question',
      text: `Q: ${cleanInlineFormatting(cleanQuestion)}`,
    });
  }

  const lines = answer.replace(/\r\n/g, '\n').split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Display math block: $$...$$ or \[...\]
    if (trimmed.startsWith('$$') || trimmed.startsWith('\\[')) {
      const endDelim = trimmed.startsWith('$$') ? '$$' : '\\]';
      const mathLines: string[] = [];
      if (trimmed.length > 2 && trimmed.endsWith(endDelim)) {
        mathLines.push(trimmed.slice(2, -2));
      } else {
        mathLines.push(trimmed.slice(2));
        i += 1;
        while (i < lines.length) {
          const next = (lines[i] ?? '').trim();
          if (next.endsWith(endDelim)) {
            mathLines.push(next.slice(0, -2));
            break;
          }
          mathLines.push(next);
          i += 1;
        }
      }
      const normalized = normalizeMathForCanvas(mathLines.join(' '));
      if (normalized) {
        blocks.push({
          kind: 'equation',
          text: normalized,
        });
      }
      i += 1;
      continue;
    }

    // Markdown heading
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch && headingMatch[1] && headingMatch[2]) {
      const level = Math.min(3, headingMatch[1].length) as 1 | 2 | 3;
      const text = cleanInlineFormatting(headingMatch[2]);
      if (text) {
        blocks.push({ kind: 'heading', level, text });
      }
      i += 1;
      continue;
    }

    // Highlighted definition / important point
    const defBoldMatch = trimmed.match(DEFINITION_PREFIX_REGEX);
    if (defBoldMatch && defBoldMatch[1] && defBoldMatch[2]) {
      blocks.push({
        kind: 'definition',
        prefix: `${defBoldMatch[1]}:`,
        text: cleanInlineFormatting(defBoldMatch[2]),
      });
      i += 1;
      continue;
    }

    const defPlainMatch = trimmed.match(PLAIN_DEFINITION_REGEX);
    if (defPlainMatch && defPlainMatch[1] && defPlainMatch[2]) {
      blocks.push({
        kind: 'definition',
        prefix: `${defPlainMatch[1]}:`,
        text: cleanInlineFormatting(defPlainMatch[2]),
      });
      i += 1;
      continue;
    }

    // Numbered step
    const stepMatch = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if (stepMatch && stepMatch[1] && stepMatch[2]) {
      blocks.push({
        kind: 'step',
        prefix: `${stepMatch[1]}.`,
        text: cleanInlineFormatting(stepMatch[2]),
      });
      i += 1;
      continue;
    }

    // Bullet point
    if (/^[-*•]\s+/.test(trimmed)) {
      const text = cleanInlineFormatting(trimmed.replace(/^[-*•]\s+/, ''));
      if (text) {
        blocks.push({
          kind: 'bullet',
          prefix: '•',
          text,
        });
      }
      i += 1;
      continue;
    }

    // Regular paragraph (group contiguous non-structural lines)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = (lines[i] ?? '').trim();
      if (
        !next ||
        /^(#{1,3}\s+|[-*•]\s+|\d+[.)]\s+|\$\$|\\\[)/.test(next) ||
        DEFINITION_PREFIX_REGEX.test(next) ||
        PLAIN_DEFINITION_REGEX.test(next)
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }

    const paragraphText = cleanInlineFormatting(paraLines.join(' '));
    if (paragraphText) {
      blocks.push({
        kind: 'paragraph',
        text: paragraphText,
      });
    }
  }

  return blocks;
}
