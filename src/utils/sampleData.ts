import type { InvoiceItem, ExpenseItem } from './types';

export const sampleInvoices: InvoiceItem[] = [
  {
    type: 'invoice',
    approver: 'James Wright',
    vendor: 'TAM-C Solutions LLC',
    amount: '$49,500',
    description: 'Consulting services — March 2026',
    link: 'https://dashboard.airbase.io/bill-payments/bill/3420511',
  },
];

export const sampleExpenses: ExpenseItem[] = [
  {
    type: 'expense',
    approver: 'James Uejio',
    employeeName: 'Sarah Chen',
    reportName: 'Q1 Travel Expenses',
    reportId: 'RPT-001',
    link: '#',
  },
  {
    type: 'expense',
    approver: 'James Uejio',
    employeeName: 'Mike Torres',
    reportName: 'Client Dinner Reimbursement',
    reportId: 'RPT-002',
    link: '#',
  },
  {
    type: 'expense',
    approver: 'James Uejio',
    employeeName: 'Lisa Park',
    reportName: 'Conference Registration',
    reportId: 'RPT-003',
    link: '#',
  },
  {
    type: 'expense',
    approver: 'James Uejio',
    employeeName: 'David Kim',
    reportName: 'Office Supplies',
    reportId: 'RPT-004',
    link: '#',
  },
  {
    type: 'expense',
    approver: 'James Uejio',
    employeeName: 'Rachel Adams',
    reportName: 'Team Building Event',
    reportId: 'RPT-005',
    link: '#',
  },
];
