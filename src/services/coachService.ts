import {
  CoachHealthStatus,
  CoachMessage,
  ProgressionRecommendationsResult,
  WorkoutAnalysisResult,
} from '../types';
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
  const res = await fetch('/api/coach/health');
  return parseCoachResponse<CoachHealthStatus>(res);
}

export async function sendCoachChatMessage(params: {
  message: string;
  history: CoachMessage[];
}): Promise<{ reply: string; model: string; safetyDisclaimer: string }> {
  const headers = await getBearerHeaders();
  const boundedHistory = params.history
    .filter((m) => m.sender === 'user' || m.sender === 'assistant')
    .slice(-10)
    .map((m) => ({
      sender: m.sender as 'user' | 'assistant',
      content: m.content,
    }));

  const res = await fetch('/api/coach/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      message: params.message,
      history: boundedHistory,
    }),
  });
  return parseCoachResponse(res);
}

export async function requestWorkoutAnalysis(): Promise<WorkoutAnalysisResult> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/coach/analyze', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  return parseCoachResponse(res);
}

export async function requestProgressionRecommendations(): Promise<ProgressionRecommendationsResult> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/coach/recommendations', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  return parseCoachResponse(res);
}
