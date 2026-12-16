import { t } from '../i18n'
import type { Exercise } from '../types'

/** Übungen, die in der free-exercise-db fehlen. Ohne Bild, mit eigener Anleitung. */
export const EXTRA_EXERCISES: Exercise[] = [
  {
    id: 'extra-bayesian-curl-cable',
    name: 'Bayesian Curl (Cable)',
    muscle: 'Bizeps',
    equipment: 'cable',
    category: 'strength',
    level: 'intermediate',
    primary: ['biceps'],
    secondary: ['forearms'],
    images: [],
    instructions: [
      t('Stelle den Kabelzug auf die unterste Position und befestige einen Einhandgriff. Stell dich mit dem Rücken zum Kabelzug und greife den Griff mit der Hand auf der Seite des Kabels.'),
      t('Mache einen Schritt nach vorne, sodass der Arm leicht hinter dem Körper gestreckt ist und du eine Dehnung im Bizeps spürst. Das ist die Ausgangsposition.'),
      t('Beuge den Ellbogen und führe den Griff kontrolliert Richtung Schulter. Der Ellbogen bleibt dabei hinter dem Oberkörper und bewegt sich möglichst nicht nach vorne.'),
      t('Spanne den Bizeps oben kurz an und senke das Gewicht dann langsam ab, bis der Arm wieder vollständig gestreckt ist.'),
      t('Wiederhole die gewünschte Anzahl Wiederholungen und wechsle dann die Seite.'),
    ],
  },
]
