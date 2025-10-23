import { jwtDecode } from 'jwt-decode'
import type { JWTPayload } from './types'

export function getToken(): string | null {
  return localStorage.getItem('access_token')
}

export function setToken(token: string): void {
  localStorage.setItem('access_token', token)
}

export function removeToken(): void {
  localStorage.removeItem('access_token')
  localStorage.removeItem('product-storage')
}

export function decodeToken(token: string): JWTPayload {
  return jwtDecode<JWTPayload>(token)
}

export function isTokenValid(token: string | null): boolean {
  if (!token) {
    console.log('isTokenValid: No token provided')
    return false
  }

  try {
    const decoded = jwtDecode<JWTPayload>(token)
    const expirationTime = decoded.exp * 1000
    const now = Date.now()
    const isExpired = expirationTime < now

    console.log('isTokenValid:', {
      isExpired,
      expiresAt: new Date(expirationTime).toISOString(),
      now: new Date(now).toISOString(),
      timeRemaining: isExpired ? 'EXPIRED' : `${Math.floor((expirationTime - now) / 1000 / 60)} minutes`
    })

    // Check expiration
    if (isExpired) {
      return false
    }

    return true
  } catch (error) {
    console.error('isTokenValid: Failed to decode token', error)
    return false
  }
}

export function getCurrentOrganization(token: string): string | undefined {
  const decoded = decodeToken(token)
  return decoded.currentOrganization
}

export function getUserPermissions(token: string, productKey: string): string[] {
  const decoded = decodeToken(token)
  return decoded.productAccess[productKey]?.permissions || []
}

export function hasPermission(token: string, productKey: string, permission: string): boolean {
  const permissions = getUserPermissions(token, productKey)
  return permissions.includes(permission)
}

export function redirectToShell(path: string = '/signin'): void {
  const shellUrl = import.meta.env.VITE_SHELL_URL || 'http://localhost:3000'
  window.location.href = `${shellUrl}${path}`
}
