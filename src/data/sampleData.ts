// Built-in sample data, shown (labelled "נתוני דוגמה") until the user imports his real timetable.
// It comes from data/seed.example.json and is run through the same validation as any import,
// so a typo in that file fails loudly right here instead of showing a broken screen.
import seed from '../../data/seed.example.json'
import type { AppData } from '../domain/types'
import { parseAppData } from './validate'

const parsed = parseAppData({ ...seed, isSample: true })
if (!parsed.ok) {
  throw new Error(`Built-in sample data is invalid: ${parsed.errors.join('; ')}`)
}

export const SAMPLE_DATA: AppData = parsed.data
