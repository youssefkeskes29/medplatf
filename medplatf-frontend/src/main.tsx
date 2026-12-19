import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, useMemo, useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { SessionContext, type Session } from './auth/session'
import { createHttpApi, setApi } from './lib/api'
import type { Role } from './lib/types'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 },
  },
})

const root = createRoot(document.getElementById('root') as HTMLElement)

function mount(content: React.ReactNode) {
  root.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>{content}</BrowserRouter>
      </QueryClientProvider>
    </StrictMode>,
  )
}

/** Session expiry is raised from outside React, by the API layer. */
let expired = false
const listeners = new Set<() => void>()
const expiredStore = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  get: () => expired,
  set() {
    if (expired) return
    expired = true
    listeners.forEach((listener) => listener())
  },
}

function RealApp({ session }: { session: Session }) {
  const sessionExpired = useSyncExternalStore(expiredStore.subscribe, expiredStore.get)
  return (
    <SessionContext.Provider value={session}>
      <App sessionExpired={sessionExpired} />
    </SessionContext.Provider>
  )
}

function DemoApp({ roleRef }: { roleRef: { current: Role } }) {
  const [role, setRole] = useState(roleRef.current)
  const session = useMemo<Session>(() => ({
    role,
    name: { ADMIN: 'Amira', DOCTOR: 'Dr Ben Salah', PATIENT: 'Ahmed' }[role],
    signOut: () => undefined,
    signInAgain: () => undefined,
    switchRole: (next) => {
      roleRef.current = next
      setRole(next)
      queryClient.clear()
    },
  }), [role, roleRef])

  return (
    <SessionContext.Provider value={session}>
      <App />
    </SessionContext.Provider>
  )
}

async function start() {
  if (import.meta.env.VITE_DEMO === 'true') {
    const { createMockApi } = await import('./lib/mock')
    const fromUrl = new URLSearchParams(window.location.search).get('role')?.toUpperCase()
    const roleRef = { current: (['ADMIN', 'DOCTOR', 'PATIENT'].includes(fromUrl ?? '') ? fromUrl : 'ADMIN') as Role }
    setApi(createMockApi(() => roleRef.current))
    mount(<DemoApp roleRef={roleRef} />)
    return
  }

  const { signIn, getToken } = await import('./auth/keycloak')
  try {
    const session = await signIn()
    setApi(createHttpApi({ getToken, onSessionExpired: expiredStore.set }))
    mount(<RealApp session={session} />)
  } catch {
    root.render(
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <h1 className="text-xl font-semibold">We could not reach the sign-in service</h1>
          <p className="mt-2 text-sm text-ink-soft">Check that Keycloak is running, then reload this page.</p>
        </div>
      </main>,
    )
  }
}

void start()
