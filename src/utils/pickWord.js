import * as THREE from 'three'
import { STEM } from './petalCoordinates'
import { COMP } from './typographyPlacement'

const clamp = THREE.MathUtils.clamp
const smoothstep = THREE.MathUtils.smoothstep

const COMP_LABEL = {
  [COMP.STEM]: 'Stem',
  [COMP.LEAF]: 'Leaf',
  [COMP.CENTRE]: 'Spiral Centre',
  [COMP.PETAL]: 'Petal',
  [COMP.SEPAL]: 'Sepal',
}

// Reusable scratch vectors to avoid allocations across ~22k iterations on click
const _d0 = new THREE.Vector3()
const _d1 = new THREE.Vector3()
const _dir = new THREE.Vector3()
const _target = new THREE.Vector3()
const _bez = new THREE.Vector3()
const _diff = new THREE.Vector3()
const _bestPos = new THREE.Vector3()

function evalStemBez(t, out) {
  const s = 1 - t
  const b0 = s * s * s
  const b1 = 3 * s * s * t
  const b2 = 3 * s * t * t
  const b3 = t * t * t
  out.set(
    b0 * STEM.P0.x + b1 * STEM.P1.x + b2 * STEM.P2.x + b3 * STEM.P3.x,
    b0 * STEM.P0.y + b1 * STEM.P1.y + b2 * STEM.P2.y + b3 * STEM.P3.y,
    b0 * STEM.P0.z + b1 * STEM.P1.z + b2 * STEM.P2.z + b3 * STEM.P3.z
  )
}

/**
 * Cast a ray from the clicked screen point and return the closest visible sentence
 * along the ray (front-most petal/leaf/stem/centre), matching vertex-shader transforms.
 */
export function pickWordAtRay(ray, flower, uniforms) {
  const words = flower?.words
  if (!words || !words.length) return null

  const uTime = uniforms.uTime.value
  const uGrow = uniforms.uGrow.value
  const uAssemble = uniforms.uAssemble.value
  const uBudScale = uniforms.uBudScale.value
  const uBloom = uniforms.uBloom.value
  const uLeaf = uniforms.uLeaf.value
  const uLeafOpen = uniforms.uLeafOpen.value
  const uSway = uniforms.uSway.value
  const headBase = flower.headBase

  evalStemBez(uGrow, _bez)

  const sinA = Math.sin(uTime * 0.5)
  const sinB = Math.sin(uTime * 0.37 + 1.3)

  let best = null
  let bestDepth = Infinity
  let bestDist = Infinity

  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    let raw, uo
    if (w.comp < 0.5) {
      raw = (uGrow * 1.07 - w.delay) / 0.07
      uo = 1.0
    } else if (w.comp < 1.5) {
      raw = (uLeaf - w.delay * 0.72) / 0.28
      uo = smoothstep(clamp((uLeafOpen - w.open * 0.6) / 0.4, 0, 1), 0, 1)
    } else {
      raw = (uAssemble - w.delay * 0.94) / 0.06
      uo = w.comp < 2.5 ? 1.0 : smoothstep(clamp((uBloom - w.open) / 0.26, 0, 1), 0, 1)
    }
    const local = clamp(raw, 0, 1)
    if (local < 0.45) continue

    _d0.subVectors(w.p0, w.hinge)
    _d1.subVectors(w.p1, w.hinge)
    _dir.lerpVectors(_d0, _d1, uo)
    const dirLen = _dir.length()
    if (dirLen > 1e-6) {
      const targetLen = _d0.length() * (1 - uo) + _d1.length() * uo
      _dir.multiplyScalar(targetLen / dirLen)
    }
    _target.addVectors(w.hinge, _dir)

    let scale = 1.0
    if (w.comp > 1.5) {
      _target.sub(headBase).multiplyScalar(uBudScale).add(_bez)
      scale = uBudScale
    }

    const sw = w.sway * uSway
    if (sw > 1e-4) {
      const az = sw * 0.028 * sinA
      const ax = sw * 0.02 * sinB
      const cz = Math.cos(az), sz = Math.sin(az)
      const cx = Math.cos(ax), sx = Math.sin(ax)
      const x0 = _target.x, y0 = _target.y, z0 = _target.z
      const y1 = y0 * cx - z0 * sx
      const z1 = y0 * sx + z0 * cx
      _target.set(x0 * cz + y1 * sz, -x0 * sz + y1 * cz, z1)
    }

    if (_target.y < 0) continue

    _diff.subVectors(_target, ray.origin)
    const depth = _diff.dot(ray.direction)
    if (depth <= 0.1) continue

    const distSq = ray.distanceSqToPoint(_target)
    const hitRadius = Math.max(0.09, 0.75 * w.len * scale)
    if (distSq > hitRadius * hitRadius) continue

    // Prefer the front-most sentence; break near-ties by closest to ray
    if (depth < bestDepth - 0.18 || (Math.abs(depth - bestDepth) <= 0.18 && distSq < bestDist)) {
      best = w
      bestDepth = depth
      bestDist = distSq
      _bestPos.copy(_target)
    }
  }

  if (!best) return null
  return {
    lang: best.lang,
    text: best.text,
    rtl: best.rtl,
    part: COMP_LABEL[best.comp] || 'Flower',
    pos: _bestPos.clone(),
  }
}
