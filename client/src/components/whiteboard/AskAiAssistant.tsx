'use client';

import { useEffect, useRef, useState } from 'react';
import type {
  AgentOrchestrationRequest,
  AgentOrchestrationResponse,
  AskAiMode,
  SharedAIProviderId,
  TeachingLesson,
  WhiteboardAction,
} from '@geometry-whiteboard/shared';
import type { LessonAlignment } from '@/types/whiteboard';
import { FormattedLessonContent } from './FormattedLessonContent';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export interface AskAiAssistantProps {
  sessionId?: string;
  onExecuteActions: (actions: WhiteboardAction[]) => {
    executedCount: number;
    errors: string[];
  };
  onRenderLessonStep: (
    lesson: TeachingLesson,
    stepIndex: number,
    showAll: boolean,
    alignment?: LessonAlignment
  ) => {
    executedCount: number;
    errors: string[];
  };
  onRenderAnswer?: (
    question: string,
    answer: string
  ) => {
    rendered: boolean;
    error?: string;
  };
  onSetLessonAlignment: (alignment: LessonAlignment) => void;
  initialMessages?: ChatMessage[];
  onPersistMessage?: (role: 'user' | 'assistant', content: string) => void;
  onContentChange?: (hasContent: boolean) => void;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

interface SelectableModel {
  id: string;
  provider: SharedAIProviderId;
  label: string;
  configured: boolean;
  isPlaceholder: boolean;
}

const PROVIDER_DISPLAY_NAMES: Record<SharedAIProviderId, string> = {
  gemini: 'Gemini',
  groq: 'Groq',
  openai: 'OpenAI',
  claude: 'Claude',
};

const SUGGESTED_PROMPTS = [
  'Explain the Pythagorean theorem',
  'How do I construct a 60° angle?',
  'Tips for drawing a clean circle',
];

export function AskAiAssistant({
  sessionId,
  onExecuteActions,
  onRenderLessonStep,
  onRenderAnswer,
  onSetLessonAlignment,
  initialMessages,
  onPersistMessage,
  onContentChange,
}: AskAiAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(
    () => initialMessages ?? []
  );
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeLesson, setActiveLesson] = useState<TeachingLesson | null>(null);
  const [lessonStepIndex, setLessonStepIndex] = useState(0);
  const [showAllSteps, setShowAllSteps] = useState(false);
  const [lessonAlignment, setLessonAlignment] = useState<LessonAlignment>('left');
  const [availableModels, setAvailableModels] = useState<SelectableModel[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [selectedModelKey, setSelectedModelKey] = useState<string>('');
  const [selectedMode, setSelectedMode] = useState<AskAiMode>('geometry');
  const [speechSupported, setSpeechSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'ta-IN'>('en-IN');
  const [panelOffset, setPanelOffset] = useState({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const voiceCancelledRef = useRef(false);
  const voiceBaseTextRef = useRef('');
  const voiceGotResultRef = useRef(false);
  const voiceHadErrorRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setSpeechSupported(
      Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition)
    );
    setTtsSupported(
      'speechSynthesis' in window &&
        typeof window.SpeechSynthesisUtterance !== 'undefined'
    );

    return () => {
      if (recognitionRef.current) {
        voiceCancelledRef.current = true;
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadModels = async () => {
      setModelsLoading(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/models`, {
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = (await res.json()) as { models?: SelectableModel[] };
        const models = Array.isArray(data.models)
          ? data.models.filter((m) => m.configured && !m.isPlaceholder)
          : [];
        if (cancelled) return;
        setAvailableModels(models);
        if (models.length > 0) {
          setSelectedModelKey((prev) => {
            if (prev && models.some((m) => `${m.provider}:${m.id}` === prev)) {
              return prev;
            }
            const first = models[0]!;
            return `${first.provider}:${first.id}`;
          });
        }
      } catch {
        // Keep default fallback if /api/models is unreachable
      } finally {
        if (!cancelled) {
          setModelsLoading(false);
        }
      }
    };
    void loadModels();
    return () => {
      cancelled = true;
    };
  }, []);

  const prevSessionIdRef = useRef<string | undefined>(sessionId);

  useEffect(() => {
    if (sessionId !== prevSessionIdRef.current) {
      prevSessionIdRef.current = sessionId;
      if (recognitionRef.current) {
        voiceCancelledRef.current = true;
        recognitionRef.current.onresult = null;
        recognitionRef.current.abort();
        recognitionRef.current = null;
      }
      setIsListening(false);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setSpeakingMessageId(null);
      setInputValue('');
      setActiveLesson(null);
      setError(null);
      setMessages(initialMessages ?? []);
    }
  }, [sessionId, initialMessages]);

  useEffect(() => {
    onContentChange?.(messages.length > 0 || activeLesson !== null);
  }, [activeLesson, messages.length, onContentChange]);

  useEffect(() => {
    if (initialMessages !== undefined) {
      setMessages(initialMessages);
      setActiveLesson(null);
      setError(null);
    }
  }, [initialMessages]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    let cancelled = false;
    const loadModels = async () => {
      setModelsLoading(true);
      try {
        const res = await fetch(`${API_BASE_URL}/api/models`, {
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = (await res.json()) as { models?: SelectableModel[] };
        const models = Array.isArray(data.models)
          ? data.models.filter((m) => m.configured && !m.isPlaceholder)
          : [];
        if (cancelled) return;
        setAvailableModels(models);
        if (models.length > 0) {
          setSelectedModelKey((prev) => {
            if (prev && models.some((m) => `${m.provider}:${m.id}` === prev)) {
              return prev;
            }
            const first = models[0]!;
            return `${first.provider}:${first.id}`;
          });
        }
      } catch {
        // Keep default fallback if /api/models is unreachable
      } finally {
        if (!cancelled) {
          setModelsLoading(false);
        }
      }
    };
    void loadModels();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  const stopSpeechPlayback = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
  };

  const toggleSpeakMessage = (message: ChatMessage) => {
    if (!ttsSupported || typeof window === 'undefined') {
      return;
    }

    if (speakingMessageId === message.id) {
      stopSpeechPlayback();
      return;
    }

    stopSpeechPlayback();
    const cleanText = message.content
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_`#>]+/g, '')
      .replace(/\$\$/g, '')
      .replace(/\$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanText) {
      return;
    }

    const utterance = new window.SpeechSynthesisUtterance(cleanText);
    utterance.lang = voiceLang;
    utterance.onend = () => {
      setSpeakingMessageId((current) => (current === message.id ? null : current));
    };
    utterance.onerror = () => {
      setSpeakingMessageId((current) => (current === message.id ? null : current));
    };

    setSpeakingMessageId(message.id);
    window.speechSynthesis.speak(utterance);
  };

  const stopVoiceInput = (cancel = false) => {
    const recognition = recognitionRef.current;
    if (!recognition) {
      setIsListening(false);
      return;
    }

    voiceCancelledRef.current = cancel;
    if (cancel) {
      setInputValue(voiceBaseTextRef.current);
      recognition.abort();
    } else {
      recognition.stop();
    }
    setIsListening(false);
  };

  const startVoiceInput = () => {
    if (isLoading) return;

    if (isListening) {
      stopVoiceInput(false);
      return;
    }

    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? window.SpeechRecognition ?? window.webkitSpeechRecognition
        : undefined;

    if (!SpeechRecognitionCtor) {
      setError(
        'Voice input is not supported in this browser. Please type your question or try Chrome or Edge.'
      );
      return;
    }

    setError(null);
    voiceCancelledRef.current = false;
    voiceGotResultRef.current = false;
    voiceHadErrorRef.current = false;
    voiceBaseTextRef.current = inputValue.trimEnd();

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = voiceLang;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event) => {
        if (voiceCancelledRef.current) return;
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          if (result?.[0]?.transcript) {
            transcript += result[0].transcript;
          }
        }
        const trimmedTranscript = transcript.trim();
        if (trimmedTranscript) {
          voiceGotResultRef.current = true;
          const prefix = voiceBaseTextRef.current;
          setInputValue(prefix ? `${prefix} ${trimmedTranscript}` : trimmedTranscript);
        }
      };

      recognition.onerror = (event) => {
        voiceHadErrorRef.current = true;
        if (event.error === 'aborted' && voiceCancelledRef.current) {
          return;
        }
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError(
            'Microphone permission was denied. Please allow microphone access in your browser settings.'
          );
        } else if (event.error === 'no-speech') {
          setError('No speech detected. Please try speaking again.');
        } else if (event.error === 'audio-capture') {
          setError('No microphone was found. Please check your audio device.');
        } else if (event.error === 'network') {
          setError('Speech recognition network error. Please check your connection and try again.');
        } else {
          setError('Could not capture voice input. Please try again or type your question.');
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
        if (
          !voiceCancelledRef.current &&
          !voiceHadErrorRef.current &&
          !voiceGotResultRef.current
        ) {
          setError('No speech detected. Please try speaking again.');
        }
        if (!voiceCancelledRef.current) {
          inputRef.current?.focus();
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setError('Unable to start microphone. Please check permissions and try again.');
    }
  };

  const sendMessage = async (rawText?: string) => {
    const trimmed = (rawText ?? inputValue).trim();
    if (!trimmed || isLoading) return;

    if (isListening) {
      stopVoiceInput(false);
    }

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: Date.now(),
    };

    setMessages((prev) => [...prev, userMessage]);
    onPersistMessage?.('user', trimmed);
    if (!rawText) {
      setInputValue('');
    }
    setError(null);
    setIsLoading(true);

    try {
      const [selectedProvider, ...modelParts] = selectedModelKey.split(':');
      const selectedModelId = modelParts.join(':');
      const payload: AgentOrchestrationRequest = {
        instruction: trimmed,
        providerId: (selectedProvider as SharedAIProviderId) || 'gemini',
        ...(selectedModelId ? { modelId: selectedModelId } : {}),
        mode: selectedMode,
        language: voiceLang,
        history: messages.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      };

      const response = await fetch(`${API_BASE_URL}/api/agent/interpret`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        setError(
          'Authentication required. Please log in again with Google to use Ask AI.'
        );
        return;
      }

      if (!response.ok) {
        let serverMessage = `Request failed with status ${response.status}.`;
        try {
          const errBody = (await response.json()) as { error?: string; message?: string };
          if (errBody?.error) serverMessage = errBody.error;
          else if (errBody?.message) serverMessage = errBody.message;
        } catch {
          // Ignore JSON parse errors on error responses
        }
        setError(serverMessage);
        return;
      }

      const data = (await response.json()) as Partial<AgentOrchestrationResponse>;
      if (
        !data ||
        typeof data.responseText !== 'string' ||
        !Array.isArray(data.proposedActions)
      ) {
        setError('Received an unexpected response format from the server.');
        return;
      }

      const validationErrors = Array.isArray(data.validationErrors)
        ? data.validationErrors
        : [];

      let executionErrors: string[] = [];
      let chatContent = data.responseText;

      if (data.lesson && data.lesson.steps.length > 0) {
        setActiveLesson(data.lesson);
        setLessonStepIndex(0);
        setShowAllSteps(false);
        const result = onRenderLessonStep(data.lesson, 0, false);
        executionErrors = result.errors;
        chatContent = `Lesson rendered on the whiteboard: "${data.lesson.topic}" (${data.lesson.steps.length} steps). Use Previous, Next, or Show All below.`;
      } else if (
        (data.intent === 'DRAW' || data.intent === 'EDIT') &&
        data.proposedActions.length > 0
      ) {
        setActiveLesson(null);
        const result = onExecuteActions(data.proposedActions);
        executionErrors = result.errors;
      } else if (
        data.intent === 'EXPLAIN' &&
        data.responseText &&
        !data.graph &&
        data.proposedActions.length === 0
      ) {
        setActiveLesson(null);
        const result = onRenderAnswer?.(trimmed, data.responseText);
        if (result && !result.rendered && result.error) {
          executionErrors = [result.error];
        }
      }

      const allErrors = [...validationErrors, ...executionErrors];
      if (allErrors.length > 0) {
        setError(allErrors.join(' '));
      }

      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: chatContent,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMessage]);
      onPersistMessage?.('assistant', chatContent);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Network error: ${err.message}`
          : 'Unable to reach the AI service. Please check your connection.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-30 flex flex-col items-end gap-2 select-text">
      {isOpen && (
        <section
          aria-label="Ask AI assistant"
          style={
            panelOffset.x !== 0 || panelOffset.y !== 0
              ? { transform: `translate(${panelOffset.x}px, ${panelOffset.y}px)` }
              : undefined
          }
          className="pointer-events-auto flex max-h-[min(calc(100dvh-6.5rem),500px)] w-[min(calc(100vw-2rem),380px)] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-2xl backdrop-blur-md"
        >
          {/* Header */}
          <header className="flex flex-col gap-2 border-b border-slate-200/80 px-4 py-3">
            <div className="flex items-center justify-between">
              <div
                className="flex flex-1 cursor-move items-center gap-2.5 select-none"
                title="Drag to move Ask AI panel"
                onPointerDown={(e) => {
                  dragStateRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    originX: panelOffset.x,
                    originY: panelOffset.y,
                  };
                  const handleMove = (moveEvent: PointerEvent) => {
                    const ds = dragStateRef.current;
                    if (!ds) return;
                    const dx = moveEvent.clientX - ds.startX;
                    const dy = moveEvent.clientY - ds.startY;
                    setPanelOffset({
                      x: Math.max(-window.innerWidth + 420, Math.min(20, ds.originX + dx)),
                      y: Math.max(-window.innerHeight + 180, Math.min(20, ds.originY + dy)),
                    });
                  };
                  const handleUp = () => {
                    dragStateRef.current = null;
                    window.removeEventListener('pointermove', handleMove);
                    window.removeEventListener('pointerup', handleUp);
                  };
                  window.addEventListener('pointermove', handleMove);
                  window.addEventListener('pointerup', handleUp);
                }}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white">
                  <SparklesIcon className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Ask AI</h2>
                  <p className="text-[11px] text-slate-500">
                    Geometry &amp; whiteboard assistant
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      stopSpeechPlayback();
                      setMessages([]);
                      setError(null);
                    }}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                    title="Clear conversation"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (isListening) {
                      stopVoiceInput(true);
                    }
                    stopSpeechPlayback();
                    setIsOpen(false);
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                  aria-label="Close Ask AI"
                  title="Close"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1" role="tablist" aria-label="AI mode">
              {(
                [
                  { id: 'geometry', label: 'Geometry' },
                  { id: 'realistic_drawing', label: 'Realistic Drawing' },
                  { id: 'learning', label: 'Learning' },
                ] as const
              ).map((item) => {
                const active = selectedMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedMode(item.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="ask-ai-model-select"
                className="text-[11px] font-medium text-slate-500"
              >
                Model
              </label>
              <select
                id="ask-ai-model-select"
                aria-label="Select AI model"
                value={selectedModelKey}
                onChange={(e) => setSelectedModelKey(e.target.value)}
                disabled={isLoading || modelsLoading || availableModels.length === 0}
                className="min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 transition focus:border-slate-400 focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              >
                {modelsLoading ? (
                  <option value="">Loading models...</option>
                ) : availableModels.length === 0 ? (
                  <option value="gemini:">Gemini (Default)</option>
                ) : (
                  availableModels.map((m) => (
                    <option key={`${m.provider}:${m.id}`} value={`${m.provider}:${m.id}`}>
                      {PROVIDER_DISPLAY_NAMES[m.provider] ?? m.provider} — {m.label}
                    </option>
                  ))
                )}
              </select>
            </div>
          </header>

          {/* Message history */}
          <div className="flex min-h-[220px] flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
            {messages.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
                <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                  <SparklesIcon className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-slate-800">
                  How can I help with your whiteboard?
                </p>
                <p className="mt-1 max-w-[260px] text-xs text-slate-500">
                  Ask about geometry concepts, constructions, or drawing tips.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${
                    message.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      message.role === 'user'
                        ? 'whitespace-pre-wrap rounded-br-sm bg-slate-900 text-white'
                        : 'rounded-bl-sm bg-slate-100 text-slate-800'
                    }`}
                  >
                    {message.role === 'assistant' ? (
                      <>
                        <FormattedLessonContent content={message.content} />
                        {ttsSupported && (
                          <div className="mt-2 flex justify-end border-t border-slate-200/70 pt-1.5">
                            <button
                              type="button"
                              onClick={() => toggleSpeakMessage(message)}
                              aria-label={
                                speakingMessageId === message.id
                                  ? 'Stop reading response aloud'
                                  : 'Read response aloud'
                              }
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800"
                            >
                              {speakingMessageId === message.id ? (
                                <>
                                  <StopSquareIcon className="h-3 w-3 text-rose-600" />
                                  <span className="text-rose-600">Stop</span>
                                </>
                              ) : (
                                <>
                                  <SpeakerIcon className="h-3 w-3" />
                                  <span>Listen</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      message.content
                    )}
                  </div>
                </div>
              ))
            )}

            {isLoading && (
              <div className="flex justify-start">
                <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-sm bg-slate-100 px-3.5 py-2.5 text-slate-500">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.2s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.1s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Error banner */}
          {error && (
            <div
              role="alert"
              className="mx-3 mb-2 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="font-medium text-red-600 hover:text-red-800"
                aria-label="Dismiss error"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Lesson step navigation & alignment */}
          {activeLesson && activeLesson.steps.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-slate-200/80 bg-slate-50 px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-700">
                  {showAllSteps
                    ? `All ${activeLesson.steps.length} steps`
                    : `Step ${lessonStepIndex + 1} of ${activeLesson.steps.length}`}
                </span>
                <div className="flex items-center gap-1">
                  {(['left', 'center', 'right'] as const).map((align) => (
                    <button
                      key={align}
                      type="button"
                      onClick={() => {
                        setLessonAlignment(align);
                        onSetLessonAlignment(align);
                      }}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-medium capitalize transition ${
                        lessonAlignment === align
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {align === 'center' ? 'Centre' : align}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  disabled={showAllSteps || lessonStepIndex <= 0}
                  onClick={() => {
                    const nextIdx = Math.max(0, lessonStepIndex - 1);
                    setLessonStepIndex(nextIdx);
                    setShowAllSteps(false);
                    onRenderLessonStep(activeLesson, nextIdx, false, lessonAlignment);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={
                    showAllSteps ||
                    lessonStepIndex >= activeLesson.steps.length - 1
                  }
                  onClick={() => {
                    const nextIdx = Math.min(
                      activeLesson.steps.length - 1,
                      lessonStepIndex + 1
                    );
                    setLessonStepIndex(nextIdx);
                    setShowAllSteps(false);
                    onRenderLessonStep(activeLesson, nextIdx, false, lessonAlignment);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  Next
                </button>
                <button
                  type="button"
                  disabled={showAllSteps}
                  onClick={() => {
                    setShowAllSteps(true);
                    onRenderLessonStep(
                      activeLesson,
                      activeLesson.steps.length - 1,
                      true,
                      lessonAlignment
                    );
                  }}
                  className="rounded-lg bg-slate-900 px-2 py-1 font-medium text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  Show All
                </button>
              </div>
            </div>
          )}

          {/* Listening indicator */}
          {isListening && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-2 border-t border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700"
            >
              <div className="flex items-center gap-2 font-medium">
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                <span>Listening ({voiceLang === 'ta-IN' ? 'Tamil' : 'English'})...</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => stopVoiceInput(false)}
                  className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-medium text-white transition hover:bg-rose-700"
                >
                  Stop
                </button>
                <button
                  type="button"
                  onClick={() => stopVoiceInput(true)}
                  className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-medium text-rose-700 transition hover:bg-rose-100"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Input area */}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage();
            }}
            className="flex items-end gap-1.5 border-t border-slate-200/80 bg-white px-3 py-2.5"
          >
            <select
              aria-label="Language"
              value={voiceLang}
              onChange={(event) => setVoiceLang(event.target.value as 'en-IN' | 'ta-IN')}
              disabled={isListening || isLoading}
              className="h-9 shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-[11px] font-medium text-slate-700 focus:border-slate-400 focus:outline-none disabled:opacity-60"
              title="Voice & response language (English / Tamil)"
            >
              <option value="en-IN">EN</option>
              <option value="ta-IN">TA</option>
            </select>
            <textarea
              ref={inputRef}
              rows={1}
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isListening ? 'Listening...' : 'Ask a question...'
              }
              disabled={isLoading}
              className="max-h-24 min-h-[36px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none disabled:opacity-60"
            />
            <button
              type="button"
              onClick={startVoiceInput}
              disabled={isLoading || !speechSupported}
              aria-label={
                !speechSupported
                  ? 'Voice input not supported in this browser'
                  : isListening
                    ? 'Stop voice input'
                    : 'Start voice input'
              }
              aria-pressed={isListening}
              title={
                !speechSupported
                  ? 'Voice input is not supported in this browser'
                  : isListening
                    ? 'Stop listening'
                    : 'Speak your question'
              }
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition disabled:cursor-not-allowed disabled:opacity-40 ${
                isListening
                  ? 'border-rose-300 bg-rose-50 text-rose-600 hover:bg-rose-100'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {isListening ? (
                <StopSquareIcon className="h-4 w-4" />
              ) : (
                <MicIcon className="h-4 w-4" />
              )}
            </button>
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <SendIcon className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}

      {/* Floating trigger button */}
      {!isOpen && (
        <div className="ask-ai-glow-wrap pointer-events-auto shadow-lg transition active:scale-[0.98]">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Open Ask AI assistant"
            className="flex items-center gap-2 rounded-full bg-white/95 px-4 py-2.5 text-sm font-medium text-slate-800 backdrop-blur-md transition hover:bg-white focus-visible:outline-none"
          >
            <SparklesIcon className="h-4 w-4 text-slate-900" />
            <span>Ask AI</span>
          </button>
        </div>
      )}
    </div>
  );
}

function SparklesIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
      <path d="M19 3v4M21 5h-4M5 17v4M7 19H3" />
    </svg>
  );
}

function CloseIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

function SendIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M22 2L11 13" />
      <path d="M22 2L15 22l-4-9-9-4 20-7z" />
    </svg>
  );
}

function MicIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10v2a7 7 0 0 0 14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function SpeakerIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </svg>
  );
}

function StopSquareIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}
