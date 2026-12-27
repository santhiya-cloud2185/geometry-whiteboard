/**
 * Teaching-style typography tokens and safe font loader for the whiteboard
 * (designed for clean, legible Classes 11–12 board notes).
 */

export const TEACHING_HEADING_FONT =
  '"Patrick Hand", "Kalam", "Segoe Print", "Bradley Hand", "Chalkboard SE", cursive, sans-serif';

export const TEACHING_BODY_FONT =
  '"Kalam", "Patrick Hand", "Segoe Print", "Noteworthy", system-ui, sans-serif';

export const TEACHING_MATH_FONT =
  '"Patrick Hand", "Kalam", "STIX Two Math", "Cambria Math", sans-serif';

export const TEACHING_TYPOGRAPHY = {
  question: {
    fontFamily: TEACHING_HEADING_FONT,
    fontSize: 18,
    fontWeight: 'bold' as const,
    fill: '#3730a3',
    lineHeight: 1.35,
    gapAfter: 12,
  },
  h1: {
    fontFamily: TEACHING_HEADING_FONT,
    fontSize: 22,
    fontWeight: 'bold' as const,
    fill: '#0f172a',
    lineHeight: 1.3,
    gapAfter: 8,
  },
  h2: {
    fontFamily: TEACHING_HEADING_FONT,
    fontSize: 19,
    fontWeight: 'bold' as const,
    fill: '#0f172a',
    lineHeight: 1.3,
    gapAfter: 8,
  },
  h3: {
    fontFamily: TEACHING_HEADING_FONT,
    fontSize: 17,
    fontWeight: 'bold' as const,
    fill: '#1e293b',
    lineHeight: 1.35,
    gapAfter: 6,
  },
  step: {
    fontFamily: TEACHING_BODY_FONT,
    fontSize: 14.5,
    fontWeight: 'normal' as const,
    fill: '#1e293b',
    lineHeight: 1.48,
    gapAfter: 9,
  },
  definition: {
    fontFamily: TEACHING_BODY_FONT,
    fontSize: 14.5,
    fontWeight: 'bold' as const,
    fill: '#065f46',
    lineHeight: 1.45,
    gapAfter: 14,
  },
  bullet: {
    fontFamily: TEACHING_BODY_FONT,
    fontSize: 14.5,
    fontWeight: 'normal' as const,
    fill: '#334155',
    lineHeight: 1.45,
    gapAfter: 7,
  },
  equation: {
    fontFamily: TEACHING_MATH_FONT,
    fontSize: 17,
    fontWeight: 'bold' as const,
    fill: '#0369a1',
    lineHeight: 1.4,
    gapAfter: 18,
  },
  paragraph: {
    fontFamily: TEACHING_BODY_FONT,
    fontSize: 14.5,
    fontWeight: 'normal' as const,
    fill: '#334155',
    lineHeight: 1.5,
    gapAfter: 10,
  },
} as const;

let fontLoadPromise: Promise<void> | null = null;

/**
 * Safely ensures handwriting teaching fonts are loaded before creating
 * Fabric.js text objects. Times out gracefully in offline environments.
 */
export function ensureTeachingFontsLoaded(timeoutMs = 1500): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return Promise.resolve();
  }

  if (fontLoadPromise) {
    return fontLoadPromise;
  }

  const loadTask = (async () => {
    try {
      await Promise.allSettled([
        document.fonts.load('400 18px "Patrick Hand"'),
        document.fonts.load('400 15px "Kalam"'),
        document.fonts.load('700 15px "Kalam"'),
      ]);
      await document.fonts.ready;
    } catch {
      // Fallback system fonts will be used safely.
    }
  })();

  const timeoutTask = new Promise<void>((resolve) => {
    window.setTimeout(resolve, timeoutMs);
  });

  fontLoadPromise = Promise.race([loadTask, timeoutTask]).then(() => undefined);
  return fontLoadPromise;
}
