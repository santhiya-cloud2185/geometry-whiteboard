import type {
  AgentIntent,
  AgentOrchestrationRequest,
  AgentOrchestrationResponse,
  TeachingLesson,
  TeachingStep,
  WhiteboardAction,
} from '@geometry-whiteboard/shared';
import { defaultModelRegistry, type ModelRegistry } from './modelRegistry';
import type { AIProvider } from './types';
import {
  defaultWhiteboardToolRegistry,
  type GeminiFunctionDeclaration,
  type WhiteboardToolRegistry,
} from './whiteboardToolRegistry';
import {
  defaultWhiteboardMcpClient,
  type WhiteboardMcpClient,
} from '../mcp/client/whiteboardMcpClient';
import { mcpToolsToGeminiDeclarations } from '../mcp/adapters/mcpToGeminiAdapter';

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

const SYSTEM_INSTRUCTION = `You are the AI Agent Orchestrator for a Geometry Whiteboard application.
Your job is to interpret the user's natural-language instruction, classify it into one of three intents, and return ONLY valid JSON (no markdown fences, no extra text).

Intents:
- "DRAW": Drawing geometry shapes (circle, triangle, rectangle, line, polygon).
- "EDIT": Editing the canvas (erase, undo, redo, clear_canvas).
- "EXPLAIN": Mathematical questions and geometry concepts.

Output JSON schema:
{
  "intent": "DRAW" | "EDIT" | "EXPLAIN",
  "responseText": "Short, helpful message for the user.",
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
2. For "EXPLAIN" on normal non-mathematical questions, omit "lesson" and set "proposedActions" to [].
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
export class AgentOrchestrator {
  constructor(
    private readonly registry: ModelRegistry = defaultModelRegistry,
    private readonly toolRegistry: WhiteboardToolRegistry = defaultWhiteboardToolRegistry,
    private readonly mcpClient: WhiteboardMcpClient = defaultWhiteboardMcpClient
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
    const modelId = request.modelId?.trim() || models[0]?.id || '';

    let tools: GeminiFunctionDeclaration[];
    let mcpAvailable = false;
    try {
      const mcpTools = await this.mcpClient.listTools();
      tools = mcpToolsToGeminiDeclarations(mcpTools);
      mcpAvailable = true;
    } catch {
      tools = this.toolRegistry.toGeminiFunctionDeclarations();
    }

    const aiResult = await provider.generate({
      modelId,
      systemInstruction: SYSTEM_INSTRUCTION,
      messages: [{ role: 'user', content: instruction }],
      tools,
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

    return {
      intent,
      responseText: responseText.trim(),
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
