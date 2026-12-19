import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { ShieldAlert } from 'lucide-react'
import { lazy, Suspense, type ReactNode } from 'react'
import { Link, Route, Routes, useLocation } from 'react-router'
import { useRole, useSession } from './auth/session'
import { Shell } from './components/Shell'
import { ToastProvider } from './components/Toast'
import { Button, Dialog, EmptyState, Skeleton } from './components/ui'
import { can, type Permission } from './lib/permissions'

const Overview = lazy(() => import('./pages/Overview'))
const Appointments = lazy(() => import('./pages/Appointments'))
const Patients = lazy(() => import('./pages/Patients'))
const Doctors = lazy(() => import('./pages/Doctors'))
const Accounts = lazy(() => import('./pages/Accounts'))
const Profile = lazy(() => import('./pages/Profile'))
const PatientFilePage = lazy(() => import('./pages/PatientFile').then((m) => ({ default: m.PatientFilePage })))
const MyFilePage = lazy(() => import('./pages/PatientFile').then((m) => ({ default: m.MyFilePage })))

function Allowed({ needs, children }: { needs: Permission; children: ReactNode }) {
  const role = useRole()
  if (can(role, needs)) return children
  return (
    <>
      <h1 className="mb-8 text-4xl md:text-5xl">Not available</h1>
      <EmptyState
        icon={ShieldAlert}
        title="Your role cannot open this page"
        hint="Ask an administrator if you think you should have access."
        action={<GoHome />}
      />
    </>
  )
}

function GoHome() {
  return (
    <Link to="/" data-magnetic="" className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-sm font-medium text-mist hover:bg-lagoon-deep">
      Back to overview
    </Link>
  )
}

function NotFound() {
  return (
    <>
      <h1 className="mb-8 text-4xl md:text-5xl">Page not found</h1>
      <EmptyState icon={ShieldAlert} title="This address does not exist" hint="It may have moved." action={<GoHome />} />
    </>
  )
}

function NoRole() {
  const { signOut } = useSession()
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-md">
        <h1 className="sr-only">No access</h1>
        <EmptyState
          icon={ShieldAlert}
          title="This login has no clinic role"
          hint="Ask an administrator to give you the admin, doctor or patient role, then sign in again."
          action={<Button tone="quiet" onClick={signOut}>Sign out</Button>}
        />
      </div>
    </main>
  )
}

/**
 * Routes gets the location as a prop so that the page on its way out keeps rendering
 * itself. Without that it would switch to the new route during the exit, and the new
 * page would mount twice, losing any dialog opened in between.
 */
function Pages() {
  const location = useLocation()
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 16, filter: 'blur(6px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
        transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      >
        <Suspense fallback={<Skeleton />}>
          <Routes location={location}>
            <Route path="/" element={<Overview />} />
            <Route path="/appointments" element={<Appointments />} />
            <Route path="/patients" element={<Allowed needs="patients.list"><Patients /></Allowed>} />
            <Route path="/patients/:id" element={<Allowed needs="patients.list"><PatientFilePage /></Allowed>} />
            <Route path="/my-file" element={<Allowed needs="file.own"><MyFilePage /></Allowed>} />
            <Route path="/doctors" element={<Allowed needs="doctors.list"><Doctors /></Allowed>} />
            <Route path="/accounts" element={<Allowed needs="accounts.manage"><Accounts /></Allowed>} />
            <Route path="/profile" element={<Allowed needs="profile.own"><Profile /></Allowed>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </motion.div>
    </AnimatePresence>
  )
}

export function App({ sessionExpired = false }: { sessionExpired?: boolean }) {
  const session = useSession()

  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        {session.role ? (
          <Shell>
            <Pages />
          </Shell>
        ) : (
          <NoRole />
        )}
        <Dialog
          open={sessionExpired}
          title="Your session has ended"
          description="You were signed out, probably after a period of inactivity. Sign in again to carry on. Anything you had not saved may need re-entering."
        >
          <div className="flex justify-end">
            <Button onClick={session.signInAgain}>Sign in again</Button>
          </div>
        </Dialog>
      </ToastProvider>
    </MotionConfig>
  )
}
