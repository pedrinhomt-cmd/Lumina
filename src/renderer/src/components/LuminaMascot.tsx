import React, { useEffect, useRef, useState } from 'react'

interface LuminaMascotProps {
  /** Mood state to adjust subtle aura/expression */
  mood?: 'idle' | 'focused' | 'thinking'
  /** Optional size in px (default 84) */
  size?: number
}

interface Offset {
  x: number
  y: number
}

/**
 * Interactive 3D-shaded Lumina companion whose eyes and face parallax
 * smoothly follow the user's mouse cursor.
 */
export const LuminaMascot: React.FC<LuminaMascotProps> = ({
  mood = 'idle',
  size = 86
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [look, setLook] = useState<Offset>({ x: 0, y: 0 })
  const [isHovered, setIsHovered] = useState(false)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent): void => {
      if (rafRef.current !== null) return

      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null
        const el = containerRef.current
        if (!el) return

        const rect = el.getBoundingClientRect()
        const centerX = rect.left + rect.width / 2
        const centerY = rect.top + rect.height / 2

        const dx = e.clientX - centerX
        const dy = e.clientY - centerY
        const dist = Math.hypot(dx, dy)

        if (dist < 1) {
          setLook({ x: 0, y: 0 })
          return
        }

        const strength = Math.min(1, dist / 240)
        setLook({
          x: (dx / dist) * strength,
          y: (dy / dist) * strength
        })
      })
    }

    const handleMouseLeave = (): void => {
      setLook({ x: 0, y: 0 })
    }

    window.addEventListener('mousemove', handleMouseMove, { passive: true })
    document.addEventListener('mouseleave', handleMouseLeave)

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseleave', handleMouseLeave)
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current)
      }
    }
  }, [])

  // When typing in the prompt, glance subtly downward if cursor is neutral
  const effectiveX = look.x
  const effectiveY = mood === 'focused' && Math.abs(look.y) < 0.15 ? 0.55 : look.y

  const faceShiftX = effectiveX * 4.2
  const faceShiftY = effectiveY * 3.0
  const pupilShiftX = effectiveX * 2.8
  const pupilShiftY = effectiveY * 2.4

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative flex flex-col items-center justify-center select-none cursor-pointer group"
      style={{ width: size + 24, height: size + 22 }}
      aria-hidden="true"
    >
      {/* Soft warm ambient glow */}
      <div
        className={`absolute rounded-full blur-xl transition-all duration-500 pointer-events-none ${
          mood === 'thinking' || isHovered
            ? 'w-20 h-20 bg-lunuba-goldLight/35 scale-110'
            : mood === 'focused'
              ? 'w-16 h-16 bg-lunuba-gold/25 scale-105'
              : 'w-14 h-14 bg-lunuba-gold/15 scale-100'
        }`}
        style={{ top: '12%' }}
      />

      {/* Floating mascot body */}
      <div className="animate-lumina-float relative z-10 transition-transform duration-300 group-hover:scale-105">
        <svg
          width={size}
          height={size}
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            {/* 3D warm golden sphere gradient */}
            <radialGradient
              id="luminaBodyGrad"
              cx="35%"
              cy="28%"
              r="72%"
              fx="32%"
              fy="25%"
            >
              <stop offset="0%" stopColor="#FFE073" />
              <stop offset="45%" stopColor="#F7C429" />
              <stop offset="82%" stopColor="#D8A71C" />
              <stop offset="100%" stopColor="#A97B09" />
            </radialGradient>

            {/* Inner warm rim highlight */}
            <radialGradient id="luminaSparkGrad" cx="50%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFF5C8" />
              <stop offset="100%" stopColor="#F7C429" />
            </radialGradient>
          </defs>

          {/* Cute top spark / antenna */}
          <path
            d="M50 8 C51.8 14.5, 53.5 16.5, 58 18 C53.5 19.5, 51.8 21.5, 50 27 C48.2 21.5, 46.5 19.5, 42 18 C46.5 16.5, 48.2 14.5, 50 8 Z"
            fill="url(#luminaSparkGrad)"
            stroke="#D8A71C"
            strokeWidth="1"
            strokeLinejoin="round"
            style={{
              transform: `translate(${faceShiftX * 0.35}px, ${faceShiftY * 0.25}px)`,
              transition: 'transform 120ms ease-out'
            }}
          />

          {/* Main 3D spherical head */}
          <circle cx="50" cy="54" r="34" fill="url(#luminaBodyGrad)" />

          {/* Subtle top-left specular highlight */}
          <ellipse
            cx="37"
            cy="37"
            rx="11"
            ry="6.5"
            transform="rotate(-28 37 37)"
            fill="white"
            fillOpacity="0.28"
          />

          {/* Parallax Face Group */}
          <g
            style={{
              transform: `translate(${faceShiftX}px, ${faceShiftY}px)`,
              transition: 'transform 90ms ease-out'
            }}
          >
            {/* Soft rosy cheeks */}
            <ellipse cx="30" cy="59" rx="5.2" ry="3.2" fill="#E07A5F" fillOpacity="0.34" />
            <ellipse cx="70" cy="59" rx="5.2" ry="3.2" fill="#E07A5F" fillOpacity="0.34" />

            {/* Left Eye */}
            <g className="animate-lumina-blink">
              <circle cx="38" cy="50" r="6.8" fill="#FFFFFF" />
              <g
                style={{
                  transform: `translate(${pupilShiftX}px, ${pupilShiftY}px)`,
                  transition: 'transform 75ms ease-out'
                }}
              >
                <circle cx="38" cy="50" r="4" fill="#1C1B18" />
                <circle cx="39.6" cy="48.4" r="1.4" fill="#FFFFFF" />
              </g>
            </g>

            {/* Right Eye */}
            <g className="animate-lumina-blink">
              <circle cx="62" cy="50" r="6.8" fill="#FFFFFF" />
              <g
                style={{
                  transform: `translate(${pupilShiftX}px, ${pupilShiftY}px)`,
                  transition: 'transform 75ms ease-out'
                }}
              >
                <circle cx="62" cy="50" r="4" fill="#1C1B18" />
                <circle cx="63.6" cy="48.4" r="1.4" fill="#FFFFFF" />
              </g>
            </g>

            {/* Friendly little smile */}
            {isHovered ? (
              <path
                d="M44.5 60.5 Q50 66.5 55.5 60.5"
                stroke="#1C1B18"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              <path
                d="M45.5 61 Q50 65 54.5 61"
                stroke="#1C1B18"
                strokeWidth="2.3"
                strokeLinecap="round"
                fill="none"
              />
            )}
          </g>
        </svg>
      </div>

      {/* Ground shadow that scales with floating height */}
      <div
        className="animate-lumina-shadow w-12 h-2.5 rounded-full bg-lunuba-ink/25 blur-[3px] -mt-1"
      />
    </div>
  )
}
