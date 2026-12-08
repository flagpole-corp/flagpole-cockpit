export type ApiKeyStatus = 'active' | 'expiring' | 'expired' | 'revoked'
export type RotationReason = 'routine' | 'compromised'

export interface ApiKeyUserRef {
  _id: string
  email: string
  firstName?: string
  lastName?: string
}

export interface ApiKey {
  _id: string
  key: string
  name: string
  project: string | { _id: string; name: string }
  isActive: boolean
  lastUsed?: string | null
  createdAt: string
  updatedAt: string
  expiresAt?: string | null
  restoreUntil?: string | null
  rotatedFrom?: string | null
  rotatedTo?: string | null
  rotatedAt?: string | null
  rotatedBy?: ApiKeyUserRef | string | null
  rotationReason?: RotationReason | null
  revokedAt?: string | null
  revokedBy?: ApiKeyUserRef | string | null
  // computed by GET /api-keys
  status?: ApiKeyStatus
  canRotate?: boolean
  canRollback?: boolean
}

export interface CreateApiKeyDto {
  name: string
  projectId: string
}

export interface RotateApiKeyDto {
  reason: RotationReason
  gracePeriodHours?: number
  expiresAt?: string
}

export interface RotateApiKeyResponse {
  newKey: ApiKey
  previousKey: ApiKey
}

export const apiKeyKeys = {
  all: ['api-keys'] as const,
  lists: () => [...apiKeyKeys.all, 'list'] as const,
  list: (projectId: string, organizationId?: string) => [...apiKeyKeys.lists(), projectId, organizationId] as const,
}

/** The key SDKs should be configured with right now: the newest one that still authenticates. */
export const getCurrentApiKey = (keys: ApiKey[] | undefined): ApiKey | undefined =>
  keys?.find((k) => k.isActive && !k.rotatedTo && (k.status ? k.status !== 'expired' : true))
