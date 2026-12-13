/** 7-segment displays and the BCD decoders that drive them. */

export const SEGMENTS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const
export type Seg = (typeof SEGMENTS)[number] | 'dp'

/**
 * Pinout of a common single-digit 0.56" display (5161AS cathode / 5161BS anode):
 * bottom row 1-5 = e d COM c DP, top row 10-6 = g f COM a b. Pins 3 and 8 are joined inside.
 */
export const SEG7_PINS: Record<Seg, string> = { e: '1', d: '2', c: '4', dp: '5', b: '6', a: '7', f: '9', g: '10' }
export const SEG7_COMMON = ['3', '8']

/** segments lit by a 7447 / 7448 for each 4-bit value; 6 and 9 have no tails, 10-14 are the datasheet's odd shapes, 15 is blank */
export const DECODER_DIGITS: string[] = [
  'abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg',
  'deg', 'cdg', 'bfg', 'adfg', 'defg', '',
]

/** what a person would read on the display */
const SHAPES: Record<string, string> = {
  abcdef: '0', bc: '1', abdeg: '2', abcdg: '3', bcfg: '4', acdfg: '5', acdefg: '6', cdefg: '6', abc: '7', abcdefg: '8', abcdfg: '9', abcfg: '9',
  abcefg: 'A', adef: 'C', bcdeg: 'd', adefg: 'E', aefg: 'F', '': ' ',
}
export function readDigit(lit: Iterable<string>): string {
  const key = SEGMENTS.filter((s) => [...lit].includes(s)).join('')
  return SHAPES[key] ?? '?'
}

/** segment bars of one digit, centre and size in a 1 × 2 box centred on the origin (y down) */
export const SEG_BARS: Record<Seg, { x: number; y: number; w: number; h: number }> = {
  a: { x: 0, y: -1, w: 0.78, h: 0.16 },
  b: { x: 0.5, y: -0.5, w: 0.16, h: 0.78 },
  c: { x: 0.5, y: 0.5, w: 0.16, h: 0.78 },
  d: { x: 0, y: 1, w: 0.78, h: 0.16 },
  e: { x: -0.5, y: 0.5, w: 0.16, h: 0.78 },
  f: { x: -0.5, y: -0.5, w: 0.16, h: 0.78 },
  g: { x: 0, y: 0, w: 0.78, h: 0.16 },
  dp: { x: 0.78, y: 1, w: 0.16, h: 0.16 },
}
