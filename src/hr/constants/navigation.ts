import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  CalendarOff,
  Clock,
  Compass,
  FileText,
  FolderKanban,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Settings,
  TrendingUp,
  User,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';

export type HrModuleId =
  | 'overview'
  | 'recruitment'
  | 'job-openings'
  | 'candidates'
  | 'directory'
  | 'records'
  | 'onboarding'
  | 'offboarding'
  | 'attendance'
  | 'leaves'
  | 'payroll-coordination'
  | 'performance'
  | 'training'
  | 'documents'
  | 'engagement'
  | 'reports'
  | 'notifications'
  | 'profile'
  | 'settings';

export interface HrNavItem {
  id: HrModuleId | 'logout';
  label: string;
  icon: LucideIcon;
  group: string;
}

export const HR_NAV_ITEMS: HrNavItem[] = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard, group: 'Overview' },
  { id: 'recruitment', label: 'Recruitment', icon: FolderKanban, group: 'Talent Acquisition' },
  { id: 'job-openings', label: 'Job Openings', icon: Briefcase, group: 'Talent Acquisition' },
  { id: 'candidates', label: 'Candidates', icon: UserPlus, group: 'Talent Acquisition' },
  { id: 'directory', label: 'Employee Directory', icon: Users, group: 'Workforce Records' },
  { id: 'records', label: 'Employee Records', icon: UserCheck, group: 'Workforce Records' },
  { id: 'onboarding', label: 'Onboarding', icon: Compass, group: 'Employee Lifecycle' },
  { id: 'offboarding', label: 'Offboarding', icon: UserMinus, group: 'Employee Lifecycle' },
  { id: 'attendance', label: 'Attendance', icon: Clock, group: 'Time & Payroll Sync' },
  { id: 'leaves', label: 'Leave Management', icon: CalendarOff, group: 'Time & Payroll Sync' },
  { id: 'payroll-coordination', label: 'Payroll Coordination', icon: Wallet, group: 'Time & Payroll Sync' },
  { id: 'performance', label: 'Performance & Appraisals', icon: TrendingUp, group: 'Growth & Policies' },
  { id: 'training', label: 'Training & Development', icon: BookOpen, group: 'Growth & Policies' },
  { id: 'documents', label: 'HR Documents', icon: FileText, group: 'Growth & Policies' },
  { id: 'engagement', label: 'Employee Engagement', icon: HeartHandshake, group: 'Growth & Policies' },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3, group: 'Insights & Account' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Insights & Account' },
  { id: 'profile', label: 'My Profile', icon: User, group: 'Insights & Account' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Insights & Account' },
  { id: 'logout', label: 'Logout', icon: LogOut, group: 'Insights & Account' },
];

export function getHrModuleMeta(id: HrModuleId): HrNavItem {
  return HR_NAV_ITEMS.find((i) => i.id === id) ?? HR_NAV_ITEMS[0];
}
