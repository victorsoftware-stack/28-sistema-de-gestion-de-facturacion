export type UserRole = 'admin' | 'billing' | 'accountant' | 'client';

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  clientId: number | null;
}

export type Permission =
  | 'dashboard:view'
  | 'invoices:read'
  | 'invoices:write'
  | 'invoices:issue'
  | 'invoices:void'
  | 'payments:write'
  | 'clients:read'
  | 'clients:write'
  | 'products:read'
  | 'products:write'
  | 'reports:read'
  | 'reports:export'
  | 'audit:read'
  | 'settings:write'
  | 'users:manage';

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  admin: [
    'dashboard:view',
    'invoices:read',
    'invoices:write',
    'invoices:issue',
    'invoices:void',
    'payments:write',
    'clients:read',
    'clients:write',
    'products:read',
    'products:write',
    'reports:read',
    'reports:export',
    'audit:read',
    'settings:write',
    'users:manage',
  ],
  billing: [
    'dashboard:view',
    'invoices:read',
    'invoices:write',
    'invoices:issue',
    'invoices:void',
    'payments:write',
    'clients:read',
    'clients:write',
    'products:read',
    'reports:read',
    'reports:export',
  ],
  accountant: [
    'dashboard:view',
    'invoices:read',
    'clients:read',
    'products:read',
    'reports:read',
    'reports:export',
    'audit:read',
  ],
  client: ['invoices:read'],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

/**
 * Verifica propiedad de documento para prevenir IDOR (Broken Access Control).
 * Un usuario con rol 'client' solo puede acceder a documentos de su propio `clientId`.
 */
export function canAccessClientResource(user: SessionUser, resourceClientId: number): boolean {
  if (user.role === 'client') {
    return user.clientId !== null && user.clientId === resourceClientId;
  }
  return true;
}
