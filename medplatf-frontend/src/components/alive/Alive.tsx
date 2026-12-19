import { useEffect, useRef } from 'react'

const INTERACTIVE = 'a, button, select, summary, label, input, textarea, [role="button"], [data-cursor]'

/**
 * One delegated pointer controller for the whole app: custom cursor, spotlight (.spot),
 * tilt ([data-tilt]) and magnetic pull ([data-magnetic]). Off for touch and reduced motion.
 */
export function Alive() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const fine = matchMedia('(pointer: fine)').matches
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!fine || reduced) return

    const root = document.documentElement
    const target = { x: -100, y: -100 }
    const ringPos = { x: -100, y: -100 }
    let frame = 0
    let tilted: HTMLElement | null = null
    let magnet: HTMLElement | null = null
    let spot: HTMLElement | null = null

    const loop = () => {
      ringPos.x += (target.x - ringPos.x) * 0.18
      ringPos.y += (target.y - ringPos.y) * 0.18
      if (dot.current) dot.current.style.transform = `translate3d(${target.x}px, ${target.y}px, 0)`
      if (ring.current) ring.current.style.transform = `translate3d(${ringPos.x}px, ${ringPos.y}px, 0)`
      frame = requestAnimationFrame(loop)
    }

    const release = (el: HTMLElement | null, vars: string[]) => {
      if (!el) return
      vars.forEach((name) => el.style.removeProperty(name))
      el.classList.remove('is-tilting')
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      target.x = event.clientX
      target.y = event.clientY
      root.classList.add('has-cursor')

      const el = event.target instanceof Element ? event.target : null
      const hover = !!el?.closest(INTERACTIVE)
      dot.current?.classList.toggle('is-hover', hover)
      ring.current?.classList.toggle('is-hover', hover)

      const nextSpot = el?.closest<HTMLElement>('.spot') ?? null
      if (nextSpot !== spot) { release(spot, ['--spot-o']); spot = nextSpot }
      if (spot) {
        const r = spot.getBoundingClientRect()
        spot.style.setProperty('--mx', `${event.clientX - r.left}px`)
        spot.style.setProperty('--my', `${event.clientY - r.top}px`)
        spot.style.setProperty('--spot-o', '1')
      }

      const nextTilt = el?.closest<HTMLElement>('[data-tilt]') ?? null
      if (nextTilt !== tilted) { release(tilted, ['--rx', '--ry', '--gx', '--gy', '--spot-o']); tilted = nextTilt }
      if (tilted) {
        const r = tilted.getBoundingClientRect()
        const px = (event.clientX - r.left) / r.width
        const py = (event.clientY - r.top) / r.height
        const strength = Number(tilted.dataset.tilt || 5)
        tilted.classList.add('is-tilting')
        tilted.style.setProperty('--rx', `${(0.5 - py) * strength}deg`)
        tilted.style.setProperty('--ry', `${(px - 0.5) * strength}deg`)
        tilted.style.setProperty('--gx', `${px * 100}%`)
        tilted.style.setProperty('--gy', `${py * 100}%`)
        tilted.style.setProperty('--spot-o', '1')
      }

      const nextMagnet = el?.closest<HTMLElement>('[data-magnetic]') ?? null
      if (nextMagnet !== magnet) { release(magnet, ['--tx', '--ty']); magnet = nextMagnet }
      if (magnet) {
        const r = magnet.getBoundingClientRect()
        const dx = event.clientX - (r.left + r.width / 2)
        const dy = event.clientY - (r.top + r.height / 2)
        magnet.style.setProperty('--tx', `${dx * 0.22}px`)
        magnet.style.setProperty('--ty', `${dy * 0.3}px`)
      }
    }

    const onDown = () => ring.current?.classList.add('is-down')
    const onUp = () => ring.current?.classList.remove('is-down')
    const onLeave = () => root.classList.remove('has-cursor')

    frame = requestAnimationFrame(loop)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('pointerup', onUp, { passive: true })
    document.addEventListener('pointerleave', onLeave)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      document.removeEventListener('pointerleave', onLeave)
      root.classList.remove('has-cursor')
    }
  }, [])

  return (
    <>
      <div ref={ring} aria-hidden className="cursor-ring" />
      <div ref={dot} aria-hidden className="cursor-dot" />
    </>
  )
}
