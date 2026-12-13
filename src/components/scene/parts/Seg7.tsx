/** A single-digit 7-segment display; each segment glows with its own current. */
import * as THREE from 'three'
import { LED_COLORS, LED_MAX_MA, TYPES } from '../../../data/components'
import { SEG_BARS, type Seg } from '../../../data/sevenSeg'
import type { Comp } from '../../../data/types'
import { useStore } from '../../../store/useStore'
import { Label, Rod, pinHandlers } from '../shared'

const TOP = 1.32
// digit size on the face: 1 × 2 unit box scaled up, slanted a little like the real part
const SX = 2.3, SY = 2.25, SLANT = 0.12

function Bar({ comp, seg }: { comp: Comp; seg: Seg }) {
  const i = useStore((s) => s.sim?.comps[comp.id]?.segments?.[seg] ?? 0)
  const burned = useStore((s) => s.burned[`${comp.id}:${seg}`] !== undefined)
  const b = SEG_BARS[seg]
  const k = Math.min(1, (i * 1000) / LED_MAX_MA)
  const lit = k > 0.002 && !burned
  const hex = LED_COLORS[comp.props.color ?? 'red'].hex
  const x = b.x * SX - b.y * SY * SLANT, z = b.y * SY
  const geo = seg === 'dp' ? <circleGeometry args={[0.17, 20]} /> : <planeGeometry args={[b.w * (b.w > b.h ? SX : SX * 1.1), b.h * (b.h > b.w ? SY : SY * 1.2)]} />
  return (
    <mesh position={[x, TOP + 0.01, z]} rotation={[-Math.PI / 2, 0, seg === 'dp' ? 0 : SLANT * (b.h > b.w ? 1 : 0)]} raycast={() => null}>
      {geo}
      {lit
        ? <meshBasicMaterial color={new THREE.Color(hex).multiplyScalar(0.9 + 2.4 * Math.sqrt(k))} toneMapped={false} />
        : <meshStandardMaterial color={burned ? '#14110f' : '#3a2222'} roughness={0.6} />}
    </mesh>
  )
}

export function Seg7({ comp }: { comp: Comp }) {
  const pins = TYPES.seg7.pins(comp.props)
  const flip = comp.rot === 2
  return (
    <group>
      {pins.map((p) => (
        <group key={p.name}>
          <Rod a={[p.dx, -0.3, p.dz]} b={[p.dx, 0.5, p.dz]} />
          <mesh position={[p.dx, 0.3, p.dz]} {...pinHandlers(comp.id, p.name)}>
            <cylinderGeometry args={[0.24, 0.24, 0.7, 8]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.88, 0]} castShadow>
        <boxGeometry args={[4.8, 0.9, 7.3]} /><meshStandardMaterial color="#d9d9d6" roughness={0.7} />
      </mesh>
      <mesh position={[0, TOP - 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[4.5, 7]} /><meshStandardMaterial color="#121214" roughness={0.35} />
      </mesh>
      {(Object.keys(SEG_BARS) as Seg[]).map((s) => <Bar key={s} comp={comp} seg={s} />)}
      <Label size={0.32} color="#8b8f96" position={[0, TOP + 0.02, flip ? -3.2 : 3.2]} rotation={[-Math.PI / 2, 0, flip ? Math.PI : 0]}>
        {comp.props.common === 'anode' ? 'CA' : 'CC'}
      </Label>
    </group>
  )
}
