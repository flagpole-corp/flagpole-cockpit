import type { UseMutationResult } from '@tanstack/react-query'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type {
  ApiKey,
  CreateApiKeyDto,
  ReplaceApiKeyDto,
  ReplaceApiKeyResponse,
  RotateApiKeyDto,
  RotateApiKeyResponse,
} from './types'
import { apiKeyKeys } from './types'
import { isAxiosError } from 'axios'
import { useAuthStore } from '~/stores/auth.store'
import api from '~/lib/axios'
import { toast } from 'react-toastify'

export const useCreateApiKey = (): UseMutationResult<ApiKey, Error, CreateApiKeyDto> => {
  const { user } = useAuthStore()
  const organizationId = user?.currentOrganization
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (createApiKeyDto: CreateApiKeyDto) => {
      const { data } = await api.post<ApiKey>('/api/api-keys', createApiKeyDto, {
        headers: {
          'x-project-id': createApiKeyDto.projectId,
          'x-organization-id': organizationId,
        },
      })
      return data
    },
    onSuccess: (newApiKey, variables) => {
      queryClient.setQueryData<ApiKey[]>(apiKeyKeys.list(variables.projectId, organizationId), (old) => {
        if (!old) return [newApiKey]
        return [...old, newApiKey]
      })
      toast.success('API key created successfully')
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Failed to create API key'))
    },
  })
}

const errorMessage = (error: unknown, fallback: string): string => {
  if (isAxiosError(error)) {
    const message = (error.response?.data as { message?: string | string[] } | undefined)?.message
    if (Array.isArray(message)) return message.join(', ')
    if (message) return message
    if (error.response?.status === 403) return 'Only organization owners and admins can manage API keys'
  }
  return fallback
}

const useInvalidateApiKeys = (): (() => Promise<void>) => {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: apiKeyKeys.lists() })
}

export const useRotateApiKey = (): UseMutationResult<
  RotateApiKeyResponse,
  Error,
  { id: string; projectId: string; data: RotateApiKeyDto }
> => {
  const invalidate = useInvalidateApiKeys()

  return useMutation({
    mutationFn: async ({ id, projectId, data }) => {
      const { data: response } = await api.post<RotateApiKeyResponse>(`/api/api-keys/${id}/rotate`, data, {
        headers: { 'x-project-id': projectId },
      })
      return response
    },
    onSuccess: async () => {
      await invalidate()
      toast.success('API key rotated')
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Failed to rotate API key'))
    },
  })
}

export const useUpdateApiKeyExpiry = (): UseMutationResult<
  ApiKey,
  Error,
  { id: string; expiresAt: string; successMessage?: string }
> => {
  const invalidate = useInvalidateApiKeys()

  return useMutation({
    mutationFn: async ({ id, expiresAt }) => {
      const { data } = await api.patch<ApiKey>(`/api/api-keys/${id}/expiry`, { expiresAt })
      return data
    },
    onSuccess: async (_data, { successMessage }) => {
      await invalidate()
      toast.success(successMessage ?? 'Expiry updated')
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Failed to update expiry'))
    },
  })
}

export const useRollbackApiKey = (): UseMutationResult<
  { restoredKey: ApiKey; revokedKey: ApiKey },
  Error,
  { id: string }
> => {
  const invalidate = useInvalidateApiKeys()

  return useMutation({
    mutationFn: async ({ id }) => {
      const { data } = await api.post<{ restoredKey: ApiKey; revokedKey: ApiKey }>(`/api/api-keys/${id}/rollback`)
      return data
    },
    onSuccess: async () => {
      await invalidate()
      toast.success('Rolled back: the previous key is active again')
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Failed to roll back'))
    },
  })
}

export const useReplaceApiKey = (): UseMutationResult<
  ReplaceApiKeyResponse,
  Error,
  { id: string; data: ReplaceApiKeyDto }
> => {
  const invalidate = useInvalidateApiKeys()

  return useMutation({
    mutationFn: async ({ id, data }) => {
      const { data: response } = await api.post<ReplaceApiKeyResponse>(`/api/api-keys/${id}/replace`, data)
      return response
    },
    onSuccess: async () => {
      await invalidate()
      toast.success('Environment keys created')
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Failed to replace the key'))
    },
  })
}

export const useRestoreApiKey = (): UseMutationResult<ApiKey, Error, { id: string }> => {
  const invalidate = useInvalidateApiKeys()

  return useMutation({
    mutationFn: async ({ id }) => {
      const { data } = await api.post<ApiKey>(`/api/api-keys/${id}/restore`)
      return data
    },
    onSuccess: async () => {
      await invalidate()
      toast.success('Project-wide key restored')
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Failed to restore the key'))
    },
  })
}

export const useRevokeApiKey = (): UseMutationResult<ApiKey, Error, { id: string }> => {
  const invalidate = useInvalidateApiKeys()

  return useMutation({
    mutationFn: async ({ id }) => {
      const { data } = await api.patch<ApiKey>(`/api/api-keys/${id}/deactivate`)
      return data
    },
    onSuccess: async () => {
      await invalidate()
      toast.success('API key revoked')
    },
    onError: (error) => {
      toast.error(errorMessage(error, 'Failed to revoke the key'))
    },
  })
}
