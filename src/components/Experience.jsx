import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import TypographyFlower from './TypographyFlower'
import ReflectiveFloor from './ReflectiveFloor'
import ParticleSystem from './ParticleSystem'
import CameraController from './CameraController'
import { createGrowthTimeline } from '../animations/growthTimeline'
import { STEM } from '../utils/petalCoordinates'
import { pickWordAtRay } from '../utils/pickWord'

function WordClickPicker({ flower, uniforms, onSelectWord }) {
  const { camera, gl } = useThree()
  const down = useRef(null)
  const raycaster = useMemo(() => new THREE.Raycaster(), [])
  const ndc = useMemo(() => new THREE.Vector2(), [])

  useEffect(() => {
    const el = gl.domElement
    const onDown = (e) => {
      down.current = { x: e.clientX, y: e.clientY }
    }
    const onUp = (e) => {
      if (!down.current) return
      const dx = e.clientX - down.current.x
      const dy = e.clientY - down.current.y
      down.current = null
      if (dx * dx + dy * dy > 36) return

      const rect = el.getBoundingClientRect()
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(ndc, camera)

      const hit = pickWordAtRay(raycaster.ray, flower, uniforms)
      if (hit) {
        uniforms.uPickPos.value.copy(hit.pos)
        uniforms.uPickTime.value = uniforms.uTime.value
        onSelectWord(hit)
      }
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointerup', onUp)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
    }
  }, [camera, gl, flower, uniforms, onSelectWord, raycaster, ndc])

  return null
}

function Lighting() {
  // lights for the glossy floor; the sentences carry their own pink key / champagne rim in-shader
  return (
    <>
      <ambientLight intensity={1} color="#ffe6ee" />
      <pointLight position={[3, 8, 5]} intensity={40} distance={30} color="#ffb3c8" />
      <spotLight position={[-6, 10, -4]} angle={0.5} penumbra={1} intensity={60} color="#ffe2b8" />
    </>
  )
}

export default function Experience({ atlas, flower, playId, onSelectWord }) {
  const [free, setFree] = useState(false)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 }, uGrow: { value: 0 }, uAssemble: { value: 0 }, uBudScale: { value: 0.16 },
      uBloom: { value: 0 }, uLeaf: { value: 0 }, uLeafOpen: { value: 0 }, uSway: { value: 0 }, uDust: { value: 0 },
      uB0: { value: STEM.P0 }, uB1: { value: STEM.P1 }, uB2: { value: STEM.P2 }, uB3: { value: STEM.P3 },
      uHeadBase: { value: flower.headBase },
      uPickPos: { value: new THREE.Vector3() }, uPickTime: { value: -10 },
    }),
    [flower]
  )
  const cam = useMemo(() => ({}), [])

  useLayoutEffect(() => {
    setFree(false)
    const tl = createGrowthTimeline(uniforms, cam, { onComplete: () => setFree(true) })
    // dev helpers: ?seek=12 jumps into the growth, &pause freezes it there
    const q = new URLSearchParams(window.location.search)
    const seek = Number(q.get('seek'))
    if (seek && playId === 0) {
      tl.seek(seek)
      if (q.has('pause')) tl.pause()
    }
    return () => tl.kill()
  }, [uniforms, cam, playId])

  useFrame((_, dt) => {
    uniforms.uTime.value += Math.min(dt, 0.05)
  })

  return (
    <>
      <color attach="background" args={['#070306']} />
      <fogExp2 attach="fog" args={['#070306', 0.03]} />
      <Lighting />
      <TypographyFlower atlas={atlas} flower={flower} uniforms={uniforms} />
      <ParticleSystem uniforms={uniforms} />
      <ReflectiveFloor />
      <CameraController cam={cam} uniforms={uniforms} free={free} />
      <WordClickPicker flower={flower} uniforms={uniforms} onSelectWord={onSelectWord} />
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur luminanceThreshold={0.86} luminanceSmoothing={0.2} intensity={0.35} radius={0.6} />
        <Vignette eskil={false} offset={0.3} darkness={0.6} />
      </EffectComposer>
    </>
  )
}
