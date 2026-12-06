export interface CoachPinSnapshot {
  pinNumber: 1 | 2 | 3 | 4;
  enabled: boolean;
  weightKg: number;
  targetReps: number;
}

export interface CoachWorkoutSnapshot {
  workoutId: string;
  workoutName: string;
  machineId: string;
  machineName: string;
  targetMuscleGroup: string;
  exercises: Array<{
    id: string;
    exerciseId: string;
    exerciseName: string;
    machineId: string;
    machineName: string;
    targetMuscleGroup: string;
    restSeconds: number;
    pins: CoachPinSnapshot[];
  }>;
}

export interface CoachCardSnapshot {
  cardId: string;
  name: string;
  category: string;
  status: 'active' | 'draft' | 'archived';
  version: number;
  isFavorite: boolean;
  estimatedDurationMinutes: number;
  lastPerformedAt: string | null;
  exercises: Array<{
    id: string;
    exerciseId: string;
    exerciseName: string;
    machineId: string;
    machineName: string;
    targetMuscleGroup: string;
    restSeconds: number;
    notes?: string;
    pins: CoachPinSnapshot[];
  }>;
}

export interface CoachCardPerformanceSummary {
  cardId: string;
  cardName: string;
  sessionsCount: number;
  completedSetsTotal: number;
  skippedSetsTotal: number;
  actualTotalReps: number;
  actualTotalVolumeKg: number;
  latestMaxWeightKg: number;
  latestCompletedAt: string;
  progressionDeltaKg: number | null;
}

export interface CoachHistorySnapshot {
  historyId: string;
  workoutName: string;
  sourceCardId: string | null;
  sourceCardVersion: number | null;
  sourceCardName: string | null;
  machineId: string;
  machineName: string;
  category: string;
  executionMode: 'manual' | 'hardware';
  durationSeconds: number;
  completedSetsCount: number;
  skippedSetsCount: number;
  totalReps: number;
  totalVolumeKg: number;
  maxWeightKg: number;
  completedAt: string;
}

export interface CoachRecordSnapshot {
  exerciseId: string;
  exerciseName: string;
  machineId: string;
  maxWeightKg: number;
  maxReps: number;
  maxVolumeKg: number;
}

export interface StagnationSignal {
  workoutOrExercise: string;
  sessionCount: number;
  stalledMaxWeightKg: number;
  note: string;
}

export interface SanitizedCoachContext {
  athleteFirstName: string;
  fitnessGoal: string;
  weeklyTargetSessions: number;
  preferredSplit: string;
  preferredUnit: 'kg' | 'lb';
  shareProgressWithCoach: boolean;
  activePlan: {
    planName: string;
    splitType: string;
    completedDaysCount: number;
    totalDaysCount: number;
  } | null;
  savedWorkouts: CoachWorkoutSnapshot[];
  savedCards: CoachCardSnapshot[];
  cardPerformanceSummaries: CoachCardPerformanceSummary[];
  recentHistory: CoachHistorySnapshot[];
  personalRecords: CoachRecordSnapshot[];
  metrics: {
    totalCompletedSessions: number;
    sessionsLast7Days: number;
    daysSinceLastSession: number | null;
    manualSessionsCount: number;
    hardwareVerifiedSessionsCount: number;
    totalVolumeKg: number;
    volumeTrendPercent: number | null;
  };
  stagnationSignals: StagnationSignal[];
}

export function extractSafeFirstName(fullName: unknown): string {
  if (typeof fullName !== 'string') return 'Athlete';
  const cleaned = fullName.trim().replace(/[^a-zA-Z0-9\s\-]/g, '');
  const first = cleaned.split(/\s+/)[0];
  return first && first.length >= 2 ? first.slice(0, 24) : 'Athlete';
}

export function detectStagnationSignals(history: CoachHistorySnapshot[]): StagnationSignal[] {
  const byWorkout = new Map<string, CoachHistorySnapshot[]>();
  for (const item of history) {
    const key = item.workoutName.trim();
    if (!key) continue;
    const list = byWorkout.get(key) ?? [];
    list.push(item);
    byWorkout.set(key, list);
  }

  const signals: StagnationSignal[] = [];
  for (const [name, list] of byWorkout.entries()) {
    if (list.length < 3) continue;
    const sorted = [...list].sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );
    const recent3 = sorted.slice(0, 3);
    const weights = recent3.map((r) => r.maxWeightKg);
    const vols = recent3.map((r) => r.totalVolumeKg);
    const maxW = Math.max(...weights);
    const minW = Math.min(...weights);
    const maxV = Math.max(...vols);
    const minV = Math.min(...vols);
    if (maxW === minW && maxV <= minV * 1.03 && maxW > 0) {
      signals.push({
        workoutOrExercise: name,
        sessionCount: list.length,
        stalledMaxWeightKg: maxW,
        note: `Top load stayed at ${maxW} kg with flat volume across the last ${recent3.length} logged sessions.`,
      });
    }
  }
  return signals.slice(0, 4);
}

export function buildCoachFitnessContext(raw: {
  profile: Record<string, unknown> | null;
  preferences: Record<string, unknown> | null;
  workouts: Array<Record<string, unknown>>;
  cards?: Array<Record<string, unknown>>;
  plans: Array<Record<string, unknown>>;
  history: Array<Record<string, unknown>>;
  records: Array<Record<string, unknown>>;
  nowMs?: number;
}): SanitizedCoachContext {
  const nowMs = raw.nowMs ?? Date.now();
  const profile = raw.profile ?? {};
  const prefs = raw.preferences ?? {};
  const privacy = (prefs.privacy as Record<string, unknown> | undefined) ?? {};
  const shareProgress = privacy.shareProgressWithCoach !== false;

  const preferredUnit: 'kg' | 'lb' =
    prefs.unit === 'lb' || profile.preferredUnit === 'lb' ? 'lb' : 'kg';

  const fitnessGoal =
    typeof profile.fitnessGoal === 'string' && profile.fitnessGoal
      ? profile.fitnessGoal
      : 'Strength';

  const weeklyTargetSessions =
    typeof profile.weeklyTargetSessions === 'number' &&
    profile.weeklyTargetSessions >= 1 &&
    profile.weeklyTargetSessions <= 7
      ? profile.weeklyTargetSessions
      : 4;

  const preferredSplit =
    typeof profile.preferredSplit === 'string' && profile.preferredSplit
      ? profile.preferredSplit
      : 'Upper / Lower';

  const savedWorkouts: CoachWorkoutSnapshot[] = raw.workouts
    .filter((w) => w.isDraft !== true)
    .slice(0, 12)
    .map((w) => {
      const rawExercises = Array.isArray(w.exercises)
        ? (w.exercises as Array<Record<string, unknown>>)
        : [];
      const fallbackPins = Array.isArray(w.pins)
        ? (w.pins as Array<Record<string, unknown>>)
        : [];

      const mapPins = (pinsArr: Array<Record<string, unknown>>): CoachPinSnapshot[] =>
        pinsArr.slice(0, 4).map((p, idx) => ({
          pinNumber: ([1, 2, 3, 4][idx] as 1 | 2 | 3 | 4) ?? 1,
          enabled: Boolean(p.enabled),
          weightKg: Number(p.weight ?? p.weightKg ?? 10) || 10,
          targetReps: Number(p.repetitions ?? p.targetReps ?? 8) || 8,
        }));

      const exercises =
        rawExercises.length > 0
          ? rawExercises.slice(0, 6).map((ex, i) => ({
              id: String(ex.id ?? `ex-${i}`),
              exerciseId: String(ex.exerciseId ?? ''),
              exerciseName: String(ex.exerciseName ?? w.exerciseName ?? 'Exercise'),
              machineId: String(ex.machineId ?? w.machineId ?? 'lat-pulldown'),
              machineName: String(ex.machineName ?? w.machineName ?? 'SmartGym Machine'),
              targetMuscleGroup: String(ex.targetMuscleGroup ?? w.targetMuscleGroup ?? 'Back'),
              restSeconds: Number(ex.restSeconds ?? 90) || 90,
              pins: mapPins(Array.isArray(ex.pins) ? (ex.pins as Array<Record<string, unknown>>) : []),
            }))
          : [
              {
                id: 'primary',
                exerciseId: String(w.exerciseName ?? ''),
                exerciseName: String(w.exerciseName ?? 'Exercise'),
                machineId: String(w.machineId ?? 'lat-pulldown'),
                machineName: String(w.machineName ?? 'SmartGym Machine'),
                targetMuscleGroup: String(w.targetMuscleGroup ?? 'Back'),
                restSeconds: 90,
                pins: mapPins(fallbackPins),
              },
            ];

      return {
        workoutId: String(w.workoutId ?? ''),
        workoutName: String(w.workoutName ?? 'Workout'),
        machineId: String(w.machineId ?? 'lat-pulldown'),
        machineName: String(w.machineName ?? 'SmartGym Machine'),
        targetMuscleGroup: String(w.targetMuscleGroup ?? 'Back'),
        exercises,
      };
    });

  const activePlanDoc = raw.plans.find((p) => p.isActive === true) ?? null;
  const activePlan = activePlanDoc
    ? (() => {
        const days = Array.isArray(activePlanDoc.days)
          ? (activePlanDoc.days as Array<Record<string, unknown>>)
          : [];
        return {
          planName: String(activePlanDoc.planName ?? 'Active Plan'),
          splitType: String(activePlanDoc.splitType ?? 'Custom'),
          completedDaysCount: days.filter((d) => Boolean(d.completedSessionId)).length,
          totalDaysCount: days.length,
        };
      })()
    : null;

  if (!shareProgress) {
    return {
      athleteFirstName: extractSafeFirstName(profile.fullName),
      fitnessGoal,
      weeklyTargetSessions,
      preferredSplit,
      preferredUnit,
      shareProgressWithCoach: false,
      activePlan: null,
      savedWorkouts: [],
      savedCards: [],
      cardPerformanceSummaries: [],
      recentHistory: [],
      personalRecords: [],
      metrics: {
        totalCompletedSessions: 0,
        sessionsLast7Days: 0,
        daysSinceLastSession: null,
        manualSessionsCount: 0,
        hardwareVerifiedSessionsCount: 0,
        totalVolumeKg: 0,
        volumeTrendPercent: null,
      },
      stagnationSignals: [],
    };
  }

  const mapPinsShared = (pinsArr: Array<Record<string, unknown>>): CoachPinSnapshot[] =>
    pinsArr.slice(0, 4).map((p, idx) => ({
      pinNumber: ([1, 2, 3, 4][idx] as 1 | 2 | 3 | 4) ?? 1,
      enabled: Boolean(p.enabled),
      weightKg: Number(p.weight ?? p.weightKg ?? 10) || 10,
      targetReps: Number(p.repetitions ?? p.targetReps ?? 8) || 8,
    }));

  const savedCards: CoachCardSnapshot[] = (raw.cards ?? [])
    .slice(0, 20)
    .map((c) => {
      const statusRaw = String(c.status ?? 'active');
      const status: 'active' | 'draft' | 'archived' =
        statusRaw === 'draft' || statusRaw === 'archived' ? statusRaw : 'active';
      const rawExercises = Array.isArray(c.exercises)
        ? (c.exercises as Array<Record<string, unknown>>)
        : [];
      return {
        cardId: String(c.cardId ?? c.id ?? ''),
        name: String(c.name ?? 'Workout Card'),
        category: String(c.category ?? 'Custom'),
        status,
        version: Math.max(1, Math.round(Number(c.version ?? 1) || 1)),
        isFavorite: Boolean(c.isFavorite),
        estimatedDurationMinutes: Math.max(
          1,
          Math.round(Number(c.estimatedDurationMinutes ?? 20) || 20)
        ),
        lastPerformedAt: typeof c.lastPerformedAt === 'string' ? c.lastPerformedAt : null,
        exercises: rawExercises.slice(0, 8).map((ex, i) => ({
          id: String(ex.id ?? `card-ex-${i}`),
          exerciseId: String(ex.exerciseId ?? ''),
          exerciseName: String(ex.exerciseName ?? 'Exercise'),
          machineId: String(ex.machineId ?? 'lat-pulldown'),
          machineName: String(ex.machineName ?? 'SmartGym Machine'),
          targetMuscleGroup: String(ex.targetMuscleGroup ?? 'Back'),
          restSeconds: Number(ex.restSeconds ?? 90) || 90,
          notes:
            typeof ex.notes === 'string' && ex.notes.trim()
              ? ex.notes.trim().slice(0, 240)
              : undefined,
          pins: mapPinsShared(
            Array.isArray(ex.pins) ? (ex.pins as Array<Record<string, unknown>>) : []
          ),
        })),
      };
    })
    .filter((c) => c.cardId.length > 0 && c.exercises.length > 0);

  const normalizedHistory: CoachHistorySnapshot[] = raw.history
    .map((h) => ({
      historyId: String(h.historyId ?? ''),
      workoutName: String(h.workoutName ?? 'Workout'),
      sourceCardId:
        typeof h.sourceCardId === 'string' && h.sourceCardId.trim()
          ? h.sourceCardId.trim()
          : null,
      sourceCardVersion:
        typeof h.sourceCardVersion === 'number' && Number.isFinite(h.sourceCardVersion)
          ? h.sourceCardVersion
          : null,
      sourceCardName:
        typeof h.sourceCardName === 'string' && h.sourceCardName.trim()
          ? h.sourceCardName.trim()
          : null,
      machineId: String(h.machineId ?? 'lat-pulldown'),
      machineName: String(h.machineName ?? 'Machine'),
      category: String(h.category ?? 'Custom'),
      executionMode: (h.executionMode === 'hardware' ? 'hardware' : 'manual') as
        | 'manual'
        | 'hardware',
      durationSeconds: Number(h.durationSeconds ?? 0) || 0,
      completedSetsCount: Number(h.completedSetsCount ?? 0) || 0,
      skippedSetsCount: Number(h.skippedSetsCount ?? 0) || 0,
      totalReps: Number(h.totalReps ?? 0) || 0,
      totalVolumeKg: Number(h.totalVolumeKg ?? 0) || 0,
      maxWeightKg: Number(h.maxWeightKg ?? 0) || 0,
      completedAt: String(h.completedAt ?? new Date(nowMs).toISOString()),
    }))
    .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime());

  // Card-wise actual completed session summaries (grouped by sourceCardId)
  const historyByCard = new Map<string, CoachHistorySnapshot[]>();
  for (const h of normalizedHistory) {
    if (!h.sourceCardId) continue;
    const list = historyByCard.get(h.sourceCardId) ?? [];
    list.push(h);
    historyByCard.set(h.sourceCardId, list);
  }
  const cardNameMap = new Map(savedCards.map((c) => [c.cardId, c.name]));
  const cardPerformanceSummaries: CoachCardPerformanceSummary[] = [];
  for (const [cardId, sessions] of historyByCard.entries()) {
    const sorted = [...sessions].sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );
    const latest = sorted[0];
    const previous = sorted[1];
    cardPerformanceSummaries.push({
      cardId,
      cardName: cardNameMap.get(cardId) ?? latest.sourceCardName ?? latest.workoutName,
      sessionsCount: sorted.length,
      completedSetsTotal: sorted.reduce((sum, s) => sum + s.completedSetsCount, 0),
      skippedSetsTotal: sorted.reduce((sum, s) => sum + s.skippedSetsCount, 0),
      actualTotalReps: sorted.reduce((sum, s) => sum + s.totalReps, 0),
      actualTotalVolumeKg: Math.round(sorted.reduce((sum, s) => sum + s.totalVolumeKg, 0)),
      latestMaxWeightKg: latest.maxWeightKg,
      latestCompletedAt: latest.completedAt,
      progressionDeltaKg: previous
        ? Math.round((latest.maxWeightKg - previous.maxWeightKg) * 10) / 10
        : null,
    });
  }
  cardPerformanceSummaries.sort(
    (a, b) => new Date(b.latestCompletedAt).getTime() - new Date(a.latestCompletedAt).getTime()
  );

  const sevenDaysAgoMs = nowMs - 7 * 86_400_000;
  const fourteenDaysAgoMs = nowMs - 14 * 86_400_000;

  const sessionsLast7Days = normalizedHistory.filter(
    (h) => new Date(h.completedAt).getTime() >= sevenDaysAgoMs
  ).length;

  const latestSessionMs = normalizedHistory[0]
    ? new Date(normalizedHistory[0].completedAt).getTime()
    : null;
  const daysSinceLastSession =
    latestSessionMs !== null && Number.isFinite(latestSessionMs)
      ? Math.max(0, Math.floor((nowMs - latestSessionMs) / 86_400_000))
      : null;

  const volLast7 = normalizedHistory
    .filter((h) => new Date(h.completedAt).getTime() >= sevenDaysAgoMs)
    .reduce((sum, h) => sum + h.totalVolumeKg, 0);
  const volPrev7 = normalizedHistory
    .filter((h) => {
      const t = new Date(h.completedAt).getTime();
      return t >= fourteenDaysAgoMs && t < sevenDaysAgoMs;
    })
    .reduce((sum, h) => sum + h.totalVolumeKg, 0);

  const volumeTrendPercent =
    volPrev7 > 0 ? Math.round(((volLast7 - volPrev7) / volPrev7) * 100) : null;

  const personalRecords: CoachRecordSnapshot[] = raw.records.slice(0, 15).map((r) => ({
    exerciseId: String(r.exerciseId ?? r.recordId ?? ''),
    exerciseName: String(r.exerciseName ?? r.exerciseId ?? 'Exercise'),
    machineId: String(r.machineId ?? ''),
    maxWeightKg: Number(r.maxWeightKg ?? 0) || 0,
    maxReps: Number(r.maxReps ?? 0) || 0,
    maxVolumeKg: Number(r.maxVolumeKg ?? 0) || 0,
  }));

  return {
    athleteFirstName: extractSafeFirstName(profile.fullName),
    fitnessGoal,
    weeklyTargetSessions,
    preferredSplit,
    preferredUnit,
    shareProgressWithCoach: true,
    activePlan,
    savedWorkouts,
    savedCards,
    cardPerformanceSummaries,
    recentHistory: normalizedHistory.slice(0, 12),
    personalRecords,
    metrics: {
      totalCompletedSessions: normalizedHistory.length,
      sessionsLast7Days,
      daysSinceLastSession,
      manualSessionsCount: normalizedHistory.filter((h) => h.executionMode === 'manual').length,
      hardwareVerifiedSessionsCount: normalizedHistory.filter(
        (h) => h.executionMode === 'hardware'
      ).length,
      totalVolumeKg: Math.round(normalizedHistory.reduce((s, h) => s + h.totalVolumeKg, 0)),
      volumeTrendPercent,
    },
    stagnationSignals: detectStagnationSignals(normalizedHistory),
  };
}

export function formatCoachPromptContext(ctx: SanitizedCoachContext): string {
  const lines: string[] = [
    `Athlete First Name: ${ctx.athleteFirstName}`,
    `Fitness Goal: ${ctx.fitnessGoal}`,
    `Weekly Target Sessions: ${ctx.weeklyTargetSessions}`,
    `Preferred Split: ${ctx.preferredSplit}`,
    `Preferred Unit: ${ctx.preferredUnit} (internal weights below are stored in kg)`,
  ];

  if (!ctx.shareProgressWithCoach) {
    lines.push(
      'Privacy Setting: User has disabled sharing workout history/PR details with AI Coach. Provide general evidence-based strength advice without fabricating personal lift numbers.'
    );
    return lines.join('\n');
  }

  if (ctx.activePlan) {
    lines.push(
      `Active Plan: ${ctx.activePlan.planName} (${ctx.activePlan.splitType}), ${ctx.activePlan.completedDaysCount}/${ctx.activePlan.totalDaysCount} days completed.`
    );
  }

  lines.push(
    `Training Summary: ${ctx.metrics.totalCompletedSessions} completed sessions (${ctx.metrics.hardwareVerifiedSessionsCount} hardware-verified, ${ctx.metrics.manualSessionsCount} manual), ${ctx.metrics.sessionsLast7Days} sessions in last 7 days, days since last workout: ${ctx.metrics.daysSinceLastSession ?? 'none logged'}, volume trend vs prior 7d: ${ctx.metrics.volumeTrendPercent !== null ? `${ctx.metrics.volumeTrendPercent}%` : 'insufficient baseline'}.`
  );

  if (ctx.savedWorkouts.length > 0) {
    lines.push(
      'Saved 4-Pin Workouts:\n' +
        ctx.savedWorkouts
          .map((w) => {
            const exText = w.exercises
              .map(
                (ex) =>
                  `${ex.exerciseName} [${ex.machineId}, rest ${ex.restSeconds}s]: ` +
                  ex.pins
                    .map((p) => `Pin${p.pinNumber}:${p.enabled ? `${p.weightKg}kgx${p.targetReps}` : 'OFF'}`)
                    .join(', ')
              )
              .join(' | ');
            return `- "${w.workoutName}" (id=${w.workoutId}): ${exText}`;
          })
          .join('\n')
    );
  } else {
    lines.push('Saved 4-Pin Workouts: None saved yet.');
  }

  if (ctx.savedCards.length > 0) {
    lines.push(
      'Saved My Workout Cards (User Card Library):\n' +
        ctx.savedCards
          .map((c) => {
            const exText = c.exercises
              .map(
                (ex) =>
                  `${ex.exerciseName} [${ex.machineId}, rest ${ex.restSeconds}s${ex.notes ? `, note="${ex.notes}"` : ''}]: ` +
                  ex.pins
                    .map((p) => `Pin${p.pinNumber}:${p.enabled ? `${p.weightKg}kgx${p.targetReps}` : 'OFF'}`)
                    .join(', ')
              )
              .join(' | ');
            return `- "${c.name}" (cardId=${c.cardId}, v${c.version}, status=${c.status}, ${c.category}, ~${c.estimatedDurationMinutes}m${c.isFavorite ? ', FAVORITE' : ''}): ${exText}`;
          })
          .join('\n')
    );
  } else {
    lines.push('Saved My Workout Cards: None created yet.');
  }

  if (ctx.cardPerformanceSummaries.length > 0) {
    lines.push(
      'Card-Wise Actual Completed Performance (excluding skipped/unlogged sets):\n' +
        ctx.cardPerformanceSummaries
          .map(
            (cp) =>
              `- ${cp.cardName} (cardId=${cp.cardId}): ${cp.sessionsCount} completed sessions, ${cp.completedSetsTotal} sets done (${cp.skippedSetsTotal} skipped), ${cp.actualTotalReps} actual reps, ${cp.actualTotalVolumeKg}kg actual volume, latest max ${cp.latestMaxWeightKg}kg${cp.progressionDeltaKg !== null ? ` (delta vs prior: ${cp.progressionDeltaKg >= 0 ? '+' : ''}${cp.progressionDeltaKg}kg)` : ''}`
          )
          .join('\n')
    );
  }

  if (ctx.recentHistory.length > 0) {
    lines.push(
      'Recent Completed Sessions (newest first):\n' +
        ctx.recentHistory
          .slice(0, 8)
          .map(
            (h) =>
              `- ${h.completedAt.slice(0, 10)} | ${h.workoutName}${h.sourceCardName ? ` [Card: ${h.sourceCardName} v${h.sourceCardVersion ?? 1}]` : ''} (${h.machineName}) | ${h.executionMode} | ${h.completedSetsCount} completed sets${h.skippedSetsCount > 0 ? ` (${h.skippedSetsCount} skipped)` : ''}, ${h.totalReps} actual reps, max ${h.maxWeightKg}kg, vol ${h.totalVolumeKg}kg`
          )
          .join('\n')
    );
  } else {
    lines.push('Recent Completed Sessions: None completed yet.');
  }

  if (ctx.personalRecords.length > 0) {
    lines.push(
      'Personal Records:\n' +
        ctx.personalRecords
          .slice(0, 10)
          .map((pr) => `- ${pr.exerciseName}: max ${pr.maxWeightKg}kg, max ${pr.maxReps} reps`)
          .join('\n')
    );
  }

  if (ctx.stagnationSignals.length > 0) {
    lines.push(
      'Detected Stagnation Signals:\n' +
        ctx.stagnationSignals.map((s) => `- ${s.workoutOrExercise}: ${s.note}`).join('\n')
    );
  }

  return lines.join('\n');
}
