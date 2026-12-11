/**
 * Von Hand geprüfte Muskelzuteilungen einzelner Übungen. Ein Eintrag ersetzt Haupt-, Neben- und
 * leicht beteiligte Muskeln der Datenbank vollständig; die Aufteilungsregel aus muscleTiers.ts gilt
 * dann nicht. Die Muskelgruppe der Übung ergibt sich aus dem ersten Hauptmuskel.
 *
 * Stufen: primary 1, secondary 0.5, minor 0.25, tertiary 0 (wird angezeigt, zählt nicht).
 * Quellen: Hypertrophie- und EMG-Studien, u. a. Yasuda 2011 (Bankdrücken: Trizeps wächst gut halb so
 * stark wie die Brust), Mannarino 2021 (Rudern: Bizeps halb so stark wie bei Curls), Kubo 2019
 * (Kniebeugen: Beinbeuger wachsen nicht, tiefe Kniebeugen trainieren das Gesäss), Brandão 2020
 * (langer Trizepskopf braucht Überkopf- bzw. Streckübungen). Unterer Rücken und Adduktoren behalten
 * ihre bisherige Stufe, wo die Soll-Tabelle sie nicht nennt. Von Hand gepflegt.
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
    { primary: ['delt-front'], secondary: ['triceps'], minor: ['delt-side'], tertiary: ['traps'] },
  ),

  // Seitheben
  ...same(
    [
      'Cable_Seated_Lateral_Raise',
      'Lateral_Raise_-_With_Bands',
      'Lying_One-Arm_Lateral_Raise',
      'One-Arm_Incline_Lateral_Raise',
      'One-Arm_Side_Laterals',
      'Seated_Side_Lateral_Raise',
      'Side_Lateral_Raise',
      'Standing_Low-Pulley_Deltoid_Raise',
    ],
    { primary: ['delt-side'], secondary: [], minor: ['traps'], tertiary: [] },
  ),

  // Reverse Flys und Face Pulls
  ...same(
    [
      'Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench',
      'Bent_Over_Low-Pulley_Side_Lateral',
      'Cable_Rear_Delt_Fly',
      'Dumbbell_Lying_One-Arm_Rear_Lateral_Raise',
      'Dumbbell_Lying_Rear_Lateral_Raise',
      'Face_Pull',
      'Lying_Rear_Delt_Raise',
      'Reverse_Flyes',
      'Reverse_Flyes_With_External_Rotation',
      'Reverse_Machine_Flyes',
      'Seated_Bent-Over_Rear_Delt_Raise',
    ],
    { primary: ['delt-rear'], secondary: [], minor: ['traps'], tertiary: ['middle back'] },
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
    { primary: ['triceps'], secondary: ['chest', 'delt-front'], tertiary: [] },
  ),
  ...same(['Reverse_Band_Bench_Press'], {
    primary: ['triceps'],
    secondary: ['chest', 'delt-front'],
    tertiary: ['forearms', 'lats'],
  }),
  ...same(['Parallel_Bar_Dip', 'Ring_Dips'], {
    primary: ['chest'],
    secondary: ['triceps', 'delt-front'],
    tertiary: [],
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
  ...same(['Hack_Squat', 'Narrow_Stance_Hack_Squats'], {
    primary: ['quadriceps'],
    secondary: ['glutes', 'adductors'],
    tertiary: ['hamstrings'],
  }),
  ...same(['Leg_Press', 'Narrow_Stance_Leg_Press', 'Smith_Machine_Leg_Press'], {
    primary: ['quadriceps'],
    secondary: [],
    minor: ['glutes'],
    tertiary: ['adductors', 'hamstrings'],
  }),
  ...same(
    [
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
    { primary: ['quadriceps'], secondary: ['glutes'], tertiary: ['adductors', 'hamstrings'] },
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
      secondary: ['hamstrings', 'adductors'],
      minor: ['quadriceps', 'traps', 'forearms'],
      tertiary: ['lats', 'middle back'],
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
      'Romanian_Deadlift_from_Deficit',
      'Stiff-Legged_Barbell_Deadlift',
      'Stiff-Legged_Dumbbell_Deadlift',
      'Smith_Machine_Stiff-Legged_Deadlift',
    ],
    {
      primary: ['hamstrings'],
      secondary: ['glutes', 'lower back'],
      minor: ['traps', 'forearms'],
      tertiary: ['adductors'],
    },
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
  ...same(
    [
      'Barbell_Hip_Thrust',
      'Barbell_Glute_Bridge',
      'Butt_Lift_Bridge',
      'Single_Leg_Glute_Bridge',
      'Physioball_Hip_Bridge',
    ],
    { primary: ['glutes'], secondary: [], minor: ['hamstrings'], tertiary: ['quadriceps', 'adductors'] },
  ),
  // Beinbeuger isoliert
  ...same(['Ball_Leg_Curl', 'Glute_Ham_Raise'], {
    primary: ['hamstrings'],
    secondary: [],
    tertiary: ['glutes', 'calves'],
  }),
  ...same(['Natural_Glute_Ham_Raise'], { primary: ['hamstrings'], secondary: ['lower back'], tertiary: ['glutes'] }),
  ...same(['Reverse_Hyperextension'], { primary: ['glutes'], secondary: ['hamstrings'], tertiary: ['lower back'] }),
  ...same(['Cable_Hip_Adduction'], { primary: ['adductors'], secondary: [], tertiary: [] }),
  ...same(['Flutter_Kicks', 'Leg_Lift'], { primary: ['abdominals'], secondary: [], tertiary: [] }),
  ...same(['Hanging_Leg_Raise', 'Hanging_Pike'], {
    primary: ['abdominals'],
    secondary: [],
    minor: ['forearms'],
    tertiary: [],
  }),

  // Rücken
  // Klimmzüge und Latziehen
  ...same(
    [
      'Pullups',
      'Chin-Up',
      'Band_Assisted_Pull-Up',
      'Close-Grip_Front_Lat_Pulldown',
      'Full_Range-Of-Motion_Lat_Pulldown',
      'Gironda_Sternum_Chins',
      'Mixed_Grip_Chin',
      'One_Arm_Chin-Up',
      'One_Arm_Lat_Pulldown',
      'Rocky_Pull-Ups_Pulldowns',
      'Side_To_Side_Chins',
      'Underhand_Cable_Pulldowns',
      'V-Bar_Pulldown',
      'V-Bar_Pullup',
      'Wide-Grip_Lat_Pulldown',
      'Wide-Grip_Pulldown_Behind_The_Neck',
      'Wide-Grip_Rear_Pull-Up',
    ],
    { primary: ['lats'], secondary: ['biceps'], minor: ['delt-rear', 'forearms'], tertiary: ['middle back'] },
  ),
  ...same(['Muscle_Up', 'Kipping_Muscle_Up'], {
    primary: ['lats'],
    secondary: ['biceps', 'triceps'],
    minor: ['chest'],
    tertiary: ['middle back'],
  }),
  // Rudern: Hauptmuskel wie in der Datenbank (Oberer Rücken bzw. Latissimus)
  ...same(
    [
      'Bent_Over_Barbell_Row',
      'Bent_Over_One-Arm_Long_Bar_Row',
      'Bent_Over_Two-Arm_Long_Bar_Row',
      'Bent_Over_Two-Dumbbell_Row',
      'Bent_Over_Two-Dumbbell_Row_With_Palms_In',
      'Bodyweight_Mid_Row',
      'Dumbbell_Incline_Row',
      'Inverted_Row',
      'Inverted_Row_with_Straps',
      'Leverage_High_Row',
      'Lying_Cambered_Barbell_Row',
      'Lying_T-Bar_Row',
      'One-Arm_Dumbbell_Row',
      'One-Arm_Long_Bar_Row',
      'Reverse_Grip_Bent-Over_Rows',
      'Seated_Cable_Rows',
      'Seated_One-arm_Cable_Pulley_Rows',
      'Smith_Machine_Bent_Over_Row',
      'Straight_Bar_Bench_Mid_Rows',
      'Suspended_Row',
      'T-Bar_Row_with_Handle',
    ],
    { primary: ['middle back'], secondary: ['biceps', 'delt-rear', 'traps'], minor: ['forearms'], tertiary: ['lats'] },
  ),
  ...same(
    [
      'Elevated_Cable_Rows',
      'Kneeling_High_Pulley_Row',
      'Kneeling_Single-Arm_High_Pulley_Row',
      'Leverage_Iso_Row',
      'Shotgun_Row',
    ],
    { primary: ['lats'], secondary: ['biceps', 'delt-rear', 'traps'], minor: ['forearms'], tertiary: ['middle back'] },
  ),
  // Shrugs
  ...same(
    [
      'Barbell_Shrug',
      'Barbell_Shrug_Behind_The_Back',
      'Cable_Shrugs',
      'Calf-Machine_Shoulder_Shrug',
      'Dumbbell_Shrug',
      'Leverage_Shrug',
      'Smith_Machine_Behind_the_Back_Shrug',
    ],
    { primary: ['traps'], secondary: [], minor: ['forearms'], tertiary: [] },
  ),
  ...same(['Bent-Arm_Barbell_Pullover'], { primary: ['lats'], secondary: ['chest'], tertiary: ['triceps'] }),

  // Arme
  ...same(
    [
      'Alternate_Incline_Dumbbell_Curl',
      'Barbell_Curl',
      'Barbell_Curls_Lying_Against_An_Incline',
      'Cable_Preacher_Curl',
      'Close-Grip_EZ_Bar_Curl',
      'Close-Grip_EZ-Bar_Curl_with_Band',
      'Close-Grip_Standing_Barbell_Curl',
      'Concentration_Curls',
      'Drag_Curl',
      'Dumbbell_Alternate_Bicep_Curl',
      'Dumbbell_Bicep_Curl',
      'Dumbbell_Prone_Incline_Curl',
      'EZ-Bar_Curl',
      'Flexor_Incline_Dumbbell_Curls',
      'High_Cable_Curls',
      'Incline_Dumbbell_Curl',
      'Incline_Inner_Biceps_Curl',
      'Lying_Cable_Curl',
      'Lying_Close-Grip_Bar_Curl_On_High_Pulley',
      'Lying_High_Bench_Barbell_Curl',
      'Lying_Supine_Dumbbell_Curl',
      'Machine_Bicep_Curl',
      'Machine_Preacher_Curls',
      'One_Arm_Dumbbell_Preacher_Curl',
      'Overhead_Cable_Curl',
      'Preacher_Curl',
      'Seated_Close-Grip_Concentration_Barbell_Curl',
      'Seated_Dumbbell_Curl',
      'Seated_Dumbbell_Inner_Biceps_Curl',
      'Spider_Curl',
      'Standing_Biceps_Cable_Curl',
      'Standing_Concentration_Curl',
      'Standing_Inner-Biceps_Curl',
      'Standing_One-Arm_Cable_Curl',
      'Standing_One-Arm_Dumbbell_Curl_Over_Incline_Bench',
      'Two-Arm_Dumbbell_Preacher_Curl',
      'Wide-Grip_Standing_Barbell_Curl',
      'extra-bayesian-curl-cable',
    ],
    { primary: ['biceps'], secondary: [], minor: ['forearms'], tertiary: [] },
  ),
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
