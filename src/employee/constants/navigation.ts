import type { LucideIcon } from 'lucide-react';
import {
  Award,
  Bell,
  BookOpen,
  Calendar,
  CalendarOff,
  CheckSquare,
  Clock,
  Compass,
  FileBarChart,
  FileText,
  FolderKanban,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Laptop,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquare,
  MessageSquareHeart,
  NotebookPen,
  Plane,
  Receipt,
  Repeat,
  Settings,
  Target,
  Timer,
  User,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import type { EmployeeModuleId } from '../types/employee';

export interface SidebarNavItem {
  id: EmployeeModuleId | 'logout';
  label: string;
  icon: LucideIcon;
  group: string;
}

export interface SidebarNavGroup {
  id: string;
  title: string;
  items: SidebarNavItem[];
}

export const SIDEBAR_GROUPS: SidebarNavGroup[] = [
  {
    id: 'workspace',
    title: 'WORKSPACE',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Workspace' },
      { id: 'tasks', label: 'My Tasks', icon: CheckSquare, group: 'Workspace' },
      { id: 'projects', label: 'My Projects', icon: FolderKanban, group: 'Workspace' },
      { id: 'planner', label: 'Daily Planner', icon: NotebookPen, group: 'Workspace' },
      { id: 'work-reports', label: 'Work Reports', icon: FileBarChart, group: 'Workspace' },
    ],
  },
  {
    id: 'time-attendance',
    title: 'TIME AND ATTENDANCE',
    items: [
      { id: 'attendance', label: 'Attendance', icon: Clock, group: 'Time & Attendance' },
      { id: 'working-hours', label: 'Working Hours', icon: Timer, group: 'Time & Attendance' },
      { id: 'shifts', label: 'Shifts', icon: Repeat, group: 'Time & Attendance' },
      { id: 'leaves', label: 'Leave Management', icon: CalendarOff, group: 'Time & Attendance' },
      { id: 'calendar', label: 'Company Calendar', icon: Calendar, group: 'Time & Attendance' },
    ],
  },
  {
    id: 'employee-services',
    title: 'EMPLOYEE SERVICES',
    items: [
      { id: 'profile', label: 'My Profile', icon: User, group: 'Employee Services' },
      { id: 'payroll', label: 'Salary & Payslips', icon: Wallet, group: 'Employee Services' },
      { id: 'expenses', label: 'Expenses & Reimbursements', icon: Receipt, group: 'Employee Services' },
      { id: 'travel', label: 'Business Travel', icon: Plane, group: 'Employee Services' },
      { id: 'documents', label: 'My Documents', icon: FileText, group: 'Employee Services' },
      { id: 'assets', label: 'Company Assets', icon: Laptop, group: 'Employee Services' },
      { id: 'it-requests', label: 'IT & Access Requests', icon: KeyRound, group: 'Employee Services' },
      { id: 'onboarding', label: 'Onboarding & Offboarding', icon: Compass, group: 'Employee Services' },
    ],
  },
  {
    id: 'communication',
    title: 'COMMUNICATION',
    items: [
      { id: 'meetings', label: 'Meetings', icon: Video, group: 'Communication' },
      { id: 'messages', label: 'Messages', icon: MessageSquare, group: 'Communication' },
      { id: 'announcements', label: 'Announcements', icon: Megaphone, group: 'Communication' },
      { id: 'directory', label: 'Employee Directory', icon: Users, group: 'Communication' },
      { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Communication' },
    ],
  },
  {
    id: 'growth',
    title: 'GROWTH AND DEVELOPMENT',
    items: [
      { id: 'performance', label: 'Performance & Goals', icon: Target, group: 'Growth & Development' },
      { id: 'learning', label: 'Training & Learning', icon: BookOpen, group: 'Growth & Development' },
      { id: 'career', label: 'Career Development', icon: GraduationCap, group: 'Growth & Development' },
      { id: 'recognition', label: 'Recognition & Rewards', icon: Award, group: 'Growth & Development' },
    ],
  },
  {
    id: 'support',
    title: 'SUPPORT',
    items: [
      { id: 'support', label: 'Help & Support', icon: HelpCircle, group: 'Support' },
      { id: 'feedback', label: 'Employee Feedback', icon: MessageSquareHeart, group: 'Support' },
      { id: 'settings', label: 'Settings', icon: Settings, group: 'Support' },
      { id: 'logout', label: 'Logout', icon: LogOut, group: 'Support' },
    ],
  },
];

export const ALL_NAV_ITEMS: SidebarNavItem[] = SIDEBAR_GROUPS.flatMap((g) => g.items);

export function getModuleMeta(id: EmployeeModuleId): SidebarNavItem {
  return (
    ALL_NAV_ITEMS.find((item) => item.id === id) ?? {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      group: 'Workspace',
    }
  );
}
