import type { ReactNode } from 'react'
import { useState, useEffect } from 'react'
import { Box, CircularProgress } from '@mui/material'
import { getToken, isTokenValid, redirectToShell } from '~/lib/utils/auth'

interface ProtectedRouteProps {
  children: ReactNode
  guestOnly?: boolean
}

export const ProtectedRoute = ({ children, guestOnly = false }: ProtectedRouteProps): JSX.Element => {
  const [isChecking, setIsChecking] = useState(true)

  useEffect(() => {
    // Small delay to allow App.tsx to process URL token first
    const checkAuth = setTimeout(() => {
      const token = getToken()
      const isValid = token && isTokenValid(token)

      console.log('ProtectedRoute - Token check:', {
        hasToken: !!token,
        isValid,
        guestOnly,
        tokenLength: token?.length,
        localStorage: Object.keys(localStorage)
      })

      // If this is not a guest-only route and there's no valid token, redirect to shell
      if (!guestOnly && !isValid) {
        console.log('ProtectedRoute - Redirecting to shell (no valid token)')
        console.log('ProtectedRoute - Shell URL:', import.meta.env.VITE_SHELL_URL || 'http://localhost:3000')
        redirectToShell('/signin')
        return
      }

      // Token is valid, allow rendering
      console.log('ProtectedRoute - Token valid, rendering app')
      setIsChecking(false)
    }, 100) // Small delay to allow URL processing

    return () => clearTimeout(checkAuth)
  }, [guestOnly])

  if (isChecking) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh">
        <CircularProgress />
      </Box>
    )
  }

  return <>{children}</>
}
