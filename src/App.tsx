import { useEffect } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { AppRouter } from './routes'
import { queryClient } from './lib/queryClient'
import { DrawerProvider, ModalProvider, ProjectProvider } from './contexts'
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider'
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import { setToken } from './lib/utils/auth'

const App = (): JSX.Element => {
  // Handle token from URL on initial load
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    const tokenFromUrl = urlParams.get('token')
    const existingToken = localStorage.getItem('access_token')

    console.log('App - Token check:', {
      hasTokenInUrl: !!tokenFromUrl,
      hasTokenInStorage: !!existingToken,
      tokenLength: tokenFromUrl?.length,
      currentUrl: window.location.href
    })

    if (tokenFromUrl) {
      console.log('App - Saving token from URL to localStorage')
      setToken(tokenFromUrl)
      // Clean URL
      window.history.replaceState({}, document.title, window.location.pathname)
      console.log('App - Reloading page to trigger auth checks')
      // Reload to trigger authentication checks
      window.location.reload()
    } else if (!existingToken) {
      console.log('App - No token in URL or localStorage, shell should handle auth')
    } else {
      console.log('App - Using existing token from localStorage')
    }
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <ModalProvider>
          <DrawerProvider>
            <ProjectProvider>
              <AppRouter />
            </ProjectProvider>
          </DrawerProvider>
        </ModalProvider>
      </LocalizationProvider>
    </QueryClientProvider>
  )
}

export default App
