import { Machine, MuscleCategory, SelectorPinConfig } from '../types';

const chestPressImg = '/images/machine_chest_press_1795085143371.jpg';
const latPulldownImg = '/images/machine_lat_pulldown_1795085143429.jpg';
const legExtensionImg = '/images/machine_leg_extension_1795085144269.jpg';
const shoulderRowImg = '/images/machine_shoulder_row_1795085144401.jpg';
const studioHeroImg = '/images/smartgym_hero_studio_1795085143685.jpg';

export const MUSCLE_CATEGORIES: ReadonlyArray<'All' | MuscleCategory> = [
  'All',
  'Back',
  'Chest',
  'Shoulders',
  'Biceps',
  'Triceps',
  'Legs',
  'Core',
];

export function normalizeMuscleCategory(raw: string | undefined | null): MuscleCategory {
  switch (raw) {
    case 'Back':
    case 'Chest':
    case 'Shoulders':
    case 'Biceps':
    case 'Triceps':
    case 'Legs':
    case 'Core':
      return raw;
    case 'Arms':
      return 'Biceps';
    default:
      return 'Back';
  }
}

export const MACHINE_CATALOGUE: ReadonlyArray<Machine> = [
  {
    id: 'lat-pulldown',
    name: 'Lat Pulldown',
    category: 'Back',
    targetMuscles: ['Latissimus Dorsi', 'Teres Major'],
    secondaryMuscles: ['Biceps Brachii', 'Rhomboids', 'Posterior Deltoid'],
    shortDescription:
      'Vertical overhead cable pull engineered for upper-back width and controlled eccentric loading.',
    fullDescription:
      'The SmartGym Lat Pulldown pairs a precision dual-rail weight stack with four automated ESP32-C3 selector pins, allowing seamless drop sets and progressive overload across four pre-programmed resistance tiers.',
    instructions: [
      'Adjust the thigh support pad so your knees lock securely without lifting during the pull.',
      'Grip the overhead bar slightly wider than shoulder width with palms facing forward.',
      'Depress your shoulder blades and pull the bar smoothly toward your upper chest.',
      'Pause briefly at peak contraction, then return the bar under control to full overhead extension.',
    ],
    imageUrl: latPulldownImg,
    resistanceCatalogueKg: [
      10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100,
    ],
    minWeightKg: 10,
    maxWeightKg: 100,
    incrementKg: 5,
    controllerModel: 'ESP32-C3 Quad-Pin Actuator',
    pinCount: 4,
  },
  {
    id: 'seated-row',
    name: 'Seated Row',
    category: 'Back',
    targetMuscles: ['Rhomboids', 'Middle Trapezius'],
    secondaryMuscles: ['Latissimus Dorsi', 'Biceps Brachii', 'Erector Spinae'],
    shortDescription:
      'Horizontal cable row station targeting mid-back thickness, scapular retraction, and posture.',
    fullDescription:
      'Built for balanced horizontal pulling mechanics, the Seated Row uses independent four-pin resistance staging so you can transition smoothly between heavy strength pulls and high-rep finishing sets.',
    instructions: [
      'Plant feet firmly on the angled footplates with a slight bend in the knees.',
      'Keep your torso upright and brace your core before initiating the pull.',
      'Drive elbows straight back past your torso while squeezing shoulder blades together.',
      'Extend arms forward with control without rounding your lower back.',
    ],
    imageUrl: shoulderRowImg,
    resistanceCatalogueKg: [
      10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110,
    ],
    minWeightKg: 10,
    maxWeightKg: 110,
    incrementKg: 5,
    controllerModel: 'ESP32-C3 Quad-Pin Actuator',
    pinCount: 4,
  },
  {
    id: 'chest-press',
    name: 'Chest Press',
    category: 'Chest',
    targetMuscles: ['Pectoralis Major', 'Anterior Deltoid'],
    secondaryMuscles: ['Triceps Brachii', 'Serratus Anterior'],
    shortDescription:
      'Converging horizontal press machine delivering consistent chest tension with zero barbell setup.',
    fullDescription:
      'Designed around a natural converging press arc, the SmartGym Chest Press enables instant pin-based load progression from warm-up sets to peak mechanical tension without leaving the seat.',
    instructions: [
      'Set seat height so the handles align with the mid-chest line.',
      'Retract shoulder blades firmly into the backrest and plant feet flat on the floor.',
      'Press handles forward smoothly until arms are just shy of full elbow lockout.',
      'Lower the weight stack with a controlled two-second eccentric phase.',
    ],
    imageUrl: chestPressImg,
    resistanceCatalogueKg: [
      12.5, 17.5, 22.5, 27.5, 32.5, 37.5, 42.5, 47.5, 52.5, 57.5, 62.5, 67.5, 72.5, 77.5, 82.5,
      87.5, 92.5,
    ],
    minWeightKg: 12.5,
    maxWeightKg: 92.5,
    incrementKg: 5,
    controllerModel: 'ESP32-C3 Quad-Pin Actuator',
    pinCount: 4,
  },
  {
    id: 'incline-cable-fly',
    name: 'Incline Cable Fly',
    category: 'Chest',
    targetMuscles: ['Upper Pectoralis Major', 'Clavicular Head'],
    secondaryMuscles: ['Anterior Deltoid', 'Biceps Short Head'],
    shortDescription:
      'Dual-pulley upper-chest isolation station with fine 2.5 kg micro-increments.',
    fullDescription:
      'Equipped with a finer resistance stack for isolation biomechanics, the Incline Cable Fly supports four-pin ascending or descending fly sequences tailored to hypertrophy training.',
    instructions: [
      'Position the bench at a 30-degree incline centered between both pulley towers.',
      'Grab both D-handles with a slight fixed bend in the elbows.',
      'Sweep arms upward and inward in a wide arc until hands meet above upper chest.',
      'Open arms slowly back to a deep chest stretch while maintaining elbow angle.',
    ],
    imageUrl: studioHeroImg,
    resistanceCatalogueKg: [
      5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 35, 40, 45, 50,
    ],
    minWeightKg: 5,
    maxWeightKg: 50,
    incrementKg: 2.5,
    controllerModel: 'ESP32-C3 Quad-Pin Actuator',
    pinCount: 4,
  },
  {
    id: 'shoulder-press',
    name: 'Shoulder Press',
    category: 'Shoulders',
    targetMuscles: ['Anterior Deltoid', 'Lateral Deltoid'],
    secondaryMuscles: ['Triceps Brachii', 'Upper Trapezius'],
    shortDescription:
      'Guided overhead press machine supporting controlled vertical pushing and multi-pin pyramid sets.',
    fullDescription:
      'Engineered to stabilize the torso during overhead pressing, the SmartGym Shoulder Press integrates four selectable resistance pins so lifters can automate warm-up-to-working-weight transitions.',
    instructions: [
      'Adjust the seat so handles sit just above shoulder level at the bottom position.',
      'Brace your core and keep your head neutral against the pad.',
      'Press smoothly overhead without arching the lumbar spine.',
      'Lower back to starting height under continuous muscular control.',
    ],
    imageUrl: shoulderRowImg,
    resistanceCatalogueKg: [
      7.5, 12.5, 17.5, 22.5, 27.5, 32.5, 37.5, 42.5, 47.5, 52.5, 57.5, 62.5, 67.5, 72.5, 77.5,
    ],
    minWeightKg: 7.5,
    maxWeightKg: 77.5,
    incrementKg: 5,
    controllerModel: 'ESP32-C3 Quad-Pin Actuator',
    pinCount: 4,
  },
  {
    id: 'cable-bicep-curl',
    name: 'Cable Bicep Curl',
    category: 'Biceps',
    targetMuscles: ['Biceps Brachii', 'Brachialis'],
    secondaryMuscles: ['Brachioradialis', 'Forearm Flexors'],
    shortDescription:
      'Constant-tension low-pulley arm station calibrated with 2.5 kg incremental resistance.',
    fullDescription:
      'Delivers uniform torque throughout the entire elbow flexion curve. Ideal for mechanical drop sets using SmartGym four-pin automated resistance changes.',
    instructions: [
      'Stand upright facing the low pulley with elbows pinned close to your sides.',
      'Hold the straight or EZ attachment with an underhand supinated grip.',
      'Curl the bar upward toward your shoulders without swinging your torso.',
      'Squeeze at the top for one beat before lowering smoothly to full extension.',
    ],
    imageUrl: studioHeroImg,
    resistanceCatalogueKg: [
      5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 32.5, 35, 40, 45,
    ],
    minWeightKg: 5,
    maxWeightKg: 45,
    incrementKg: 2.5,
    controllerModel: 'ESP32-C3 Quad-Pin Actuator',
    pinCount: 4,
  },
  {
    id: 'cable-tricep-station',
    name: 'Cable Tricep Station',
    category: 'Triceps',
    targetMuscles: ['Triceps Lateral Head', 'Triceps Long Head'],
    secondaryMuscles: ['Medial Head', 'Anconeus', 'Anterior Core'],
    shortDescription:
      'High-pulley elbow extension station built for triceps pushdowns and overhead extensions.',
    fullDescription:
      'A high-ratio adjustable pulley station calibrated in 2.5 kg increments for smooth elbow lockout loading and strict triceps isolation across four selector pins.',
    instructions: [
      'Adjust the pulley to the upper lock setting for pushdowns or mid-low for overhead rope extensions.',
      'Pin your upper arms beside your torso and stabilize your shoulders downward.',
      'Extend your elbows smoothly to full triceps contraction without flaring elbows.',
      'Control the return until forearms reach parallel or full overhead stretch.',
    ],
    imageUrl: latPulldownImg,
    resistanceCatalogueKg: [
      5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 27.5, 30, 35, 40, 45, 50, 55,
    ],
    minWeightKg: 5,
    maxWeightKg: 55,
    incrementKg: 2.5,
    controllerModel: 'ESP32-C3 Quad-Pin Actuator',
    pinCount: 4,
  },
  {
    id: 'leg-extension',
    name: 'Leg Extension',
    category: 'Legs',
    targetMuscles: ['Quadriceps', 'Rectus Femoris'],
    secondaryMuscles: ['Vastus Lateralis', 'Vastus Medialis'],
    shortDescription:
      'Isolated knee-extension machine with contoured shin pad and high-capacity weight stack.',
    fullDescription:
      'Built for targeted quadriceps development and knee-joint stability work, featuring a 120 kg heavy stack and four-pin electronic load staging.',
    instructions: [
      'Align your knee joint axis directly with the machine pivot cam.',
      'Position the lower roller pad comfortably above the ankle joint.',
      'Extend both legs smoothly until knees reach near-lockout.',
      'Control the descent back to 90 degrees without letting plates slam.',
    ],
    imageUrl: legExtensionImg,
    resistanceCatalogueKg: [
      15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 110, 120,
    ],
    minWeightKg: 15,
    maxWeightKg: 120,
    incrementKg: 5,
    controllerModel: 'ESP32-C3 Quad-Pin Actuator',
    pinCount: 4,
  },
  {
    id: 'leg-curl',
    name: 'Leg Curl',
    category: 'Legs',
    targetMuscles: ['Hamstrings', 'Biceps Femoris'],
    secondaryMuscles: ['Semitendinosus', 'Gastrocnemius'],
    shortDescription:
      'Seated hamstring curl machine engineered for posterior chain balance and knee flexion strength.',
    fullDescription:
      'Provides locked-in pelvic stability via an adjustable lap bolster while automating progressive or drop-set pin transitions across four independent stages.',
    instructions: [
      'Adjust the backrest so knees align with the rotational pivot point.',
      'Secure the lap pad snug over your lower thighs and place heels on the roller.',
      'Curl legs downward and back as far as mobility permits.',
      'Return smoothly to the starting extended position under tension.',
    ],
    imageUrl: legExtensionImg,
    resistanceCatalogueKg: [
      10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100,
    ],
    minWeightKg: 10,
    maxWeightKg: 100,
    incrementKg: 5,
    controllerModel: 'ESP32-C3 Quad-Pin Actuator',
    pinCount: 4,
  },
  {
    id: 'cable-core-station',
    name: 'Ab Crunch & Core Station',
    category: 'Core',
    targetMuscles: ['Rectus Abdominis', 'Obliques'],
    secondaryMuscles: ['Transverse Abdominis', 'Serratus Anterior'],
    shortDescription:
      'Weighted spinal flexion and rotational cable station engineered for progressive abdominal loading.',
    fullDescription:
      'Replaces unmeasured bodyweight ab work with calibrated 2.5–5 kg cable resistance across four pins, letting athletes progress core hypertrophy and anti-rotation strength measurably.',
    instructions: [
      'Kneel or seat firmly below the overhead rope anchor with hips stabilized.',
      'Anchor hands near temples or shoulder line and keep hips stationary throughout.',
      'Flex the spine ribs-to-pelvis smoothly while exhaling at peak contraction.',
      'Return upright slowly under tension without relaxing the abdominal wall.',
    ],
    imageUrl: studioHeroImg,
    resistanceCatalogueKg: [
      7.5, 10, 12.5, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70,
    ],
    minWeightKg: 7.5,
    maxWeightKg: 70,
    incrementKg: 2.5,
    controllerModel: 'ESP32-C3 Quad-Pin Actuator',
    pinCount: 4,
  },
];

export const DEFAULT_LAT_PULLDOWN_PINS: [
  SelectorPinConfig,
  SelectorPinConfig,
  SelectorPinConfig,
  SelectorPinConfig,
] = [
  { pinNumber: 1, enabled: true, weightKg: 20, targetReps: 5 },
  { pinNumber: 2, enabled: true, weightKg: 25, targetReps: 5 },
  { pinNumber: 3, enabled: true, weightKg: 30, targetReps: 8 },
  { pinNumber: 4, enabled: true, weightKg: 35, targetReps: 8 },
];

export function getMachineById(machineId: string): Machine | undefined {
  return MACHINE_CATALOGUE.find((m) => m.id === machineId);
}
