import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { InvoiceItem, ExpenseItem } from './types';

/**
 * Read a File as an array of { header: value } row objects,
 * handling both CSV and Excel (xlsx/xls) formats.
 */
function readFileAsRows(file: File): Promise<Record<string, string>[]> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'csv') {
    return new Promise((resolve, reject) => {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete(results) {
          resolve(results.data as Record<string, string>[]);
        },
        error: reject,
      });
    });
  }

  // Excel path
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<Record<string, string>>(sheet, {
          defval: '',
          raw: false,
        });
        resolve(rows);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

export async function parseInvoiceCsv(file: File): Promise<InvoiceItem[]> {
  const rows = await readFileAsRows(file);
  const items: InvoiceItem[] = [];

  for (const row of rows) {
    const approverField = row['Pending Approver(s)'] || '';
    const vendor = row['Vendor Name'] || '';
    const amount = row['Invoice Amount (in USD)'] || '';
    const description = row['Description'] || '';
    const link = row['Airbase Bill Link'] || '';

    const approvers = approverField
      .split(';')
      .map((a) => a.trim())
      .filter(Boolean);

    for (const raw of approvers) {
      const match = raw.match(/^(.+?)\s*\(/);
      const name = match ? match[1].trim() : raw.trim();
      if (name) {
        items.push({ type: 'invoice', approver: name, vendor, amount, description, link });
      }
    }
  }
  return items;
}

export async function parseExpenseCsv(file: File): Promise<ExpenseItem[]> {
  const rows = await readFileAsRows(file);
  const seen = new Map<string, ExpenseItem>();

  for (const row of rows) {
    const approver = (row['Pending On'] || '').trim();
    const reportId = (row['Report ID'] || '').trim();
    const link = row['Airbase Expense Report Link'] || '';
    const employeeName = row['Employee Name'] || '';
    const reportName = row['Expense Report Name'] || '';

    if (!approver || !reportId) continue;

    const key = `${approver}::${reportId}`;
    if (!seen.has(key)) {
      seen.set(key, {
        type: 'expense',
        approver,
        employeeName,
        reportName,
        reportId,
        link,
      });
    }
  }
  return Array.from(seen.values());
}
