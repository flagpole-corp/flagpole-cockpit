# Micro Frontend Refactoring Summary

This document summarizes the refactoring changes made to transform the Flagpole Cockpit application into a micro frontend that integrates with a shell application for authentication.

## Overview

The application has been refactored to follow the micro-frontend architecture pattern where:
- **Shell application** handles all authentication, organization management, and product routing
- **This application** receives JWT tokens from the shell and focuses on feature flag functionality

## Changes Made

### 1. Dependencies Added

```bash
npm install jwt-decode @originjs/vite-plugin-federation
```

- `jwt-decode`: For decoding and validating JWT tokens from the shell
- `@originjs/vite-plugin-federation`: For Module Federation support

### 2. Vite Configuration (vite.config.ts)

**Updated** to include Module Federation plugin:
- Configured as `featureFlags` micro frontend
- Exposes `./App` component
- Shares React, Material-UI dependencies with shell
- Server runs on port 3001 with CORS enabled
- Build configuration optimized for Module Federation

### 3. New Authentication Utilities

**Created** `src/lib/utils/types.ts`:
- `JWTPayload` interface matching shell's token structure
- `Organization`, `ProductAccess`, `Subscription` types
- `OrganizationRole` enum

**Created** `src/lib/utils/auth.ts`:
- `getToken()` - Retrieve token from localStorage
- `setToken()` - Store token in localStorage
- `removeToken()` - Clear token and product storage
- `decodeToken()` - Decode JWT to payload
- `isTokenValid()` - Validate token expiration
- `getCurrentOrganization()` - Extract current org from token
- `getUserPermissions()` - Get product permissions
- `hasPermission()` - Check specific permission
- `redirectToShell()` - Redirect to shell application

**Created** `src/lib/hooks/useAuth.ts`:
- Modern React hook for authentication
- Validates token on mount
- Extracts user info and permissions
- Provides `hasPermission()` and `logout()` methods
- Auto-redirects to shell if no valid token

**Created** `src/lib/hooks/useAuthLegacy.ts`:
- Backward compatibility adapter for old auth store
- Maps JWT payload to legacy user structure
- Allows gradual migration of existing code
- Deprecated methods throw helpful errors

### 4. Axios Client Updates

**Updated** `src/lib/axios/interceptors/request.ts`:
- Now uses `getToken()` and `getCurrentOrganization()` from auth utils
- Removes dependency on auth store
- Automatically adds `Authorization` header with JWT
- Adds `x-organization-id` header from token

**Updated** `src/lib/axios/interceptors/response.ts`:
- Simplified error handling
- On 401 errors: clears token and redirects to shell
- Removed auth endpoint checking (no longer needed)

### 5. Application Entry Point

**Updated** `src/App.tsx`:
- Added token handling from URL parameters
- On mount, checks for `?token=...` in URL
- Saves token to localStorage and cleans URL
- Reloads to trigger authentication checks

### 6. Protected Routes

**Updated** `src/components/auth/ProtectedRoute/ProtectedRoute.tsx`:
- Simplified to only check JWT token validity
- Removed dependency on auth store
- Redirects to shell if token is invalid/missing
- Removed complex auth flow logic (handled by shell)

**Updated** `src/routes/index.tsx`:
- Removed all authentication routes (signin, signup, reset-password, etc.)
- Simplified to only product routes
- All routes are protected by default
- Home route redirects to dashboard

### 7. Logout Functionality

**Updated** `src/components/shared/OptionsMenu/OptionsMenu.tsx`:
- Now uses `useAuth()` hook instead of auth store
- Logout redirects to shell's signin page
- Clears all authentication data

### 8. Environment Variables

**Updated** `.env.dev`:
```env
VITE_SHELL_URL=http://localhost:3000
VITE_PRODUCT_KEY=feature-flags
```

**Created** `.env.example`:
- Template for required environment variables
- Documents shell URL and product key

### 9. Removed Files

**Deleted** `src/pages/auth/`:
- `sign-in/` - Sign-in page (handled by shell)
- `reset-password/` - Password reset (handled by shell)
- `accept-invitation/` - Invitation acceptance (handled by shell)
- `callback/` - OAuth callback (handled by shell)

These pages are no longer needed as authentication is handled by the shell.

## Migration Path for Existing Code

### For components using `useAuthStore`:

**Option 1: Use new `useAuth` hook (recommended)**
```typescript
// Old
import { useAuthStore } from '~/stores/auth.store'
const { user, logout } = useAuthStore()

// New
import { useAuth } from '~/lib/hooks/useAuth'
const { user, logout, hasPermission } = useAuth()
```

**Option 2: Use legacy adapter (temporary)**
```typescript
// For backward compatibility during transition
import { useAuthStoreLegacy } from '~/lib/hooks/useAuthLegacy'
const { user, logout } = useAuthStoreLegacy()
```

### For direct token access:

```typescript
import { getToken, isTokenValid, decodeToken } from '~/lib/utils/auth'

const token = getToken()
if (token && isTokenValid(token)) {
  const payload = decodeToken(token)
  // Use payload data
}
```

### For permission checks:

```typescript
import { useAuth } from '~/lib/hooks/useAuth'

function MyComponent() {
  const { hasPermission } = useAuth()

  if (!hasPermission('write')) {
    return <div>Read-only access</div>
  }

  return <div>Full access</div>
}
```

## Testing the Integration

### 1. Local Development Setup

1. Ensure the shell application is running on `http://localhost:3000`
2. Start this application: `npm run dev` (runs on `http://localhost:3001`)
3. Navigate to the shell application
4. Sign in through the shell
5. Select the "Feature Flags" product
6. Shell should navigate to this app with token

### 2. Token Flow

1. Shell navigates to: `http://localhost:3001?token=eyJhbGc...`
2. App extracts token from URL
3. Token saved to localStorage as `access_token`
4. URL cleaned (token removed)
5. Page reloads
6. ProtectedRoute validates token
7. If valid, app renders
8. If invalid, redirects to shell signin

### 3. API Calls

All API calls automatically include:
- `Authorization: Bearer <token>` header
- `x-organization-id: <orgId>` header (from token)

### 4. Logout Flow

1. User clicks logout
2. Token cleared from localStorage
3. Product storage cleared
4. Redirects to: `http://localhost:3000/signin`

## Key Benefits

1. **Single Authentication Source**: Shell handles all auth complexity
2. **Simplified Codebase**: Removed auth pages, auth flows, OAuth handling
3. **Shared Dependencies**: Module Federation reduces bundle size
4. **Better Security**: Centralized token management
5. **Easier Maintenance**: Auth logic in one place (shell)
6. **Scalability**: Easy to add more micro frontends

## Next Steps

1. **Update remaining auth store usages** to use new `useAuth` hook
2. **Test all user flows** with shell integration
3. **Update deployment** to work with shell in production
4. **Configure production URLs** in environment variables
5. **Remove legacy adapter** once all code migrated
6. **Update documentation** for new authentication flow

## Files to Review

- `MICRO_FRONTEND_INTEGRATION.md` - Complete integration guide
- `src/lib/utils/auth.ts` - Token utilities
- `src/lib/hooks/useAuth.ts` - Auth hook
- `src/lib/utils/types.ts` - JWT types
- `vite.config.ts` - Module Federation config
- `.env.example` - Environment variables template

## Breaking Changes

⚠️ **This refactoring introduces breaking changes:**

1. **No standalone authentication**: App cannot run without shell
2. **Auth store deprecated**: Use `useAuth` hook instead
3. **Auth pages removed**: Cannot access signin/signup directly
4. **Different user object structure**: JWT payload vs. previous User type
5. **Environment variables required**: Must set `VITE_SHELL_URL`

## Support

For questions or issues:
1. Review the integration guide: `MICRO_FRONTEND_INTEGRATION.md`
2. Check JWT token structure and payload
3. Verify shell is running and configured correctly
4. Ensure environment variables are set
5. Check browser console for redirect/auth errors
