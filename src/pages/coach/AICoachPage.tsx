import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  MessageSquareCode,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { Modal } from '../../components/common/Modal';
import { PageHeader } from '../../components/common/PageHeader';
import { StatusIndicator } from '../../components/common/StatusIndicator';
import { getMachineById } from '../../constants/machines';
import { useAppState } from '../../hooks/useAppState';
import {
  requestProgressionRecommendations,
  requestWorkoutAnalysis,
} from '../../services/coachService';
import {
  ProgressionRecommendationItem,
  ProgressionRecommendationsResult,
  WorkoutAnalysisResult,
} from '../../types';
import { formatWeight, normalizeWorkoutExercises } from '../../utils/workoutValidation';

const SUGGESTED_QUESTIONS = [
  'Should I bump Pin 4 by one increment on my primary back workout?',
  'Rate my current four-pin rep progression and rest intervals.',
  'Where am I plateauing based on my recent logged sessions?',
  'Give me a sarcastic reality check on my weekly workout consistency.',
];

export default function AICoachPage() {
  const {
    coachMessages,
    coachHealth,
    coachSending,
    coachError,
    sendCoachPrompt,
    retryCoachPrompt,
    clearCoachMessages,
    savedConfigs,
    updateSavedWorkout,
    workoutCards,
    updateWorkoutCard,
    settings,
    pushToast,
  } = useAppState();

  const [inputValue, setInputValue] = useState('');
  const [lastSubmittedPrompt, setLastSubmittedPrompt] = useState<string | null>(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  // Structured Workout Analysis State
  const [analysis, setAnalysis] = useState<WorkoutAnalysisResult | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Progression Recommendations State
  const [recommendations, setRecommendations] =
    useState<ProgressionRecommendationsResult | null>(null);
  const [recsLoading, setRecsLoading] = useState(false);
  const [recsError, setRecsError] = useState<string | null>(null);
  const [reviewRec, setReviewRec] = useState<ProgressionRecommendationItem | null>(null);
  const [applyingRec, setApplyingRec] = useState(false);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [coachMessages.length]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || coachSending) return;
    setLastSubmittedPrompt(trimmed);
    setInputValue('');
    await sendCoachPrompt(trimmed);
  };

  const handleRunAnalysis = async () => {
    setAnalysisLoading(true);
    setAnalysisError(null);
    try {
      const result = await requestWorkoutAnalysis();
      setAnalysis(result);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Unable to generate workout analysis.'
      );
    } finally {
      setAnalysisLoading(false);
    }
  };

  const handleLoadRecommendations = async () => {
    setRecsLoading(true);
    setRecsError(null);
    try {
      const result = await requestProgressionRecommendations();
      setRecommendations(result);
    } catch (err) {
      setRecsError(
        err instanceof Error ? err.message : 'Unable to generate progression recommendations.'
      );
    } finally {
      setRecsLoading(false);
    }
  };

  const handleApplyRecommendation = async () => {
    if (!reviewRec) return;

    const isCardTarget =
      reviewRec.targetType === 'card' ||
      Boolean(reviewRec.cardId && workoutCards.some((c) => c.id === reviewRec.cardId));

    if (isCardTarget) {
      const targetCard = workoutCards.find(
        (c) => c.id === (reviewRec.cardId || reviewRec.workoutId)
      );
      if (!targetCard) {
        pushToast({
          title: 'Workout card no longer exists',
          description: 'Refresh recommendations to target a current saved workout card.',
          variant: 'error',
        });
        setReviewRec(null);
        return;
      }

      setApplyingRec(true);
      try {
        const updatedExercises = targetCard.exercises.map((ex, idx) => {
          const matchesExercise =
            ex.machineId === reviewRec.machineId ||
            ex.exerciseName.toLowerCase() === reviewRec.exerciseName.toLowerCase() ||
            idx === 0;
          if (!matchesExercise) return ex;
          const nextPins = ex.pins.map((p) =>
            p.pinNumber === reviewRec.pinNumber
              ? {
                  ...p,
                  enabled: true,
                  weightKg: reviewRec.recommendedWeightKg,
                  targetReps: reviewRec.recommendedReps,
                }
              : p
          ) as typeof ex.pins;
          return { ...ex, pins: nextPins };
        });

        await updateWorkoutCard({
          ...targetCard,
          exercises: updatedExercises,
        });

        pushToast({
          title: 'Workout Card Pin Updated',
          description: `${targetCard.name} (v${targetCard.version + 1}) Pin ${reviewRec.pinNumber} updated to ${formatWeight(reviewRec.recommendedWeightKg, settings.unit)} × ${reviewRec.recommendedReps} reps.`,
          variant: 'success',
        });
        setReviewRec(null);
      } catch (err) {
        pushToast({
          title: 'Failed to apply recommendation',
          description: err instanceof Error ? err.message : 'Unable to update workout card.',
          variant: 'error',
        });
      } finally {
        setApplyingRec(false);
      }
      return;
    }

    const targetWorkout = savedConfigs.find((w) => w.id === reviewRec.workoutId);
    if (!targetWorkout) {
      pushToast({
        title: 'Workout no longer exists',
        description: 'Refresh your recommendations to target a current saved workout.',
        variant: 'error',
      });
      setReviewRec(null);
      return;
    }

    setApplyingRec(true);
    try {
      const exercises = normalizeWorkoutExercises(targetWorkout);
      const updatedExercises = exercises.map((ex, idx) => {
        const matchesExercise =
          ex.machineId === reviewRec.machineId ||
          ex.exerciseName.toLowerCase() === reviewRec.exerciseName.toLowerCase() ||
          idx === 0;
        if (!matchesExercise) return ex;
        const nextPins = ex.pins.map((p) =>
          p.pinNumber === reviewRec.pinNumber
            ? {
                ...p,
                enabled: true,
                weightKg: reviewRec.recommendedWeightKg,
                targetReps: reviewRec.recommendedReps,
              }
            : p
        ) as typeof ex.pins;
        return { ...ex, pins: nextPins };
      });

      const primaryPins = updatedExercises[0]?.pins ?? targetWorkout.pins;
      await updateSavedWorkout({
        ...targetWorkout,
        pins: primaryPins,
        exercises: updatedExercises,
      });

      pushToast({
        title: 'Workout Pin Updated',
        description: `${targetWorkout.workoutName} Pin ${reviewRec.pinNumber} updated to ${formatWeight(reviewRec.recommendedWeightKg, settings.unit)} × ${reviewRec.recommendedReps} reps.`,
        variant: 'success',
      });
      setReviewRec(null);
    } catch (err) {
      pushToast({
        title: 'Failed to apply recommendation',
        description: err instanceof Error ? err.message : 'Unable to update workout.',
        variant: 'error',
      });
    } finally {
      setApplyingRec(false);
    }
  };

  const isGeminiReady = coachHealth?.configured === true;

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Fitness Coach"
        subtitle="Sarcastic, intelligent, gym-oriented progression guidance grounded in your real SmartGym logs."
        actions={
          <StatusIndicator
            variant={isGeminiReady ? 'success' : 'warning'}
            icon={isGeminiReady ? 'success' : 'info'}
            label={
              isGeminiReady
                ? `Gemini Ready (${coachHealth?.model ?? 'gemini-4-hydrogen'})`
                : 'AI Service Unconfigured'
            }
          />
        }
      />

      {coachHealth && !coachHealth.configured && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/35 bg-amber-950/20 px-4 py-3.5 flex items-start gap-3"
        >
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs space-y-1">
            <p className="font-semibold text-[var(--sg-text-primary)]">
              Server-Side GEMINI_API_KEY Missing
            </p>
            <p className="text-[var(--sg-text-secondary)] leading-relaxed">
              {coachHealth.message} SmartGym will never fabricate simulated AI coaching responses when Gemini is unconfigured.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Chat Interface */}
        <Card padding="none" className="lg:col-span-7 flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--sg-border)] flex items-center justify-between gap-4 bg-[var(--sg-bg-secondary)]">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#E63946]/15 border border-[#E63946]/40 flex items-center justify-center text-[#E63946]">
                <MessageSquareCode className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--sg-text-primary)]">
                  SmartGym Coach
                </h2>
                <p className="text-xs text-[var(--sg-text-secondary)]">
                  Friendly · Sarcastic · Zero Excuses · Firestore-Persisted
                </p>
              </div>
            </div>

            {coachMessages.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setClearModalOpen(true)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Clear Thread
              </Button>
            )}
          </div>

          <div className="p-5 space-y-4 min-h-[340px] max-h-[480px] overflow-y-auto">
            {coachMessages.length === 0 && (
              <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-4">
                <p className="text-xs font-semibold text-[#E63946]">
                  SmartGym Coach Online Check
                </p>
                <p className="mt-1.5 text-sm text-[var(--sg-text-primary)] leading-relaxed">
                  &ldquo;Bro, same 20 kg for 8 weeks? Even the weights are getting bored. Ask me about progressive overload, pin setups, or why your volume flatlined.&rdquo;
                </p>
              </div>
            )}

            {coachMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${
                    msg.sender === 'user'
                      ? 'bg-[#E63946] text-white'
                      : msg.sender === 'assistant'
                        ? 'bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] text-[var(--sg-text-primary)]'
                        : 'bg-amber-950/25 border border-amber-500/35 text-amber-200'
                  }`}
                >
                  <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  <p
                    className={`mt-1.5 text-[11px] font-mono ${
                      msg.sender === 'user' ? 'text-white/75' : 'text-[var(--sg-text-secondary)]'
                    }`}
                  >
                    {msg.sender === 'user'
                      ? 'You'
                      : msg.sender === 'assistant'
                        ? `Coach (${msg.model ?? 'Gemini'})`
                        : 'System Notice'}{' '}
                    · {msg.timestamp}
                  </p>
                </div>
              </div>
            ))}

            {coachSending && (
              <div className="flex justify-start">
                <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] px-4 py-3 text-xs text-[var(--sg-text-secondary)]">
                  SmartGym Coach is reviewing your workouts and PRs...
                </div>
              </div>
            )}

            <div ref={threadEndRef} />
          </div>

          {coachError && lastSubmittedPrompt && (
            <div className="px-5 py-2.5 border-t border-red-500/30 bg-red-950/20 flex items-center justify-between gap-3 text-xs">
              <span className="text-red-300 truncate">{coachError}</span>
              <Button
                variant="secondary"
                size="sm"
                loading={coachSending}
                onClick={() => void retryCoachPrompt(lastSubmittedPrompt)}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </Button>
            </div>
          )}

          {/* Suggested Prompts */}
          <div className="px-5 py-3 border-t border-[var(--sg-border)] bg-[var(--sg-bg-secondary)]/50">
            <p className="text-[11px] font-medium text-[var(--sg-text-secondary)] mb-2">
              Suggested Prompts
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUESTIONS.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => setInputValue(question)}
                  className="text-left text-xs px-3 py-1.5 rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] text-[var(--sg-text-secondary)] hover:text-[var(--sg-text-primary)] hover:border-[#E63946]/60 transition-colors cursor-pointer"
                >
                  {question}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="p-4 border-t border-[var(--sg-border)] bg-[var(--sg-bg-secondary)] flex items-center gap-3"
          >
            <label htmlFor="coach-message-input" className="sr-only">
              Message SmartGym AI Coach
            </label>
            <input
              id="coach-message-input"
              type="text"
              maxLength={1200}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask about progressive overload, pin setups, or form..."
              className="flex-1 min-w-0 min-h-[44px] rounded-lg bg-[var(--sg-bg-card)] border border-[var(--sg-border)] px-3.5 text-sm text-[var(--sg-text-primary)] placeholder:text-[var(--sg-text-secondary)]/60 focus:outline-none focus:border-[#E63946]"
            />
            <Button
              type="submit"
              variant="primary"
              loading={coachSending}
              disabled={!inputValue.trim()}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </form>
        </Card>

        {/* Right Column: Workout Analysis + Reviewable Progression Recommendations */}
        <div className="lg:col-span-5 space-y-6">
          {/* Training Analysis Card */}
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#E63946]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                  Workout & Plateau Analysis
                </h2>
              </div>
              <Button
                variant="secondary"
                size="sm"
                loading={analysisLoading}
                onClick={() => void handleRunAnalysis()}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Analyze History
              </Button>
            </div>

            {analysisError && (
              <div
                role="alert"
                className="rounded-lg bg-red-950/25 border border-red-500/35 p-3 text-xs text-red-300"
              >
                {analysisError}
              </div>
            )}

            {!analysis ? (
              <p className="text-xs text-[var(--sg-text-secondary)] leading-relaxed">
                Run an on-demand Gemini analysis of your completed sessions, consistency score, muscle-group balance, and flatlined loads.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[var(--sg-text-primary)]">
                      {analysis.headline}
                    </span>
                    <span className="font-mono font-bold text-[#E63946]">
                      {analysis.consistencyScore}/100
                    </span>
                  </div>
                  <p className="text-[var(--sg-text-secondary)] leading-relaxed">
                    {analysis.consistencyAssessment}
                  </p>
                  <p className="text-[var(--sg-text-primary)] pt-1 italic">
                    &ldquo;{analysis.sarcasticSummary}&rdquo;
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="font-semibold text-[var(--sg-text-primary)]">
                    Progression ({analysis.progressionTrend})
                  </p>
                  <p className="text-[var(--sg-text-secondary)] leading-relaxed">
                    {analysis.progressionSummary}
                  </p>
                </div>

                {analysis.stagnationAlerts.length > 0 && (
                  <div className="space-y-2">
                    <p className="font-semibold text-amber-300">Stagnation Alerts</p>
                    {analysis.stagnationAlerts.map((alert) => (
                      <div
                        key={alert.target}
                        className="rounded-lg bg-amber-950/20 border border-amber-500/30 p-3 space-y-1"
                      >
                        <p className="font-semibold text-[var(--sg-text-primary)]">
                          {alert.target}
                        </p>
                        <p className="text-[var(--sg-text-secondary)]">{alert.finding}</p>
                        <p className="text-emerald-300">Fix: {alert.actionableFix}</p>
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-[11px] text-[var(--sg-text-secondary)] border-t border-[var(--sg-border)] pt-2">
                  {analysis.safetyDisclaimer}
                </p>
              </div>
            )}
          </Card>

          {/* Progression Recommendations Card */}
          <Card padding="lg" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--sg-text-primary)]">
                Pin Progression Proposals
              </h2>
              <Button
                variant="secondary"
                size="sm"
                loading={recsLoading}
                onClick={() => void handleLoadRecommendations()}
              >
                Generate
              </Button>
            </div>

            {recsError && (
              <div
                role="alert"
                className="rounded-lg bg-red-950/25 border border-red-500/35 p-3 text-xs text-red-300"
              >
                {recsError}
              </div>
            )}

            {!recommendations ? (
              <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-dashed border-[var(--sg-border)] p-4 text-xs text-[var(--sg-text-secondary)] leading-relaxed">
                Generate conservative, machine-bounded pin weight & rep adjustments. Recommendations never auto-modify your workouts until you review and confirm.
              </div>
            ) : recommendations.recommendations.length === 0 ? (
              <p className="text-xs text-[var(--sg-text-secondary)] leading-relaxed">
                {recommendations.overview}
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-[var(--sg-text-secondary)] leading-relaxed">
                  {recommendations.overview}
                </p>
                {recommendations.recommendations.map((rec) => {
                  const machine = getMachineById(rec.machineId);
                  return (
                    <div
                      key={rec.id}
                      className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[var(--sg-text-primary)]">
                            {rec.targetType === 'card' ? 'Card: ' : ''}
                            {rec.workoutName} · Pin {rec.pinNumber}
                          </p>
                          <p className="text-[11px] text-[var(--sg-text-secondary)]">
                            {rec.exerciseName} ({machine?.name ?? rec.machineId})
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-emerald-400 shrink-0 uppercase">
                          {rec.confidence}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 font-mono font-bold text-[var(--sg-text-primary)]">
                        <span>
                          {formatWeight(rec.currentWeightKg, settings.unit)} × {rec.currentReps}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#E63946]" aria-hidden="true" />
                        <span className="text-[#E63946]">
                          {formatWeight(rec.recommendedWeightKg, settings.unit)} ×{' '}
                          {rec.recommendedReps}
                        </span>
                      </div>

                      <p className="text-[var(--sg-text-secondary)] leading-relaxed">
                        {rec.rationale}
                      </p>

                      <Button
                        variant="primary"
                        size="sm"
                        fullWidth
                        onClick={() => setReviewRec(rec)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {rec.targetType === 'card'
                          ? 'Review & Apply to Card'
                          : 'Review & Apply to Workout'}
                      </Button>
                    </div>
                  );
                })}
                <p className="text-[11px] text-[var(--sg-text-secondary)]">
                  {recommendations.safetyDisclaimer}
                </p>
              </div>
            )}
          </Card>

          <div className="rounded-xl bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3.5 flex items-start gap-2.5 text-xs text-[var(--sg-text-secondary)]">
            <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              Safety Disclaimer: SmartGym Coach provides fitness programming suggestions only—never medical advice. Stop immediately if you experience joint pain or equipment resistance faults.
            </p>
          </div>
        </div>
      </div>

      {/* Review & Confirm Apply Recommendation Modal */}
      <Modal
        open={Boolean(reviewRec)}
        onClose={() => setReviewRec(null)}
        title="Confirm Pin Progression Update"
        description="Review the exact pin adjustment before modifying your saved workout."
        footer={
          <>
            <Button variant="ghost" onClick={() => setReviewRec(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={applyingRec}
              onClick={() => void handleApplyRecommendation()}
            >
              {reviewRec?.targetType === 'card'
                ? 'Confirm & Update Card'
                : 'Confirm & Update Workout'}
            </Button>
          </>
        }
      >
        {reviewRec && (
          <div className="space-y-3 text-sm text-[var(--sg-text-secondary)]">
            <p>
              {reviewRec.targetType === 'card' ? 'Workout Card:' : 'Workout:'}{' '}
              <strong className="text-[var(--sg-text-primary)]">{reviewRec.workoutName}</strong>{' '}
              (Pin {reviewRec.pinNumber} · {reviewRec.exerciseName})
            </p>
            <div className="rounded-lg bg-[var(--sg-bg-secondary)] border border-[var(--sg-border)] p-3 font-mono text-xs space-y-1">
              <p>
                Current: {formatWeight(reviewRec.currentWeightKg, settings.unit)} ×{' '}
                {reviewRec.currentReps} reps
              </p>
              <p className="text-[#E63946] font-bold">
                Proposed: {formatWeight(reviewRec.recommendedWeightKg, settings.unit)} ×{' '}
                {reviewRec.recommendedReps} reps
              </p>
            </div>
            <p className="text-xs leading-relaxed">{reviewRec.safetyNote}</p>
          </div>
        )}
      </Modal>

      {/* Clear Thread Confirmation Modal */}
      <Modal
        open={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        title="Clear AI Coach Conversation?"
        description="Deletes your saved chat messages in Firestore."
        footer={
          <>
            <Button variant="ghost" onClick={() => setClearModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setClearModalOpen(false);
                void clearCoachMessages();
              }}
            >
              Clear Messages
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--sg-text-secondary)]">
          This clears your persisted AI Coach conversation thread. Your workouts, history, and personal records remain untouched.
        </p>
      </Modal>
    </div>
  );
}
