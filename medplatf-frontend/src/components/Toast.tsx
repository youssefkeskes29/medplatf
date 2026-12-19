import { AnimatePresence, motion } from 'motion/react'
import { CircleAlert, CircleCheck } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'

type Tone = 'success' | 'error'
interface Toast { id: number; text: string; tone: Tone }

const ToastContext = createContext<{ show(text: string, tone?: Tone): void } | null>(null)

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast outside ToastProvider')
  return context
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)

  const show = useCallback((text: string, tone: Tone = 'success') => {
    const id = nextId.current++
    setToasts((list) => [...list, { id, text, tone }])
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), tone === 'error' ? 8000 : 4000)
  }, [])

  const value = useMemo(() => ({ show }), [show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-20 z-[60] flex flex-col items-center gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:items-end"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.9, filter: 'blur(4px)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="pointer-events-auto relative flex max-w-md items-start gap-3 overflow-hidden rounded-2xl bg-rail py-3.5 pr-5 pl-4 text-sm text-rail-text shadow-[0_20px_50px_-20px_rgb(15_27_45/0.6)]"
            >
              {toast.tone === 'error'
                ? <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-coral" />
                : <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-pulse" />}
              <span>{toast.text}</span>
              <motion.span aria-hidden className={`absolute bottom-0 left-0 h-0.5 w-full origin-left ${toast.tone === 'error' ? 'bg-coral' : 'bg-pulse'}`} initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: toast.tone === 'error' ? 8 : 4, ease: 'linear' }} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}
