export enum OrganizationRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  MEMBER = 'member',
  VIEWER = 'viewer',
}

export interface Organization {
  id: string
  name: string
  slug: string
  role: OrganizationRole
  products: string[]
  joinedAt: string
}

export interface ProductAccess {
  enabled: boolean
  role: OrganizationRole
  permissions: string[]
  organizationId: string
}

export interface Subscription {
  plan: 'trial' | 'free' | 'starter' | 'pro' | 'enterprise'
  status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'unpaid'
  trialEndsAt?: string
  currentPeriodEnd?: string
  maxUsers: number
  maxProjects: number
  maxFlags: number
  maxEnvVars: number
}

export interface JWTPayload {
  sub: string
  email: string
  firstName?: string
  lastName?: string
  currentOrganization?: string
  organizations: Organization[]
  productAccess: Record<string, ProductAccess>
  subscription?: Subscription
  iat: number
  exp: number
}
