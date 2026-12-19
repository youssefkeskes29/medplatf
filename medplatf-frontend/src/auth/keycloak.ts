import Keycloak from 'keycloak-js'
import { installInsecureOriginCrypto } from './insecure-origin-crypto'
import type { Session } from './session'
import type { Role } from '../lib/types'

const keycloak = new Keycloak({
  url: import.meta.env.VITE_KEYCLOAK_URL,
  realm: import.meta.env.VITE_KEYCLOAK_REALM,
  clientId: import.meta.env.VITE_KEYCLOAK_CLIENT_ID,
})

/** Redirects to the Keycloak login page if needed. Resolves once a session exists. */
export async function signIn(): Promise<Session> {
  installInsecureOriginCrypto()
  // Not 'login-required': with that, keycloak-js redirects by itself the moment a token
  // refresh fails, and the user would lose their work without seeing the expiry dialog.
  const authenticated = await keycloak.init({ onLoad: 'check-sso', pkceMethod: 'S256', checkLoginIframe: false })
  if (!authenticated) {
    await keycloak.login()
    await new Promise(() => undefined) // the browser is navigating away
  }

  const token = keycloak.tokenParsed ?? {}
  const roles = token.realm_access?.roles ?? []
  const role = (['ADMIN', 'DOCTOR', 'PATIENT'] as const).find((r) => roles.includes(r))

  return {
    role: role as Role | undefined,
    name: role === 'DOCTOR' && token.family_name
      ? `Dr ${token.family_name}`
      : (token.given_name as string) ?? (token.preferred_username as string) ?? 'there',
    signOut: () => keycloak.logout({ redirectUri: window.location.origin }),
    signInAgain: () => keycloak.login(),
  }
}

export async function getToken(): Promise<string> {
  await keycloak.updateToken(30)
  return keycloak.token as string
}
