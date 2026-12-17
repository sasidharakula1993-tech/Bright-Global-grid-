import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  Briefcase,
  Calendar,
  CalendarCheck,
  CalendarOff,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  Flag,
  FolderKanban,
  Gauge,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquare,
  MessageSquarePlus,
  Network,
  PackagePlus,
  Send,
  Settings,
  Target,
  TrendingUp,
  User,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import type { TeamLeaderModuleId } from '../types/teamLeader';

export interface TlNavItem {
  id: TeamLeaderModuleId | 'logout';
  label: string;
  icon: LucideIcon;
  group: string;
}

export interface TlNavGroup {
  id: string;
  title: string;
  items: TlNavItem[];
}

export const TL_SIDEBAR_GROUPS: TlNavGroup[] = [
  {
    id: 'overview',
    title: 'OVERVIEW',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview' },
      { id: 'profile', label: 'My Profile', icon: User, group: 'Overview' },
    ],
  },
  {
    id: 'team-management',
    title: 'TEAM MANAGEMENT',
    items: [
      { id: 'my-team', label: 'My Team', icon: Users, group: 'Team Management' },
      { id: 'team-directory', label: 'Team Directory', icon: Briefcase, group: 'Team Management' },
      { id: 'team-structure', label: 'Team Structure', icon: Network, group: 'Team Management' },
      { id: 'team-availability', label: 'Team Availability', icon: UserCheck, group: 'Team Management' },
      { id: 'workload', label: 'Workload Management', icon: Gauge, group: 'Team Management' },
    ],
  },
  {
    id: 'work-management',
    title: 'WORK MANAGEMENT',
    items: [
      { id: 'task-assignment', label: 'Task Assignment', icon: FilePlus2, group: 'Work Management' },
      { id: 'task-monitoring', label: 'Task Monitoring', icon: Eye, group: 'Work Management' },
      { id: 'task-reviews', label: 'Task Reviews', icon: ClipboardCheck, group: 'Work Management' },
      { id: 'projects', label: 'Projects', icon: FolderKanban, group: 'Work Management' },
      { id: 'milestones', label: 'Milestones', icon: Flag, group: 'Work Management' },
      { id: 'goals', label: 'Team Goals & OKRs', icon: Target, group: 'Work Management' },
    ],
  },
  {
    id: 'attendance-leave',
    title: 'ATTENDANCE & LEAVE',
    items: [
      { id: 'team-attendance', label: 'Team Attendance', icon: Clock, group: 'Attendance & Leave' },
      { id: 'attendance-corrections', label: 'Attendance Corrections', icon: FileCheck2, group: 'Attendance & Leave' },
      { id: 'team-leave-calendar', label: 'Team Leave Calendar', icon: Calendar, group: 'Attendance & Leave' },
      { id: 'leave-requests', label: 'Leave Requests', icon: CalendarOff, group: 'Attendance & Leave' },
    ],
  },
  {
    id: 'performance',
    title: 'PERFORMANCE',
    items: [
      { id: 'team-performance', label: 'Team Performance', icon: TrendingUp, group: 'Performance' },
      { id: 'individual-progress', label: 'Individual Progress', icon: CheckCircle2, group: 'Performance' },
      { id: 'feedback-reviews', label: 'Feedback & Reviews', icon: MessageSquarePlus, group: 'Performance' },
      { id: 'training', label: 'Training & Development', icon: GraduationCap, group: 'Performance' },
      { id: 'recognition', label: 'Recognition', icon: Award, group: 'Performance' },
    ],
  },
  {
    id: 'communication',
    title: 'COMMUNICATION',
    items: [
      { id: 'messages', label: 'Team Messages', icon: MessageSquare, group: 'Communication' },
      { id: 'announcements', label: 'Announcements', icon: Megaphone, group: 'Communication' },
      { id: 'meetings', label: 'Meetings', icon: Video, group: 'Communication' },
      { id: 'documents', label: 'Shared Documents', icon: FileText, group: 'Communication' },
    ],
  },
  {
    id: 'operations',
    title: 'OPERATIONS',
    items: [
      { id: 'issues', label: 'Issues & Risks', icon: AlertTriangle, group: 'Operations' },
      { id: 'resources', label: 'Resource Requests', icon: PackagePlus, group: 'Operations' },
      { id: 'escalations', label: 'Escalations', icon: Send, group: 'Operations' },
      { id: 'reports', label: 'Team Reports & Analytics', icon: BarChart3, group: 'Operations' },
    ],
  },
  {
    id: 'support',
    title: 'SUPPORT',
    items: [
      { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Support' },
      { id: 'support', label: 'Help & Support', icon: HelpCircle, group: 'Support' },
      { id: 'settings', label: 'Settings', icon: Settings, group: 'Support' },
      { id: 'logout', label: 'Logout', icon: LogOut, group: 'Support' },
    ],
  },
];

export const ALL_TL_ITEMS = TL_SIDEBAR_GROUPS.flatMap((g) => g.items);

export function getTlModuleMeta(id: TeamLeaderModuleId): TlNavItem {
  return (
    ALL_TL_ITEMS.find((i) => i.id === id) ?? {
      id: 'dashboard',
      label: 'Dashboard',
      icon: CalendarCheck,
      group: 'Overview',
    }
  );
}

export { ClipboardList };
