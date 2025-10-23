import { useState, useEffect } from 'react'
import { getToken, decodeToken, isTokenValid, removeToken, redirectToShell } from '../utils/auth'
import type { JWTPayload } from '../utils/types'

const PRODUCT_KEY = import.meta.env.VITE_PRODUCT_KEY || 'feature-flags'

export function useAuth() {
  const [user, setUser] = useState<JWTPayload | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [permissions, setPermissions] = useState<string[]>([])

  useEffect(() => {
    const token = getToken()

    if (!token || !isTokenValid(token)) {
      // Redirect to shell
      redirectToShell('/signin')
      return
    }

    try {
      const decoded = decodeToken(token)
      setUser(decoded)

      // Get permissions for this product
      const productPermissions = decoded.productAccess[PRODUCT_KEY]?.permissions || []
      setPermissions(productPermissions)

      // Check if user has access to this product
      if (!decoded.productAccess[PRODUCT_KEY]?.enabled) {
        // Redirect to shell lobby
        redirectToShell('/lobby')
        return
      }
    } catch (error) {
      console.error('Failed to decode token:', error)
      redirectToShell('/signin')
    } finally {
      setIsLoading(false)
    }
  }, [])

  const hasPermission = (permission: string): boolean => {
    return permissions.includes(permission)
  }

  const logout = (): void => {
    removeToken()
    redirectToShell('/signin')
  }

  return {
    user,
    isLoading,
    permissions,
    hasPermission,
    logout,
  }
}
