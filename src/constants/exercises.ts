import { Exercise, MuscleCategory } from '../types';
import { MACHINE_CATALOGUE, getMachineById } from './machines';

function fromMachine(machineId: string) {
  const m = getMachineById(machineId);
  if (!m) {
    throw new Error(`Missing machine definition for ${machineId}`);
  }
  return m;
}

export const EXERCISE_CATALOGUE: ReadonlyArray<Exercise> = [
  {
    id: 'ex-lat-pulldown-wide',
    name: 'Wide-Grip Lat Pulldown',
    machineId: 'lat-pulldown',
    machineName: fromMachine('lat-pulldown').name,
    category: 'Back',
    targetMuscleGroup: 'Latissimus Dorsi',
    secondaryMuscles: ['Teres Major', 'Rhomboids', 'Biceps Brachii'],
    description:
      'Classic vertical pulling movement building upper-back width and scapular depression strength.',
    instructions: fromMachine('lat-pulldown').instructions,
    recommended: {
      sets: '4 sets (Pins 1–4)',
      reps: '8–12 reps',
      restSeconds: 90,
      tempo: '2-1-2',
      coachingNote: 'Lead the pull with your elbows rather than curling with your wrists.',
    },
    resistanceCatalogueKg: fromMachine('lat-pulldown').resistanceCatalogueKg,
    minWeightKg: fromMachine('lat-pulldown').minWeightKg,
    maxWeightKg: fromMachine('lat-pulldown').maxWeightKg,
    incrementKg: fromMachine('lat-pulldown').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('lat-pulldown').imageUrl,
  },
  {
    id: 'ex-seated-cable-row',
    name: 'Neutral-Grip Seated Row',
    machineId: 'seated-row',
    machineName: fromMachine('seated-row').name,
    category: 'Back',
    targetMuscleGroup: 'Rhomboids & Middle Trapezius',
    secondaryMuscles: ['Latissimus Dorsi', 'Posterior Deltoid', 'Biceps Brachii'],
    description:
      'Horizontal row targeting mid-back density, postural endurance, and controlled scapular retraction.',
    instructions: fromMachine('seated-row').instructions,
    recommended: {
      sets: '4 sets (Pins 1–4)',
      reps: '8–12 reps',
      restSeconds: 90,
      tempo: '2-1-2',
      coachingNote: 'Avoid leaning far backward; keep torso tall through peak contraction.',
    },
    resistanceCatalogueKg: fromMachine('seated-row').resistanceCatalogueKg,
    minWeightKg: fromMachine('seated-row').minWeightKg,
    maxWeightKg: fromMachine('seated-row').maxWeightKg,
    incrementKg: fromMachine('seated-row').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('seated-row').imageUrl,
  },
  {
    id: 'ex-converging-chest-press',
    name: 'Converging Machine Chest Press',
    machineId: 'chest-press',
    machineName: fromMachine('chest-press').name,
    category: 'Chest',
    targetMuscleGroup: 'Pectoralis Major (Sternal)',
    secondaryMuscles: ['Anterior Deltoid', 'Triceps Brachii'],
    description:
      'Stable horizontal pressing path maximizing pectoral tension without barbell balancing fatigue.',
    instructions: fromMachine('chest-press').instructions,
    recommended: {
      sets: '4 sets (Pins 1–4)',
      reps: '6–10 reps',
      restSeconds: 120,
      tempo: '3-0-1',
      coachingNote: 'Keep shoulder blades pinned down and back into the bench pad.',
    },
    resistanceCatalogueKg: fromMachine('chest-press').resistanceCatalogueKg,
    minWeightKg: fromMachine('chest-press').minWeightKg,
    maxWeightKg: fromMachine('chest-press').maxWeightKg,
    incrementKg: fromMachine('chest-press').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('chest-press').imageUrl,
  },
  {
    id: 'ex-incline-cable-fly',
    name: 'Incline Cable Chest Fly',
    machineId: 'incline-cable-fly',
    machineName: fromMachine('incline-cable-fly').name,
    category: 'Chest',
    targetMuscleGroup: 'Upper Pectoralis Major',
    secondaryMuscles: ['Anterior Deltoid', 'Serratus Anterior'],
    description:
      'Constant-tension upper-chest adduction isolation movement calibrated in 2.5 kg increments.',
    instructions: fromMachine('incline-cable-fly').instructions,
    recommended: {
      sets: '3–4 sets',
      reps: '10–15 reps',
      restSeconds: 75,
      tempo: '3-1-2',
      coachingNote: 'Focus on bringing biceps together across the upper chest rather than pressing.',
    },
    resistanceCatalogueKg: fromMachine('incline-cable-fly').resistanceCatalogueKg,
    minWeightKg: fromMachine('incline-cable-fly').minWeightKg,
    maxWeightKg: fromMachine('incline-cable-fly').maxWeightKg,
    incrementKg: fromMachine('incline-cable-fly').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('incline-cable-fly').imageUrl,
  },
  {
    id: 'ex-overhead-shoulder-press',
    name: 'Machine Overhead Shoulder Press',
    machineId: 'shoulder-press',
    machineName: fromMachine('shoulder-press').name,
    category: 'Shoulders',
    targetMuscleGroup: 'Anterior & Lateral Deltoids',
    secondaryMuscles: ['Triceps Brachii', 'Upper Trapezius'],
    description:
      'Guided vertical pressing exercise for overhead shoulder strength and hypertrophy.',
    instructions: fromMachine('shoulder-press').instructions,
    recommended: {
      sets: '4 sets (Pins 1–4)',
      reps: '6–10 reps',
      restSeconds: 90,
      tempo: '2-0-2',
      coachingNote: 'Ribcage stays stacked over pelvis; do not flare lower back at lockout.',
    },
    resistanceCatalogueKg: fromMachine('shoulder-press').resistanceCatalogueKg,
    minWeightKg: fromMachine('shoulder-press').minWeightKg,
    maxWeightKg: fromMachine('shoulder-press').maxWeightKg,
    incrementKg: fromMachine('shoulder-press').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('shoulder-press').imageUrl,
  },
  {
    id: 'ex-cable-lateral-raise',
    name: 'Seated Cable Lateral Press',
    machineId: 'shoulder-press',
    machineName: fromMachine('shoulder-press').name,
    category: 'Shoulders',
    targetMuscleGroup: 'Lateral Deltoid',
    secondaryMuscles: ['Anterior Deltoid', 'Supraspinatus'],
    description:
      'Controlled shoulder abduction/press pyramid focused on lateral deltoid hypertrophy.',
    instructions: [
      'Set seat height so shoulder joints track smoothly without shrugging upper traps.',
      'Select lighter micro-progressive pins for higher 12–15 rep metabolic sets.',
      'Drive upward smoothly until arms reach shoulder/overhead alignment.',
      'Lower slowly across a three-second negative.',
    ],
    recommended: {
      sets: '3–4 sets',
      reps: '12–15 reps',
      restSeconds: 60,
      tempo: '3-1-1',
      coachingNote: 'Prioritize smooth scapular rhythm over maximum load.',
    },
    resistanceCatalogueKg: fromMachine('shoulder-press').resistanceCatalogueKg,
    minWeightKg: fromMachine('shoulder-press').minWeightKg,
    maxWeightKg: fromMachine('shoulder-press').maxWeightKg,
    incrementKg: fromMachine('shoulder-press').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('shoulder-press').imageUrl,
  },
  {
    id: 'ex-cable-bicep-curl',
    name: 'Straight-Bar Cable Bicep Curl',
    machineId: 'cable-bicep-curl',
    machineName: fromMachine('cable-bicep-curl').name,
    category: 'Biceps',
    targetMuscleGroup: 'Biceps Brachii',
    secondaryMuscles: ['Brachialis', 'Brachioradialis'],
    description:
      'Constant-tension elbow flexion maintaining load even at the bottom and peak positions.',
    instructions: fromMachine('cable-bicep-curl').instructions,
    recommended: {
      sets: '3–4 sets',
      reps: '10–14 reps',
      restSeconds: 60,
      tempo: '2-1-2',
      coachingNote: 'Keep elbows fixed slightly in front of your ribs without shoulder swing.',
    },
    resistanceCatalogueKg: fromMachine('cable-bicep-curl').resistanceCatalogueKg,
    minWeightKg: fromMachine('cable-bicep-curl').minWeightKg,
    maxWeightKg: fromMachine('cable-bicep-curl').maxWeightKg,
    incrementKg: fromMachine('cable-bicep-curl').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('cable-bicep-curl').imageUrl,
  },
  {
    id: 'ex-hammer-rope-curl',
    name: 'Neutral Rope Hammer Curl',
    machineId: 'cable-bicep-curl',
    machineName: fromMachine('cable-bicep-curl').name,
    category: 'Biceps',
    targetMuscleGroup: 'Brachialis & Brachioradialis',
    secondaryMuscles: ['Biceps Brachii (Long Head)', 'Forearm Flexors'],
    description:
      'Neutral-grip low-cable curl emphasizing arm thickness and elbow flexor stability.',
    instructions: [
      'Attach the dual rope handle to the low cable pulley with palms facing inward.',
      'Step back slightly to engage continuous cable tension from the first degree of motion.',
      'Curl thumbs upward toward your front deltoids while keeping wrists neutral.',
      'Lower back to full elbow extension under strict control.',
    ],
    recommended: {
      sets: '3 sets',
      reps: '10–12 reps',
      restSeconds: 60,
      tempo: '2-1-2',
      coachingNote: 'Keep wrists stacked straight throughout the curl.',
    },
    resistanceCatalogueKg: fromMachine('cable-bicep-curl').resistanceCatalogueKg,
    minWeightKg: fromMachine('cable-bicep-curl').minWeightKg,
    maxWeightKg: fromMachine('cable-bicep-curl').maxWeightKg,
    incrementKg: fromMachine('cable-bicep-curl').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('cable-bicep-curl').imageUrl,
  },
  {
    id: 'ex-cable-tricep-pushdown',
    name: 'Cable Triceps Pushdown',
    machineId: 'cable-tricep-station',
    machineName: fromMachine('cable-tricep-station').name,
    category: 'Triceps',
    targetMuscleGroup: 'Triceps Brachii (Lateral & Medial)',
    secondaryMuscles: ['Triceps Long Head', 'Anconeus'],
    description:
      'High-pulley elbow extension targeting triceps lockout power and lateral head definition.',
    instructions: fromMachine('cable-tricep-station').instructions,
    recommended: {
      sets: '4 sets',
      reps: '10–15 reps',
      restSeconds: 60,
      tempo: '2-1-2',
      coachingNote: 'Lock elbows cleanly beside ribs and avoid pressing down with body weight.',
    },
    resistanceCatalogueKg: fromMachine('cable-tricep-station').resistanceCatalogueKg,
    minWeightKg: fromMachine('cable-tricep-station').minWeightKg,
    maxWeightKg: fromMachine('cable-tricep-station').maxWeightKg,
    incrementKg: fromMachine('cable-tricep-station').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('cable-tricep-station').imageUrl,
  },
  {
    id: 'ex-overhead-tricep-extension',
    name: 'Overhead Cable Triceps Extension',
    machineId: 'cable-tricep-station',
    machineName: fromMachine('cable-tricep-station').name,
    category: 'Triceps',
    targetMuscleGroup: 'Triceps Brachii (Long Head)',
    secondaryMuscles: ['Lateral Head', 'Core Stabilizers'],
    description:
      'Stretched-position overhead triceps extension maximizing long-head mechanical tension.',
    instructions: [
      'Set the pulley at waist height, face away, and step into a staggered stance.',
      'Hold the rope behind your head with elbows pointed forward and slightly upward.',
      'Extend forearms forward and overhead until arms reach full extension.',
      'Allow elbows to bend deeply behind your head for a full long-head stretch.',
    ],
    recommended: {
      sets: '3–4 sets',
      reps: '10–14 reps',
      restSeconds: 75,
      tempo: '3-1-1',
      coachingNote: 'Brace your core so lower ribs stay tucked during full overhead stretch.',
    },
    resistanceCatalogueKg: fromMachine('cable-tricep-station').resistanceCatalogueKg,
    minWeightKg: fromMachine('cable-tricep-station').minWeightKg,
    maxWeightKg: fromMachine('cable-tricep-station').maxWeightKg,
    incrementKg: fromMachine('cable-tricep-station').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('cable-tricep-station').imageUrl,
  },
  {
    id: 'ex-quad-leg-extension',
    name: 'Seated Leg Extension',
    machineId: 'leg-extension',
    machineName: fromMachine('leg-extension').name,
    category: 'Legs',
    targetMuscleGroup: 'Quadriceps (Rectus Femoris)',
    secondaryMuscles: ['Vastus Lateralis', 'Vastus Medialis'],
    description:
      'High-stack quadriceps isolation built for knee-extension torque and drop-set finishers.',
    instructions: fromMachine('leg-extension').instructions,
    recommended: {
      sets: '4 sets (Pins 1–4)',
      reps: '10–15 reps',
      restSeconds: 90,
      tempo: '2-1-3',
      coachingNote: 'Pause for one full second at full knee extension on every repetition.',
    },
    resistanceCatalogueKg: fromMachine('leg-extension').resistanceCatalogueKg,
    minWeightKg: fromMachine('leg-extension').minWeightKg,
    maxWeightKg: fromMachine('leg-extension').maxWeightKg,
    incrementKg: fromMachine('leg-extension').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('leg-extension').imageUrl,
  },
  {
    id: 'ex-seated-leg-curl',
    name: 'Seated Hamstring Leg Curl',
    machineId: 'leg-curl',
    machineName: fromMachine('leg-curl').name,
    category: 'Legs',
    targetMuscleGroup: 'Hamstrings (Biceps Femoris)',
    secondaryMuscles: ['Semitendinosus', 'Gastrocnemius'],
    description:
      'Seated knee-flexion isolation placing hamstrings in a lengthened position for strong hypertrophy.',
    instructions: fromMachine('leg-curl').instructions,
    recommended: {
      sets: '4 sets (Pins 1–4)',
      reps: '8–12 reps',
      restSeconds: 90,
      tempo: '2-1-3',
      coachingNote: 'Keep hips pressed back into the seat and pull heels completely under the bench.',
    },
    resistanceCatalogueKg: fromMachine('leg-curl').resistanceCatalogueKg,
    minWeightKg: fromMachine('leg-curl').minWeightKg,
    maxWeightKg: fromMachine('leg-curl').maxWeightKg,
    incrementKg: fromMachine('leg-curl').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('leg-curl').imageUrl,
  },
  {
    id: 'ex-cable-ab-crunch',
    name: 'Weighted Cable Ab Crunch',
    machineId: 'cable-core-station',
    machineName: fromMachine('cable-core-station').name,
    category: 'Core',
    targetMuscleGroup: 'Rectus Abdominis',
    secondaryMuscles: ['External Obliques', 'Transverse Abdominis'],
    description:
      'Progressive weighted spinal flexion allowing measurable abdominal overload.',
    instructions: fromMachine('cable-core-station').instructions,
    recommended: {
      sets: '3–4 sets',
      reps: '12–18 reps',
      restSeconds: 60,
      tempo: '2-1-2',
      coachingNote: 'Curl your ribcage toward your pelvis rather than sitting back at the hips.',
    },
    resistanceCatalogueKg: fromMachine('cable-core-station').resistanceCatalogueKg,
    minWeightKg: fromMachine('cable-core-station').minWeightKg,
    maxWeightKg: fromMachine('cable-core-station').maxWeightKg,
    incrementKg: fromMachine('cable-core-station').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('cable-core-station').imageUrl,
  },
  {
    id: 'ex-cable-woodchopper',
    name: 'Rotational Cable Woodchopper',
    machineId: 'cable-core-station',
    machineName: fromMachine('cable-core-station').name,
    category: 'Core',
    targetMuscleGroup: 'Internal & External Obliques',
    secondaryMuscles: ['Transverse Abdominis', 'Serratus Anterior'],
    description:
      'Diagonal core rotation drill developing torso stability and athletic rotational power.',
    instructions: [
      'Stand perpendicular to the cable tower holding a single D-handle with extended arms.',
      'Pivot your trailing foot slightly while bracing hips and glutes.',
      'Rotate torso smoothly across your midline in a controlled diagonal arc.',
      'Resist rotational snap-back on the eccentric return.',
    ],
    recommended: {
      sets: '3 sets per side',
      reps: '10–12 reps',
      restSeconds: 60,
      tempo: '2-1-2',
      coachingNote: 'Initiate the rotation from your trunk while keeping arms relatively straight.',
    },
    resistanceCatalogueKg: fromMachine('cable-core-station').resistanceCatalogueKg,
    minWeightKg: fromMachine('cable-core-station').minWeightKg,
    maxWeightKg: fromMachine('cable-core-station').maxWeightKg,
    incrementKg: fromMachine('cable-core-station').incrementKg,
    availablePins: 4,
    imageUrl: fromMachine('cable-core-station').imageUrl,
  },
];

export function getExerciseById(exerciseId: string): Exercise | undefined {
  return EXERCISE_CATALOGUE.find((ex) => ex.id === exerciseId);
}

export function getExercisesForMachine(machineId: string): Exercise[] {
  return EXERCISE_CATALOGUE.filter((ex) => ex.machineId === machineId);
}

export function getDefaultExerciseForMachine(machineId: string): Exercise {
  return (
    EXERCISE_CATALOGUE.find((ex) => ex.machineId === machineId) ??
    EXERCISE_CATALOGUE[0]
  );
}

export function getCategoryCountMap(): Record<'All' | MuscleCategory, number> {
  const counts: Record<'All' | MuscleCategory, number> = {
    All: EXERCISE_CATALOGUE.length,
    Back: 0,
    Chest: 0,
    Shoulders: 0,
    Biceps: 0,
    Triceps: 0,
    Legs: 0,
    Core: 0,
  };
  for (const ex of EXERCISE_CATALOGUE) {
    counts[ex.category] += 1;
  }
  return counts;
}

export { MACHINE_CATALOGUE };
