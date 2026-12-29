import type {
  AgentIntent,
  AgentOrchestrationRequest,
  AgentOrchestrationResponse,
  TeachingLesson,
  TeachingStep,
  WhiteboardAction,
} from '@geometry-whiteboard/shared';
import { defaultModelRegistry, type ModelRegistry } from './modelRegistry';
import {
  defaultImageGenerationRegistry,
  type ImageGenerationRegistry,
} from './image/imageGenerationRegistry';
import type { ImageDrawingStyle } from './image/types';
import type { AIChatMessage, AIProvider, AIToolDeclaration } from './types';
import {
  defaultWhiteboardToolRegistry,
  type WhiteboardToolRegistry,
} from './whiteboardToolRegistry';
import {
  defaultWhiteboardMcpClient,
  type WhiteboardMcpClient,
} from '../mcp/client/whiteboardMcpClient';
import { mcpToolsToGeminiDeclarations } from '../mcp/adapters/mcpToGeminiAdapter';
import { mcpToolsToOpenAiDeclarations } from '../mcp/adapters/mcpToOpenAiAdapter';
import {
  classifyIntentAndContext,
  findIllustrationSubject,
} from './conversationContext';
import {
  buildDeterministicCircleAction,
  buildDeterministicRectangleAction,
  buildDeterministicSquareAction,
  buildDeterministicTriangleAction,
  extractColor,
  extractFillRequest,
  identifyRequestedShape,
  parseCircleMeasurement,
  parseRectangleMeasurement,
  parseSquareMeasurement,
  validateShapeMatchesAction,
} from './geometryUtils';
import { buildIllustrationActions } from './illustrationBuilder';
import { solveMathGraph } from './mathGraphSolver';

const EDIT_ACTION_TYPES: ReadonlySet<WhiteboardAction['type']> = new Set([
  'erase',
  'undo',
  'redo',
  'clear_canvas',
]);

const DRAW_INSTRUCTION_PATTERN =
  /\b(draw|sketch|plot|create|add|circle|triangle|rectangle|square|line|polygon)\b/i;
const EDIT_INSTRUCTION_PATTERN = /\b(erase|delete|remove|undo|redo|clear)\b/i;

function inferIntentFromInstruction(instruction: string): AgentIntent {
  if (/^\s*(how\s+(to|do\s+i|can\s+i)|explain|teach|steps|all|wrong)\b/i.test(instruction)) {
    return 'EXPLAIN';
  }
  if (EDIT_INSTRUCTION_PATTERN.test(instruction)) {
    return 'EDIT';
  }
  if (DRAW_INSTRUCTION_PATTERN.test(instruction)) {
    return 'DRAW';
  }
  return 'EXPLAIN';
}

function inferIntentFromActions(
  actions: WhiteboardAction[],
  fallbackInstruction: string
): AgentIntent {
  if (actions.length === 0) {
    return inferIntentFromInstruction(fallbackInstruction);
  }
  const hasDraw = actions.some((a) => !EDIT_ACTION_TYPES.has(a.type));
  const hasEdit = actions.some((a) => EDIT_ACTION_TYPES.has(a.type));
  if (hasDraw) {
    return 'DRAW';
  }
  if (hasEdit) {
    return 'EDIT';
  }
  return inferIntentFromInstruction(fallbackInstruction);
}

const CHAT_LEARNING_SYSTEM_INSTRUCTION = `You are a helpful, knowledgeable teacher explaining clearly on a classroom whiteboard.
Keep responses balanced so they fit comfortably on the whiteboard without filler, unnecessary introductions, or repeated conclusions, while never omitting essential information:
- Simple questions: 2–4 clear sentences.
- Concept explanations: ~4–6 sentences, with 1–2 brief examples when helpful.
- Recipes and procedures: 5–8 concise numbered steps.
- Mathematical solutions: state the formula, essential working steps, and final answer.
- Complex topics: divide into short headings and concise sections.
Respond naturally in your own voice (do not force every answer into a fixed template), and never reply with an acknowledgement-only intro without the actual content.`;

const SYSTEM_INSTRUCTION = `You are the AI Agent Orchestrator for a Geometry Whiteboard application.
Your job is to interpret the user's natural-language instruction, classify it into one of three intents, and return ONLY valid JSON (no markdown fences, no extra text).

Never use image-generation tools for mathematical graphs, coordinate planes, equations, or mathematical charts. Use the mathematical solver and native whiteboard graph-rendering tools. Return structured graph data and explanations.

Intents:
- "DRAW": Drawing geometry shapes (circle, triangle, rectangle, line, polygon).
- "EDIT": Editing the canvas (erase, undo, redo, clear_canvas).
- "EXPLAIN": Mathematical questions and geometry concepts.

Output JSON schema:
{
  "intent": "DRAW" | "EDIT" | "EXPLAIN",
  "responseText": "Short, friendly, conversational message for a school student (no raw JSON or technical metadata).",
  "proposedActions": [ ... ],
  "lesson"?: {
    "topic": "Short lesson title",
    "summary": "One-sentence overview",
    "steps": [
      {
        "stepNumber": 1,
        "title": "Step title",
        "explanation": "Concise explanation for this step",
        "equation": "Optional mathematical equation, e.g. a² + b² = c²",
        "actions": [ ...optional whiteboard actions for this step's diagram/annotations... ]
      }
    ],
    "conclusion": "Final answer or takeaway"
  }
}

Rules:
1. For "EXPLAIN" on educational, mathematical, or geometry questions (e.g. Pythagoras theorem, area of a circle, solving a triangle, proving an identity), include "lesson" with 2 to 5 ordered steps and diagram actions (draw_triangle, draw_circle, draw_rectangle, draw_line, draw_polygon, draw_text) positioned cleanly in the canvas area x: 80..700, y: 120..500, and keep "responseText" short (e.g. "Here is a step-by-step lesson on the whiteboard.").
2. For "EXPLAIN" on normal non-mathematical questions (e.g. recipes, general how-to, informational questions), omit "lesson", set "proposedActions" to [], and put the complete, direct answer (including full numbered steps when steps or procedures are requested) in "responseText". Never reply with an acknowledgement-only intro or trailing colon without the actual content.
3. For "DRAW" and "EDIT", include only valid structured actions from the allowed types below:
   - { "type": "draw_circle", "params": { "x": number, "y": number, "radius": number (>0), "label"?: string, "color"?: string } }
   - { "type": "draw_rectangle", "params": { "x": number, "y": number, "width": number (>0), "height": number (>0), "label"?: string, "color"?: string } }
   - { "type": "draw_triangle", "params": { "points": [{"x": number, "y": number}, {"x": number, "y": number}, {"x": number, "y": number}], "label"?: string, "color"?: string } }
   - { "type": "draw_line", "params": { "x1": number, "y1": number, "x2": number, "y2": number, "label"?: string, "color"?: string } }
   - { "type": "draw_polygon", "params": { "points": [{"x": number, "y": number}, ... (>=3 points)], "label"?: string, "color"?: string } }
   - { "type": "draw_text", "params": { "x": number, "y": number, "text": string, "fontSize"?: number (>0), "color"?: string, "bold"?: boolean } }
   - { "type": "erase", "params": { "targetId"?: string, "x"?: number, "y"?: number, "radius"?: number (>0) } }
   - { "type": "undo", "params": {} }
   - { "type": "redo", "params": {} }
   - { "type": "clear_canvas", "params": {} }`;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return match?.[1] ? match[1].trim() : trimmed;
}

/**
 * Validates a single raw action object using the default WhiteboardToolRegistry.
 * Preserved for backward compatibility.
 */
export function validateWhiteboardAction(
  raw: unknown,
  index: number
): { action?: WhiteboardAction; error?: string } {
  return defaultWhiteboardToolRegistry.validateAction(raw, index);
}

/**
 * Provider-agnostic AI Agent Orchestrator for interpreting natural-language
 * whiteboard instructions into structured, validated responses.
 */
function inferImageDrawingStyle(instruction: string): ImageDrawingStyle {
  const lower = instruction.toLowerCase();
  if (/\b(graphite|pencil\s+sketch|charcoal)\b/.test(lower)) {
    return 'graphite_pencil';
  }
  if (/\b(colou?red\s+pencil|crayon)\b/.test(lower)) {
    return 'coloured_pencil';
  }
  if (/\b(watercolou?r|aquarelle)\b/.test(lower)) {
    return 'watercolour';
  }
  if (/\b(digital\s+painting|oil\s+painting|acrylic)\b/.test(lower)) {
    return 'digital_painting';
  }
  if (/\b(line\s+art|ink\s+drawing|outline\s+only)\b/.test(lower)) {
    return 'line_art';
  }
  return 'realistic';
}

export class AgentOrchestrator {
  constructor(
    private readonly registry: ModelRegistry = defaultModelRegistry,
    private readonly toolRegistry: WhiteboardToolRegistry = defaultWhiteboardToolRegistry,
    private readonly mcpClient: WhiteboardMcpClient = defaultWhiteboardMcpClient,
    private readonly imageRegistry: ImageGenerationRegistry = defaultImageGenerationRegistry
  ) {}

  private resolveProvider(providerId?: AgentOrchestrationRequest['providerId']): AIProvider | undefined {
    if (providerId) {
      const requested = this.registry.getProvider(providerId);
      return requested?.isConfigured() ? requested : undefined;
    }
    return this.registry.getDefaultConfiguredProvider();
  }

  async interpret(request: AgentOrchestrationRequest): Promise<AgentOrchestrationResponse> {
    const instruction = request.instruction?.trim();
    if (!instruction) {
      return {
        intent: 'EXPLAIN',
        responseText: '',
        proposedActions: [],
        validationErrors: ['Instruction must be a non-empty string.'],
      };
    }

    const provider = this.resolveProvider(request.providerId);
    if (!provider) {
      return {
        intent: 'EXPLAIN',
        responseText: '',
        proposedActions: [],
        validationErrors: [
          request.providerId
            ? `AI provider "${request.providerId}" is not configured or unavailable.`
            : 'No configured AI provider is available.',
        ],
      };
    }

    const models = provider.getModels();
    const requestedModelId = request.modelId?.trim();
    if (requestedModelId && !models.some((m) => m.id === requestedModelId)) {
      return {
        intent: 'EXPLAIN',
        responseText: '',
        proposedActions: [],
        validationErrors: [
          `Model "${requestedModelId}" is not supported for provider "${provider.provider}".`,
        ],
      };
    }
    const modelId = requestedModelId || models[0]?.id || '';

    const history = Array.isArray(request.history) ? request.history : [];
    const context = classifyIntentAndContext(instruction, history);

    const isExplicitCanvasEdit =
      context.intent === 'UNDO' ||
      context.intent === 'REDO' ||
      context.intent === 'CLEAR_CANVAS' ||
      context.intent === 'EDIT';

    if (request.mode === 'geometry' && !isExplicitCanvasEdit) {
      context.executionMode = 'GEOMETRY_MODE';
    } else if (request.mode === 'realistic_drawing' && !isExplicitCanvasEdit) {
      context.executionMode = 'REALISTIC_DRAWING_MODE';
    } else if (
      request.mode === 'learning' &&
      !isExplicitCanvasEdit &&
      context.intent !== 'DRAW_GEOMETRY' &&
      context.intent !== 'DRAW_ILLUSTRATION'
    ) {
      context.executionMode = 'CHAT_LEARNING_MODE';
    }

    if (context.intent === 'CLARIFY') {
      return {
        intent: 'EXPLAIN',
        responseText: context.subject
          ? `I'm sorry the previous drawing ("${context.subject}") didn't look right. What would you like me to fix—the size, shape, or position?`
          : "I'm sorry that didn't look right! Could you tell me what was wrong so I can fix it?",
        proposedActions: [],
        validationErrors: [],
      };
    }

    // Deterministic math graph solver: ALWAYS runs before any LLM or image-generation call
    // when not an explicit canvas edit. In Geometry and Learning modes it handles graphs,
    // coordinate plotting, simultaneous equations, and bar charts deterministically.
    const shouldCheckMathGraph =
      !isExplicitCanvasEdit &&
      (request.mode === 'geometry' ||
        request.mode === 'learning' ||
        request.mode === undefined);

    if (shouldCheckMathGraph) {
      const graphResult = solveMathGraph(instruction);
      if (graphResult.status === 'clarify') {
        return {
          intent: 'EXPLAIN',
          responseText: graphResult.message,
          proposedActions: [],
          validationErrors: [],
        };
      }
      if (graphResult.status === 'solved') {
        const validation = this.toolRegistry.validateAction(
          { type: 'draw_graph', params: graphResult.graph },
          0
        );
        if (validation.error || !validation.action) {
          return {
            intent: 'EXPLAIN',
            responseText: 'I could not validate the calculated graph data. Please check your equation and try again.',
            proposedActions: [],
            validationErrors: validation.error ? [validation.error] : ['Invalid graph specification.'],
          };
        }
        return {
          intent: 'DRAW',
          responseText: graphResult.explanation,
          proposedActions: [validation.action],
          validationErrors: [],
          graph: graphResult.graph,
        };
      }
    }

    let mcpAvailable = false;
    let tools: AIToolDeclaration[] = [];
    try {
      const mcpTools = await this.mcpClient.listTools();
      tools =
        provider.provider === 'gemini'
          ? mcpToolsToGeminiDeclarations(mcpTools)
          : mcpToolsToOpenAiDeclarations(mcpTools);
      mcpAvailable = true;
    } catch {
      const fallbackDecls = this.toolRegistry.toGeminiFunctionDeclarations();
      tools =
        provider.provider === 'gemini'
          ? fallbackDecls
          : fallbackDecls.map((decl) => ({
              name: decl.name,
              description: decl.description,
              parameters: {
                type: 'object',
                properties: decl.parameters.properties,
                ...(decl.parameters.required ? { required: decl.parameters.required } : {}),
              },
            }));
    }

    if (context.intent === 'EDIT' && context.isFollowUp) {
      return this.validateToolCalls(
        [{ name: 'erase', args: { targetId: '__last__' } }],
        'Removed the last object from the whiteboard.',
        context.resolvedInstruction,
        mcpAvailable
      );
    }

    if (context.executionMode === 'GEOMETRY_MODE' && context.intent === 'DRAW_GEOMETRY') {
      const requestedShape = identifyRequestedShape(context.resolvedInstruction);
      const requestedColor = extractColor(context.resolvedInstruction) ?? '#2563eb';

      if (requestedShape === 'square') {
        const parsedSquare = parseSquareMeasurement(context.resolvedInstruction);
        if (parsedSquare?.error) {
          return {
            intent: 'EXPLAIN',
            responseText: parsedSquare.error,
            proposedActions: [],
            validationErrors: [parsedSquare.error],
          };
        }
        if (parsedSquare?.measurement) {
          const action = buildDeterministicSquareAction(parsedSquare.measurement, requestedColor);
          const shapeCheck = validateShapeMatchesAction('square', action);
          if (!shapeCheck.valid) {
            return {
              intent: 'EXPLAIN',
              responseText: shapeCheck.error ?? 'Invalid square geometry.',
              proposedActions: [],
              validationErrors: [shapeCheck.error ?? 'Invalid square geometry.'],
            };
          }
          return this.validateToolCalls(
            [{ name: action.type, args: action.params as Record<string, unknown> }],
            `I've drawn a square with each side measuring ${parsedSquare.measurement.originalValue} ${parsedSquare.measurement.unit} (${parsedSquare.measurement.sidePx} px).`,
            context.resolvedInstruction,
            mcpAvailable
          );
        }
      } else if (requestedShape === 'rectangle') {
        const parsedRect = parseRectangleMeasurement(context.resolvedInstruction);
        if (parsedRect?.error) {
          return {
            intent: 'EXPLAIN',
            responseText: parsedRect.error,
            proposedActions: [],
            validationErrors: [parsedRect.error],
          };
        }
        if (parsedRect?.measurement) {
          const action = buildDeterministicRectangleAction(parsedRect.measurement, requestedColor);
          return this.validateToolCalls(
            [{ name: action.type, args: action.params as Record<string, unknown> }],
            `I've drawn a rectangle (${parsedRect.measurement.label}, ${parsedRect.measurement.widthPx}×${parsedRect.measurement.heightPx} px).`,
            context.resolvedInstruction,
            mcpAvailable
          );
        }
      } else if (requestedShape === 'triangle') {
        const action = buildDeterministicTriangleAction(requestedColor);
        return this.validateToolCalls(
          [{ name: action.type, args: action.params as Record<string, unknown> }],
          "I've drawn a triangle on the whiteboard.",
          context.resolvedInstruction,
          mcpAvailable
        );
      } else if (requestedShape === 'circle') {
        const parsedCircle = parseCircleMeasurement(context.resolvedInstruction);
        if (parsedCircle?.error) {
          return {
            intent: 'EXPLAIN',
            responseText: parsedCircle.error,
            proposedActions: [],
            validationErrors: [parsedCircle.error],
          };
        }
        if (parsedCircle?.measurement) {
          const action = buildDeterministicCircleAction(parsedCircle.measurement, requestedColor);
          return this.validateToolCalls(
            [{ name: action.type, args: action.params as Record<string, unknown> }],
            `I've drawn a circle with ${parsedCircle.measurement.label} (${parsedCircle.measurement.radiusPx} px) on the whiteboard.`,
            context.resolvedInstruction,
            mcpAvailable
          );
        }
      }
    }

    if (context.executionMode === 'REALISTIC_DRAWING_MODE' && request.mode !== 'geometry') {
      const imageProvider = this.imageRegistry.getDefaultConfiguredProvider();
      if (!imageProvider) {
        return {
          intent: 'EXPLAIN',
          responseText:
            'Image generation is not configured on the server. Please configure GEMINI_API_KEY (with image generation enabled) to draw realistic illustrations.',
          proposedActions: [],
          validationErrors: ['No configured image-generation provider is available.'],
        };
      }

      const style = inferImageDrawingStyle(context.resolvedInstruction);
      try {
        const result = await imageProvider.generateImage({
          prompt: context.resolvedInstruction,
          style,
        });
        const subjectLabel = context.subject ?? 'illustration';
        return {
          intent: 'DRAW',
          responseText: `Here is a ${style.replace('_', ' ')} illustration of ${subjectLabel} on the whiteboard!`,
          proposedActions: [
            {
              type: 'draw_image',
              params: {
                src: result.dataUrl,
                x: 400,
                y: 300,
                width: 420,
                height: 420,
                label: subjectLabel,
                alt: context.resolvedInstruction,
              },
            },
          ],
          validationErrors: [],
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          intent: 'EXPLAIN',
          responseText: `I could not generate the illustration: ${message}`,
          proposedActions: [],
          validationErrors: [message],
        };
      }
    }

    const messages: AIChatMessage[] = [
      ...history
        .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content.trim() })),
      { role: 'user', content: context.resolvedInstruction },
    ];

    const baseSystemInstruction =
      context.executionMode === 'CHAT_LEARNING_MODE'
        ? CHAT_LEARNING_SYSTEM_INSTRUCTION
        : SYSTEM_INSTRUCTION;
    const systemInstruction =
      request.language === 'ta-IN'
        ? `${baseSystemInstruction}\n\nResponse Language: Respond clearly in Tamil (தமிழ்) while keeping mathematical equations, variable names, coordinates, and JSON keys in standard form.`
        : baseSystemInstruction;

    const aiResult = await provider.generate({
      modelId,
      systemInstruction,
      messages,
      // Never pass drawing tools during CHAT_LEARNING_MODE so educational/informational questions don't auto-draw.
      tools: context.executionMode === 'CHAT_LEARNING_MODE' ? undefined : tools,
    });

    if (aiResult.toolCalls && aiResult.toolCalls.length > 0) {
      return this.validateToolCalls(aiResult.toolCalls, aiResult.text, instruction, mcpAvailable);
    }

    return this.parseTextResponse(aiResult.text, instruction);
  }

  private async validateToolCalls(
    toolCalls: NonNullable<Awaited<ReturnType<AIProvider['generate']>>['toolCalls']>,
    responseText: string,
    instruction: string,
    useMcp: boolean
  ): Promise<AgentOrchestrationResponse> {
    const validationErrors: string[] = [];
    const proposedActions: WhiteboardAction[] = [];

    for (let idx = 0; idx < toolCalls.length; idx++) {
      const call = toolCalls[idx];
      if (!call) continue;
      const { action, error } = useMcp
        ? await this.mcpClient.callTool(call.name, call.args)
        : this.toolRegistry.validateAction({ type: call.name, params: call.args }, idx);

      if (action) {
        proposedActions.push(action);
      } else if (error) {
        validationErrors.push(error);
      }
    }

    const intent = inferIntentFromActions(proposedActions, instruction);
    const trimmedText = responseText.trim();
    const finalResponseText =
      proposedActions.length === 0 && validationErrors.length > 0
        ? `I couldn't complete that drawing: ${validationErrors[0]}`
        : trimmedText ||
          (proposedActions.length > 0
            ? intent === 'EDIT'
              ? 'Done! I updated the whiteboard for you.'
              : 'I have drawn that on the whiteboard for you!'
            : '');

    return {
      intent,
      responseText: finalResponseText,
      proposedActions,
      validationErrors,
    };
  }

  private parseTextResponse(rawText: string, instruction: string): AgentOrchestrationResponse {
    const trimmed = rawText.trim();
    if (!trimmed) {
      return {
        intent: inferIntentFromInstruction(instruction),
        responseText: '',
        proposedActions: [],
        validationErrors: ['AI returned an empty response.'],
      };
    }

    const validationErrors: string[] = [];
    let parsed: unknown;

    try {
      parsed = JSON.parse(stripCodeFences(trimmed));
    } catch {
      const inferredIntent = inferIntentFromInstruction(instruction);
      if (inferredIntent === 'DRAW' || inferredIntent === 'EDIT') {
        return {
          intent: inferredIntent,
          responseText: trimmed,
          proposedActions: [],
          validationErrors: [
            `No valid tool calls were produced for ${inferredIntent} request; clarification may be needed.`,
          ],
        };
      }

      return {
        intent: 'EXPLAIN',
        responseText: trimmed,
        proposedActions: [],
        validationErrors: [],
      };
    }

    if (!isPlainObject(parsed)) {
      return {
        intent: 'EXPLAIN',
        responseText: trimmed,
        proposedActions: [],
        validationErrors: ['AI response JSON must be an object.'],
      };
    }

    const validIntents: ReadonlySet<AgentIntent> = new Set(['DRAW', 'EDIT', 'EXPLAIN']);
    const rawIntent = parsed.intent;
    const intent: AgentIntent =
      typeof rawIntent === 'string' && validIntents.has(rawIntent as AgentIntent)
        ? (rawIntent as AgentIntent)
        : 'EXPLAIN';

    if (intent !== rawIntent) {
      validationErrors.push(`Invalid or missing intent "${String(rawIntent)}"; defaulted to EXPLAIN.`);
    }

    const responseText = typeof parsed.responseText === 'string' ? parsed.responseText.trim() : '';
    if (!responseText) {
      validationErrors.push('AI response is missing a valid "responseText" string.');
    }

    if (intent === 'EXPLAIN') {
      let lesson: TeachingLesson | undefined;
      if (isPlainObject(parsed.lesson) && Array.isArray(parsed.lesson.steps)) {
        const topic =
          typeof parsed.lesson.topic === 'string' && parsed.lesson.topic.trim()
            ? parsed.lesson.topic.trim()
            : 'Whiteboard Lesson';
        const summary =
          typeof parsed.lesson.summary === 'string' ? parsed.lesson.summary.trim() : '';
        const conclusion =
          typeof parsed.lesson.conclusion === 'string' && parsed.lesson.conclusion.trim()
            ? parsed.lesson.conclusion.trim()
            : undefined;

        const validatedSteps: TeachingStep[] = [];
        for (let sIdx = 0; sIdx < parsed.lesson.steps.length; sIdx++) {
          const rawStep = parsed.lesson.steps[sIdx];
          if (!isPlainObject(rawStep)) continue;
          const stepTitle =
            typeof rawStep.title === 'string' && rawStep.title.trim()
              ? rawStep.title.trim()
              : `Step ${sIdx + 1}`;
          const stepActions: WhiteboardAction[] = [];
          if (Array.isArray(rawStep.actions)) {
            for (let aIdx = 0; aIdx < rawStep.actions.length; aIdx++) {
              const { action, error } = this.toolRegistry.validateAction(
                rawStep.actions[aIdx],
                aIdx
              );
              if (error) {
                validationErrors.push(`Lesson step ${sIdx + 1}: ${error}`);
              } else if (action) {
                stepActions.push(action);
              }
            }
          }
          validatedSteps.push({
            stepNumber:
              typeof rawStep.stepNumber === 'number' ? rawStep.stepNumber : sIdx + 1,
            title: stepTitle,
            ...(typeof rawStep.explanation === 'string' && rawStep.explanation.trim()
              ? { explanation: rawStep.explanation.trim() }
              : {}),
            ...(typeof rawStep.equation === 'string' && rawStep.equation.trim()
              ? { equation: rawStep.equation.trim() }
              : {}),
            actions: stepActions,
          });
        }

        if (validatedSteps.length > 0) {
          lesson = {
            topic,
            summary,
            steps: validatedSteps,
            ...(conclusion ? { conclusion } : {}),
          };
        }
      }

      return {
        intent,
        responseText,
        proposedActions: [],
        validationErrors,
        ...(lesson ? { lesson } : {}),
      };
    }

    const rawActions = parsed.proposedActions;
    if (!Array.isArray(rawActions)) {
      validationErrors.push('For DRAW/EDIT intents, "proposedActions" must be an array.');
      return {
        intent,
        responseText,
        proposedActions: [],
        validationErrors,
      };
    }

    const proposedActions: WhiteboardAction[] = [];
    rawActions.forEach((rawAction, idx) => {
      const { action, error } = this.toolRegistry.validateAction(rawAction, idx);
      if (action) {
        proposedActions.push(action);
      } else if (error) {
        validationErrors.push(error);
      }
    });

    return {
      intent,
      responseText,
      proposedActions,
      validationErrors,
    };
  }
}

export const defaultAgentOrchestrator = new AgentOrchestrator();
