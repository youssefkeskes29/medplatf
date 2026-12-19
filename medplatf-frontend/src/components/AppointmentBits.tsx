import { motion } from 'motion/react'
import type { AppointmentStatus, AppointmentType } from '../lib/types'

const STATUS: Record<AppointmentStatus, { label: string; className: string }> = {
  SCHEDULED: { label: 'Scheduled', className: 'bg-lagoon/10 text-lagoon-deep' },
  COMPLETED: { label: 'Completed', className: 'bg-ink/[0.06] text-ink' },
  CANCELLED: { label: 'Cancelled', className: 'bg-rose/10 text-rose-deep' },
}

export const TYPE_LABEL: Record<AppointmentType, string> = {
  CONSULTATION: 'Consultation',
  FOLLOW_UP: 'Follow-up',
  CHECK_UP: 'Check-up',
  VACCINATION: 'Vaccination',
}

export const STATUS_LABEL = (status: AppointmentStatus) => STATUS[status].label

export function StatusChip({ status }: { status: AppointmentStatus }) {
  const { label, className } = STATUS[status]
  return (
    <motion.span
      key={status}
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 500, damping: 24 }}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium before:size-1.5 before:rounded-full before:bg-current before:content-[''] ${className}`}
    >
      {label}
    </motion.span>
  )
}
