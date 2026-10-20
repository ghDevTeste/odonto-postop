import type { CheckInForm } from '../types.ts'

export const EMPTY_CHECKIN: CheckInForm = {
  painLevel: 3,
  painTypes: [],
  evolution24h: 'estavel',
  swelling: 'leve',
  bleeding: 'ausente',
  paresthesia: [],
  fever: false,
  trismus: false,
  difficultySwallowing: false,
  medsTakenOnTime: true,
  notes: '',
}
