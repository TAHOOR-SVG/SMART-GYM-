import { GoogleGenAI, ThinkingLevel, Type, type Schema } from '@google/genai';
import {
  formatCoachPromptContext,
  type SanitizedCoachContext,
} from './contextBuilder.ts';

const GEMINI_PRIMARY_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const GEMINI_PUBLIC_FALLBACK_MODEL = 'gemini-2.5-flash';
const GEMINI_MODEL = GEMINI_PRIMARY_MODEL;

export class CoachServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface ChatTurnInput {
  sender: 'user' | 'assistant';
  content: string;
}

export interface WorkoutAnalysisResult {
  headline: string;
  consistencyScore: number;
  consistencyAssessment: string;
  progressionTrend: 'improving' | 'plateaued' | 'declining' | 'insufficient_data';
  progressionSummary: string;
  stagnationAlerts: Array<{
    target: string;
    finding: string;
    actionableFix: string;
  }>;
  muscleBalanceObservations: string[];
  pinAndRestObservations: string[];
  sarcasticSummary: string;
  safetyDisclaimer: string;
}

export interface ProgressionRecommendationItem {
  id: string;
  targetType?: 'workout' | 'card';
  workoutId: string;
  cardId?: string | null;
  workoutName: string;
  exerciseName: string;
  machineId: string;
  pinNumber: 1 | 2 | 3 | 4;
  currentWeightKg: number;
  recommendedWeightKg: number;
  currentReps: number;
  recommendedReps: number;
  rationale: string;
  confidence: 'high' | 'moderate' | 'conservative';
  safetyNote: string;
}

export interface ProgressionRecommendationsResult {
  overview: string;
  recommendations: ProgressionRecommendationItem[];
  safetyDisclaimer: string;
}

function getConfiguredGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY' || key === 'YOUR_GEMINI_API_KEY') {
    return null;
  }
  return key;
}

export function getCoachHealthStatus(): {
  configured: boolean;
  model: string;
  status: 'ready' | 'unconfigured';
  message: string;
} {
  const apiKey = getConfiguredGeminiApiKey();
  if (!apiKey) {
    return {
      configured: false,
      model: GEMINI_MODEL,
      status: 'unconfigured',
      message:
        'GEMINI_API_KEY is not configured in the server environment. Configure GEMINI_API_KEY in AI Studio Secrets to enable live Gemini AI Coach responses.',
    };
  }
  return {
    configured: true,
    model: GEMINI_MODEL,
    status: 'ready',
    message: 'Gemini AI Fitness Coach backend is connected and ready.',
  };
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = getConfiguredGeminiApiKey();
  if (!apiKey) {
    throw new CoachServiceError(
      503,
      'GEMINI_NOT_CONFIGURED',
      'Gemini AI Coach is unavailable because GEMINI_API_KEY is not configured on the server.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 38_000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getThinkingConfigForModel(model: string): { thinkingLevel: ThinkingLevel } | undefined {
  return model === GEMINI_PRIMARY_MODEL ? { thinkingLevel: ThinkingLevel.LOW } : undefined;
}

let primaryDegradedUntilMs = 0;

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithTimeoutAndRetry<T>(
  operation: (params: {
    model: string;
    thinkingConfig?: { thinkingLevel: ThinkingLevel };
    abortSignal: AbortSignal;
  }) => Promise<T>
): Promise<{ result: T; model: string }> {
  const now = Date.now();
  const attempts: Array<{ model: string; timeoutMs: number; delayBeforeMs: number }> =
    now < primaryDegradedUntilMs
      ? [
          { model: GEMINI_FALLBACK_MODEL, timeoutMs: 22_000, delayBeforeMs: 0 },
          { model: GEMINI_PUBLIC_FALLBACK_MODEL, timeoutMs: 22_000, delayBeforeMs: 400 },
          { model: GEMINI_PRIMARY_MODEL, timeoutMs: 12_000, delayBeforeMs: 500 },
        ]
      : [
          { model: GEMINI_PRIMARY_MODEL, timeoutMs: 9_000, delayBeforeMs: 0 },
          { model: GEMINI_FALLBACK_MODEL, timeoutMs: 22_000, delayBeforeMs: 300 },
          { model: GEMINI_PUBLIC_FALLBACK_MODEL, timeoutMs: 22_000, delayBeforeMs: 800 },
        ];
  let lastError: unknown = null;

  for (let i = 0; i < attempts.length; i += 1) {
    const { model, timeoutMs, delayBeforeMs } = attempts[i];
    if (delayBeforeMs > 0) {
      await sleepMs(delayBeforeMs);
    }
    const startedAt = Date.now();
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;

    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(
            new CoachServiceError(
              504,
              'GEMINI_TIMEOUT',
              'Gemini AI Coach took too long to respond. Please retry.'
            )
          );
        }, timeoutMs);
      });
      const result = await Promise.race([
        operation({
          model,
          thinkingConfig: getThinkingConfigForModel(model),
          abortSignal: controller.signal,
        }),
        timeoutPromise,
      ]);
      if (model === GEMINI_PRIMARY_MODEL) {
        primaryDegradedUntilMs = 0;
      }
      return { result, model };
    } catch (err) {
      lastError = err;
      const elapsedMs = Date.now() - startedAt;
      const msg = err instanceof Error ? err.message : String(err);
      console.error(
        `[GeminiCoach] Attempt ${i + 1} (${model}) failed after ${elapsedMs}ms: ${msg}`
      );
      const isModelNotFound = /404|NOT_FOUND|is not found|not supported for generateContent/i.test(msg);
      const isTimeoutOrTransient =
        (err instanceof CoachServiceError && err.statusCode === 504) ||
        /504|DEADLINE_EXCEEDED|503|UNAVAILABLE|502|500|429|RESOURCE_EXHAUSTED|ECONNRESET|ETIMEDOUT|ABORT_ERR|aborted|fetch failed/i.test(
          msg
        );
      if (model === GEMINI_PRIMARY_MODEL && (isTimeoutOrTransient || isModelNotFound)) {
        primaryDegradedUntilMs = Date.now() + 120_000;
      }
      if (i < attempts.length - 1 && (isTimeoutOrTransient || isModelNotFound)) {
        continue;
      }
      break;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  if (lastError instanceof CoachServiceError) {
    throw lastError;
  }
  const message =
    lastError instanceof Error ? lastError.message : 'Gemini request failed unexpectedly.';
  if (/504|DEADLINE_EXCEEDED/i.test(message)) {
    throw new CoachServiceError(
      504,
      'GEMINI_TIMEOUT',
      'Gemini AI Coach took too long to respond. Please retry.'
    );
  }
  if (/503|UNAVAILABLE|high demand/i.test(message)) {
    throw new CoachServiceError(
      503,
      'GEMINI_UNAVAILABLE',
      'Gemini AI is currently experiencing high demand. Please retry in a moment.'
    );
  }
  if (/\b429\b|RESOURCE_EXHAUSTED|rate[- ]?limit|quota/i.test(message)) {
    throw new CoachServiceError(
      429,
      'GEMINI_QUOTA_EXCEEDED',
      'Gemini API rate limit reached. Wait a moment and retry.'
    );
  }
  throw new CoachServiceError(502, 'GEMINI_UPSTREAM_ERROR', `Gemini AI error: ${message}`);
}

const COACH_SYSTEM_INSTRUCTION = `You are SmartGym Coach: a friendly, razor-sharp, gym-oriented AI strength coach with playful sarcastic humor and zero tolerance for sandbagging—while remaining safe, supportive, and strictly grounded in the user's verified training data.

STRICT RULES:
1. Ground every observation in the provided Athlete Fitness Context. Never invent completed workouts, PRs, or hardware-verified sets that are not in the context. If the user has zero logged sessions, call it out with light humor and focus on executing their first clean session.
2. Distinguish between manually logged sessions and ESP32-C3 hardware-verified sessions if relevant.
3. Recommend progressive overload conservatively (small weight increments matching the machine's 2.5 kg or 5 kg steps, or +1 to +2 reps when rep targets are hit cleanly).
4. Safety first: Never advise lifting through sharp joint pain, skipping warm-ups on heavy pins, or bypassing machine safety limits. Always keep a practical training safety mindset.
5. Keep responses concise (under 180 words for chat), punchy, structured, and easy to read on mobile.`;

export async function generateCoachChatReply(params: {
  message: string;
  history: ChatTurnInput[];
  context: SanitizedCoachContext;
}): Promise<{ reply: string; model: string; safetyDisclaimer: string }> {
  const ai = createGeminiClient();
  const contextBlock = formatCoachPromptContext(params.context);

  const boundedHistory = params.history
    .slice(-10)
    .map((turn) => ({
      role: turn.sender === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content.slice(0, 1200) }],
    }));

  const promptText = `ATHLETE FITNESS CONTEXT (read-only verified snapshot):\n${contextBlock}\n\nATHLETE MESSAGE:\n${params.message.trim()}`;

  const { result: response, model: usedModel } = await runWithTimeoutAndRetry(
    ({ model, thinkingConfig, abortSignal }) =>
      ai.models.generateContent({
        model,
        contents: [
          ...boundedHistory,
          {
            role: 'user',
            parts: [{ text: promptText }],
          },
        ],
        config: {
          abortSignal,
          systemInstruction: COACH_SYSTEM_INSTRUCTION,
          ...(thinkingConfig ? { thinkingConfig } : {}),
        },
      })
  );

  const reply = response.text?.trim();
  if (!reply) {
    throw new CoachServiceError(
      502,
      'EMPTY_AI_RESPONSE',
      'Gemini returned an empty coaching response. Please retry.'
    );
  }

  return {
    reply,
    model: usedModel,
    safetyDisclaimer:
      'Training guidance only — not medical advice. Stop immediately if you feel sharp pain or mechanical resistance faults.',
  };
}

const ANALYSIS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    headline: { type: Type.STRING },
    consistencyScore: { type: Type.INTEGER },
    consistencyAssessment: { type: Type.STRING },
    progressionTrend: {
      type: Type.STRING,
      enum: ['improving', 'plateaued', 'declining', 'insufficient_data'],
    },
    progressionSummary: { type: Type.STRING },
    stagnationAlerts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          target: { type: Type.STRING },
          finding: { type: Type.STRING },
          actionableFix: { type: Type.STRING },
        },
        required: ['target', 'finding', 'actionableFix'],
      },
    },
    muscleBalanceObservations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    pinAndRestObservations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    sarcasticSummary: { type: Type.STRING },
  },
  required: [
    'headline',
    'consistencyScore',
    'consistencyAssessment',
    'progressionTrend',
    'progressionSummary',
    'stagnationAlerts',
    'muscleBalanceObservations',
    'pinAndRestObservations',
    'sarcasticSummary',
  ],
};

export async function generateWorkoutAnalysis(
  context: SanitizedCoachContext
): Promise<WorkoutAnalysisResult> {
  const ai = createGeminiClient();
  const contextBlock = formatCoachPromptContext(context);

  const { result: response } = await runWithTimeoutAndRetry(
    ({ model, thinkingConfig, abortSignal }) =>
      ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Analyze this SmartGym athlete's consistency, progressive overload trend, stagnation alerts, muscle-group balance, and four-pin rest/load setups.\n\nATHLETE FITNESS CONTEXT:\n${contextBlock}\n\nIf there is insufficient history (< 2 sessions), set progressionTrend to "insufficient_data", consistencyScore proportionally low, and give concrete next steps without fabricating past lifts.`,
              },
            ],
          },
        ],
        config: {
          abortSignal,
          systemInstruction: COACH_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: ANALYSIS_SCHEMA,
          ...(thinkingConfig ? { thinkingConfig } : {}),
        },
      })
  );

  const raw = response.text?.trim();
  if (!raw) {
    throw new CoachServiceError(
      502,
      'EMPTY_AI_RESPONSE',
      'Gemini returned an empty workout analysis.'
    );
  }

  let parsed: Omit<WorkoutAnalysisResult, 'safetyDisclaimer'>;
  try {
    parsed = JSON.parse(raw) as Omit<WorkoutAnalysisResult, 'safetyDisclaimer'>;
  } catch {
    throw new CoachServiceError(
      502,
      'INVALID_AI_JSON',
      'Gemini returned malformed workout analysis JSON.'
    );
  }

  return {
    ...parsed,
    consistencyScore: Math.max(0, Math.min(100, Math.round(parsed.consistencyScore || 0))),
    safetyDisclaimer:
      'Analysis reflects logged SmartGym sessions only and is not medical or clinical advice.',
  };
}

const RECOMMENDATIONS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    overview: { type: Type.STRING },
    recommendations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          targetType: { type: Type.STRING, enum: ['workout', 'card'] },
          workoutId: { type: Type.STRING },
          cardId: { type: Type.STRING },
          workoutName: { type: Type.STRING },
          exerciseName: { type: Type.STRING },
          machineId: { type: Type.STRING },
          pinNumber: { type: Type.INTEGER },
          currentWeightKg: { type: Type.NUMBER },
          recommendedWeightKg: { type: Type.NUMBER },
          currentReps: { type: Type.INTEGER },
          recommendedReps: { type: Type.INTEGER },
          rationale: { type: Type.STRING },
          confidence: { type: Type.STRING, enum: ['high', 'moderate', 'conservative'] },
          safetyNote: { type: Type.STRING },
        },
        required: [
          'targetType',
          'workoutId',
          'workoutName',
          'exerciseName',
          'machineId',
          'pinNumber',
          'currentWeightKg',
          'recommendedWeightKg',
          'currentReps',
          'recommendedReps',
          'rationale',
          'confidence',
          'safetyNote',
        ],
      },
    },
  },
  required: ['overview', 'recommendations'],
};

const MACHINE_LIMITS_KG: Record<string, { min: number; max: number; step: number }> = {
  'lat-pulldown': { min: 10, max: 100, step: 5 },
  'seated-row': { min: 10, max: 110, step: 5 },
  'chest-press': { min: 12.5, max: 92.5, step: 5 },
  'incline-cable-fly': { min: 5, max: 50, step: 2.5 },
  'shoulder-press': { min: 7.5, max: 77.5, step: 5 },
  'cable-bicep-curl': { min: 5, max: 45, step: 2.5 },
  'cable-tricep-station': { min: 5, max: 55, step: 2.5 },
  'leg-extension': { min: 15, max: 120, step: 5 },
  'leg-curl': { min: 10, max: 100, step: 5 },
  'cable-core-station': { min: 7.5, max: 70, step: 2.5 },
};

function snapToMachineBounds(machineId: string, weightKg: number): number {
  const bounds = MACHINE_LIMITS_KG[machineId] ?? { min: 5, max: 120, step: 2.5 };
  const clamped = Math.min(bounds.max, Math.max(bounds.min, weightKg));
  const steps = Math.round((clamped - bounds.min) / bounds.step);
  return Math.min(bounds.max, Math.round((bounds.min + steps * bounds.step) * 10) / 10);
}

export async function generateProgressionRecommendations(
  context: SanitizedCoachContext
): Promise<ProgressionRecommendationsResult> {
  if (!context.shareProgressWithCoach) {
    return {
      overview:
        'Progress sharing with AI Coach is currently disabled in your Privacy Settings. Enable "Share progress with Coach" in Settings to generate workout-specific pin recommendations.',
      recommendations: [],
      safetyDisclaimer:
        'All pin recommendations require explicit user review before saving to a workout.',
    };
  }

  const activeCards = context.savedCards.filter((c) => c.status !== 'archived');

  if (context.savedWorkouts.length === 0 && activeCards.length === 0) {
    return {
      overview:
        'Create a Workout Card or save a four-pin workout routine first so the coach has real pin weights and rep targets to optimize.',
      recommendations: [],
      safetyDisclaimer:
        'All pin recommendations require explicit user review before saving to a workout card or routine.',
    };
  }

  const ai = createGeminiClient();
  const contextBlock = formatCoachPromptContext(context);

  const { result: response } = await runWithTimeoutAndRetry(
    ({ model, thinkingConfig, abortSignal }) =>
      ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Propose up to 4 conservative, machine-safe progressive overload adjustments referencing Saved My Workout Cards (targetType="card", cardId=exact cardId, workoutId=same cardId) or Saved 4-Pin Workouts (targetType="workout", workoutId=exact workoutId) from the context below.\n\nRULES:\n- Prefer targeting Saved My Workout Cards when active cards exist, using exact cardId.\n- Keep weight jumps small (one stack increment: 2.5 kg or 5 kg) or +1 to +2 reps.\n- Never recommend jumping more than 5 kg on a single pin.\n- Never fabricate targets that are not in Saved My Workout Cards or Saved 4-Pin Workouts.\n\nATHLETE FITNESS CONTEXT:\n${contextBlock}`,
              },
            ],
          },
        ],
        config: {
          abortSignal,
          systemInstruction: COACH_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: RECOMMENDATIONS_SCHEMA,
          ...(thinkingConfig ? { thinkingConfig } : {}),
        },
      })
  );

  const raw = response.text?.trim();
  if (!raw) {
    throw new CoachServiceError(
      502,
      'EMPTY_AI_RESPONSE',
      'Gemini returned empty progression recommendations.'
    );
  }

  let parsed: {
    overview: string;
    recommendations: Array<Omit<ProgressionRecommendationItem, 'id'>>;
  };
  try {
    parsed = JSON.parse(raw) as {
      overview: string;
      recommendations: Array<Omit<ProgressionRecommendationItem, 'id'>>;
    };
  } catch {
    throw new CoachServiceError(
      502,
      'INVALID_AI_JSON',
      'Gemini returned malformed recommendations JSON.'
    );
  }

  const validWorkoutIds = new Set(context.savedWorkouts.map((w) => w.workoutId));
  const validCardIds = new Set(activeCards.map((c) => c.cardId));

  const sanitizedRecommendations: ProgressionRecommendationItem[] = (
    parsed.recommendations ?? []
  )
    .filter((rec) => {
      if (rec.targetType === 'card' || (rec.cardId && validCardIds.has(rec.cardId))) {
        const candidateCardId = rec.cardId || rec.workoutId;
        return Boolean(candidateCardId && validCardIds.has(candidateCardId));
      }
      return validWorkoutIds.has(rec.workoutId);
    })
    .slice(0, 4)
    .map((rec, idx) => {
      const candidateCardId = rec.cardId && validCardIds.has(rec.cardId)
        ? rec.cardId
        : validCardIds.has(rec.workoutId)
          ? rec.workoutId
          : null;
      const resolvedType: 'card' | 'workout' =
        candidateCardId && (rec.targetType === 'card' || !validWorkoutIds.has(rec.workoutId))
          ? 'card'
          : 'workout';
      const targetId = resolvedType === 'card' ? (candidateCardId as string) : rec.workoutId;
      const pinNum = Math.min(4, Math.max(1, Math.round(rec.pinNumber))) as 1 | 2 | 3 | 4;
      const safeCurrentKg = snapToMachineBounds(rec.machineId, Number(rec.currentWeightKg) || 10);
      const boundedMaxJump = safeCurrentKg + 5;
      const rawRecommendedKg = Number(rec.recommendedWeightKg) || safeCurrentKg;
      const safeRecommendedKg = snapToMachineBounds(
        rec.machineId,
        Math.min(boundedMaxJump, rawRecommendedKg)
      );
      return {
        id: `rec-${idx + 1}-${targetId}-p${pinNum}`,
        targetType: resolvedType,
        workoutId: targetId,
        cardId: resolvedType === 'card' ? targetId : null,
        workoutName: String(rec.workoutName).slice(0, 60),
        exerciseName: String(rec.exerciseName).slice(0, 80),
        machineId: rec.machineId,
        pinNumber: pinNum,
        currentWeightKg: safeCurrentKg,
        recommendedWeightKg: safeRecommendedKg,
        currentReps: Math.min(50, Math.max(1, Math.round(Number(rec.currentReps) || 8))),
        recommendedReps: Math.min(50, Math.max(1, Math.round(Number(rec.recommendedReps) || 8))),
        rationale: String(rec.rationale || '').slice(0, 400),
        confidence:
          rec.confidence === 'high' ||
          rec.confidence === 'moderate' ||
          rec.confidence === 'conservative'
            ? rec.confidence
            : 'conservative',
        safetyNote: String(
          rec.safetyNote || 'Verify smooth range of motion before increasing load further.'
        ).slice(0, 240),
      };
    });

  return {
    overview: String(parsed.overview || ''),
    recommendations: sanitizedRecommendations,
    safetyDisclaimer:
      'Recommendations are coaching suggestions, not medical advice. Inspect machine pin placement and confirm before applying.',
  };
}
