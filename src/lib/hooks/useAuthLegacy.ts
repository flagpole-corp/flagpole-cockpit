/**
 * @deprecated This is a legacy adapter for the old auth store.
 * Use the new useAuth hook from './useAuth' instead.
 *
 * This adapter provides backward compatibility during the migration
 * to the micro-frontend architecture.
 */

import { getToken, decodeToken, isTokenValid, removeToken } from '../utils/auth'
import type { JWTPayload } from '../utils/types'

// Legacy User type adapter - maps JWT payload to old user structure
interface LegacyUser {
  _id: string
  id: string
  email: string
  firstName?: string
  lastName?: string
  currentOrganization: string
  organizations: Array<{
    organization: string
    role: string
    joinedAt: string
  }>
}

function mapJWTToLegacyUser(jwt: JWTPayload): LegacyUser {
  return {
    _id: jwt.sub,
    id: jwt.sub,
    email: jwt.email,
    firstName: jwt.firstName,
    lastName: jwt.lastName,
    currentOrganization: jwt.currentOrganization || '',
    organizations: jwt.organizations.map(org => ({
      organization: org.id,
      role: org.role,
      joinedAt: org.joinedAt,
    })),
  }
}

export function useAuthStoreLegacy() {
  const token = getToken()
  const isValid = token ? isTokenValid(token) : false

  let user: LegacyUser | null = null
  if (token && isValid) {
    try {
      const decoded = decodeToken(token)
      user = mapJWTToLegacyUser(decoded)
    } catch {
      user = null
    }
  }

  return {
    user,
    token,
    isLoading: false,
    error: null,
    remember: false,
    setUser: () => console.warn('useAuthStoreLegacy.setUser is deprecated'),
    setToken: () => console.warn('useAuthStoreLegacy.setToken is deprecated'),
    setError: () => console.warn('useAuthStoreLegacy.setError is deprecated'),
    setLoading: () => console.warn('useAuthStoreLegacy.setLoading is deprecated'),
    setRememberMe: () => console.warn('useAuthStoreLegacy.setRememberMe is deprecated'),
    getCurrentOrgRole: (): string | undefined => {
      if (!user?.currentOrganization || !user?.organizations) return undefined
      const currentOrg = user.organizations.find((org) => org.organization === user.currentOrganization)
      return currentOrg?.role
    },
    login: async () => {
      throw new Error('Login is handled by the shell application')
    },
    loginWithGoogle: async () => {
      throw new Error('Google login is handled by the shell application')
    },
    handleGoogleCallback: async () => {
      throw new Error('Google callback is handled by the shell application')
    },
    logout: async () => {
      removeToken()
      const shellUrl = import.meta.env.VITE_SHELL_URL || 'http://localhost:3000'
      window.location.href = `${shellUrl}/signin`
    },
  }
}
