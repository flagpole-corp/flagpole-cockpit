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
  /** Plaintext: only in the response that issues the key (create/rotate/replace). Never listed. */
  key?: string
  keyPrefix?: string
  keyLast4?: string
  /** Environment key, or null for a legacy project-wide key. */
  environment?: string | null
  environmentName?: string | null
  environmentProtected?: boolean
  canManage?: boolean
  canReplace?: boolean
  canRestore?: boolean
  replacedWith?: string[]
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
  /** Omit for a legacy project-wide key. */
  environment?: string
}

export interface ReplaceApiKeyDto {
  gracePeriodHours?: number
  environments?: string[]
}

export interface ReplaceApiKeyResponse {
  createdKeys: ApiKey[]
  keptEnvironments: string[]
  legacyKey: ApiKey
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

const isCurrent = (k: ApiKey): boolean =>
  k.isActive && !k.rotatedTo && !k.replacedWith?.length && (k.status ? k.status !== 'expired' : true)

/**
 * The key SDKs should use right now: the newest working key. With
 * `environment` given, only that environment's keys are considered (null =
 * legacy project-wide keys); without it, any key.
 */
export const getCurrentApiKey = (keys: ApiKey[] | undefined, environment?: string | null): ApiKey | undefined =>
  keys?.find((k) => isCurrent(k) && (environment === undefined || (k.environment ?? null) === environment))
