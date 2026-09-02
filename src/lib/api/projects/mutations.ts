import type { UseMutationResult } from '@tanstack/react-query'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type {
  CreateProjectEnvironmentData,
  Project,
  ProjectEnvironment,
  UpdateProjectEnvironmentData,
} from './types'
import { projectKeys } from './types'
import { flagKeys } from '~/lib/api/feature-flags'
import api from '~/lib/axios'
import { toast } from 'react-toastify'

export const useCreateProject = (): UseMutationResult<Project, Error, { name: string; description?: string }> => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (data) => {
      const { data: response } = await api.post<Project>('/api/projects', data)
      return response
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() })
      toast.success('Project created successfully')
    },
    onError: () => {
      toast.error('Oh! Something went wrong :(')
    },
  })
}

export const useUpdateProject = (): UseMutationResult<
  Project,
  Error,
  { id: string; data: { name: string; description?: string } }
> => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ id, data }) => {
      const { data: response } = await api.patch<Project>(`/api/projects/${id}`, data)
      return response
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() })
    },
  })
}

export const useDeleteProject = (): UseMutationResult<void, Error, string> => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id) => {
      await api.delete(`/api/projects/${id}`)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() })
    },
  })
}

const invalidateEnvironments = (
  queryClient: ReturnType<typeof useQueryClient>,
  projectId: string
): void => {
  queryClient.invalidateQueries({ queryKey: projectKeys.environments(projectId) })
  queryClient.invalidateQueries({ queryKey: projectKeys.lists() })
  queryClient.invalidateQueries({ queryKey: flagKeys.list(projectId) })
}

export const useAddProjectEnvironment = (): UseMutationResult<
  ProjectEnvironment[],
  Error,
  { projectId: string; data: CreateProjectEnvironmentData }
> => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ projectId, data }) => {
      const { data: response } = await api.post<ProjectEnvironment[]>(
        `/api/projects/${projectId}/environments`,
        data
      )
      return response
    },
    onSuccess: (_data, { projectId }) => {
      invalidateEnvironments(queryClient, projectId)
      toast.success('Environment added')
    },
  })
}

export const useUpdateProjectEnvironment = (): UseMutationResult<
  ProjectEnvironment[],
  Error,
  { projectId: string; key: string; data: UpdateProjectEnvironmentData }
> => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ projectId, key, data }) => {
      const { data: response } = await api.patch<ProjectEnvironment[]>(
        `/api/projects/${projectId}/environments/${key}`,
        data
      )
      return response
    },
    onSuccess: (_data, { projectId }) => {
      invalidateEnvironments(queryClient, projectId)
      toast.success('Environment updated')
    },
  })
}

export const useRemoveProjectEnvironment = (): UseMutationResult<
  ProjectEnvironment[],
  Error,
  { projectId: string; key: string; force?: boolean }
> => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ projectId, key, force }) => {
      const { data: response } = await api.delete<ProjectEnvironment[]>(
        `/api/projects/${projectId}/environments/${key}`,
        { params: force ? { force: true } : undefined }
      )
      return response
    },
    onSuccess: (_data, { projectId }) => {
      invalidateEnvironments(queryClient, projectId)
      toast.success('Environment removed')
    },
  })
}
