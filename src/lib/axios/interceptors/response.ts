import type { AxiosResponse } from 'axios'
import { removeToken, redirectToShell } from '~/lib/utils/auth'

export const responseInterceptor = (response: AxiosResponse): AxiosResponse => {
  return response
}

//eslint-disable-next-line
export const responseErrorInterceptor = (error: any): void | Promise<unknown> => {
  if (error.response?.status === 401) {
    // Clear token and redirect to shell
    removeToken()
    redirectToShell('/signin')
  }

  return Promise.reject(error)
}
