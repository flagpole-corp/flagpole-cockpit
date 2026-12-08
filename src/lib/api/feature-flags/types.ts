import type { CreateFeatureFlagDto } from '@flagpole/api-types'

/**
 * Flag write payload. `environments` is a free-form list of the project's
 * environment keys (the generated `CreateFeatureFlagDto` still types it as the
 * legacy enum); `projectId` rides along for header routing and is stripped
 * before the request body is sent.
 */
export type FeatureFlagInput = Omit<Partial<CreateFeatureFlagDto>, 'environments'> & {
  environments?: string[]
  projectId?: string
}

export interface FeatureFlag {
  _id: string
  name: string
  description: string
  isEnabled: boolean
  project: string
  conditions: Record<string, unknown>
  environments: string[]
  createdAt: string
  updatedAt: string
}

export interface UseFeatureFlagsOptions {
  enabled?: boolean
}

export interface ToggleFlagVariables {
  flagId: string
  projectId: string
}

export interface ToggleFlagContext {
  previousFlags: FeatureFlag[] | undefined
}

export interface UpdateFeatureFlagVariables {
  id: string
  data: FeatureFlagInput
}

export interface DeleteFeatureFlagVariables {
  id: string
  projectId: string
}

export const flagKeys = {
  all: ['flags'] as const,
  lists: () => [...flagKeys.all, 'list'] as const,
  list: (projectId: string) => [...flagKeys.lists(), projectId] as const,
}
