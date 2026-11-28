import { describe, expect, it } from 'vitest'
import { dataCost, lightUrl } from '../CurriculumMap'

describe('lightUrl', () => {
  it('sends Wikipedia to the mobile site, keeping path and fragment', () => {
    expect(lightUrl('https://en.wikipedia.org/wiki/Newton%27s_laws_of_motion#First_law')).toBe('https://en.m.wikipedia.org/wiki/Newton%27s_laws_of_motion#First_law')
    expect(lightUrl('https://bn.wikipedia.org/wiki/%E0%A6%AC%E0%A6%B2')).toBe('https://bn.m.wikipedia.org/wiki/%E0%A6%AC%E0%A6%B2')
  })
  it('leaves already-mobile, other hosts and garbage alone', () => {
    expect(lightUrl('https://en.m.wikipedia.org/wiki/X')).toBe('https://en.m.wikipedia.org/wiki/X')
    expect(lightUrl('https://phet.colorado.edu/sims/html/forces-and-motion-basics/latest/forces-and-motion-basics_all.html')).toContain('phet.colorado.edu')
    expect(lightUrl('https://evilwikipedia.org/x')).toBe('https://evilwikipedia.org/x')
    expect(lightUrl('not a url')).toBe('not a url')
  })
})

describe('dataCost', () => {
  it('flags PhET as heavy and text as light', () => {
    expect(dataCost('phet', true).heavy).toBe(true)
    expect(dataCost('wikipedia', true)).toEqual({ label: 'লেখা · হালকা', heavy: false })
  })
})
