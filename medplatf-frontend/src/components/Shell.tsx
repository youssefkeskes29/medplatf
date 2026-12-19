import { CalendarDays, CircleUser, FileHeart, HeartPulse, LayoutDashboard, LogOut, Moon, Stethoscope, Sun, UserRound, UsersRound, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { useSession } from '../auth/session'
import { can, type Permission } from '../lib/permissions'
import { useTheme } from '../lib/theme'
import { Alive } from './alive/Alive'
import type { Role } from '../lib/types'

interface NavItem { to: string; label: string; icon: LucideIcon; needs?: Permission }

const NAV: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/appointments', label: 'Appointments', icon: CalendarDays },
  { to: '/patients', label: 'Patients', icon: UsersRound, needs: 'patients.list' },
  { to: '/doctors', label: 'Doctors', icon: Stethoscope, needs: 'doctors.list' },
  { to: '/accounts', label: 'Accounts', icon: UserRound, needs: 'accounts.manage' },
  { to: '/my-file', label: 'My file', icon: FileHeart, needs: 'file.own' },
  { to: '/profile', label: 'My profile', icon: CircleUser, needs: 'profile.own' },
]

const SPRING = { type: 'spring', stiffness: 460, damping: 36 } as const

export function Shell({ children }: { children: ReactNode }) {
  const session = useSession()
  const role = session.role as Role
  const items = NAV.filter((item) => !item.needs || can(role, item.needs))

  return (
    <div className="min-h-dvh md:flex">
      <a href="#main" className="sr-only rounded-lg bg-paper px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50">
        Skip to content
      </a>

      <Alive />
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line md:sticky md:top-0 md:flex md:h-dvh">
        <Wordmark className="px-7 pt-8 pb-10" />
        <nav aria-label="Main" className="flex-1 px-4">
          <ul className="space-y-0.5">
            {items.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} end={to === '/'} className={({ isActive }) => `group relative flex min-h-11 items-center gap-3 rounded-full px-4 text-[14.5px] transition-colors ${isActive ? 'text-ink' : 'text-ink-soft hover:text-ink'}`}>
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span layoutId="nav-desktop" transition={SPRING} className="absolute inset-0 rounded-full border border-line bg-paper">
                          <span className="absolute top-1/2 left-0 h-4 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-lagoon" />
                        </motion.span>
                      )}
                      <Icon aria-hidden strokeWidth={1.6} className={`relative size-[18px] transition-transform duration-300 group-hover:translate-x-0.5 ${isActive ? 'text-lagoon' : ''}`} />
                      <span className="relative transition-transform duration-300 group-hover:translate-x-0.5">{label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mx-4 mb-4 border-t border-line pt-4">
          <AccountBlock />
        </div>
      </aside>

      <div className="min-w-0 flex-1 pb-20 md:pb-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-mist/85 px-4 py-2.5 backdrop-blur-md md:hidden">
          <Wordmark />
          <AccountBlock compact />
        </header>
        <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-5 py-8 outline-none md:px-12 md:py-12">
          {children}
        </main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-mist/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <ul className="flex">
          {items.map(({ to, label, icon: Icon }) => (
            <li key={to} className="min-w-0 flex-1">
              <NavLink to={to} end={to === '/'} className={({ isActive }) => `relative flex h-16 flex-col items-center justify-center gap-1 text-[10.5px] tracking-tight ${isActive ? 'text-ink' : 'text-ink-soft'}`}>
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span layoutId="nav-mobile" transition={SPRING} className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-lagoon" />
                    )}
                    <Icon aria-hidden strokeWidth={1.6} className={`size-5 ${isActive ? 'text-lagoon' : ''}`} />
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

function AccountBlock({ compact }: { compact?: boolean }) {
  const { name, role, signOut, switchRole } = useSession()
  const { theme, toggle } = useTheme()
  const nextTheme = theme === 'dark' ? 'light' : 'dark'

  return (
    <div className={compact ? 'flex items-center gap-1' : 'space-y-1'}>
      {switchRole ? (
        <label className="flex items-center gap-2 text-xs">
          <span className={compact ? 'sr-only' : ''}>Demo role</span>
          <select
            value={role}
            onChange={(event) => switchRole(event.target.value as Role)}
            className="min-h-8 rounded-full border border-line bg-paper px-2.5 text-xs text-ink"
          >
            <option value="ADMIN">Admin</option>
            <option value="DOCTOR">Doctor</option>
            <option value="PATIENT">Patient</option>
          </select>
        </label>
      ) : null}
      {!compact && (
        <p className="flex items-center gap-3 px-1 py-1">
          <span aria-hidden className="display grid size-9 place-items-center rounded-full bg-ink text-sm text-mist">{name.replace(/^Dr /, '').slice(0, 1)}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{name}</span>
            <span className="block text-xs text-ink-soft capitalize">{role?.toLowerCase()}</span>
          </span>
        </p>
      )}
      <button
        type="button"
        onClick={toggle}
        aria-label={`Switch to ${nextTheme} mode`}
        className="inline-flex min-h-10 items-center gap-2 rounded-full px-2.5 text-sm text-ink-soft transition-colors hover:bg-line/60 hover:text-ink"
      >
        <motion.span key={theme} initial={{ rotate: -90, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 18 }}>
          {theme === 'dark' ? <Sun aria-hidden className="size-4" /> : <Moon aria-hidden className="size-4" />}
        </motion.span>
        {!compact && `${nextTheme === 'dark' ? 'Dark' : 'Light'} mode`}
      </button>
      <button
        type="button"
        onClick={signOut}
        aria-label="Sign out"
        className="inline-flex min-h-10 items-center gap-2 rounded-full px-2.5 text-sm text-ink-soft transition-colors hover:bg-line/60 hover:text-ink"
      >
        <LogOut aria-hidden className="size-4" />
        {!compact && 'Sign out'}
      </button>
    </div>
  )
}

function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2.5 ${className}`}>
      <span className="grid size-8 place-items-center rounded-full bg-ink text-mist">
        <HeartPulse aria-hidden strokeWidth={1.8} className="beat size-4" />
      </span>
      <span className="display text-[22px] leading-none">MedPlatf</span>
    </span>
  )
}
