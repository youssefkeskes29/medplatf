import { createContext, useContext } from 'react'
import type { Role } from '../lib/types'

export interface Session {
  /** Undefined when the login has none of the three application roles. */
  role: Role | undefined
  name: string
  signOut(): void
  signInAgain(): void
  /** Demo mode only. */
  switchRole?(role: Role): void
}

export const SessionContext = createContext<Session | null>(null)

export function useSession() {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession outside SessionContext')
  return session
}

/** For pages behind the role check in App, where a role is guaranteed. */
export function useRole(): Role {
  return useSession().role as Role
}
