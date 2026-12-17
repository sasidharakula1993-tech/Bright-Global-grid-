import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Bug,
  CheckCircle2,
  ClipboardList,
  Compass,
  FilePlus2,
  Flag,
  FolderKanban,
  GitBranch,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  PackageSearch,
  Settings,
  User,
  Users,
} from 'lucide-react';

export type PdoModuleId =
  | 'overview'
  | 'proposals'
  | 'planning'
  | 'projects'
  | 'milestones'
  | 'dev-tracking'
  | 'team-coordination'
  | 'deliverables'
  | 'tech-docs'
  | 'qa-testing'
  | 'bugs'
  | 'risks'
  | 'resources'
  | 'communication'
  | 'reports'
  | 'notifications'
  | 'profile'
  | 'settings';

export interface PdoNavItem {
  id: PdoModuleId | 'logout';
  label: string;
  icon: LucideIcon;
  group: string;
}

export const PDO_NAV_ITEMS: PdoNavItem[] = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard, group: 'Overview' },
  { id: 'proposals', label: 'Project Proposals', icon: FilePlus2, group: 'Planning & Architecture' },
  { id: 'planning', label: 'Project Planning', icon: Compass, group: 'Planning & Architecture' },
  { id: 'projects', label: 'Active Projects', icon: FolderKanban, group: 'Execution & Delivery' },
  { id: 'milestones', label: 'Milestones', icon: Flag, group: 'Execution & Delivery' },
  { id: 'dev-tracking', label: 'Development Tracking', icon: GitBranch, group: 'Execution & Delivery' },
  { id: 'team-coordination', label: 'Team Coordination', icon: Users, group: 'Execution & Delivery' },
  { id: 'deliverables', label: 'Deliverables & Reviews', icon: ClipboardList, group: 'Quality & Docs' },
  { id: 'tech-docs', label: 'Technical Documentation', icon: BookOpen, group: 'Quality & Docs' },
  { id: 'qa-testing', label: 'Quality & Testing', icon: CheckCircle2, group: 'Quality & Docs' },
  { id: 'bugs', label: 'Bug & Issue Tracker', icon: Bug, group: 'Governance & Risk' },
  { id: 'risks', label: 'Risks & Blockers', icon: AlertTriangle, group: 'Governance & Risk' },
  { id: 'resources', label: 'Resource & Budget Requests', icon: PackageSearch, group: 'Governance & Risk' },
  { id: 'communication', label: 'Project Communication', icon: MessageSquare, group: 'Reporting & Account' },
  { id: 'reports', label: 'Project Reports', icon: BarChart3, group: 'Reporting & Account' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Reporting & Account' },
  { id: 'profile', label: 'My Profile', icon: User, group: 'Reporting & Account' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Reporting & Account' },
  { id: 'logout', label: 'Logout', icon: LogOut, group: 'Reporting & Account' },
];

export function getPdoModuleMeta(id: PdoModuleId): PdoNavItem {
  return PDO_NAV_ITEMS.find((i) => i.id === id) ?? PDO_NAV_ITEMS[0];
}
