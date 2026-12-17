import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CalendarOff,
  CheckSquare,
  Clock,
  FolderKanban,
  Gauge,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Settings,
  TrendingUp,
  User,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type { ManagerModuleId } from '../types/manager';

export interface ManagerNavItem {
  id: ManagerModuleId | 'logout';
  label: string;
  icon: LucideIcon;
  group: string;
}

export const MANAGER_NAV_ITEMS: ManagerNavItem[] = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard, group: 'Department Operations' },
  { id: 'department', label: 'Department Management', icon: Building2, group: 'Department Operations' },
  { id: 'team-leaders', label: 'Team Leader Management', icon: UserCheck, group: 'Department Operations' },
  { id: 'employees', label: 'Employee Management', icon: Users, group: 'Department Operations' },
  { id: 'projects', label: 'Project Management', icon: FolderKanban, group: 'Execution & Delivery' },
  { id: 'tasks', label: 'Task Management', icon: CheckSquare, group: 'Execution & Delivery' },
  { id: 'attendance', label: 'Attendance Monitoring', icon: Clock, group: 'Workforce & Time' },
  { id: 'leaves', label: 'Leave Management', icon: CalendarOff, group: 'Workforce & Time' },
  { id: 'performance', label: 'Performance Management', icon: TrendingUp, group: 'Strategy & Capacity' },
  { id: 'workload', label: 'Workload Management', icon: Gauge, group: 'Strategy & Capacity' },
  { id: 'meetings', label: 'Meetings & Communication', icon: MessageSquare, group: 'Governance & Insights' },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3, group: 'Governance & Insights' },
  { id: 'issues', label: 'Issues & Escalations', icon: AlertTriangle, group: 'Governance & Insights' },
  { id: 'budget', label: 'Budget & Expenses', icon: Wallet, group: 'Governance & Insights' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Account & System' },
  { id: 'profile', label: 'My Profile', icon: User, group: 'Account & System' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Account & System' },
  { id: 'logout', label: 'Logout', icon: LogOut, group: 'Account & System' },
];

export function getManagerModuleMeta(id: ManagerModuleId): ManagerNavItem {
  return MANAGER_NAV_ITEMS.find((i) => i.id === id) ?? MANAGER_NAV_ITEMS[0];
}
