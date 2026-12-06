import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getMachineById, normalizeMuscleCategory } from '../../constants/machines';
import { PersonalRecordItem, SelectorPinConfig, WorkoutSession } from '../../types';
import {
  FirestorePersonalRecordDoc,
  FirestorePinItem,
  FirestoreWorkoutPlanDoc,
  FirestoreWorkoutSessionDoc,
  OperationType,
} from '../../types/firebase';
import {
  computeExercisePersonalRecordDeltas,
  finalizeWorkoutSession,
  isActiveSessionStatus,
} from '../../utils/sessionEngine';
import { db, handleFirestoreError } from './firebase';

export function mapFirestoreSessionToApp(docData: FirestoreWorkoutSessionDoc): WorkoutSession {
  const updatedIso =
    docData.updatedAt && typeof docData.updatedAt.toDate === 'function'
      ? docData.updatedAt.toDate().toISOString()
      : new Date().toISOString();
  const completedIso =
    docData.completedAt && typeof docData.completedAt.toDate === 'function'
      ? docData.completedAt.toDate().toISOString()
      : null;

  return {
    id: docData.sessionId,
    workoutId: docData.workoutId,
    workoutName: docData.workoutName,
    category: docData.category,
    status: docData.status,
    executionMode: docData.executionMode,
    planId: docData.planId ?? null,
    planDayId: docData.planDayId ?? null,
    sourceCardId: docData.sourceCardId ?? null,
    sourceCardVersion: docData.sourceCardVersion ?? null,
    sourceCardName: docData.sourceCardName ?? null,
    configSnapshot: docData.configSnapshot
      ? {
          cardId: docData.configSnapshot.cardId,
          version: docData.configSnapshot.version,
          name: docData.configSnapshot.name,
          description: docData.configSnapshot.description,
          category: docData.configSnapshot.category,
          estimatedDurationMinutes: docData.configSnapshot.estimatedDurationMinutes,
          capturedAt: docData.configSnapshot.capturedAt,
          exercises: (docData.configSnapshot.exercises ?? []).map((ex) => ({
            id: ex.id,
            exerciseId: ex.exerciseId,
            exerciseName: ex.exerciseName,
            machineId: ex.machineId,
            machineName: ex.machineName,
            targetMuscleGroup: normalizeMuscleCategory(ex.targetMuscleGroup),
            restSeconds: ex.restSeconds ?? 90,
            ...(ex.notes ? { notes: ex.notes } : {}),
            pins: ex.pins.map((p) => ({
              pinNumber: p.pinNumber,
              enabled: p.enabled,
              weightKg: p.weight,
              targetReps: p.repetitions,
            })) as [SelectorPinConfig, SelectorPinConfig, SelectorPinConfig, SelectorPinConfig],
          })),
        }
      : null,
    startedAt: docData.startedAt,
    pausedAt: docData.pausedAt ?? null,
    completedAt: completedIso,
    accumulatedActiveSeconds: docData.accumulatedActiveSeconds ?? 0,
    currentExerciseIndex: docData.currentExerciseIndex ?? 0,
    currentSetIndex: docData.currentSetIndex ?? 0,
    exercises: (docData.exercises ?? []).map((ex) => ({
      ...ex,
      targetMuscleGroup: normalizeMuscleCategory(ex.targetMuscleGroup),
    })),
    totalPlannedSets: docData.totalPlannedSets ?? 0,
    completedSetsCount: docData.completedSetsCount ?? 0,
    skippedSetsCount: docData.skippedSetsCount ?? 0,
    totalReps: docData.totalReps ?? 0,
    totalVolumeKg: docData.totalVolumeKg ?? 0,
    maxWeightKg: docData.maxWeightKg ?? 0,
    updatedAt: updatedIso,
  };
}

export async function checkActiveSessionExists(uid: string): Promise<WorkoutSession | null> {
  const path = `users/${uid}/workoutSessions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'workoutSessions'),
      where('uid', '==', uid)
    );
    const snap = await getDocs(q);
    const activeDocs = snap.docs
      .map((d) => mapFirestoreSessionToApp(d.data() as FirestoreWorkoutSessionDoc))
      .filter((s) => isActiveSessionStatus(s.status))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return activeDocs[0] ?? null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createWorkoutSessionInDb(
  uid: string,
  session: WorkoutSession
): Promise<WorkoutSession> {
  const existingActive = await checkActiveSessionExists(uid);
  if (existingActive) {
    throw new Error(
      `Active session "${existingActive.workoutName}" is already ${existingActive.status === 'PAUSED' ? 'paused' : 'in progress'}. Resume or cancel it before starting a new session.`
    );
  }

  const path = `users/${uid}/workoutSessions/${session.id}`;
  const serializedSnapshot = session.configSnapshot
    ? {
        cardId: session.configSnapshot.cardId,
        version: session.configSnapshot.version,
        name: session.configSnapshot.name.slice(0, 60),
        description: session.configSnapshot.description.slice(0, 300),
        category: session.configSnapshot.category,
        estimatedDurationMinutes: session.configSnapshot.estimatedDurationMinutes,
        capturedAt: session.configSnapshot.capturedAt,
        exercises: session.configSnapshot.exercises.map((ex) => ({
          id: ex.id,
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName,
          machineId: ex.machineId,
          machineName: ex.machineName,
          targetMuscleGroup: ex.targetMuscleGroup,
          restSeconds: ex.restSeconds,
          ...(ex.notes ? { notes: ex.notes } : {}),
          pins: ex.pins.map((p) => ({
            pinNumber: p.pinNumber,
            enabled: p.enabled,
            weight: p.weightKg,
            repetitions: p.targetReps,
          })),
        })),
      }
    : null;

  try {
    await setDoc(doc(db, 'users', uid, 'workoutSessions', session.id), {
      sessionId: session.id,
      uid,
      workoutId: session.workoutId,
      workoutName: session.workoutName.slice(0, 60),
      category: session.category,
      status: session.status,
      executionMode: session.executionMode,
      planId: session.planId,
      planDayId: session.planDayId,
      sourceCardId: session.sourceCardId ?? null,
      sourceCardVersion: session.sourceCardVersion ?? null,
      sourceCardName: session.sourceCardName ? session.sourceCardName.slice(0, 60) : null,
      configSnapshot: serializedSnapshot,
      startedAt: session.startedAt,
      pausedAt: session.pausedAt,
      completedAt: null,
      accumulatedActiveSeconds: session.accumulatedActiveSeconds,
      currentExerciseIndex: session.currentExerciseIndex,
      currentSetIndex: session.currentSetIndex,
      exercises: session.exercises,
      totalPlannedSets: session.totalPlannedSets,
      completedSetsCount: session.completedSetsCount,
      skippedSetsCount: session.skippedSetsCount ?? 0,
      totalReps: session.totalReps,
      totalVolumeKg: session.totalVolumeKg,
      maxWeightKg: session.maxWeightKg,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return session;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistSessionProgressInDb(
  uid: string,
  session: WorkoutSession
): Promise<void> {
  const path = `users/${uid}/workoutSessions/${session.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'workoutSessions', session.id), {
      status: session.status,
      pausedAt: session.pausedAt,
      completedAt: null,
      accumulatedActiveSeconds: Math.max(0, Math.floor(session.accumulatedActiveSeconds)),
      currentExerciseIndex: session.currentExerciseIndex,
      currentSetIndex: session.currentSetIndex,
      exercises: session.exercises,
      completedSetsCount: session.completedSetsCount,
      skippedSetsCount: session.skippedSetsCount ?? 0,
      totalReps: session.totalReps,
      totalVolumeKg: session.totalVolumeKg,
      maxWeightKg: session.maxWeightKg,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelSessionInDb(
  uid: string,
  session: WorkoutSession
): Promise<void> {
  const path = `users/${uid}/workoutSessions/${session.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'workoutSessions', session.id), {
      status: 'CANCELLED',
      pausedAt: null,
      completedAt: serverTimestamp(),
      accumulatedActiveSeconds: Math.max(0, Math.floor(session.accumulatedActiveSeconds)),
      currentExerciseIndex: session.currentExerciseIndex,
      currentSetIndex: session.currentSetIndex,
      exercises: session.exercises,
      completedSetsCount: session.completedSetsCount,
      skippedSetsCount: session.skippedSetsCount ?? 0,
      totalReps: session.totalReps,
      totalVolumeKg: session.totalVolumeKg,
      maxWeightKg: session.maxWeightKg,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function buildSummaryPinsForHistory(
  session: WorkoutSession
): [FirestorePinItem, FirestorePinItem, FirestorePinItem, FirestorePinItem] {
  const primaryEx = session.exercises[0];
  const machine = getMachineById(primaryEx?.machineId ?? 'lat-pulldown');
  const fallbackWeight = machine?.minWeightKg ?? 10;

  const pinMap = new Map<number, SelectorPinConfig>();
  if (primaryEx) {
    for (const s of primaryEx.sets) {
      pinMap.set(s.pinNumber, {
        pinNumber: s.pinNumber,
        enabled: s.completed,
        weightKg: s.actualWeightKg ?? s.targetWeightKg,
        targetReps: s.actualReps ?? s.targetReps,
      });
    }
  }

  return ([1, 2, 3, 4] as const).map((pinNumber) => {
    const entry = pinMap.get(pinNumber);
    const weight = entry && entry.weightKg > 0 ? entry.weightKg : fallbackWeight;
    const reps = entry && entry.targetReps >= 1 && entry.targetReps <= 50 ? entry.targetReps : 1;
    return {
      pinNumber,
      enabled: Boolean(entry?.enabled),
      weight,
      repetitions: reps,
    };
  }) as [FirestorePinItem, FirestorePinItem, FirestorePinItem, FirestorePinItem];
}

export async function completeWorkoutSessionAtomically(params: {
  uid: string;
  session: WorkoutSession;
  elapsedActiveSeconds: number;
}): Promise<{
  completedSession: WorkoutSession;
  historyId: string;
  exerciseSummaries: ReturnType<typeof finalizeWorkoutSession>['exerciseSummaries'];
  newPersonalRecordsCount: number;
  improvedPrExerciseIds: string[];
}> {
  const { uid, session, elapsedActiveSeconds } = params;
  const nowIso = new Date().toISOString();
  const { finalSession, exerciseSummaries } = finalizeWorkoutSession(
    session,
    elapsedActiveSeconds,
    nowIso
  );

  const sessionRef = doc(db, 'users', uid, 'workoutSessions', session.id);
  const historyRef = doc(db, 'users', uid, 'workoutHistory', session.id);

  // Deduplicate exerciseIds in this workout that actually have completed sets
  const uniqueExercisesForPR = Array.from(
    new Map(exerciseSummaries.map((s) => [s.exerciseId, s])).values()
  );

  try {
    let newPersonalRecordsCount = 0;
    const improvedPrExerciseIds: string[] = [];

    await runTransaction(db, async (tx) => {
      // 1. Read session first (idempotency guard)
      const sessionSnap = await tx.get(sessionRef);
      if (sessionSnap.exists()) {
        const currentData = sessionSnap.data() as FirestoreWorkoutSessionDoc;
        if (currentData.status === 'COMPLETED') {
          return;
        }
        if (currentData.status === 'CANCELLED') {
          throw new Error('This workout session was cancelled and cannot be completed.');
        }
      }

      // 2. Read all existing PR docs before any writes
      const existingPrMap = new Map<string, PersonalRecordItem>();
      for (const summary of uniqueExercisesForPR) {
        const prRef = doc(db, 'users', uid, 'personalRecords', summary.exerciseId);
        const prSnap = await tx.get(prRef);
        if (prSnap.exists()) {
          const d = prSnap.data() as FirestorePersonalRecordDoc;
          existingPrMap.set(summary.exerciseId, {
            recordId: d.recordId,
            exerciseId: d.exerciseId ?? d.recordId,
            exerciseName: d.exerciseName ?? summary.exerciseName,
            machineId: d.machineId,
            category: normalizeMuscleCategory(d.category ?? summary.category),
            maxWeightKg: d.maxWeightKg,
            maxReps: d.maxReps,
            maxVolumeKg: d.maxVolumeKg ?? 0,
            maxSets: d.maxSets ?? 0,
            achievedAt:
              d.achievedAt && typeof d.achievedAt.toDate === 'function'
                ? d.achievedAt.toDate().toISOString()
                : nowIso,
          });
        }
      }

      // 3. Read linked WorkoutPlan doc before any writes (if triggered from a plan)
      let planRef: ReturnType<typeof doc> | null = null;
      let planDocData: FirestoreWorkoutPlanDoc | null = null;
      if (session.planId && session.planDayId) {
        planRef = doc(db, 'users', uid, 'workoutPlans', session.planId);
        const planSnap = await tx.get(planRef);
        if (planSnap.exists()) {
          planDocData = planSnap.data() as FirestoreWorkoutPlanDoc;
        }
      }

      // 4. Read linked WorkoutCard doc before any writes (if triggered from a card)
      let cardRef: ReturnType<typeof doc> | null = null;
      let cardExists = false;
      if (session.sourceCardId) {
        cardRef = doc(db, 'users', uid, 'workoutCards', session.sourceCardId);
        const cardSnap = await tx.get(cardRef);
        cardExists = cardSnap.exists();
      }

      // Compute PR updates cleanly using pure engine
      const prDeltas = computeExercisePersonalRecordDeltas(finalSession, existingPrMap);

      // 5. Write terminal COMPLETED state on session
      tx.update(sessionRef, {
        status: 'COMPLETED',
        pausedAt: null,
        completedAt: serverTimestamp(),
        accumulatedActiveSeconds: finalSession.accumulatedActiveSeconds,
        currentExerciseIndex: finalSession.currentExerciseIndex,
        currentSetIndex: finalSession.currentSetIndex,
        exercises: finalSession.exercises,
        completedSetsCount: finalSession.completedSetsCount,
        skippedSetsCount: finalSession.skippedSetsCount ?? 0,
        totalReps: finalSession.totalReps,
        totalVolumeKg: finalSession.totalVolumeKg,
        maxWeightKg: finalSession.maxWeightKg,
        updatedAt: serverTimestamp(),
      });

      // 6. Write deterministic WorkoutHistory record (historyId === sessionId)
      const primaryEx = exerciseSummaries[0];
      tx.set(historyRef, {
        historyId: session.id,
        sessionId: session.id,
        workoutId: session.workoutId,
        sourceCardId: finalSession.sourceCardId ?? null,
        sourceCardVersion: finalSession.sourceCardVersion ?? null,
        sourceCardName: finalSession.sourceCardName
          ? finalSession.sourceCardName.slice(0, 60)
          : null,
        uid,
        workoutName: finalSession.workoutName.slice(0, 60),
        machineId: primaryEx?.machineId ?? 'lat-pulldown',
        machineName: (primaryEx?.machineName ?? 'SmartGym Machine').slice(0, 80),
        category: finalSession.category,
        executionMode: finalSession.executionMode,
        durationSeconds: finalSession.accumulatedActiveSeconds,
        completedSetsCount: finalSession.completedSetsCount,
        skippedSetsCount: finalSession.skippedSetsCount ?? 0,
        totalReps: finalSession.totalReps,
        totalVolumeKg: finalSession.totalVolumeKg,
        maxWeightKg: finalSession.maxWeightKg,
        pins: buildSummaryPinsForHistory(finalSession),
        exercises: exerciseSummaries,
        completedAt: serverTimestamp(),
      });

      // 7. Write per-exercise PersonalRecords where improved or newly established
      for (const delta of prDeltas) {
        if (!delta.isNewOrImproved) continue;
        newPersonalRecordsCount += 1;
        improvedPrExerciseIds.push(delta.exerciseId);
        const prRef = doc(db, 'users', uid, 'personalRecords', delta.recordId);
        if (existingPrMap.has(delta.recordId)) {
          tx.update(prRef, {
            exerciseId: delta.exerciseId,
            exerciseName: delta.exerciseName.slice(0, 80),
            category: delta.category,
            maxWeightKg: delta.maxWeightKg,
            maxReps: delta.maxReps,
            maxVolumeKg: delta.maxVolumeKg,
            maxSets: delta.maxSets,
            achievedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(prRef, {
            recordId: delta.recordId,
            uid,
            exerciseId: delta.exerciseId,
            exerciseName: delta.exerciseName.slice(0, 80),
            machineId: delta.machineId,
            category: delta.category,
            maxWeightKg: delta.maxWeightKg,
            maxReps: delta.maxReps,
            maxVolumeKg: delta.maxVolumeKg,
            maxSets: delta.maxSets,
            achievedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      // 8. Mark planned day completed inside linked WorkoutPlan ONLY after valid COMPLETED session
      if (planRef && planDocData && session.planDayId) {
        const updatedDays = (planDocData.days ?? []).map((day) =>
          day.dayId === session.planDayId
            ? {
                ...day,
                completedSessionId: session.id,
                lastCompletedAt: nowIso,
              }
            : day
        );
        tx.update(planRef, {
          days: updatedDays,
          updatedAt: serverTimestamp(),
        });
      }

      // 9. Update source WorkoutCard lastPerformedAt strictly upon valid COMPLETED session
      if (cardRef && cardExists) {
        tx.update(cardRef, {
          lastPerformedAt: nowIso,
          updatedAt: serverTimestamp(),
        });
      }
    });

    return {
      completedSession: finalSession,
      historyId: session.id,
      exerciseSummaries,
      newPersonalRecordsCount,
      improvedPrExerciseIds,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/workoutSessions/${session.id}`);
  }
}

export function subscribeActiveWorkoutSession(
  uid: string,
  onData: (session: WorkoutSession | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/workoutSessions`;
  const q = query(collection(db, 'users', uid, 'workoutSessions'), where('uid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const active = snapshot.docs
        .map((d) => mapFirestoreSessionToApp(d.data() as FirestoreWorkoutSessionDoc))
        .filter((s) => isActiveSessionStatus(s.status))
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      onData(active[0] ?? null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
