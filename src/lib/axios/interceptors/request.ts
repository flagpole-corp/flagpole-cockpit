import type { InternalAxiosRequestConfig } from 'axios'
import { getToken, getCurrentOrganization } from '~/lib/utils/auth'

export const requestInterceptor = (config: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
  const token = getToken()

  if (token) {
    config.headers.Authorization = `Bearer ${token}`

    // Add organization context
    const orgId = getCurrentOrganization(token)
    if (orgId) {
      config.headers['x-organization-id'] = orgId
    }
  }

  return config
}

//eslint-disable-next-line
export const requestErrorInterceptor = (error: any) => {
  return Promise.reject(error)
}
