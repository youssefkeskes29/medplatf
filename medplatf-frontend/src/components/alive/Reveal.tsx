import { motion } from 'motion/react'
import type { ReactNode } from 'react'

const EASE = [0.2, 0.8, 0.2, 1] as const

export function Reveal({ children, delay = 0, className, as = 'div' }: { children: ReactNode; delay?: number; className?: string; as?: 'div' | 'section' }) {
  const Tag = as === 'section' ? motion.section : motion.div
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.7, delay, ease: EASE }}
    >
      {children}
    </Tag>
  )
}
