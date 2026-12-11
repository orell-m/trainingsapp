/**
 * Von Hand geprüfte Muskelzuteilungen einzelner Übungen. Ein Eintrag ersetzt Haupt-, Neben- und
 * leicht beteiligte Muskeln der Datenbank vollständig; die Aufteilungsregel aus muscleTiers.ts gilt
 * dann nicht. Die Muskelgruppe der Übung ergibt sich aus dem ersten Hauptmuskel.
 *
 * Quellen: EMG- und Hypertrophie-Studien (u. a. Kubo 2019 zu Kniebeugen). Von Hand gepflegt.
 * Schlüssel wie in der Datenbank, dazu delt-front, delt-side, delt-rear und rotator cuff.
 */

export interface MuscleAssignment {
  /** Zählt 1. */
  primary: string[]
  /** Stark beteiligt, zählt 0.5. */
  secondary: string[]
  /** Leicht, aber messbar beteiligt, zählt 0.25 (nur hier, nicht bei der automatischen Aufteilung). */
  minor?: string[]
  /** Kaum oder nachweislich nicht beteiligt (z. B. Beinbeuger bei Kniebeugen), zählt 0. */
  tertiary: string[]
}

/** Gleiche Zuteilung für mehrere Übungen. */
const same = (ids: string[], a: MuscleAssignment): [string, MuscleAssignment][] => ids.map((id) => [id, a])

export const MUSCLE_OVERRIDES: Record<string, MuscleAssignment> = Object.fromEntries([
  // Schulterdrücken
  ...same(
    [
      'Alternating_Cable_Shoulder_Press',
      'Anti-Gravity_Press',
      'Arnold_Dumbbell_Press',
      'Barbell_Shoulder_Press',
      'Bradford_Rocky_Presses',
      'Cable_Shoulder_Press',
      'Dumbbell_One-Arm_Shoulder_Press',
      'Dumbbell_Shoulder_Press',
      'Handstand_Push-Ups',
      'Leverage_Shoulder_Press',
      'Machine_Shoulder_Military_Press',
      'Seated_Barbell_Military_Press',
      'Seated_Cable_Shoulder_Press',
      'Seated_Dumbbell_Press',
      'Shoulder_Press_-_With_Bands',
      'Smith_Machine_Overhead_Shoulder_Press',
      'Standing_Alternating_Dumbbell_Press',
      'Standing_Barbell_Press_Behind_Neck',
      'Standing_Bradford_Press',
      'Standing_Dumbbell_Press',
      'Standing_Military_Press',
      'Standing_Palm-In_One-Arm_Dumbbell_Press',
      'Standing_Palms-In_Dumbbell_Press',
      'See-Saw_Press_Alternating_Side_Press',
    ],
    { primary: ['delt-front'], secondary: ['delt-side', 'triceps'], tertiary: ['traps'] },
  ),

  // Aufrechtes Rudern
  ...same(
    [
      'Upright_Barbell_Row',
      'Upright_Cable_Row',
      'Upright_Row_-_With_Bands',
      'Smith_Machine_Upright_Row',
      'Standing_Dumbbell_Upright_Row',
      'Dumbbell_One-Arm_Upright_Row',
      'Smith_Machine_One-Arm_Upright_Row',
    ],
    { primary: ['delt-side'], secondary: ['traps'], tertiary: ['biceps'] },
  ),

  // Weitere Schulter
  ...same(['Side_Laterals_to_Front_Raise'], { primary: ['delt-side'], secondary: ['delt-front'], tertiary: ['traps'] }),
  ...same(['Face_Pull'], { primary: ['delt-rear'], secondary: ['middle back', 'traps'], tertiary: [] }),
  ...same(['Cuban_Press'], { primary: ['rotator cuff'], secondary: ['delt-rear', 'delt-side'], tertiary: ['traps'] }),
  ...same(
    [
      'External_Rotation',
      'External_Rotation_with_Band',
      'External_Rotation_with_Cable',
      'Cable_Internal_Rotation',
      'Internal_Rotation_with_Band',
    ],
    { primary: ['rotator cuff'], secondary: [], tertiary: [] },
  ),
  ...same(['Push_Up_to_Side_Plank'], {
    primary: ['chest'],
    secondary: ['delt-front', 'triceps'],
    tertiary: ['abdominals'],
  }),
  ...same(['Incline_Push-Up_Reverse_Grip'], {
    primary: ['chest'],
    secondary: ['delt-front', 'triceps'],
    tertiary: ['abdominals'],
  }),

  // Brust / Trizeps
  ...same(['Bench_Press_-_Powerlifting', 'Bench_Press_with_Chains'], {
    primary: ['chest'],
    secondary: ['triceps', 'delt-front'],
    tertiary: ['lats', 'forearms'],
  }),
  ...same(['Floor_Press', 'Floor_Press_with_Chains', 'Dumbbell_Floor_Press', 'One_Arm_Floor_Press'], {
    primary: ['chest'],
    secondary: ['triceps', 'delt-front'],
    tertiary: [],
  }),
  ...same(
    [
      'Close-Grip_Barbell_Bench_Press',
      'Close-Grip_Dumbbell_Press',
      'Close-Grip_EZ-Bar_Press',
      'Smith_Machine_Close-Grip_Bench_Press',
    ],
    { primary: ['triceps', 'chest'], secondary: ['delt-front'], tertiary: [] },
  ),
  ...same(['Reverse_Band_Bench_Press'], {
    primary: ['triceps'],
    secondary: ['chest', 'delt-front'],
    tertiary: ['forearms', 'lats'],
  }),
  ...same(['Reverse_Triceps_Bench_Press'], { primary: ['triceps'], secondary: ['chest', 'delt-front'], tertiary: [] }),
  ...same(
    [
      'Lying_Dumbbell_Tricep_Extension',
      'Standing_One-Arm_Dumbbell_Triceps_Extension',
      'Standing_Low-Pulley_One-Arm_Triceps_Extension',
      'Standing_Bent-Over_One-Arm_Dumbbell_Triceps_Extension',
      'Standing_Overhead_Barbell_Triceps_Extension',
    ],
    { primary: ['triceps'], secondary: [], tertiary: [] },
  ),

  // Kniebeugen
  ...same(
    [
      'Barbell_Squat',
      'Barbell_Full_Squat',
      'Front_Barbell_Squat',
      'Front_Squat_Clean_Grip',
      'Box_Squat',
      'Smith_Machine_Squat',
      'Dumbbell_Squat',
      'Goblet_Squat',
      'Zercher_Squats',
      'Narrow_Stance_Squats',
      'Wide_Stance_Barbell_Squat',
      'Plie_Dumbbell_Squat',
    ],
    { primary: ['quadriceps'], secondary: ['glutes', 'adductors'], tertiary: ['lower back', 'hamstrings'] },
  ),

  // Maschinen und einbeinig
  ...same(
    [
      'Hack_Squat',
      'Narrow_Stance_Hack_Squats',
      'Leg_Press',
      'Narrow_Stance_Leg_Press',
      'Smith_Machine_Leg_Press',
      'Barbell_Lunge',
      'Dumbbell_Lunges',
      'Barbell_Walking_Lunge',
      'Bodyweight_Walking_Lunge',
      'Dumbbell_Rear_Lunge',
      'Split_Squat_with_Dumbbells',
      'Smith_Single-Leg_Split_Squat',
      'Barbell_Step_Ups',
      'Dumbbell_Step_Ups',
    ],
    { primary: ['quadriceps'], secondary: ['glutes', 'adductors'], tertiary: ['hamstrings'] },
  ),
  ...same(['Barbell_Hack_Squat'], {
    primary: ['quadriceps'],
    secondary: ['glutes', 'adductors'],
    tertiary: ['hamstrings', 'forearms'],
  }),
  ...same(['Weighted_Sissy_Squat'], { primary: ['quadriceps'], secondary: [], tertiary: [] }),

  // Hüftstreckung
  ...same(
    ['Barbell_Deadlift', 'Deficit_Deadlift', 'Deadlift_with_Bands', 'Deadlift_with_Chains', 'Reverse_Band_Deadlift'],
    {
      primary: ['glutes', 'lower back'],
      secondary: ['hamstrings', 'adductors', 'quadriceps', 'traps'],
      tertiary: ['forearms', 'lats', 'middle back'],
    },
  ),
  ...same(['Sumo_Deadlift', 'Sumo_Deadlift_with_Bands', 'Sumo_Deadlift_with_Chains', 'Reverse_Band_Sumo_Deadlift'], {
    primary: ['glutes', 'adductors'],
    secondary: ['quadriceps', 'lower back', 'hamstrings'],
    tertiary: ['traps', 'forearms'],
  }),
  ...same(['Trap_Bar_Deadlift'], {
    primary: ['quadriceps', 'glutes'],
    secondary: ['hamstrings', 'lower back', 'adductors'],
    tertiary: ['traps', 'forearms'],
  }),
  ...same(['Rack_Pulls', 'Rack_Pull_with_Bands'], {
    primary: ['lower back', 'glutes'],
    secondary: ['traps', 'hamstrings'],
    tertiary: ['forearms', 'middle back'],
  }),
  ...same(
    [
      'Romanian_Deadlift',
      'Stiff-Legged_Barbell_Deadlift',
      'Stiff-Legged_Dumbbell_Deadlift',
      'Smith_Machine_Stiff-Legged_Deadlift',
    ],
    { primary: ['hamstrings'], secondary: ['glutes', 'lower back'], tertiary: ['adductors', 'forearms'] },
  ),
  ...same(['Stiff_Leg_Barbell_Good_Morning'], {
    primary: ['hamstrings'],
    secondary: ['glutes', 'lower back'],
    tertiary: [],
  }),
  ...same(['Hyperextensions_Back_Extensions', 'Hyperextensions_With_No_Hyperextension_Bench'], {
    primary: ['lower back'],
    secondary: ['glutes', 'hamstrings'],
    tertiary: [],
  }),
  ...same(['Barbell_Hip_Thrust', 'Barbell_Glute_Bridge'], {
    primary: ['glutes'],
    secondary: ['hamstrings'],
    tertiary: ['quadriceps', 'adductors'],
  }),
  ...same(['Reverse_Hyperextension'], { primary: ['glutes'], secondary: ['hamstrings'], tertiary: ['lower back'] }),
  ...same(['Cable_Hip_Adduction'], { primary: ['adductors'], secondary: [], tertiary: [] }),
  ...same(['Flutter_Kicks', 'Leg_Lift'], { primary: ['abdominals'], secondary: [], tertiary: [] }),

  // Rücken
  ...same(['One_Arm_Chin-Up', 'Mixed_Grip_Chin'], {
    primary: ['lats'],
    secondary: ['biceps', 'middle back'],
    tertiary: ['forearms'],
  }),
  ...same(['Side_To_Side_Chins'], {
    primary: ['lats'],
    secondary: ['biceps', 'middle back'],
    tertiary: ['delt-rear', 'forearms'],
  }),
  ...same(['Bent-Arm_Barbell_Pullover'], { primary: ['lats'], secondary: ['chest'], tertiary: ['triceps'] }),

  // Arme
  ...same(
    [
      'Hammer_Curls',
      'Alternate_Hammer_Curl',
      'Cable_Hammer_Curls_-_Rope_Attachment',
      'Incline_Hammer_Curls',
      'Cross_Body_Hammer_Curl',
      'Preacher_Hammer_Dumbbell_Curl',
    ],
    { primary: ['biceps'], secondary: ['forearms'], tertiary: [] },
  ),
  ...same(
    [
      'Reverse_Barbell_Curl',
      'Reverse_Cable_Curl',
      'Standing_Dumbbell_Reverse_Curl',
      'Reverse_Barbell_Preacher_Curls',
      'Reverse_Plate_Curls',
    ],
    { primary: ['forearms'], secondary: ['biceps'], tertiary: [] },
  ),

  // Core
  ...same(['Pallof_Press', 'Pallof_Press_With_Rotation'], { primary: ['abdominals'], secondary: [], tertiary: [] }),
])

/** Meldet im Dev-Modus Einträge, deren Übung es nicht gibt. */
export function checkOverrideIds(ids: Iterable<string>) {
  const known = new Set(ids)
  for (const id of Object.keys(MUSCLE_OVERRIDES))
    if (!known.has(id)) console.warn(`muscleOverrides: Übung «${id}» gibt es nicht.`)
}
