import { useCallback, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import languages from './utils/languageData.json'
import { loadFonts } from './utils/fonts'
import { buildAtlas } from './utils/textAtlas'
import { buildFlower } from './utils/petalCoordinates'
import Experience from './components/Experience'

export default function App() {
  const [data, setData] = useState(null)
  const [playId, setPlayId] = useState(0)
  const [selected, setSelected] = useState(null)
  const [hasClicked, setHasClicked] = useState(false)
  const timerRef = useRef(null)

  const handleSelectWord = useCallback((word) => {
    setHasClicked(true)
    setSelected(word)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setSelected(null), 6000)
  }, [])

  useEffect(() => {
    loadFonts().then((stacks) => {
      const atlas = buildAtlas(languages, stacks)
      const small = Math.min(window.innerWidth, window.innerHeight) < 700
      const t0 = performance.now()
      const flower = buildFlower(atlas.entries, { density: small ? 0.6 : 1 })
      console.info(`[flower] ${flower.count} sentences · ${flower.languages} languages · ${(performance.now() - t0) | 0} ms`)
      setData({ atlas, flower })
    })
    const onKey = (e) => {
      if (e.key === 'r' || e.key === 'R') {
        setSelected(null)
        setPlayId((n) => n + 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  return (
    <div className="stage">
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        camera={{ fov: 38, near: 0.05, far: 250, position: [3, 2, 4] }}
      >
        {data && (
          <Experience
            key={playId}
            atlas={data.atlas}
            flower={data.flower}
            playId={playId}
            onSelectWord={handleSelectWord}
          />
        )}
      </Canvas>

      {data && !hasClicked && (
        <div className="hint-pill">
          Klik kelopak mana saja untuk membaca bahasanya · Tekan R untuk replay
        </div>
      )}

      {selected && (
        <div className="word-card" key={`${selected.lang}-${selected.text}`}>
          <button
            className="word-close"
            type="button"
            aria-label="Tutup"
            onClick={() => setSelected(null)}
          >
            ×
          </button>
          <div className="word-text" dir={selected.rtl ? 'rtl' : 'ltr'}>
            {selected.text}
          </div>
          <div className="word-meta">
            <span>{selected.lang}</span>
            <span className="word-dot">·</span>
            <span>{selected.part}</span>
          </div>
        </div>
      )}
    </div>
  )
}
