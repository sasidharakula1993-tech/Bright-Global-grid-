import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Building2,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  LayoutDashboard,
  LogOut,
  PieChart,
  Receipt,
  Settings,
  ShieldCheck,
  Store,
  User,
  Wallet,
} from 'lucide-react';

export type FinanceModuleId =
  | 'overview'
  | 'payroll'
  | 'salaries'
  | 'expenses'
  | 'payments'
  | 'budgets'
  | 'dept-budgets'
  | 'invoices'
  | 'vendors'
  | 'transactions'
  | 'tax-compliance'
  | 'reports'
  | 'notifications'
  | 'profile'
  | 'settings';

export interface FinanceNavItem {
  id: FinanceModuleId | 'logout';
  label: string;
  icon: LucideIcon;
  group: string;
}

export const FINANCE_NAV_ITEMS: FinanceNavItem[] = [
  { id: 'overview', label: 'Finance Overview', icon: LayoutDashboard, group: 'Overview' },
  { id: 'payroll', label: 'Payroll Management', icon: Wallet, group: 'Compensation & Payroll' },
  { id: 'salaries', label: 'Employee Salary Records', icon: Landmark, group: 'Compensation & Payroll' },
  { id: 'expenses', label: 'Expense Management', icon: Receipt, group: 'Treasury & Spend' },
  { id: 'payments', label: 'Payment Management', icon: CreditCard, group: 'Treasury & Spend' },
  { id: 'budgets', label: 'Budget Management', icon: PieChart, group: 'Planning & Control' },
  { id: 'dept-budgets', label: 'Department Budgets', icon: Building2, group: 'Planning & Control' },
  { id: 'invoices', label: 'Invoice Management', icon: FileSpreadsheet, group: 'Payables & Receivables' },
  { id: 'vendors', label: 'Vendor Management', icon: Store, group: 'Payables & Receivables' },
  { id: 'transactions', label: 'Financial Transactions', icon: ArrowLeftRight, group: 'Payables & Receivables' },
  { id: 'tax-compliance', label: 'Tax & Compliance', icon: ShieldCheck, group: 'Compliance & Reporting' },
  { id: 'reports', label: 'Financial Reports', icon: BarChart3, group: 'Compliance & Reporting' },
  { id: 'notifications', label: 'Notifications', icon: Bell, group: 'Account' },
  { id: 'profile', label: 'My Profile', icon: User, group: 'Account' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Account' },
  { id: 'logout', label: 'Logout', icon: LogOut, group: 'Account' },
];

export function getFinanceModuleMeta(id: FinanceModuleId): FinanceNavItem {
  return FINANCE_NAV_ITEMS.find((i) => i.id === id) ?? FINANCE_NAV_ITEMS[0];
}
