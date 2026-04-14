export interface InvoiceItem {
  type: 'invoice';
  approver: string;
  vendor: string;
  amount: string;
  description: string;
  link: string;
}

export interface ExpenseItem {
  type: 'expense';
  approver: string;
  employeeName: string;
  reportName: string;
  reportId: string;
  link: string;
}

export type PendingItem = InvoiceItem | ExpenseItem;

export interface ApproverData {
  name: string;
  initials: string;
  color: string;
  invoices: InvoiceItem[];
  expenses: ExpenseItem[];
  totalPending: number;
  totalApproved: number;
  progress: number; // 0 to 1
}

export type TabFilter = 'all' | 'invoices' | 'expenses';

export const BOAT_COLORS = [
  '#D85A30',
  '#7209B7',
  '#0077B6',
  '#2B9348',
  '#F72585',
  '#E07A00',
  '#006d77',
  '#8B5CF6',
];

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}
