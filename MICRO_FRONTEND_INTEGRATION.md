# Flagpole Shell - Micro Frontend Integration Guide

This guide explains how to integrate your micro-frontend applications with the Flagpole Shell application. The shell handles all authentication, routing, and product selection, so your micro-frontend can focus purely on its product functionality.

## Table of Contents

1. [Overview](#overview)
2. [What the Shell Provides](#what-the-shell-provides)
3. [Authentication Flow](#authentication-flow)
4. [Receiving Authentication Token](#receiving-authentication-token)
5. [JWT Token Structure](#jwt-token-structure)
6. [Setting Up Your Micro Frontend](#setting-up-your-micro-frontend)
7. [Module Federation Configuration](#module-federation-configuration)
8. [Communication with Shell](#communication-with-shell)
9. [Product URLs Configuration](#product-urls-configuration)
10. [Example Implementation](#example-implementation)

---

## Overview

The Flagpole Shell is a central application that manages:
- User authentication (sign-up, sign-in, Google OAuth, logout)
- Organization management
- Product selection and routing
- JWT token distribution to micro frontends

**Your micro-frontend should NOT implement:**
- ❌ Login/signup pages
- ❌ Authentication flows
- ❌ Token management
- ❌ Organization switching UI

**Your micro-frontend should:**
- ✅ Receive and decode JWT tokens from the shell
- ✅ Use token data for authorization
- ✅ Focus on product-specific functionality
- ✅ Optionally use Module Federation for shared dependencies

---

## What the Shell Provides

### 1. Complete Authentication System
- Email/password authentication
- Google OAuth integration
- Password reset functionality
- Email verification
- Session management

### 2. Lobby/Product Selection
- Displays all products the user has access to
- Shows user's role and permissions per product
- Subscription information
- Organization context

### 3. Product Routing
- When a user selects a product, they are navigated to that product's URL
- The selected product is saved and persists across sessions
- Users cannot navigate back to lobby once a product is selected
- JWT token is passed to your micro frontend

### 4. Organization Context
- Current organization is embedded in the JWT token
- All API calls automatically include organization context
- Organization switching generates a new token with updated permissions

---

## Authentication Flow

```mermaid
sequenceDiagram
    User->>Shell: Visit app
    Shell->>Shell: Check authentication
    alt Not Authenticated
        Shell->>User: Show sign-in page
        User->>Shell: Enter credentials
        Shell->>API: POST /api/auth/login
        API->>Shell: Return JWT token
    end
    Shell->>Shell: Store token in localStorage
    Shell->>User: Show lobby with products
    User->>Shell: Click product (e.g., Feature Flags)
    Shell->>Shell: Save selected product
    Shell->>MicroFrontend: Navigate to product URL + pass token
    MicroFrontend->>MicroFrontend: Receive token from URL or localStorage
    MicroFrontend->>MicroFrontend: Decode JWT and render app
```

---

## Receiving Authentication Token

When the shell navigates to your micro frontend, the JWT token is available through:

### Method 1: LocalStorage (Recommended for same-domain)
```typescript
const token = localStorage.getItem('access_token');
```

### Method 2: URL Parameter (For cross-domain)
```typescript
// Your app URL: http://localhost:3001?token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
const urlParams = new URLSearchParams(window.location.search);
const token = urlParams.get('token');

if (token) {
  // Store it locally
  localStorage.setItem('access_token', token);
  // Clean URL
  window.history.replaceState({}, document.title, window.location.pathname);
}
```

### Method 3: PostMessage API (For iframe embedding - future)
```typescript
// Shell sends token to iframe
window.addEventListener('message', (event) => {
  if (event.origin !== 'http://localhost:3000') return; // Shell origin

  if (event.data.type === 'AUTH_TOKEN') {
    const token = event.data.token;
    localStorage.setItem('access_token', token);
  }
});
```

---

## JWT Token Structure

The JWT token contains all necessary user information:

```typescript
interface JWTPayload {
  sub: string;                    // User ID
  email: string;
  firstName?: string;
  lastName?: string;
  currentOrganization?: string;   // Current organization ID
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    role: 'owner' | 'admin' | 'member' | 'viewer';
    products: string[];
    joinedAt: string;
  }>;
  productAccess: Record<string, {
    enabled: boolean;
    role: string;
    permissions: string[];         // ['read', 'write', 'admin', 'manage_users', 'manage_billing']
    organizationId: string;
  }>;
  subscription?: {
    plan: 'trial' | 'free' | 'starter' | 'pro' | 'enterprise';
    status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'unpaid';
    trialEndsAt?: string;
    currentPeriodEnd?: string;
    maxUsers: number;
    maxProjects: number;
    maxFlags: number;
    maxEnvVars: number;
  };
  iat: number;                     // Issued at
  exp: number;                     // Expiration
}
```

### Example Token Payload
```json
{
  "sub": "507f1f77bcf86cd799439011",
  "email": "user@example.com",
  "firstName": "John",
  "lastName": "Doe",
  "currentOrganization": "507f191e810c19729de860ea",
  "organizations": [{
    "id": "507f191e810c19729de860ea",
    "name": "My Company",
    "slug": "my-company",
    "role": "owner",
    "products": ["feature-flags", "env-vars"],
    "joinedAt": "2024-01-15T10:30:00.000Z"
  }],
  "productAccess": {
    "feature-flags": {
      "enabled": true,
      "role": "owner",
      "permissions": ["read", "write", "admin", "manage_users", "manage_billing"],
      "organizationId": "507f191e810c19729de860ea"
    }
  },
  "subscription": {
    "plan": "pro",
    "status": "active",
    "maxProjects": 20,
    "maxFlags": 500
  },
  "iat": 1705320600,
  "exp": 1705324200
}
```

---

## Setting Up Your Micro Frontend

### 1. Install Dependencies

```bash
npm install jwt-decode axios
```

### 2. Create Token Utilities

```typescript
// src/lib/utils/auth.ts
import { jwtDecode } from 'jwt-decode';
import type { JWTPayload } from './types';

export function getToken(): string | null {
  return localStorage.getItem('access_token');
}

export function decodeToken(token: string): JWTPayload {
  return jwtDecode<JWTPayload>(token);
}

export function isTokenValid(token: string | null): boolean {
  if (!token) return false;

  try {
    const decoded = jwtDecode<JWTPayload>(token);

    // Check expiration
    if (decoded.exp * 1000 < Date.now()) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function getCurrentOrganization(token: string): string | undefined {
  const decoded = decodeToken(token);
  return decoded.currentOrganization;
}

export function getUserPermissions(token: string, productKey: string): string[] {
  const decoded = decodeToken(token);
  return decoded.productAccess[productKey]?.permissions || [];
}

export function hasPermission(token: string, productKey: string, permission: string): boolean {
  const permissions = getUserPermissions(token, productKey);
  return permissions.includes(permission);
}
```

### 3. Create API Client

```typescript
// src/lib/api/client.ts
import axios from 'axios';
import { getToken, getCurrentOrganization } from '../utils/auth';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add token to all requests
api.interceptors.request.use((config) => {
  const token = getToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;

    // Add organization context
    const orgId = getCurrentOrganization(token);
    if (orgId) {
      config.headers['x-organization-id'] = orgId;
    }
  }

  return config;
});

// Handle 401 errors by redirecting to shell
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Clear token and redirect to shell
      localStorage.removeItem('access_token');
      const shellUrl = import.meta.env.VITE_SHELL_URL || 'http://localhost:3000';
      window.location.href = `${shellUrl}/signin`;
    }
    return Promise.reject(error);
  }
);

export default api;
```

### 4. Create Auth Context/Hook

```typescript
// src/lib/hooks/useAuth.ts
import { useState, useEffect } from 'react';
import { getToken, decodeToken, isTokenValid } from '../utils/auth';
import type { JWTPayload } from '../utils/types';

export function useAuth(productKey: string) {
  const [user, setUser] = useState<JWTPayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [permissions, setPermissions] = useState<string[]>([]);

  useEffect(() => {
    const token = getToken();

    if (!token || !isTokenValid(token)) {
      // Redirect to shell
      const shellUrl = import.meta.env.VITE_SHELL_URL || 'http://localhost:3000';
      window.location.href = `${shellUrl}/signin`;
      return;
    }

    try {
      const decoded = decodeToken(token);
      setUser(decoded);

      // Get permissions for this product
      const productPermissions = decoded.productAccess[productKey]?.permissions || [];
      setPermissions(productPermissions);

      // Check if user has access to this product
      if (!decoded.productAccess[productKey]?.enabled) {
        // Redirect to shell lobby
        const shellUrl = import.meta.env.VITE_SHELL_URL || 'http://localhost:3000';
        window.location.href = `${shellUrl}/lobby`;
        return;
      }
    } catch (error) {
      console.error('Failed to decode token:', error);
      const shellUrl = import.meta.env.VITE_SHELL_URL || 'http://localhost:3000';
      window.location.href = `${shellUrl}/signin`;
    } finally {
      setIsLoading(false);
    }
  }, [productKey]);

  const hasPermission = (permission: string) => {
    return permissions.includes(permission);
  };

  const logout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('product-storage'); // Clear selected product
    const shellUrl = import.meta.env.VITE_SHELL_URL || 'http://localhost:3000';
    window.location.href = `${shellUrl}/signin`;
  };

  return {
    user,
    isLoading,
    permissions,
    hasPermission,
    logout,
  };
}
```

---

## Module Federation Configuration

Module Federation allows sharing dependencies between shell and micro frontends, reducing bundle size and ensuring version compatibility.

### Shell Configuration (Reference)

The shell is already configured with Module Federation:

```javascript
// vite.config.js (Shell)
import federation from '@originjs/vite-plugin-federation';

export default defineConfig({
  plugins: [
    federation({
      name: 'shell',
      remotes: {
        // Micro frontends can be added here
      },
      shared: [
        'react',
        'react-dom',
        '@mui/material',
        '@emotion/react',
        '@emotion/styled',
      ],
    }),
  ],
});
```

### Your Micro Frontend Configuration

```javascript
// vite.config.js (Your Micro Frontend)
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import federation from '@originjs/vite-plugin-federation';

export default defineConfig({
  plugins: [
    react(),
    federation({
      name: 'featureFlags', // Your product name
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/App',
      },
      shared: [
        'react',
        'react-dom',
        '@mui/material',
        '@emotion/react',
        '@emotion/styled',
      ],
    }),
  ],
  build: {
    target: 'esnext',
    minify: false,
    cssCodeSplit: false,
  },
  server: {
    port: 3001, // Different port for each micro frontend
    cors: true,
  },
});
```

### Package.json Configuration

Ensure your shared dependencies match the shell's versions:

```json
{
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "@mui/material": "^6.5.0",
    "@emotion/react": "^11.14.0",
    "@emotion/styled": "^11.14.1",
    "jwt-decode": "^4.0.0",
    "axios": "^1.12.2"
  }
}
```

---

## Communication with Shell

### Logout Functionality

Your micro frontend should provide a logout button that:
1. Clears the token from localStorage
2. Clears the selected product from localStorage
3. Redirects to the shell's sign-in page

```typescript
function logout() {
  localStorage.removeItem('access_token');
  localStorage.removeItem('product-storage');
  const shellUrl = import.meta.env.VITE_SHELL_URL || 'http://localhost:3000';
  window.location.href = `${shellUrl}/signin`;
}
```

### Product Switcher (Future Feature)

The shell will provide a product switcher component that:
- Clears the current selected product
- Navigates back to lobby
- Allows user to select a different product

For now, users must log out to switch products.

---

## Product URLs Configuration

### Environment Variables

The shell needs to know where your micro frontend is hosted. Configure these in the shell's `.env` file:

```bash
# Shell .env file
VITE_FEATURE_FLAGS_URL=http://localhost:3001
VITE_ENV_VARS_URL=http://localhost:3002
VITE_VISUAL_REGRESSION_URL=http://localhost:3003
VITE_ANALYTICS_URL=http://localhost:3004
VITE_MONITORING_URL=http://localhost:3005
```

### Your Micro Frontend .env

```bash
# Your micro frontend .env
VITE_API_URL=http://localhost:5000
VITE_SHELL_URL=http://localhost:3000
VITE_PRODUCT_KEY=feature-flags  # Your product identifier
```

---

## Example Implementation

### App.tsx

```typescript
import { useEffect } from 'react';
import { useAuth } from './lib/hooks/useAuth';
import { Dashboard } from './pages/Dashboard';

const PRODUCT_KEY = import.meta.env.VITE_PRODUCT_KEY || 'feature-flags';

function App() {
  const { user, isLoading, hasPermission, logout } = useAuth(PRODUCT_KEY);

  // Handle token from URL on initial load
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tokenFromUrl = urlParams.get('token');

    if (tokenFromUrl) {
      localStorage.setItem('access_token', tokenFromUrl);
      // Clean URL
      window.history.replaceState({}, document.title, window.location.pathname);
      // Reload to trigger useAuth
      window.location.reload();
    }
  }, []);

  if (isLoading) {
    return <div>Loading...</div>;
  }

  if (!user) {
    return null; // Will redirect in useAuth
  }

  return (
    <div className="app">
      <header>
        <h1>Feature Flags</h1>
        <div>
          <span>{user.email}</span>
          <button onClick={logout}>Logout</button>
        </div>
      </header>

      <main>
        <Dashboard
          canWrite={hasPermission('write')}
          canAdmin={hasPermission('admin')}
        />
      </main>
    </div>
  );
}

export default App;
```

### Protected Component Example

```typescript
// components/FlagEditor.tsx
import { useAuth } from '../lib/hooks/useAuth';

export function FlagEditor() {
  const { hasPermission } = useAuth('feature-flags');

  if (!hasPermission('write')) {
    return <div>You don't have permission to edit flags.</div>;
  }

  return (
    <div>
      {/* Edit UI */}
    </div>
  );
}
```

### API Call Example

```typescript
// services/flags.ts
import api from '../lib/api/client';

export async function getFlags() {
  const { data } = await api.get('/api/flags');
  return data;
}

export async function createFlag(flag: any) {
  const { data } = await api.post('/api/flags', flag);
  return data;
}

export async function updateFlag(id: string, flag: any) {
  const { data } = await api.put(`/api/flags/${id}`, flag);
  return data;
}
```

---

## TypeScript Types

Share these types across your micro frontend:

```typescript
// src/lib/utils/types.ts

export enum OrganizationRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  MEMBER = 'member',
  VIEWER = 'viewer',
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  role: OrganizationRole;
  products: string[];
  joinedAt: string;
}

export interface ProductAccess {
  enabled: boolean;
  role: OrganizationRole;
  permissions: string[];
  organizationId: string;
}

export interface Subscription {
  plan: 'trial' | 'free' | 'starter' | 'pro' | 'enterprise';
  status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'unpaid';
  trialEndsAt?: string;
  currentPeriodEnd?: string;
  maxUsers: number;
  maxProjects: number;
  maxFlags: number;
  maxEnvVars: number;
}

export interface JWTPayload {
  sub: string;
  email: string;
  firstName?: string;
  lastName?: string;
  currentOrganization?: string;
  organizations: Organization[];
  productAccess: Record<string, ProductAccess>;
  subscription?: Subscription;
  iat: number;
  exp: number;
}
```

---

## Summary

### Key Points

1. **Remove all authentication code** from your micro frontend - the shell handles this
2. **Receive JWT token** from localStorage or URL parameter
3. **Decode token** to get user info, permissions, and organization context
4. **Check permissions** before rendering UI or making API calls
5. **Add organization header** to all API requests
6. **Redirect to shell** on authentication errors or missing permissions
7. **Use Module Federation** to share dependencies with shell
8. **Configure product URLs** in shell's environment variables

### Checklist for Integration

- [ ] Remove login/signup pages from your app
- [ ] Install jwt-decode and axios
- [ ] Create token utilities and auth hook
- [ ] Set up API client with token interceptor
- [ ] Configure Module Federation in vite.config.js
- [ ] Add .env variables for shell URL and product key
- [ ] Implement logout that redirects to shell
- [ ] Handle token from URL on initial load
- [ ] Check permissions before rendering protected UI
- [ ] Test authentication flow end-to-end
- [ ] Provide product URL to shell team for configuration

### Support

If you have questions or need assistance integrating your micro frontend:
1. Check the shell's environment configuration
2. Verify JWT token is being passed correctly
3. Ensure product key matches in both shell and your app
4. Confirm API endpoints are configured correctly
5. Contact the platform team for additional support
