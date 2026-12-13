import { describe, expect, it } from 'vitest'
import { Builder } from '../data/builder'
import { placementError } from '../data/components'
import { EXAMPLES } from '../data/examples'
import { ICS, unitsOf } from '../data/ics'
import { DECODER_DIGITS, SEG7_PINS, SEGMENTS, readDigit } from '../data/sevenSeg'
import type { Circuit, Level } from '../data/types'
import { routeAll } from '../routing/router'
import { diagnose } from './diagnose'
import { simulate, simulateWithBurn } from './simulate'

const shows = (c: Circuit, label: string) => {
  const d = c.components.find((x) => x.type === 'seg7' && x.props.label === label)!
  const segs = simulate(c).comps[d.id].segments!
  return readDigit(Object.entries(segs).filter(([, i]) => i > 1e-3).map(([k]) => k))
}
const decode = (part: string, value: number, lt: Level = 1, bi: Level = 1, rbi: Level = 1) =>
  unitsOf(ICS[part]).map((u, i) => [SEGMENTS[i], u.evaluate([0, 1, 2, 3].map((b) => ((value >> b) & 1) as Level).concat([lt, bi, rbi]))] as const)

describe('7447 / 7448 decoders', () => {
  it('pinout matches the datasheet', () => {
    for (const part of ['7447', '7448']) {
      const d = ICS[part]
      expect([d.pinCount, d.vcc, d.gnd]).toEqual([16, 16, 8])
      expect(d.decoder!.inputs).toEqual([7, 1, 2, 6])
      expect([d.decoder!.lt, d.decoder!.bi, d.decoder!.rbi]).toEqual([3, 4, 5])
      expect(SEGMENTS.map((s) => d.decoder!.outputs[s])).toEqual([13, 12, 11, 10, 9, 15, 14])
    }
  })
  it.each(Array.from({ length: 16 }, (_, v) => v))('value %i', (v) => {
    const lit = decode('7448', v).filter(([, o]) => o === 1).map(([s]) => s).join('')
    expect(lit).toBe(DECODER_DIGITS[v])
    // 7447 pulls the same segments low and lets the rest go
    expect(decode('7447', v).map(([, o]) => o)).toEqual(decode('7448', v).map(([, o]) => (o === 1 ? 0 : 'Z')))
  })
  it('lamp test, blanking and ripple blanking', () => {
    expect(decode('7448', 5, 0).every(([, o]) => o === 1)).toBe(true)
    expect(decode('7448', 8, 1, 0).every(([, o]) => o === 0)).toBe(true)
    expect(decode('7448', 0, 1, 1, 0).every(([, o]) => o === 0)).toBe(true)
    expect(decode('7448', 3, 1, 1, 0).filter(([, o]) => o === 1).length).toBe(5)
    // control pins left open read as 1
    expect(decode('7448', 1, 'Z', 'Z', 'Z').filter(([, o]) => o === 1).map(([s]) => s).join('')).toBe('bc')
  })
})

describe('7-segment display', () => {
  /** 7448 → 330 Ω per segment → common-cathode display */
  const build = (value: number, withResistors = true) => {
    const b = new Builder()
    b.power()
    const u = b.ic('7448', 20)
    b.powerIC(u)
    ;[7, 1, 2, 6].forEach((p, i) => b.at('input', b.pin(u, p).replace(/^f/, 'j'), { on: !!((value >> i) & 1) }))
    const disp = b.place('seg7', 10, 0.5, { label: 'D' }) // pins in columns 40-44
    b.wire(b.pin(disp, '3').replace('h', 'j'), 'bn@44')
    SEGMENTS.forEach((s, i) => {
      const from = b.pin(u, { a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 }[s])
      const pin = b.pin(disp, SEG7_PINS[s])
      if (withResistors) {
        b.at('resistor', `a${50 + 2 * i}`, { ohms: 330, span: 1 })
        b.wire(from, `b${50 + 2 * i}`)
        b.wire(`b${51 + 2 * i}`, pin)
      } else b.wire(from, pin)
    })
    return b
  }
  it('rejects a display that does not straddle the channel', () => {
    const b = new Builder()
    expect(() => b.place('seg7', 0, -2.5)).toThrow()
  })
  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])('7448 shows %i with 9 mA per segment', (v) => {
    const b = build(v)
    expect(shows(b.c, 'D')).toBe(String(v))
    const d = b.c.components.find((x) => x.type === 'seg7')!
    const lit = Object.values(simulate(b.c).comps[d.id].segments!).filter((i) => i > 1e-3)
    for (const i of lit) expect(i * 1000).toBeCloseTo(9.09, 1)
    const { result, burned } = simulateWithBurn(b.c, {}, {})
    expect(diagnose(b.c, result, burned)).toEqual([])
  })
  it('burns segments without resistors and says to add one per segment', () => {
    const b = build(8, false)
    const { result, burned } = simulateWithBurn(b.c, {}, {})
    expect(Object.keys(burned).length).toBe(7)
    const p = diagnose(b.c, result, burned).find((x) => x.key.startsWith('burn:'))!
    expect(p.title).toMatch(/segment/)
    expect(p.fix[0]).toMatch(/each segment/)
  })
  it('warns when the common pin is on the wrong rail', () => {
    const b = new Builder()
    b.power()
    const d = b.place('seg7', 10, 0.5, { common: 'cathode' })
    b.wire(b.pin(d, '8').replace('d', 'a'), 'tp@43')
    const { result, burned } = simulateWithBurn(b.c, {}, {})
    expect(diagnose(b.c, result, burned).some((x) => x.key.startsWith('common:'))).toBe(true)
  })
})

describe('two-digit example', () => {
  const ex = EXAMPLES.find((e) => e.id === 'seg2')!
  const set = (c: Circuit, tens: number, ones: number): Circuit => ({
    ...c,
    components: c.components.map((x) => x.type !== 'dip4' ? x : {
      ...x, props: { ...x.props, switches: x.props.names!.map((n) => !!((n[0] === 'T' ? tens : ones) & Number(n.slice(1)))) },
    }),
  })
  it('is legal, clean, and tidily wired', () => {
    const c = ex.build()
    expect(c.boards).toBe(2)
    for (const x of c.components) expect(placementError(x, c)).toBeNull()
    expect([...routeAll(c).values()].filter((r) => !r.clean).length).toBe(0)
  })
  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])('shows %i on both digits, with no problems', (v) => {
    const c = set(ex.build(), v, 9 - v)
    expect(shows(c, 'Tens') + shows(c, 'Ones')).toBe(`${v}${9 - v}`)
    const { result, burned } = simulateWithBurn(c, {}, {})
    expect(diagnose(c, result, burned)).toEqual([])
  })
})
