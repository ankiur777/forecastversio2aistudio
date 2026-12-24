export const CHART_COLORS = [
  '#0B3D2E',
  '#2DBF91',
  '#16875D',
  '#D99A32',
  '#718078',
  '#073629',
  '#D95353',
  '#4FA389',
  '#8FA89F',
  '#A56F1A',
];

export function inr(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return 'N/A';
  return '₹' + Math.round(Number(n)).toLocaleString('en-IN');
}

export function inrCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return 'N/A';
  const v = Number(n);
  if (Math.abs(v) >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`;
  if (Math.abs(v) >= 1e5) return `₹${(v / 1e5).toFixed(2)} L`;
  if (Math.abs(v) >= 1e3) return `₹${(v / 1e3).toFixed(1)} K`;
  return `₹${Math.round(v).toLocaleString('en-IN')}`;
}

export function pctStr(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(Number(n))) return '0%';
  return `${Number(n).toFixed(1)}%`;
}

export type DrilldownFilter = {
  title: string;
  key: 'bank_name' | 'loan_category' | 'lead_source' | 'employee_name' | 'branch_name' | 'status';
  value: string;
};
