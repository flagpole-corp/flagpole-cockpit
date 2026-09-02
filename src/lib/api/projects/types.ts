export interface ProjectEnvironment {
  key: string
  name: string
  isDefault: boolean
  color?: string
  archived: boolean
}

export interface Project {
  _id: string
  name: string
  description: string
  organization: string
  status: string
  environments?: ProjectEnvironment[]
  updatedAt: string
  createdAt: string
}

export interface CreateProjectEnvironmentData {
  key: string
  name: string
  color?: string
}

export interface UpdateProjectEnvironmentData {
  name?: string
  color?: string
  archived?: boolean
}

export const projectKeys = {
  all: ['projects'] as const,
  lists: () => [...projectKeys.all, 'list'] as const,
  detail: (id: string) => [...projectKeys.all, id] as const,
  environments: (id: string) => [...projectKeys.all, id, 'environments'] as const,
}
