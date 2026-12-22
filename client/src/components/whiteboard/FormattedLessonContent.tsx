'use client';

import React from 'react';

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
];

function normalizeMathText(expr: string): string {
  let text = expr.trim();
  for (const [pattern, replacement] of LATEX_SYMBOLS) {
    text = text.replace(pattern, replacement);
  }
  text = text.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)');
  text = text.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
  text = text.replace(/\\text\{([^{}]+)\}/g, '$1');
  text = text.replace(/\\left|\\right/g, '');
  return text;
}

function renderMathInline(expr: string, keyPrefix: string): React.ReactNode {
  const normalized = normalizeMathText(expr);
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\^\{[^{}]+\}|\^[A-Za-z0-9°]+|_\{[^{}]+\}|_[A-Za-z0-9]+)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(normalized)) !== null) {
    if (match.index > lastIndex) {
      parts.push(normalized.slice(lastIndex, match.index));
    }
    const token = match[0];
    const isSup = token.startsWith('^');
    const inner = token.slice(1).replace(/^\{|\}$/g, '');
    parts.push(
      isSup ? (
        <sup key={`${keyPrefix}-sup-${match.index}`} className="text-[0.75em] leading-none">
          {inner}
        </sup>
      ) : (
        <sub key={`${keyPrefix}-sub-${match.index}`} className="text-[0.75em] leading-none">
          {inner}
        </sub>
      )
    );
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < normalized.length) {
    parts.push(normalized.slice(lastIndex));
  }

  return (
    <span className="font-teaching-math italic tracking-[0.015em] text-sky-900">
      {parts}
    </span>
  );
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const inlineRegex = /(\$\$[^$]+\$\$|\$[^$\n]+\$|\\\([^)]+\\\)|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = inlineRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${match.index}`;

    if (token.startsWith('$$') && token.endsWith('$$')) {
      nodes.push(
        <span key={key} className="font-teaching-math my-1.5 block rounded-lg border border-sky-200/80 bg-sky-50/80 px-2.5 py-1.5 text-center text-[15px] font-semibold text-sky-900">
          {renderMathInline(token.slice(2, -2), key)}
        </span>
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      nodes.push(
        <React.Fragment key={key}>
          {renderMathInline(token.slice(1, -1), key)}
        </React.Fragment>
      );
    } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
      nodes.push(
        <React.Fragment key={key}>
          {renderMathInline(token.slice(2, -2), key)}
        </React.Fragment>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-slate-900">
          {renderInline(token.slice(2, -2), `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {renderInline(token.slice(1, -1), `${key}-i`)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[12px] text-slate-900">
          {token.slice(1, -1)}
        </code>
      );
    }

    lastIndex = inlineRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

interface FormattedLessonContentProps {
  content: string;
}

/**
 * Renders AI-generated lesson content with clean typography, spacing, and math formatting.
 */
export function FormattedLessonContent({ content }: FormattedLessonContentProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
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
      const mathLines: string[] = [trimmed.slice(2)];
      if (!trimmed.endsWith(endDelim) || trimmed.length === 2) {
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
      } else {
        mathLines[0] = trimmed.slice(2, -2);
      }
      blocks.push(
        <div
          key={`math-${i}`}
          className="font-teaching-math my-2 rounded-lg border border-sky-200/80 bg-sky-50/80 px-3 py-2 text-center text-[15px] font-semibold leading-relaxed text-sky-900"
        >
          {renderMathInline(mathLines.join(' '), `math-${i}`)}
        </div>
      );
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch && headingMatch[1] && headingMatch[2]) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const headingClass =
        level === 1
          ? 'font-teaching-heading mt-2.5 mb-1 text-[17px] font-bold tracking-tight text-slate-900'
          : level === 2
            ? 'font-teaching-heading mt-2.5 mb-1 text-[16px] font-bold text-slate-900'
            : 'font-teaching-heading mt-2 mb-0.5 text-[15px] font-bold text-slate-800';
      blocks.push(
        <h4 key={`h-${i}`} className={headingClass}>
          {renderInline(text, `h-${i}`)}
        </h4>
      );
      i += 1;
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${start}`} className="my-1.5 list-disc space-y-1.5 pl-4 text-slate-800">
          {items.map((item, idx) => (
            <li key={`ul-${start}-${idx}`} className="leading-[1.6]">
              {renderInline(item, `ul-${start}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${start}`} className="my-1.5 list-decimal space-y-1.5 pl-4 text-slate-800">
          {items.map((item, idx) => (
            <li key={`ol-${start}-${idx}`} className="leading-[1.6]">
              {renderInline(item, `ol-${start}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Definition / Important / Conclusion callout
    const calloutMatch = trimmed.match(
      /^(?:\*\*)?(Definition|Important|Key Point|Note|Tip|Formula|Theorem|Rule|Summary|Conclusion)(?:\*\*)?:?\s*(?:\*\*)?:?\s*(.+)$/i
    );
    if (calloutMatch && calloutMatch[1] && calloutMatch[2]) {
      const label = calloutMatch[1];
      const isNoteOrTip = /^(note|tip)$/i.test(label);
      blocks.push(
        <div
          key={`def-${i}`}
          className={`my-1.5 rounded-lg border-l-3 px-2.5 py-1.5 text-[13.5px] leading-[1.55] ${
            isNoteOrTip
              ? 'border-amber-400 bg-amber-50/90 text-amber-950'
              : 'border-emerald-500 bg-emerald-50/90 text-emerald-950'
          }`}
        >
          <span className="font-semibold">{label}: </span>
          {renderInline(calloutMatch[2], `def-${i}`)}
        </div>
      );
      i += 1;
      continue;
    }

    // Paragraph
    const paraLines: string[] = [trimmed];
    const start = i;
    i += 1;
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() !== '' &&
      !/^(#{1,3}\s+|[-*]\s+|\d+\.\s+|\$\$|\\\[)/.test((lines[i] ?? '').trim())
    ) {
      paraLines.push((lines[i] ?? '').trim());
      i += 1;
    }
    blocks.push(
      <p key={`p-${start}`} className="leading-[1.65] text-slate-800">
        {renderInline(paraLines.join(' '), `p-${start}`)}
      </p>
    );
  }

  return (
    <div className="font-teaching-body space-y-2 text-[14px] leading-[1.65] text-slate-800 antialiased">
      {blocks}
    </div>
  );
}
