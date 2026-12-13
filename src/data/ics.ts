/**
 * Integrated-circuit catalogue. This is the ONLY place an IC is described:
 * the simulator, 3D renderer, schematic, pinout tooltip and truth table all
 * read from these entries. To add a 14-pin gate chip, add one entry.
 *
 * Chip coordinates: x runs along the body (pin 1 at -3 … pin 7 at +3),
 * y points from the pin 1–7 side (negative) to the pin 8–14 side (positive).
 */
import { DECODER_DIGITS, SEGMENTS } from './sevenSeg'
import type { Level } from './types'

export type GateType = 'NOT' | 'AND' | 'OR' | 'NAND' | 'NOR' | 'XOR' | 'XNOR'

export interface GateDef {
  inputs: number[]
  output: number
  /** centre of the gate symbol in chip coordinates */
  at: [number, number]
  /** +1: output points right, -1: output points left */
  face: 1 | -1
}

/** BCD to 7-segment decoder: pins of each input and output */
export interface DecoderDef {
  /** A (1s), B (2s), C (4s), D (8s) */
  inputs: [number, number, number, number]
  lt: number
  bi: number
  rbi: number
  outputs: Record<(typeof SEGMENTS)[number], number>
  /** 7447: a lit segment pulls its pin low (open collector); 7448: drives it high */
  activeLow: boolean
}

export interface ICDef {
  part: string
  name: string
  /** gate chips only */
  gateType?: GateType
  pinCount: 14 | 16
  vcc: number
  gnd: number
  gates: GateDef[]
  decoder?: DecoderDef
}

/** shorthand for a table row: input pins, output pin, symbol position, direction */
const g = (inputs: number[], output: number, x: number, y: number, face: 1 | -1 = 1): GateDef =>
  ({ inputs, output, at: [x, y], face })

const Y = 0.6
/** layout shared by 7400 / 7408 / 7432 / 7486 (top-row outputs sit left of their inputs) */
const standardQuad = (): GateDef[] => [
  g([1, 2], 3, -1.8, -Y), g([4, 5], 6, 1.2, -Y),
  g([9, 10], 8, 2.2, Y), g([12, 13], 11, -0.8, Y),
]
const chip = (part: string, name: string, gateType: GateType, gates: GateDef[]): ICDef =>
  ({ part, name, gateType, pinCount: 14, vcc: 14, gnd: 7, gates })

/** 7447 / 7448 share one pinout: 1 B, 2 C, 3 LT, 4 BI/RBO, 5 RBI, 6 D, 7 A, 8 GND, 9 e, 10 d, 11 c, 12 b, 13 a, 14 g, 15 f, 16 VCC */
const decoder = (part: string, name: string, activeLow: boolean): ICDef => ({
  part, name, pinCount: 16, vcc: 16, gnd: 8, gates: [],
  decoder: { inputs: [7, 1, 2, 6], lt: 3, bi: 4, rbi: 5, outputs: { a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 }, activeLow },
})

export const ICS: Record<string, ICDef> = Object.fromEntries(
  [
    chip('7404', 'Hex NOT', 'NOT', [
      g([1], 2, -2.5, -Y), g([3], 4, -0.5, -Y), g([5], 6, 1.5, -Y),
      g([9], 8, 2.5, Y), g([11], 10, 0.5, Y), g([13], 12, -1.5, Y),
    ]),
    chip('7408', 'Quad AND', 'AND', standardQuad()),
    chip('7432', 'Quad OR', 'OR', standardQuad()),
    chip('7400', 'Quad NAND', 'NAND', standardQuad()),
    chip('7402', 'Quad NOR', 'NOR', [
      g([2, 3], 1, -2.2, -Y, -1), g([5, 6], 4, 0.8, -Y, -1),
      g([8, 9], 10, 1.8, Y, -1), g([11, 12], 13, -1.2, Y, -1),
    ]),
    chip('7486', 'Quad XOR', 'XOR', standardQuad()),
    chip('74HC7266', 'Quad XNOR', 'XNOR', [
      g([1, 2], 3, -1.8, -Y), g([5, 6], 4, 0.8, -Y, -1),
      g([8, 9], 10, 1.8, Y, -1), g([12, 13], 11, -0.8, Y),
    ]),
    decoder('7447', 'BCD to 7-seg (common anode)', true),
    decoder('7448', 'BCD to 7-seg (common cathode)', false),
  ].map((d) => [d.part, d]),
)

/** x/y of a pin in chip coordinates */
export function pinXY(def: ICDef, pin: number): [number, number] {
  const half = def.pinCount / 2
  return pin <= half ? [pin - (half + 1) / 2, -1.5] : [def.pinCount - pin - (half - 1) / 2, 1.5]
}

/** half the body length, for drawing and routing */
export const icHalfLength = (def: ICDef) => def.pinCount / 4 + 0.12

/**
 * One output of a chip and the logic behind it: a gate, or one segment of a decoder.
 * The simulator and the problem checker see every chip as a list of these.
 */
export interface Unit {
  inputs: number[]
  output: number
  /** inputs that must be driven for the output to be known */
  required: number[]
  evaluate: (levels: Level[]) => Level
}
const units = new Map<string, Unit[]>()
export function unitsOf(def: ICDef): Unit[] {
  let u = units.get(def.part)
  if (u) return u
  const d = def.decoder
  if (!d) {
    // gate chips are evaluated by the simulator with evalGate(def.gateType)
    u = def.gates.map((g) => ({ inputs: g.inputs, output: g.output, required: g.inputs, evaluate: () => 'Z' as Level }))
  } else {
    u = SEGMENTS.map((seg) => ({
      inputs: [...d.inputs, d.lt, d.bi, d.rbi], output: d.outputs[seg], required: d.inputs,
      evaluate: (lv: Level[]) => {
        // the control pins have internal pull-ups, so an open pin reads as 1
        const [lt, bi, rbi] = lv.slice(4).map((x) => (x === 0 ? 0 : 1))
        let lit: Level
        if (!bi) lit = 0
        else if (!lt) lit = 1
        else if (lv.slice(0, 4).includes('Z')) lit = 'Z'
        else {
          const value = lv.slice(0, 4).reduce<number>((a, x, i) => a + (x as number) * 2 ** i, 0)
          lit = !rbi && value === 0 ? 0 : DECODER_DIGITS[value].includes(seg) ? 1 : 0
        }
        // open collector: an unlit 7447 segment simply lets go of the pin
        return d.activeLow ? (lit === 1 ? 0 : 'Z') : lit
      },
    }))
  }
  units.set(def.part, u)
  return u
}

const INPUT_NAMES = ['A', 'B', 'C', 'D']
export interface PinInfo { role: 'vcc' | 'gnd' | 'in' | 'out' | 'nc'; label: string; gate: number }

export function pinInfo(def: ICDef, pin: number): PinInfo {
  if (pin === def.vcc) return { role: 'vcc', label: 'VCC', gate: -1 }
  if (pin === def.gnd) return { role: 'gnd', label: 'GND', gate: -1 }
  const d = def.decoder
  if (d) {
    const i = d.inputs.indexOf(pin)
    if (i >= 0) return { role: 'in', label: 'ABCD'[i], gate: -1 }
    if (pin === d.lt) return { role: 'in', label: 'LT', gate: -1 }
    if (pin === d.bi) return { role: 'in', label: 'BI/RBO', gate: -1 }
    if (pin === d.rbi) return { role: 'in', label: 'RBI', gate: -1 }
    const seg = SEGMENTS.find((s) => d.outputs[s] === pin)
    if (seg) return { role: 'out', label: seg, gate: SEGMENTS.indexOf(seg) }
  }
  for (let i = 0; i < def.gates.length; i++) {
    const gate = def.gates[i]
    if (gate.output === pin) return { role: 'out', label: `${i + 1}X`, gate: i }
    const k = gate.inputs.indexOf(pin)
    if (k >= 0) return { role: 'in', label: `${i + 1}${INPUT_NAMES[k]}`, gate: i }
  }
  return { role: 'nc', label: 'NC', gate: -1 }
}
