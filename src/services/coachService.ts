import {
  CoachHealthStatus,
  CoachMessage,
  ProgressionRecommendationsResult,
  WorkoutAnalysisResult,
} from '../types';
import { apiUrl } from './apiConfig';
import { auth } from './firebase/firebase';

export class CoachApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new CoachApiError(401, 'Sign in to consult the SmartGym AI Coach.', 'UNAUTHENTICATED');
  }
  const idToken = await user.getIdToken();
  return {
    Authorization: `Bearer ${idToken}`,
    'Content-Type': 'application/json',
  };
}

async function parseCoachResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const rawText = await res.text().catch(() => '');
    throw new CoachApiError(
      res.status || 502,
      res.ok
        ? 'AI Coach backend returned an unexpected non-JSON response. Please retry.'
        : `AI Coach request failed (HTTP ${res.status}): ${rawText.slice(0, 120) || 'Unexpected server response.'}`,
      'INVALID_CONTENT_TYPE'
    );
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string } & T;
  if (!res.ok) {
    throw new CoachApiError(
      res.status,
      data.error || `AI Coach request failed (HTTP ${res.status}).`,
      data.code
    );
  }
  return data as T;
}

export async function fetchCoachHealth(): Promise<CoachHealthStatus> {
  const res = await fetch(apiUrl('/api/coach/health'));
  return parseCoachResponse<CoachHealthStatus>(res);
}

export async function sendCoachChatMessage(params: {
  message: string;
  history: CoachMessage[];
}): Promise<{ reply: string; model: string; safetyDisclaimer: string }> {
  const headers = await getBearerHeaders();
  const boundedHistory = params.history
    .filter(
      (m) =>
        (m.sender === 'user' || m.sender === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0
    )
    .slice(-10)
    .map((m) => ({
      sender: m.sender as 'user' | 'assistant',
      content: m.content.trim().slice(0, 1200),
    }));

  const res = await fetch(apiUrl('/api/coach/chat'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: params.message,
      history: boundedHistory,
    }),
  });
  const data = await parseCoachResponse<{
    reply?: unknown;
    model?: unknown;
    safetyDisclaimer?: unknown;
  }>(res);
  if (typeof data.reply !== 'string' || !data.reply.trim()) {
    throw new CoachApiError(
      502,
      'Gemini AI Coach returned an empty or invalid response payload. Please retry.',
      'INVALID_AI_RESPONSE'
    );
  }
  return {
    reply: data.reply.trim(),
    model: typeof data.model === 'string' && data.model.trim() ? data.model : 'gemini-4-hydrogen',
    safetyDisclaimer:
      typeof data.safetyDisclaimer === 'string' ? data.safetyDisclaimer : '',
  };
}

export async function requestWorkoutAnalysis(): Promise<WorkoutAnalysisResult> {
  const headers = await getBearerHeaders();
  const res = await fetch(apiUrl('/api/coach/analyze'), {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  return parseCoachResponse(res);
}

export async function requestProgressionRecommendations(): Promise<ProgressionRecommendationsResult> {
  const headers = await getBearerHeaders();
  const res = await fetch(apiUrl('/api/coach/recommendations'), {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  return parseCoachResponse(res);
}
