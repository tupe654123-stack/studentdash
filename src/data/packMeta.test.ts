import { describe, expect, it } from 'vitest'
import { memoryStorage } from '../testing/memoryStorage'
import { loadPackDetails, PACK_META_KEY, savePackDetails, tidyPackDetails } from './packMeta'

const DETAILS = { institution: 'המכללה', track: 'מדעי המחשב', year: 2, term: 'b' } as const

describe('pack details', () => {
  it('come back as they were saved', () => {
    const storage = memoryStorage()
    savePackDetails(DETAILS, storage)
    expect(loadPackDetails(storage)).toEqual(DETAILS)
  })

  it('are empty when nothing, garbage or wrong values are saved', () => {
    const empty = loadPackDetails(memoryStorage())
    expect(empty).toMatchObject({ institution: '', track: '' })
    expect(loadPackDetails(memoryStorage({ [PACK_META_KEY]: 'garbage{' }))).toEqual(empty)
    expect(loadPackDetails(memoryStorage({ [PACK_META_KEY]: '{"institution":5,"year":77,"term":"x"}' }))).toEqual(empty)
  })

  it('lose stray spaces', () => {
    expect(tidyPackDetails({ ...DETAILS, track: ' מדעי   המחשב ' })).toEqual(DETAILS)
  })
})
