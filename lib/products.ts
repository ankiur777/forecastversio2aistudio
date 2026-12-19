export const PRODUCT_OPTIONS = [
  'Personal Loan',
  'Home Loan',
  'Loan Against Property',
  'Business Loan',
  'MSME Loan',
  'Working Capital Loan',
  'Cash Credit',
  'Overdraft',
  'Commercial Vehicle Loan',
  'Used Car Loan',
  'New Car Loan',
  'Gold Loan',
  'Loan Balance Transfer',
  'Home Loan Top-up',
  'Business Loan Top-up',
] as const;

export const SECURED_PRODUCTS = new Set([
  'Home Loan',
  'Loan Against Property',
  'Cash Credit',
  'Overdraft',
  'Commercial Vehicle Loan',
  'Used Car Loan',
  'New Car Loan',
  'Gold Loan',
  'Home Loan Top-up',
]);

export const SALARIED_TYPES = new Set(['Salaried', 'Government Employee', 'Private Employee']);
