import { GoogleGenAI, Type, type Schema } from '@google/genai';
import {
  formatCoachPromptContext,
  type SanitizedCoachContext,
} from './contextBuilder.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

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
  workoutId: string;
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
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function runWithTimeoutAndRetry<T>(operation: () => Promise<T>): Promise<T> {
  const maxAttempts = 2;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(
            new CoachServiceError(
              504,
              'GEMINI_TIMEOUT',
              'Gemini AI Coach took too long to respond. Please retry.'
            )
          );
        }, 25_000);
      });
      return await Promise.race([operation(), timeoutPromise]);
    } catch (err) {
      lastError = err;
      if (err instanceof CoachServiceError && err.statusCode === 504) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /503|502|500|ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg);
      if (attempt < maxAttempts && isTransient) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      break;
    }
  }

  if (lastError instanceof CoachServiceError) {
    throw lastError;
  }
  const message =
    lastError instanceof Error ? lastError.message : 'Gemini request failed unexpectedly.';
  if (/quota|rate|429/i.test(message)) {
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
5. Keep responses concise, punchy, structured, and easy to read on mobile.`;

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

  const response = await runWithTimeoutAndRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        ...boundedHistory,
        {
          role: 'user',
          parts: [{ text: promptText }],
        },
      ],
      config: {
        systemInstruction: COACH_SYSTEM_INSTRUCTION,
        temperature: 0.7,
        maxOutputTokens: 700,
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
    model: GEMINI_MODEL,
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

  const response = await runWithTimeoutAndRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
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
        systemInstruction: COACH_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: ANALYSIS_SCHEMA,
        temperature: 0.4,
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
          workoutId: { type: Type.STRING },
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

  if (context.savedWorkouts.length === 0) {
    return {
      overview:
        'Save at least one four-pin workout routine first so the coach has real pin weights and rep targets to optimize.',
      recommendations: [],
      safetyDisclaimer:
        'All pin recommendations require explicit user review before saving to a workout.',
    };
  }

  const ai = createGeminiClient();
  const contextBlock = formatCoachPromptContext(context);

  const response = await runWithTimeoutAndRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Propose up to 4 conservative, machine-safe progressive overload adjustments strictly referencing the Saved 4-Pin Workouts (exact workoutId, machineId, pinNumber 1-4) from the context below.\n\nRULES:\n- Keep weight jumps small (one stack increment: 2.5 kg or 5 kg) or +1 to +2 reps.\n- Only reference workoutIds that exist in Saved 4-Pin Workouts.\n- Never recommend jumping more than 5 kg on a single pin.\n\nATHLETE FITNESS CONTEXT:\n${contextBlock}`,
            },
          ],
        },
      ],
      config: {
        systemInstruction: COACH_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: RECOMMENDATIONS_SCHEMA,
        temperature: 0.35,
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
  const sanitizedRecommendations: ProgressionRecommendationItem[] = (
    parsed.recommendations ?? []
  )
    .filter((rec) => validWorkoutIds.has(rec.workoutId))
    .slice(0, 4)
    .map((rec, idx) => {
      const pinNum = Math.min(4, Math.max(1, Math.round(rec.pinNumber))) as 1 | 2 | 3 | 4;
      const safeCurrentKg = snapToMachineBounds(rec.machineId, Number(rec.currentWeightKg) || 10);
      const boundedMaxJump = safeCurrentKg + 5;
      const rawRecommendedKg = Number(rec.recommendedWeightKg) || safeCurrentKg;
      const safeRecommendedKg = snapToMachineBounds(
        rec.machineId,
        Math.min(boundedMaxJump, rawRecommendedKg)
      );
      return {
        id: `rec-${idx + 1}-${rec.workoutId}-p${pinNum}`,
        workoutId: rec.workoutId,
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
