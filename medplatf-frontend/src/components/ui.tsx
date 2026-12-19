import * as RadixDialog from '@radix-ui/react-dialog'
import { animate, AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { CircleAlert, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from 'react'

const BUTTON = {
  primary: 'bg-ink text-mist hover:bg-lagoon-deep dark:bg-lagoon dark:text-white dark:hover:bg-lagoon-deep dark:hover:text-ink',
  cta: 'bg-coral text-ink hover:bg-ink hover:text-mist',
  quiet: 'bg-transparent text-ink border border-line hover:border-ink',
  danger: 'bg-danger text-white hover:bg-rose-deep',
} as const

export function Button({
  tone = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof BUTTON }) {
  return (
    <button
      type="button"
      data-magnetic={tone === 'quiet' ? undefined : ''}
      {...props}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium active:scale-[.97] disabled:opacity-60 motion-reduce:transform-none ${BUTTON[tone]} ${className}`}
    />
  )
}

export function IconButton({ label, icon: Icon, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className="grid size-10 place-items-center rounded-full text-ink-soft transition-colors hover:bg-line/60 hover:text-ink"
    >
      <Icon aria-hidden className="size-4" />
    </button>
  )
}

/** A row action with a visible word, for anything that must not be mistaken for another action. */
export function TextAction({ label, text, icon: Icon, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; text: string; icon: LucideIcon }) {
  return (
    <button
      type="button"
      aria-label={label}
      {...props}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm text-ink transition-colors hover:bg-line/60"
    >
      <Icon aria-hidden className="size-4 text-ink-soft" />
      {text}
    </button>
  )
}

export function PageHeader({ title, intro, action }: { title: string; intro?: string; action?: ReactNode }) {
  return (
    <header className="mb-10 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b border-line pb-6">
      <div className="max-w-xl">
        <h1 className="text-4xl leading-[1.05] md:text-5xl">{title}</h1>
        {intro && <p className="mt-3 text-[15px] text-ink-soft">{intro}</p>}
      </div>
      {action}
    </header>
  )
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="divide-y divide-line border-y border-line">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 py-4">
          <div className="skeleton size-10 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3.5 rounded-full" style={{ width: `${46 - (index % 3) * 8}%` }} />
            <div className="skeleton h-3 w-1/4 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ icon: Icon, title, hint, action }: { icon: LucideIcon; title: string; hint: string; action?: ReactNode }) {
  return (
    <div className="spot flex flex-col items-start gap-5 rounded-3xl border border-line px-6 py-10 sm:flex-row sm:items-center sm:px-10">
      <span className="grid size-14 shrink-0 place-items-center rounded-full border border-line text-lagoon">
        <Icon aria-hidden strokeWidth={1.5} className="float size-6" />
      </span>
      <div className="flex-1">
        <p className="display text-2xl">{title}</p>
        <p className="mt-1 max-w-md text-sm text-ink-soft">{hint}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 border-l-2 border-coral bg-coral/8 py-3 pr-3 pl-4 text-sm text-rose-deep">
      <CircleAlert aria-hidden className="size-4 shrink-0" />
      <span className="flex-1">{message}</span>
      {onRetry && <Button tone="quiet" onClick={onRetry}>Try again</Button>}
    </div>
  )
}

export function Dialog({ open, onClose, title, description, children }: {
  open: boolean
  /** Leave out for a dialog that only its own buttons can end. */
  onClose?(): void
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <RadixDialog.Root open={open} onOpenChange={(next) => { if (!next) onClose?.() }}>
      <AnimatePresence>
        {open && (
          <RadixDialog.Portal forceMount>
            <RadixDialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-40 bg-rail/45 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              />
            </RadixDialog.Overlay>
            <RadixDialog.Content asChild forceMount>
              <motion.div
                className="fixed inset-x-3 bottom-3 z-50 max-h-[85dvh] overflow-y-auto rounded-3xl border border-line bg-paper p-7 shadow-[0_30px_80px_-30px_rgb(15_27_45/0.45)] sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[32rem] sm:-translate-x-1/2 sm:-translate-y-1/2"
                initial={{ opacity: 0, y: 24, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.98, transition: { duration: 0.12 } }}
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              >
                <div className="flex items-start justify-between gap-4">
                  <RadixDialog.Title className="display text-2xl">{title}</RadixDialog.Title>
                  {onClose && (
                    <RadixDialog.Close asChild>
                      <IconButton label="Close" icon={X} />
                    </RadixDialog.Close>
                  )}
                </div>
                <RadixDialog.Description className={description ? 'mt-2 text-sm text-ink-soft' : 'sr-only'}>
                  {description ?? title}
                </RadixDialog.Description>
                <div className="mt-6">{children}</div>
              </motion.div>
            </RadixDialog.Content>
          </RadixDialog.Portal>
        )}
      </AnimatePresence>
    </RadixDialog.Root>
  )
}

export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirm, busy }: {
  open: boolean
  onClose(): void
  onConfirm(): void
  title: string
  description: string
  confirm: string
  busy?: boolean
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      <div className="flex justify-end gap-2">
        <Button tone="quiet" onClick={onClose}>Keep it</Button>
        <Button tone="danger" onClick={onConfirm} disabled={busy}>{confirm}</Button>
      </div>
    </Dialog>
  )
}

const CONTROL = 'mt-1.5 block min-h-11 w-full rounded-xl border border-line bg-field px-3.5 py-2 text-sm text-ink transition-[border-color,box-shadow] duration-200 hover:border-ink/40 focus:border-lagoon focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-lagoon)_14%,transparent)] focus:outline-none'

export function Field({ label, hint, error, children }: {
  label: string
  hint?: string
  error?: string
  children: (props: { id: string; className: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactElement
}) {
  const id = useId()
  const note = `${id}-note`
  return (
    <div className="mb-4">
      <label htmlFor={id} className="text-[13px] font-medium text-ink-soft">{label}</label>
      {children({
        id,
        className: CONTROL,
        'aria-describedby': hint || error ? note : undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {(error || hint) && (
        <p id={note} className={`mt-1 text-xs ${error ? 'text-rose-deep' : 'text-ink-soft'}`}>{error ?? hint}</p>
      )}
    </div>
  )
}

export function FormActions({ onCancel, submit, busy }: { onCancel(): void; submit: string; busy?: boolean }) {
  return (
    <div className="mt-6 flex justify-end gap-2">
      <Button tone="quiet" onClick={onCancel}>Cancel</Button>
      <Button type="submit" disabled={busy}>{submit}</Button>
    </div>
  )
}

export function CountUp({ value }: { value: number }) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(reduced ? value : 0)
  const from = useRef(0)

  useEffect(() => {
    if (reduced) {
      setShown(value)
      return
    }
    const controls = animate(from.current, value, {
      duration: 0.7,
      ease: 'easeOut',
      onUpdate: (latest) => setShown(Math.round(latest)),
    })
    from.current = value
    return () => controls.stop()
  }, [value, reduced])

  return <span className="tnum">{shown}</span>
}
