// Serene cherry-blossom loading screen shown while Yūgen builds its procedural islands, textures,
// foliage, inhabitants, and compiles its first WebGL frames — fades out smoothly and unmounts once ready.
import { useEffect, useState } from 'react'

const PETALS = [
  { left: '8%',  size: 13, dur: '6.5s', delay: '-0.8s', drift: '65px',  rot: '240deg', op: 0.85 },
  { left: '16%', size: 10, dur: '7.8s', delay: '-3.2s', drift: '85px',  rot: '-200deg', op: 0.72 },
  { left: '24%', size: 15, dur: '6.9s', delay: '-1.6s', drift: '55px',  rot: '290deg', op: 0.88 },
  { left: '33%', size: 11, dur: '8.4s', delay: '-4.5s', drift: '95px',  rot: '180deg', op: 0.65 },
  { left: '42%', size: 14, dur: '6.2s', delay: '-2.1s', drift: '70px',  rot: '-260deg', op: 0.82 },
  { left: '51%', size: 12, dur: '7.4s', delay: '-5.0s', drift: '60px',  rot: '220deg', op: 0.78 },
  { left: '60%', size: 16, dur: '6.7s', delay: '-0.4s', drift: '90px',  rot: '-310deg', op: 0.86 },
  { left: '68%', size: 10, dur: '8.1s', delay: '-3.8s', drift: '75px',  rot: '210deg', op: 0.7 },
  { left: '76%', size: 14, dur: '6.4s', delay: '-2.7s', drift: '60px',  rot: '-240deg', op: 0.84 },
  { left: '84%', size: 11, dur: '7.6s', delay: '-1.2s', drift: '80px',  rot: '260deg', op: 0.74 },
  { left: '92%', size: 13, dur: '7.1s', delay: '-4.0s', drift: '50px',  rot: '-190deg', op: 0.8 },
  { left: '5%',  size: 11, dur: '8.6s', delay: '-5.6s', drift: '95px',  rot: '270deg', op: 0.68 },
  { left: '29%', size: 9,  dur: '7.2s', delay: '-2.9s', drift: '72px',  rot: '-220deg', op: 0.62 },
  { left: '47%', size: 13, dur: '8.0s', delay: '-1.9s', drift: '88px',  rot: '300deg', op: 0.76 },
  { left: '65%', size: 10, dur: '7.5s', delay: '-4.8s', drift: '64px',  rot: '-250deg', op: 0.7 },
  { left: '80%', size: 15, dur: '6.8s', delay: '-3.4s', drift: '78px',  rot: '230deg', op: 0.85 },
]

export function LoadingScreen({ ready }: { ready: boolean }) {
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => setGone(true), 950)
    return () => clearTimeout(t)
  }, [ready])

  if (gone) return null

  return (
    <div className={'sakura-loader' + (ready ? ' leaving' : '')} role="status" aria-live="polite" aria-label="Loading Yūgen">
      <div className="petal-field" aria-hidden>
        {PETALS.map((p, i) => (
          <span
            key={i}
            className="sakura-petal"
            style={{
              left: p.left,
              width: p.size,
              height: p.size * 0.78,
              animationDuration: p.dur,
              animationDelay: p.delay,
              opacity: p.op,
              ['--drift' as string]: p.drift,
              ['--rot' as string]: p.rot,
            }}
          />
        ))}
      </div>

      {/* Delicate ink-and-blossom branch motif in upper-right corner */}
      <svg className="loader-branch" viewBox="0 0 360 220" aria-hidden>
        <path d="M360,18 C295,42 238,54 176,84 C128,107 90,122 44,148" fill="none" stroke="#4a352c" strokeWidth="3.2" strokeLinecap="round" opacity="0.65" />
        <path d="M250,48 C222,28 198,20 172,16" fill="none" stroke="#4a352c" strokeWidth="1.9" strokeLinecap="round" opacity="0.55" />
        <path d="M188,78 C164,96 144,116 124,142" fill="none" stroke="#4a352c" strokeWidth="1.6" strokeLinecap="round" opacity="0.5" />
        {[
          [282, 42, 11], [238, 56, 13], [192, 74, 10], [174, 20, 9],
          [138, 102, 12], [116, 134, 9], [84, 128, 11], [48, 146, 10],
        ].map(([cx, cy, r], i) => (
          <g key={i} transform={`translate(${cx} ${cy})`} opacity="0.92">
            {[0, 72, 144, 216, 288].map((a) => (
              <ellipse key={a} cx="0" cy={-r * 0.62} rx={r * 0.36} ry={r * 0.56} fill={i % 2 ? '#f7bfd0' : '#fbd8e2'} transform={`rotate(${a})`} />
            ))}
            <circle r={r * 0.24} fill="#e58ca8" />
          </g>
        ))}
      </svg>

      <div className="loader-center">
        <div className="blossom-emblem" aria-hidden>
          <svg viewBox="0 0 120 120" width="96" height="96">
            <circle cx="60" cy="60" r="52" fill="none" stroke="#d89aa8" strokeWidth="1.2" opacity="0.45" />
            <circle cx="60" cy="60" r="45" fill="none" stroke="#b3332a" strokeWidth="0.9" strokeDasharray="6 8" opacity="0.45" className="emblem-ring" />
            <g transform="translate(60 60)">
              <g className="emblem-flower">
                {[0, 72, 144, 216, 288].map((a) => (
                  <path
                    key={a}
                    d="M0,-6 C11,-14 14,-30 4,-38 C2,-35 0,-34 -0,-32 C-2,-34 -2,-35 -4,-38 C-14,-30 -11,-14 0,-6 Z"
                    fill={a % 144 === 0 ? '#f8c6d5' : '#fce2ea'}
                    stroke="#e397ae"
                    strokeWidth="0.8"
                    transform={`rotate(${a})`}
                  />
                ))}
                <circle r="5.5" fill="#d97b96" />
                <circle r="2.2" fill="#f7dca4" />
              </g>
            </g>
          </svg>
        </div>

        <h1 className="loader-title">
          幽玄 <span>Yūgen</span>
        </h1>
        <p className="loader-sub">the hidden sanctuary</p>

        <div className="loader-track" aria-hidden>
          <div className={'loader-bar' + (ready ? ' done' : '')} />
        </div>
        <p className="loader-status">
          {ready ? 'Entering the archipelago…' : 'Awakening the floating islands…'}
        </p>
      </div>
    </div>
  )
}
