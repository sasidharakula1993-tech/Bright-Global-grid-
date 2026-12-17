import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CheckSquare,
  FolderKanban,
  Landmark,
  LayoutDashboard,
  LineChart,
  LogOut,
  Megaphone,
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

export const CEO_NAV_ITEMS: CeoNavItem[] = [
  { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard, group: 'Command Center' },
  { id: 'analytics', label: 'Company Analytics', icon: LineChart, group: 'Command Center' },
  { id: 'departments', label: 'Department Overview', icon: Building2, group: 'Organization' },
  { id: 'workforce', label: 'Workforce & Leadership', icon: Users, group: 'Organization' },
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
