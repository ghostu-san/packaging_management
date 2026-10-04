export type AppRole = 'manager' | 'packager' | 'delivery' | 'order_creator';

export interface UserProfile {
  id: string;
  full_name: string;
  role: AppRole;
  is_active: boolean;
}

export function getDefaultRouteForRole(role?: AppRole | null): string {
  switch (role) {
    case 'order_creator':
      return '/orders/new';
    case 'packager':
      return '/packing';
    case 'delivery':
      return '/delivery/queue';
    case 'manager':
      return '/dashboard';
    default:
      return '/login';
  }
}

export function hasRequiredRole(
  userRole?: AppRole | null,
  requiredRole?: AppRole | AppRole[]
): boolean {
  if (!userRole) return false;
  if (!requiredRole) return true;
  if (Array.isArray(requiredRole)) {
    return requiredRole.includes(userRole);
  }
  return userRole === requiredRole;
}
