import { createBrowserRouter, Navigate, RouterProvider, type RouteObject } from 'react-router-dom'
import { ProtectedRoute } from '../components/auth/ProtectedRoute/ProtectedRoute'
import { createRoute } from '../factories/createRoute'
import { BasePageLayout } from '~/components'
import { DASHBOARD_ROUTES } from './dashboard'

export const APP_ROUTES = {
  HOME: createRoute({ path: '/' }),
  // Auth routes removed - handled by shell
} as const

export const router = createBrowserRouter([
  {
    path: APP_ROUTES.HOME.path,
    element: (
      <ProtectedRoute>
        <Navigate to={'/dashboard'} replace />
      </ProtectedRoute>
    ),
  },
  {
    element: (
      <ProtectedRoute>
        <BasePageLayout />
      </ProtectedRoute>
    ),
    children: [...DASHBOARD_ROUTES] as RouteObject[],
  },
] satisfies RouteObject[])

export const AppRouter = (): JSX.Element => {
  return <RouterProvider router={router} />
}
