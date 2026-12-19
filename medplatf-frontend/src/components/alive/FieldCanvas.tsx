import { useEffect, useRef } from 'react'

interface Particle { x: number; y: number; vx: number; vy: number; r: number; a: number }

/** Heartbeat shape over one period, 0..1 in, -1..1 out. */
function beat(t: number) {
  const p = t % 1
  if (p < 0.08) return Math.sin((p / 0.08) * Math.PI) * 0.12
  if (p > 0.16 && p < 0.19) return -((p - 0.16) / 0.03) * 0.25
  if (p >= 0.19 && p < 0.22) return -0.25 + ((p - 0.19) / 0.03) * 1.25
  if (p >= 0.22 && p < 0.26) return 1 - ((p - 0.22) / 0.04) * 1.45
  if (p >= 0.26 && p < 0.29) return -0.45 + ((p - 0.26) / 0.03) * 0.45
  if (p > 0.4 && p < 0.55) return Math.sin(((p - 0.4) / 0.15) * Math.PI) * 0.22
  return 0
}

function readColor(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#0e7c86'
}

/**
 * A slow field of soft particles with two ECG traces drifting through it.
 * Particles part around the pointer and the traces swell near it.
 */
export function FieldCanvas({ className = '', density = 1, traceAt = 0.86 }: { className?: string; density?: number; traceAt?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

    let w = 0
    let h = 0
    let particles: Particle[] = []
    let teal = readColor('--color-lagoon')
    let ink = readColor('--color-ink')
    let coral = readColor('--color-coral')
    const pointer = { x: -9999, y: -9999, active: false }
    let frame = 0
    let visible = true
    let t = 0

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = rect.width
      h = rect.height
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = Math.min(170, Math.round(((w * h) / 9000) * density))
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 0,
        vy: 0,
        r: 0.6 + Math.random() * 1.8,
        a: 0.18 + Math.random() * 0.45,
      }))
    }

    const drawTrace = (baseY: number, amp: number, speed: number, period: number, color: string, alpha: number, width: number) => {
      ctx.beginPath()
      for (let x = 0; x <= w; x += 3) {
        const d = pointer.active ? Math.hypot(x - pointer.x, baseY - pointer.y) : 9999
        const swell = 1 + Math.max(0, 1 - d / 260) * 0.9
        const y = baseY - beat((x + t * speed) / period) * amp * swell
        if (x === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.strokeStyle = color
      ctx.globalAlpha = alpha
      ctx.lineWidth = width
      ctx.lineJoin = 'round'
      ctx.stroke()
      ctx.globalAlpha = 1
    }

    const draw = () => {
      ctx.clearRect(0, 0, w, h)
      for (const p of particles) {
        const angle = Math.sin(p.x * 0.004 + t * 0.0004) * Math.cos(p.y * 0.005 - t * 0.0003) * Math.PI
        p.vx += Math.cos(angle) * 0.012
        p.vy += Math.sin(angle) * 0.012
        if (pointer.active) {
          const dx = p.x - pointer.x
          const dy = p.y - pointer.y
          const dist = Math.hypot(dx, dy)
          if (dist < 150 && dist > 0.1) {
            const force = (1 - dist / 150) * 0.35
            p.vx += (dx / dist) * force
            p.vy += (dy / dist) * force
          }
        }
        p.vx *= 0.94
        p.vy *= 0.94
        p.x += p.vx + 0.06
        p.y += p.vy
        if (p.x > w + 10) p.x = -10
        if (p.x < -10) p.x = w + 10
        if (p.y > h + 10) p.y = -10
        if (p.y < -10) p.y = h + 10

        ctx.globalAlpha = p.a
        ctx.fillStyle = p.r > 2 ? coral : p.r > 1.4 ? teal : ink
        if (p.r > 2) ctx.globalAlpha = p.a * 0.6
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      drawTrace(h * traceAt, Math.min(54, h * 0.1), 0.9, 520, teal, 0.5, 1.4)
      drawTrace(h * Math.min(0.97, traceAt + 0.07), Math.min(26, h * 0.05), 0.55, 380, ink, 0.1, 1)
    }

    const loop = () => {
      t += 16
      draw()
      if (visible && !document.hidden) frame = requestAnimationFrame(loop)
      else frame = 0
    }

    const wake = () => {
      if (!reduced && !frame && visible && !document.hidden) frame = requestAnimationFrame(loop)
    }

    const onMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer.x = event.clientX - rect.left
      pointer.y = event.clientY - rect.top
      pointer.active = pointer.y > -40 && pointer.y < h + 40
    }

    const recolor = () => {
      teal = readColor('--color-lagoon')
      ink = readColor('--color-ink')
      coral = readColor('--color-coral')
      if (reduced) draw()
    }

    resize()
    if (reduced) draw()
    else wake()

    const ro = new ResizeObserver(() => { resize(); if (reduced) draw() })
    ro.observe(canvas)
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake() })
    io.observe(canvas)
    const mo = new MutationObserver(recolor)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('visibilitychange', wake)

    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      io.disconnect()
      mo.disconnect()
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [density, traceAt])

  return <canvas ref={ref} aria-hidden className={`pointer-events-none block ${className}`} />
}
