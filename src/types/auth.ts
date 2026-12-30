export type RoleId =
  | 'employee'
  | 'team_leader'
  | 'hr'
  | 'manager'
  | 'finance'
  | 'pdo'
  | 'ceo';

export interface RoleOption {
  id: RoleId;
  label: string;
  description: string;
  dashboardTitle: string;
  dashboardPath: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
  rememberMe: boolean;
  requestedRole?: RoleId;
}

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  assignedRole: RoleId;
}

export interface LoginApiResponse {
  user: AuthenticatedUser;
  token?: string;
  message?: string;
}

export interface AuthSuccessResult {
  status: 'authenticated';
  user: AuthenticatedUser;
  requestedRole?: RoleId;
  verifiedDashboardPath: string;
  verifiedDashboardTitle: string;
  message: string;
}

export interface AuthErrorResult {
  status: 'error';
  code:
    | 'VALIDATION_ERROR'
    | 'INVALID_CREDENTIALS'
    | 'ROLE_MISMATCH'
    | 'NETWORK_ERROR'
    | 'SERVER_ERROR';
  message: string;
  assignedRole?: RoleId;
}

export type LoginResult = AuthSuccessResult | AuthErrorResult;

export interface ForgotPasswordResult {
  status: 'sent' | 'error';
  message: string;
}
