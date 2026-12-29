import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CheckSquare,
  Clock,
  FolderKanban,
  Home,
  Landmark,
  LayoutDashboard,
  LineChart,
  LogOut,
  Megaphone,
  PenLine,
  Settings,
  Target,
  User,
  Users,
} from 'lucide-react';

export type CeoModuleId =
  | 'overview'
  | 'analytics'
  | 'departments'
  | 'workforce'
  | 'attendance'
  | 'projects'
  | 'financials'
  | 'goals'
  | 'approvals'
  | 'risks'
  | 'reports'
  | 'announcements'
  | 'meetings'
  | 'notifications'
  | 'profile'
  | 'settings';

export interface CeoNavItem {
  id: CeoModuleId | 'logout';
  label: string;
  icon: LucideIcon;
  group: string;
}

export interface CeoTopTabItem {
  id: string;
  label: string;
  module: CeoModuleId;
}

export const CEO_TOP_TABS: CeoTopTabItem[] = [
  { id: 'tab-dashboard', label: 'DASHBOARD', module: 'overview' },
  { id: 'tab-hr', label: 'HR', module: 'workforce' },
  { id: 'tab-projects', label: 'Projects', module: 'projects' },
  { id: 'tab-attendance', label: 'Attendance', module: 'attendance' },
  { id: 'tab-payroll', label: 'Payroll', module: 'financials' },
  { id: 'tab-leave', label: 'Leave', module: 'approvals' },
  { id: 'tab-it', label: 'IT', module: 'risks' },
  { id: 'tab-accounts', label: 'Accounts', module: 'departments' },
  { id: 'tab-tasks', label: 'Task Management', module: 'analytics' },
  { id: 'tab-crew', label: 'Crew', module: 'meetings' },
  { id: 'tab-okrs', label: 'OKRs', module: 'goals' },
];

export const CEO_RAIL_ITEMS: CeoNavItem[] = [
  { id: 'overview', label: 'Executive Overview', icon: Home, group: 'Command Center' },
  { id: 'profile', label: 'My Profile', icon: User, group: 'Account' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Account' },
  { id: 'settings', label: 'Settings', icon: PenLine, group: 'Account' },
];

export const CEO_NAV_ITEMS: CeoNavItem[] = [
  { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard, group: 'Command Center' },
  { id: 'analytics', label: 'Company Analytics', icon: LineChart, group: 'Command Center' },
  { id: 'departments', label: 'Department Overview', icon: Building2, group: 'Organization' },
  { id: 'workforce', label: 'Workforce & Leadership', icon: Users, group: 'Organization' },
  { id: 'attendance', label: 'Attendance Overview', icon: Clock, group: 'Operations' },
  { id: 'projects', label: 'Project Portfolio', icon: FolderKanban, group: 'Operations' },
  { id: 'financials', label: 'Financial Overview', icon: Landmark, group: 'Operations' },
  { id: 'goals', label: 'Strategic Goals & OKRs', icon: Target, group: 'Strategy & Governance' },
  { id: 'approvals', label: 'Executive Approvals', icon: CheckSquare, group: 'Strategy & Governance' },
  { id: 'risks', label: 'Risks & Escalations', icon: AlertTriangle, group: 'Strategy & Governance' },
  { id: 'reports', label: 'Executive Reports', icon: BarChart3, group: 'Communications & Reports' },
  { id: 'announcements', label: 'Company Announcements', icon: Megaphone, group: 'Communications & Reports' },
  { id: 'meetings', label: 'Leadership Meetings', icon: Calendar, group: 'Communications & Reports' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Account' },
  { id: 'profile', label: 'My Profile', icon: User, group: 'Account' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Account' },
  { id: 'logout', label: 'Logout', icon: LogOut, group: 'Account' },
];

export function getCeoModuleMeta(id: CeoModuleId): CeoNavItem {
  return CEO_NAV_ITEMS.find((i) => i.id === id) ?? CEO_NAV_ITEMS[0];
}
