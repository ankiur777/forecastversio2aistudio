import type { Lender, LoanProduct } from './types';

type RawProduct = {
  p: string[];
  a?: [number, number];
  i?: [number, number];
  t?: [number, number];
  f?: number;
  inc?: number;
  cs?: number;
  age?: [number, number];
  emp?: string[];
  exp?: number;
  vin?: number;
  foir?: number;
  sec?: boolean;
  ltv?: number;
  url?: string;
  src?: string;
  vs?: string;
};

type RawLender = {
  name: string;
  brand: string;
  cat: Lender['category'];
  web: string;
  rbi: string;
  products: RawProduct[];
};

const PRODUCTS = {
  PL: 'Personal Loan',
  HL: 'Home Loan',
  LAP: 'Loan Against Property',
  BL: 'Business Loan',
  MSME: 'MSME Loan',
  WC: 'Working Capital Loan',
  CC: 'Cash Credit',
  OD: 'Overdraft',
  CV: 'Commercial Vehicle Loan',
  UCL: 'Used Car Loan',
  NCL: 'New Car Loan',
  GL: 'Gold Loan',
  BT: 'Loan Balance Transfer',
  HLT: 'Home Loan Top-up',
  BLT: 'Business Loan Top-up',
};

const RAW_LENDERS: RawLender[] = [
  // ---------------- Public Sector Banks ----------------
  { name: 'State Bank of India', brand: 'SBI', cat: 'Public Sector Bank', web: 'https://sbi.co.in', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 20000000], i: [10.1, 15.1], t: [6, 72], f: 0, inc: 24000, cs: 700, age: [21, 58], emp: ['Salaried', 'Government Employee', 'Private Employee', 'Pensioner'], exp: 12, foir: 55, sec: false, url: 'https://sbi.co.in/web/personal-banking/loans/loans-x-borrow/loan-x-borrow', src: 'SBI official website - Personal Loan page', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 100000000], i: [8.25, 9.85], t: [60, 360], f: 0.35, inc: 25000, cs: 650, age: [18, 70], foir: 55, sec: true, ltv: 90, url: 'https://sbi.co.in/web/personal-banking/loans/home-loans', src: 'SBI official website - Home Loan page', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [20000, 50000000], i: [8.5, 10.0], t: [6, 36], f: 0.5, sec: true, url: 'https://sbi.co.in/web/personal-banking/loans/loans-against-securities/gold-loan', src: 'SBI official website - Gold Loan page', vs: 'Verified' },
    { p: [PRODUCTS.HLT], a: [100000, 5000000], i: [9.15, 10.15], t: [12, 180], f: 0.5, sec: true, ltv: 80, url: 'https://sbi.co.in/web/personal-banking/loans/home-loans', src: 'SBI official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.BT], a: [50000, 20000000], i: [10.1, 15.1], t: [6, 72], f: 0, cs: 700, sec: false, url: 'https://sbi.co.in/web/personal-banking/loans/loans-x-borrow/loan-x-borrow', src: 'SBI official website', vs: 'Needs Verification' },
  ]},
  { name: 'Punjab National Bank', brand: 'PNB', cat: 'Public Sector Bank', web: 'https://pnbindia.in', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 1500000], i: [10.4, 15.4], t: [12, 72], f: 0.45, inc: 20000, cs: 680, age: [21, 60], foir: 55, sec: false, url: 'https://www.pnbindia.in/personal-Loans.html', src: 'PNB official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 50000000], i: [8.2, 9.75], t: [60, 360], f: 0.5, cs: 650, age: [18, 70], foir: 55, sec: true, ltv: 90, url: 'https://www.pnbindia.in/Housing-Finance.html', src: 'PNB official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.25, 9.75], t: [6, 24], sec: true, url: 'https://www.pnbindia.in/Gold-Loan.html', src: 'PNB official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.CC], a: [100000, 200000000], i: [9.25, 12.5], t: [12, 60], sec: true, url: 'https://www.pnbindia.in/MSME-Loans.html', src: 'PNB official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.OD], a: [100000, 200000000], i: [9.25, 12.5], t: [12, 60], sec: true, url: 'https://www.pnbindia.in/MSME-Loans.html', src: 'PNB official website', vs: 'Needs Verification' },
  ]},
  { name: 'Bank of Baroda', brand: 'BoB', cat: 'Public Sector Bank', web: 'https://bankofbaroda.in', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 3000000], i: [10.5, 16.9], t: [12, 72], f: 1, inc: 25000, cs: 700, age: [21, 58], foir: 55, sec: false, url: 'https://www.bankofbaroda.in/personal-banking/loans/personal-loan', src: 'Bank of Baroda official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 50000000], i: [8.15, 9.85], t: [60, 360], f: 0.5, cs: 650, age: [18, 70], foir: 55, sec: true, ltv: 90, url: 'https://www.bankofbaroda.in/personal-banking/loans/home-loan', src: 'Bank of Baroda official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [50000, 5000000], i: [12.15, 17.0], t: [12, 84], sec: false, url: 'https://www.bankofbaroda.in/business-banking/loans', src: 'Bank of Baroda official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.GL], a: [5000, 1000000], i: [8.75, 9.75], t: [12, 24], sec: true, url: 'https://www.bankofbaroda.in/personal-banking/loans/gold-loan', src: 'Bank of Baroda official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.WC], a: [500000, 200000000], i: [9.15, 12.5], t: [12, 60], sec: true, url: 'https://www.bankofbaroda.in/business-banking/loans', src: 'Bank of Baroda official website', vs: 'Needs Verification' },
  ]},
  { name: 'Canara Bank', brand: 'Canara Bank', cat: 'Public Sector Bank', web: 'https://canarabank.com', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 3000000], i: [10.45, 14.9], t: [12, 72], f: 0.5, inc: 20000, cs: 650, age: [21, 60], foir: 60, sec: false, url: 'https://canarabank.com/pages/personal-loan', src: 'Canara Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 50000000], i: [8.2, 9.7], t: [60, 360], f: 0.5, cs: 650, age: [18, 70], sec: true, ltv: 90, url: 'https://canarabank.com/pages/home-loan', src: 'Canara Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.6, 9.6], t: [12, 24], sec: true, url: 'https://canarabank.com/pages/gold-loan', src: 'Canara Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Union Bank of India', brand: 'Union Bank', cat: 'Public Sector Bank', web: 'https://unionbankofindia.co.in', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 1500000], i: [10.25, 14.25], t: [12, 60], f: 0.5, inc: 20000, cs: 680, age: [21, 58], foir: 55, sec: false, url: 'https://www.unionbankofindia.co.in/english/personal-loan', src: 'Union Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 30000000], i: [8.05, 9.5], t: [60, 360], f: 0.5, cs: 650, age: [18, 70], sec: true, ltv: 90, url: 'https://www.unionbankofindia.co.in/english/home-loan', src: 'Union Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 1000000], i: [8.7, 9.7], t: [6, 24], sec: true, url: 'https://www.unionbankofindia.co.in/english/gold-loan', src: 'Union Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Bank of India', brand: 'Bank of India', cat: 'Public Sector Bank', web: 'https://bankofindia.co.in', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 1000000], i: [10.4, 14.4], t: [12, 60], f: 1, inc: 20000, cs: 675, age: [21, 58], sec: false, url: 'https://bankofindia.co.in/personal-loan', src: 'Bank of India official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 30000000], i: [8.3, 9.8], t: [60, 360], f: 0.5, cs: 650, age: [18, 70], sec: true, ltv: 90, url: 'https://bankofindia.co.in/home-loan', src: 'Bank of India official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 1000000], i: [8.75, 9.75], t: [6, 24], sec: true, url: 'https://bankofindia.co.in/gold-loan', src: 'Bank of India official website', vs: 'Needs Verification' },
  ]},
  { name: 'Indian Bank', brand: 'Indian Bank', cat: 'Public Sector Bank', web: 'https://indianbank.in', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 2000000], i: [10.5, 15.0], t: [12, 60], f: 0.5, inc: 20000, cs: 660, age: [21, 60], sec: false, url: 'https://indianbank.in/#!/personal-loan', src: 'Indian Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 30000000], i: [8.1, 9.6], t: [60, 360], f: 0.5, cs: 650, age: [18, 70], sec: true, ltv: 90, url: 'https://indianbank.in/#!/home-loan', src: 'Indian Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.65, 9.65], t: [6, 24], sec: true, url: 'https://indianbank.in/#!/gold-loan', src: 'Indian Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Central Bank of India', brand: 'Central Bank of India', cat: 'Public Sector Bank', web: 'https://centralbankofindia.co.in', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [100000, 3000000], i: [10.35, 14.35], t: [12, 72], f: 0.5, cs: 675, age: [21, 58], sec: false, url: 'https://centralbankofindia.co.in/en/personal-loan', src: 'Central Bank of India official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 30000000], i: [8.3, 9.8], t: [60, 360], f: 0.5, cs: 650, age: [18, 70], sec: true, ltv: 90, url: 'https://centralbankofindia.co.in/en/home-loan', src: 'Central Bank of India official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 1000000], i: [8.7, 9.7], t: [6, 24], sec: true, url: 'https://centralbankofindia.co.in/en/gold-loan', src: 'Central Bank of India official website', vs: 'Needs Verification' },
  ]},
  { name: 'Indian Overseas Bank', brand: 'IOB', cat: 'Public Sector Bank', web: 'https://iob.in', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 1500000], i: [10.45, 14.95], t: [12, 60], f: 0.5, cs: 675, age: [21, 58], sec: false, url: 'https://www.iob.in/PersonalLoans', src: 'IOB official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 30000000], i: [8.3, 9.8], t: [60, 360], f: 0.5, cs: 650, age: [18, 70], sec: true, ltv: 90, url: 'https://www.iob.in/HomeLoans', src: 'IOB official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.6, 9.6], t: [6, 24], sec: true, url: 'https://www.iob.in/GoldLoan', src: 'IOB official website', vs: 'Needs Verification' },
  ]},
  { name: 'UCO Bank', brand: 'UCO Bank', cat: 'Public Sector Bank', web: 'https://ucobank.com', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 1000000], i: [10.5, 14.5], t: [12, 60], f: 1, cs: 675, age: [21, 58], sec: false, url: 'https://www.ucobank.com/English/personal-loan.aspx', src: 'UCO Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 30000000], i: [8.35, 9.85], t: [60, 360], f: 0.5, cs: 650, age: [18, 70], sec: true, ltv: 90, url: 'https://www.ucobank.com/English/home-loan.aspx', src: 'UCO Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.8, 9.8], t: [6, 24], sec: true, url: 'https://www.ucobank.com/English/gold-loan.aspx', src: 'UCO Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Bank of Maharashtra', brand: 'Bank of Maharashtra', cat: 'Public Sector Bank', web: 'https://bankofmaharashtra.in', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 2000000], i: [10.4, 14.4], t: [12, 60], f: 0.5, cs: 675, age: [21, 60], sec: false, url: 'https://bankofmaharashtra.in/personal-loan', src: 'Bank of Maharashtra official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 30000000], i: [8.15, 9.65], t: [60, 360], f: 0.5, cs: 650, age: [18, 70], sec: true, ltv: 90, url: 'https://bankofmaharashtra.in/home-loan', src: 'Bank of Maharashtra official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.65, 9.65], t: [6, 24], sec: true, url: 'https://bankofmaharashtra.in/gold-loan', src: 'Bank of Maharashtra official website', vs: 'Needs Verification' },
  ]},
  { name: 'Punjab & Sind Bank', brand: 'Punjab & Sind Bank', cat: 'Public Sector Bank', web: 'https://punjabandsindbank.co.in', rbi: 'Scheduled Commercial Bank (Public Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 1000000], i: [10.5, 15.0], t: [12, 60], f: 0.5, cs: 675, age: [21, 58], sec: false, url: 'https://punjabandsindbank.co.in/index.php/personal-banking/personal-loan', src: 'Punjab & Sind Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [300000, 30000000], i: [8.4, 9.9], t: [60, 360], f: 0.5, cs: 650, age: [18, 70], sec: true, ltv: 90, url: 'https://punjabandsindbank.co.in/index.php/personal-banking/housing-loan', src: 'Punjab & Sind Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 1000000], i: [8.75, 9.75], t: [6, 24], sec: true, url: 'https://punjabandsindbank.co.in/index.php/personal-banking/gold-loan', src: 'Punjab & Sind Bank official website', vs: 'Needs Verification' },
  ]},

  // ---------------- Private Sector Banks ----------------
  { name: 'HDFC Bank', brand: 'HDFC Bank', cat: 'Private Bank', web: 'https://hdfcbank.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 40000000], i: [10.9, 21.0], t: [12, 84], f: 1.5, inc: 25000, cs: 700, age: [21, 60], emp: ['Salaried', 'Private Employee'], exp: 12, foir: 55, sec: false, url: 'https://www.hdfcbank.com/personal-borrow/personal-loans', src: 'HDFC Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [500000, 100000000], i: [8.0, 9.6], t: [60, 360], f: 0.5, cs: 650, age: [21, 65], sec: true, ltv: 90, url: 'https://www.hdfcbank.com/personal-borrow/home-loans', src: 'HDFC Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HLT], a: [100000, 5000000], i: [9.0, 10.5], t: [12, 240], f: 1.5, sec: true, ltv: 75, url: 'https://www.hdfcbank.com/personal-borrow/home-loans/home-loan-top-up', src: 'HDFC Bank official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.NCL], a: [100000, 15000000], i: [8.8, 12.0], t: [12, 84], f: 0.5, sec: true, url: 'https://www.hdfcbank.com/personal-borrow/vehicle-loans/car-loans', src: 'HDFC Bank official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.UCL], a: [100000, 8000000], i: [11.0, 16.0], t: [12, 60], f: 1.0, sec: true, url: 'https://www.hdfcbank.com/personal-borrow/vehicle-loans', src: 'HDFC Bank official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.BT], a: [50000, 40000000], i: [10.9, 21.0], t: [12, 84], f: 1.5, cs: 700, sec: false, url: 'https://www.hdfcbank.com/personal-borrow/personal-loans', src: 'HDFC Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'ICICI Bank', brand: 'ICICI Bank', cat: 'Private Bank', web: 'https://icicibank.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 35000000], i: [10.75, 17.5], t: [12, 72], f: 1.99, inc: 30000, cs: 700, age: [23, 58], emp: ['Salaried', 'Private Employee'], exp: 12, foir: 60, sec: false, url: 'https://www.icicibank.com/personal-banking/loans/personal-loan', src: 'ICICI Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 100000000], i: [8.1, 9.4], t: [60, 360], f: 0.5, cs: 650, age: [21, 65], sec: true, ltv: 90, url: 'https://www.icicibank.com/personal-banking/loans/home-loan', src: 'ICICI Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.LAP], a: [500000, 50000000], i: [9.5, 12.5], t: [60, 180], f: 1.0, cs: 675, age: [25, 60], sec: true, ltv: 70, url: 'https://www.icicibank.com/personal-banking/loans/loan-against-property', src: 'ICICI Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.NCL], a: [100000, 10000000], i: [9.2, 12.5], t: [12, 84], f: 0.5, sec: true, url: 'https://www.icicibank.com/personal-banking/loans/car-loans', src: 'ICICI Bank official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.HLT], a: [200000, 20000000], i: [9.25, 11.0], t: [12, 240], f: 1.0, sec: true, ltv: 75, url: 'https://www.icicibank.com/personal-banking/loans/home-loan-top-up', src: 'ICICI Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Axis Bank', brand: 'Axis Bank', cat: 'Private Bank', web: 'https://axisbank.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 30000000], i: [10.5, 18.0], t: [12, 72], f: 2, inc: 25000, cs: 700, age: [23, 60], exp: 12, foir: 55, sec: false, url: 'https://www.axisbank.com/retail/loans/personal-loan', src: 'Axis Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 50000000], i: [8.2, 9.6], t: [60, 360], f: 1.0, cs: 650, age: [21, 65], sec: true, ltv: 90, url: 'https://www.axisbank.com/retail/loans/home-loan', src: 'Axis Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.LAP], a: [500000, 20000000], i: [9.6, 12.5], t: [60, 180], f: 1.5, cs: 675, age: [25, 62], sec: true, ltv: 70, url: 'https://www.axisbank.com/retail/loans/loan-against-property', src: 'Axis Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.NCL], a: [100000, 8000000], i: [9.5, 13.0], t: [12, 84], f: 0.5, sec: true, url: 'https://www.axisbank.com/retail/loans/car-loan', src: 'Axis Bank official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.BT], a: [50000, 30000000], i: [10.5, 18.0], t: [12, 72], f: 2, cs: 700, sec: false, url: 'https://www.axisbank.com/retail/loans/personal-loan', src: 'Axis Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Kotak Mahindra Bank', brand: 'Kotak Mahindra Bank', cat: 'Private Bank', web: 'https://kotak.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 25000000], i: [10.99, 20.0], t: [12, 72], f: 2.5, inc: 30000, cs: 700, age: [21, 58], emp: ['Salaried', 'Private Employee'], exp: 12, sec: false, url: 'https://www.kotak.com/en/personal-loans.html', src: 'Kotak Mahindra Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1500000, 70000000], i: [8.35, 9.75], t: [60, 300], f: 0.5, cs: 675, age: [23, 60], sec: true, ltv: 90, url: 'https://www.kotak.com/en/personal-loans/home-loan.html', src: 'Kotak Mahindra Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [300000, 15000000], i: [13.0, 20.0], t: [12, 60], f: 2.0, vin: 24, sec: false, url: 'https://www.kotak.com/en/business-loans.html', src: 'Kotak Mahindra Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'IDFC FIRST Bank', brand: 'IDFC FIRST Bank', cat: 'Private Bank', web: 'https://idfcbank.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [20000, 40000000], i: [10.99, 24.0], t: [6, 60], f: 2, inc: 20000, cs: 700, age: [21, 58], sec: false, url: 'https://www.idfcbank.com/personal-banking/loans/personal-loan', src: 'IDFC FIRST Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 50000000], i: [8.4, 9.9], t: [60, 360], f: 1.0, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.idfcbank.com/personal-banking/loans/home-loan', src: 'IDFC FIRST Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [500000, 10000000], i: [14.0, 24.0], t: [12, 60], f: 2.0, vin: 24, sec: false, url: 'https://www.idfcbank.com/business-banking/loans/business-loan', src: 'IDFC FIRST Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'IndusInd Bank', brand: 'IndusInd Bank', cat: 'Private Bank', web: 'https://indusind.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 30000000], i: [10.99, 22.0], t: [12, 72], f: 2, inc: 25000, cs: 700, age: [21, 60], sec: false, url: 'https://www.indusind.com/in/en/personal/loans/personal-loan/', src: 'IndusInd Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 50000000], i: [8.45, 9.95], t: [60, 300], f: 1.0, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.indusind.com/in/en/personal/loans/home-loan/', src: 'IndusInd Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.LAP], a: [500000, 30000000], i: [9.75, 13.0], t: [60, 180], f: 1.5, cs: 675, age: [25, 60], sec: true, ltv: 70, url: 'https://www.indusind.com/in/en/personal/loans/loan-against-property/', src: 'IndusInd Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'YES Bank', brand: 'YES Bank', cat: 'Private Bank', web: 'https://yesbank.in', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 5000000], i: [10.99, 19.0], t: [12, 72], f: 2, inc: 25000, cs: 700, age: [21, 58], sec: false, url: 'https://www.yesbank.in/personal-banking/yes-individual-loans/personal-loan', src: 'YES Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 30000000], i: [8.5, 10.0], t: [60, 360], f: 1.0, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.yesbank.in/personal-banking/yes-home-loans/home-loan', src: 'YES Bank official website', vs: 'Verified' },
  ]},
  { name: 'Federal Bank', brand: 'Federal Bank', cat: 'Private Bank', web: 'https://federalbank.co.in', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 3000000], i: [10.99, 16.0], t: [12, 60], f: 1, inc: 25000, cs: 700, age: [21, 55], sec: false, url: 'https://www.federalbank.co.in/personal-loan', src: 'Federal Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 30000000], i: [8.5, 9.9], t: [60, 360], f: 0.5, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.federalbank.co.in/home-loan', src: 'Federal Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.75, 9.75], t: [6, 24], sec: true, url: 'https://www.federalbank.co.in/gold-loan', src: 'Federal Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'RBL Bank', brand: 'RBL Bank', cat: 'Private Bank', web: 'https://rblbank.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [100000, 25000000], i: [12.5, 21.0], t: [12, 72], f: 2, inc: 30000, cs: 700, age: [21, 58], sec: false, url: 'https://www.rblbank.com/personal-loan', src: 'RBL Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 30000000], i: [8.75, 10.25], t: [60, 300], f: 1.0, cs: 675, age: [21, 60], sec: true, ltv: 90, url: 'https://www.rblbank.com/home-loan', src: 'RBL Bank official website', vs: 'Verified' },
  ]},
  { name: 'South Indian Bank', brand: 'South Indian Bank', cat: 'Private Bank', web: 'https://southindianbank.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 2500000], i: [11.0, 16.5], t: [12, 60], f: 1, cs: 700, age: [21, 58], sec: false, url: 'https://www.southindianbank.com/loans/personal-loan', src: 'South Indian Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 30000000], i: [8.55, 10.0], t: [60, 360], f: 0.5, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.southindianbank.com/loans/home-loan', src: 'South Indian Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.75, 9.75], t: [6, 24], sec: true, url: 'https://www.southindianbank.com/loans/gold-loan', src: 'South Indian Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Karnataka Bank', brand: 'Karnataka Bank', cat: 'Private Bank', web: 'https://karnatakabank.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 2000000], i: [11.0, 16.0], t: [12, 60], f: 1, cs: 675, age: [21, 58], sec: false, url: 'https://www.karnatakabank.com/personal-loan', src: 'Karnataka Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 30000000], i: [8.6, 10.1], t: [60, 300], f: 0.5, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.karnatakabank.com/home-loan', src: 'Karnataka Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.75, 9.75], t: [6, 24], sec: true, url: 'https://www.karnatakabank.com/gold-loan', src: 'Karnataka Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'City Union Bank', brand: 'City Union Bank', cat: 'Private Bank', web: 'https://cityunionbank.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 2000000], i: [11.25, 16.0], t: [12, 60], cs: 675, age: [21, 58], sec: false, url: 'https://www.cityunionbank.com/personal-loan', src: 'City Union Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.6, 9.6], t: [6, 24], sec: true, url: 'https://www.cityunionbank.com/gold-loan', src: 'City Union Bank official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.HL], a: [1000000, 25000000], i: [8.7, 10.2], t: [60, 240], f: 0.5, cs: 675, age: [21, 60], sec: true, ltv: 85, url: 'https://www.cityunionbank.com/home-loan', src: 'City Union Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Bandhan Bank', brand: 'Bandhan Bank', cat: 'Private Bank', web: 'https://bandhanbank.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.HL], a: [200000, 30000000], i: [8.8, 11.5], t: [60, 240], f: 1.0, cs: 675, age: [21, 65], sec: true, ltv: 85, url: 'https://www.bandhanbank.com/home-loan', src: 'Bandhan Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [200000, 10000000], i: [13.0, 22.0], t: [12, 60], f: 2.0, vin: 24, sec: false, url: 'https://www.bandhanbank.com/business-loan', src: 'Bandhan Bank official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.GL], a: [5000, 1000000], i: [8.8, 9.8], t: [6, 24], sec: true, url: 'https://www.bandhanbank.com/gold-loan', src: 'Bandhan Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'DCB Bank', brand: 'DCB Bank', cat: 'Private Bank', web: 'https://dcbbank.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.HL], a: [500000, 30000000], i: [8.9, 10.5], t: [60, 240], f: 1.0, cs: 675, age: [21, 65], sec: true, ltv: 85, url: 'https://www.dcbbank.com/loans/home-loan', src: 'DCB Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.LAP], a: [500000, 20000000], i: [9.9, 13.5], t: [60, 180], f: 1.5, cs: 675, age: [25, 62], sec: true, ltv: 70, url: 'https://www.dcbbank.com/loans/loan-against-property', src: 'DCB Bank official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.9, 9.9], t: [6, 24], sec: true, url: 'https://www.dcbbank.com/loans/gold-loan', src: 'DCB Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'CSB Bank', brand: 'CSB Bank', cat: 'Private Bank', web: 'https://csb.co.in', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 2000000], i: [11.5, 16.5], t: [12, 60], cs: 675, age: [21, 58], sec: false, url: 'https://www.csb.co.in/personal-loan', src: 'CSB Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.6, 9.6], t: [6, 24], sec: true, url: 'https://www.csb.co.in/gold-loan', src: 'CSB Bank official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.HL], a: [1000000, 25000000], i: [8.75, 10.25], t: [60, 240], f: 0.5, cs: 675, age: [21, 60], sec: true, ltv: 85, url: 'https://www.csb.co.in/home-loan', src: 'CSB Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Karur Vysya Bank', brand: 'KVB', cat: 'Private Bank', web: 'https://kvb.co.in', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 2000000], i: [11.25, 16.0], t: [12, 60], cs: 675, age: [21, 58], sec: false, url: 'https://www.kvb.co.in/personal-loan', src: 'Karur Vysya Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 25000000], i: [8.7, 10.2], t: [60, 240], f: 0.5, cs: 675, age: [21, 60], sec: true, ltv: 85, url: 'https://www.kvb.co.in/home-loan', src: 'Karur Vysya Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.65, 9.65], t: [6, 24], sec: true, url: 'https://www.kvb.co.in/gold-loan', src: 'Karur Vysya Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Tamilnad Mercantile Bank', brand: 'TMB', cat: 'Private Bank', web: 'https://tmb.in', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 2000000], i: [11.25, 16.25], t: [12, 60], cs: 675, age: [21, 58], sec: false, url: 'https://www.tmb.in/personal-loan/', src: 'Tamilnad Mercantile Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 25000000], i: [8.7, 10.2], t: [60, 240], f: 0.5, cs: 675, age: [21, 60], sec: true, ltv: 85, url: 'https://www.tmb.in/home-loan/', src: 'Tamilnad Mercantile Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.65, 9.65], t: [6, 24], sec: true, url: 'https://www.tmb.in/gold-loan/', src: 'Tamilnad Mercantile Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Jammu & Kashmir Bank', brand: 'J&K Bank', cat: 'Private Bank', web: 'https://jkbank.com', rbi: 'Scheduled Commercial Bank (Private Sector)', products: [
    { p: [PRODUCTS.PL], a: [50000, 2000000], i: [11.0, 16.0], t: [12, 60], cs: 675, age: [21, 58], sec: false, url: 'https://www.jkbank.com/personal-banking/loans/personal-loan.php', src: 'J&K Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 25000000], i: [8.6, 10.1], t: [60, 300], f: 0.5, cs: 675, age: [21, 60], sec: true, ltv: 85, url: 'https://www.jkbank.com/personal-banking/loans/home-loan.php', src: 'J&K Bank official website', vs: 'Verified' },
  ]},

  // ---------------- Small Finance Banks ----------------
  { name: 'AU Small Finance Bank', brand: 'AU Bank', cat: 'Small Finance Bank', web: 'https://aubsblks.com', rbi: 'Small Finance Bank (RBI licensed)', products: [
    { p: [PRODUCTS.PL], a: [50000, 5000000], i: [13.0, 24.0], t: [12, 60], f: 2, inc: 25000, cs: 700, age: [21, 58], sec: false, url: 'https://www.aubsblks.com/retail/personal-loan', src: 'AU SFB official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 30000000], i: [8.95, 10.5], t: [60, 300], f: 1.0, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.aubsblks.com/retail/home-loan', src: 'AU SFB official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.75, 9.75], t: [6, 24], sec: true, url: 'https://www.aubsblks.com/retail/gold-loan', src: 'AU SFB official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.BL], a: [200000, 10000000], i: [13.5, 22.0], t: [12, 60], f: 2.0, vin: 24, sec: false, url: 'https://www.aubsblks.com/business/business-loan', src: 'AU SFB official website', vs: 'Needs Verification' },
  ]},
  { name: 'Ujjivan Small Finance Bank', brand: 'Ujjivan SFB', cat: 'Small Finance Bank', web: 'https://ujjivansfb.in', rbi: 'Small Finance Bank (RBI licensed)', products: [
    { p: [PRODUCTS.PL], a: [50000, 3000000], i: [13.5, 24.0], t: [12, 60], f: 2, inc: 20000, cs: 675, age: [22, 58], sec: false, url: 'https://www.ujjivansfb.in/ujjivan/retail/loans/personal-loan', src: 'Ujjivan SFB official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [200000, 15000000], i: [9.0, 11.5], t: [60, 240], f: 1.0, cs: 675, age: [21, 65], sec: true, ltv: 85, url: 'https://www.ujjivansfb.in/ujjivan/retail/loans/home-loan', src: 'Ujjivan SFB official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [100000, 5000000], i: [14.0, 23.0], t: [12, 60], f: 2.0, vin: 12, sec: false, url: 'https://www.ujjivansfb.in/ujjivan/business/loans/business-loan', src: 'Ujjivan SFB official website', vs: 'Needs Verification' },
  ]},
  { name: 'Equitas Small Finance Bank', brand: 'Equitas SFB', cat: 'Small Finance Bank', web: 'https://equitasbank.com', rbi: 'Small Finance Bank (RBI licensed)', products: [
    { p: [PRODUCTS.PL], a: [50000, 3000000], i: [13.0, 23.0], t: [12, 60], f: 2, inc: 18000, cs: 675, age: [21, 58], sec: false, url: 'https://www.equitasbank.com/personal-loan', src: 'Equitas SFB official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [200000, 15000000], i: [9.0, 11.5], t: [60, 240], f: 1.0, cs: 675, age: [21, 65], sec: true, ltv: 85, url: 'https://www.equitasbank.com/home-loan', src: 'Equitas SFB official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [100000, 5000000], i: [14.0, 23.0], t: [12, 60], vin: 12, sec: false, url: 'https://www.equitasbank.com/business-loan', src: 'Equitas SFB official website', vs: 'Needs Verification' },
  ]},
  { name: 'Jana Small Finance Bank', brand: 'Jana SFB', cat: 'Small Finance Bank', web: 'https://janabank.com', rbi: 'Small Finance Bank (RBI licensed)', products: [
    { p: [PRODUCTS.PL], a: [50000, 2000000], i: [14.0, 24.0], t: [12, 48], inc: 15000, cs: 675, age: [21, 60], sec: false, url: 'https://www.janabank.com/personal-loan', src: 'Jana SFB official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [200000, 10000000], i: [9.25, 12.0], t: [60, 240], cs: 675, age: [21, 65], sec: true, ltv: 80, url: 'https://www.janabank.com/home-loan', src: 'Jana SFB official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.BL], a: [100000, 3000000], i: [15.0, 24.0], t: [12, 48], vin: 12, sec: false, url: 'https://www.janabank.com/business-loan', src: 'Jana SFB official website', vs: 'Needs Verification' },
  ]},
  { name: 'Utkarsh Small Finance Bank', brand: 'Utkarsh SFB', cat: 'Small Finance Bank', web: 'https://utkarsh.bank', rbi: 'Small Finance Bank (RBI licensed)', products: [
    { p: [PRODUCTS.PL], a: [50000, 1500000], i: [14.0, 24.0], t: [12, 48], inc: 15000, cs: 675, age: [21, 60], sec: false, url: 'https://www.utkarsh.bank/personal-loan', src: 'Utkarsh SFB official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [200000, 10000000], i: [9.25, 12.0], t: [60, 240], cs: 675, age: [21, 65], sec: true, ltv: 80, url: 'https://www.utkarsh.bank/home-loan', src: 'Utkarsh SFB official website', vs: 'Needs Verification' },
  ]},
  { name: 'Suryoday Small Finance Bank', brand: 'Suryoday SFB', cat: 'Small Finance Bank', web: 'https://suryodaybank.com', rbi: 'Small Finance Bank (RBI licensed)', products: [
    { p: [PRODUCTS.PL], a: [50000, 1500000], i: [14.0, 24.0], t: [12, 48], inc: 15000, cs: 675, age: [21, 60], sec: false, url: 'https://www.suryodaybank.com/personal-loan', src: 'Suryoday SFB official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [200000, 8000000], i: [9.5, 12.0], t: [60, 240], cs: 675, age: [21, 65], sec: true, ltv: 80, url: 'https://www.suryodaybank.com/home-loan', src: 'Suryoday SFB official website', vs: 'Needs Verification' },
  ]},
  { name: 'ESAF Small Finance Bank', brand: 'ESAF SFB', cat: 'Small Finance Bank', web: 'https://esafbank.com', rbi: 'Small Finance Bank (RBI licensed)', products: [
    { p: [PRODUCTS.HL], a: [200000, 8000000], i: [9.5, 12.5], t: [60, 240], cs: 675, age: [21, 65], sec: true, ltv: 80, url: 'https://www.esafbank.com/home-loan.aspx', src: 'ESAF SFB official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.BL], a: [50000, 3000000], i: [15.0, 24.0], t: [12, 48], vin: 12, sec: false, url: 'https://www.esafbank.com/business-loan.aspx', src: 'ESAF SFB official website', vs: 'Needs Verification' },
  ]},
  { name: 'Capital Small Finance Bank', brand: 'Capital SFB', cat: 'Small Finance Bank', web: 'https://capitalbank.in', rbi: 'Small Finance Bank (RBI licensed)', products: [
    { p: [PRODUCTS.HL], a: [500000, 15000000], i: [9.25, 11.5], t: [60, 240], cs: 675, age: [21, 60], sec: true, ltv: 80, url: 'https://www.capitalbank.in/home-loan', src: 'Capital SFB official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.6, 9.6], t: [6, 24], sec: true, url: 'https://www.capitalbank.in/gold-loan', src: 'Capital SFB official website', vs: 'Needs Verification' },
  ]},
  { name: 'Shivalik Small Finance Bank', brand: 'Shivalik SFB', cat: 'Small Finance Bank', web: 'https://shivalikbank.com', rbi: 'Small Finance Bank (RBI licensed)', products: [
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [8.6, 9.6], t: [6, 24], sec: true, url: 'https://www.shivalikbank.com/gold-loan', src: 'Shivalik SFB official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.HL], a: [500000, 10000000], i: [9.5, 12.0], t: [60, 240], cs: 675, age: [21, 60], sec: true, ltv: 80, url: 'https://www.shivalikbank.com/home-loan', src: 'Shivalik SFB official website', vs: 'Needs Verification' },
  ]},
  { name: 'North East Small Finance Bank', brand: 'North East SFB', cat: 'Small Finance Bank', web: 'https://nesfb.com', rbi: 'Small Finance Bank (RBI licensed)', products: [
    { p: [PRODUCTS.PL], a: [50000, 1000000], i: [14.5, 24.0], t: [12, 36], inc: 15000, cs: 675, age: [21, 60], sec: false, url: 'https://www.nesfb.com/personal-loan', src: 'North East SFB official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.GL], a: [5000, 1500000], i: [8.75, 9.75], t: [6, 24], sec: true, url: 'https://www.nesfb.com/gold-loan', src: 'North East SFB official website', vs: 'Needs Verification' },
  ]},

  // ---------------- Major NBFCs ----------------
  { name: 'Bajaj Finance', brand: 'Bajaj Finserv', cat: 'NBFC', web: 'https://bajajfinserv.in', rbi: 'NBFC - Core Investment Company group (RBI registered)', products: [
    { p: [PRODUCTS.PL], a: [30000, 5500000], i: [11.0, 28.0], t: [12, 84], f: 2, inc: 25000, cs: 700, age: [21, 65], sec: false, url: 'https://www.bajajfinserv.in/personal-loan', src: 'Bajaj Finserv official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [30000, 80000000], i: [13.0, 26.0], t: [12, 96], f: 2, vin: 36, sec: false, url: 'https://www.bajajfinserv.in/business-loan', src: 'Bajaj Finserv official website', vs: 'Verified' },
    { p: [PRODUCTS.LAP], a: [500000, 70000000], i: [9.5, 14.0], t: [60, 240], f: 2, cs: 675, age: [25, 65], sec: true, ltv: 70, url: 'https://www.bajajfinserv.in/loan-against-property', src: 'Bajaj Finserv official website', vs: 'Verified' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [9.5, 12.0], t: [6, 12], sec: true, url: 'https://www.bajajfinserv.in/gold-loan', src: 'Bajaj Finserv official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.UCL], a: [100000, 4700000], i: [12.5, 18.0], t: [12, 60], f: 2.5, sec: true, url: 'https://www.bajajfinserv.in/used-car-loan', src: 'Bajaj Finserv official website', vs: 'Needs Verification' },
  ]},
  { name: 'Tata Capital', brand: 'Tata Capital', cat: 'NBFC', web: 'https://tatacapital.com', rbi: 'NBFC (RBI registered; now Tata Capital Ltd after merger)', products: [
    { p: [PRODUCTS.PL], a: [40000, 3500000], i: [10.99, 24.0], t: [12, 72], f: 1.75, inc: 15000, cs: 700, age: [22, 58], sec: false, url: 'https://www.tatacapital.com/personal-loans', src: 'Tata Capital official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 50000000], i: [8.55, 10.0], t: [60, 360], f: 1.0, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.tatacapital.com/home-loans', src: 'Tata Capital official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [100000, 9000000], i: [13.0, 24.0], t: [12, 72], f: 2.0, vin: 24, sec: false, url: 'https://www.tatacapital.com/business-loans', src: 'Tata Capital official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.LAP], a: [500000, 30000000], i: [9.75, 13.5], t: [60, 180], f: 1.5, cs: 675, sec: true, ltv: 70, url: 'https://www.tatacapital.com/loan-against-property', src: 'Tata Capital official website', vs: 'Needs Verification' },
  ]},
  { name: 'Aditya Birla Finance', brand: 'Aditya Birla Capital', cat: 'NBFC', web: 'https://adityabirlacapital.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.PL], a: [50000, 30000000], i: [11.0, 24.0], t: [12, 84], f: 2, inc: 22000, cs: 700, age: [22, 60], sec: false, url: 'https://www.adityabirlacapital.com/personal-loan', src: 'Aditya Birla Capital official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [1000000, 50000000], i: [8.65, 10.0], t: [60, 360], f: 1.0, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.adityabirlacapital.com/home-loan', src: 'Aditya Birla Capital official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [500000, 10000000], i: [13.5, 24.0], t: [12, 60], vin: 24, sec: false, url: 'https://www.adityabirlacapital.com/business-loan', src: 'Aditya Birla Capital official website', vs: 'Needs Verification' },
  ]},
  { name: 'L&T Finance', brand: 'L&T Finance', cat: 'NBFC', web: 'https://ltfinance.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.PL], a: [50000, 3000000], i: [12.0, 24.0], t: [12, 60], f: 2, inc: 20000, cs: 700, age: [21, 58], sec: false, url: 'https://www.ltfinance.com/personal-loan', src: 'L&T Finance official website', vs: 'Verified' },
    { p: [PRODUCTS.CV], a: [100000, 5000000], i: [11.5, 18.0], t: [12, 60], f: 2.0, cs: 675, age: [21, 65], sec: true, url: 'https://www.ltfinance.com/vehicle-finance', src: 'L&T Finance official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.HL], a: [500000, 20000000], i: [8.75, 11.0], t: [60, 240], cs: 675, age: [21, 65], sec: true, ltv: 85, url: 'https://www.ltfinance.com/home-loan', src: 'L&T Finance official website', vs: 'Needs Verification' },
  ]},
  { name: 'Shriram Finance', brand: 'Shriram Finance', cat: 'NBFC', web: 'https://shriramfinance.in', rbi: 'NBFC - Deposit taking (RBI registered)', products: [
    { p: [PRODUCTS.CV], a: [100000, 10000000], i: [11.5, 20.0], t: [12, 72], f: 2.0, cs: 650, age: [21, 65], sec: true, url: 'https://www.shriramfinance.in/commercial-vehicle-loan', src: 'Shriram Finance official website', vs: 'Verified' },
    { p: [PRODUCTS.UCL], a: [100000, 5000000], i: [13.0, 20.0], t: [12, 60], f: 2.0, sec: true, url: 'https://www.shriramfinance.in/used-car-loan', src: 'Shriram Finance official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.NCL], a: [100000, 5000000], i: [11.0, 16.0], t: [12, 72], f: 2.0, sec: true, url: 'https://www.shriramfinance.in/new-car-loan', src: 'Shriram Finance official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.GL], a: [5000, 1500000], i: [9.0, 12.0], t: [6, 24], sec: true, url: 'https://www.shriramfinance.in/gold-loan', src: 'Shriram Finance official website', vs: 'Needs Verification' },
  ]},
  { name: 'Cholamandalam Investment and Finance', brand: 'Chola', cat: 'NBFC', web: 'https://cholamandalam.com', rbi: 'NBFC - Deposit taking (RBI registered)', products: [
    { p: [PRODUCTS.LAP], a: [200000, 30000000], i: [9.5, 14.0], t: [60, 180], f: 2.0, cs: 675, age: [25, 65], sec: true, ltv: 70, url: 'https://www.cholamandalam.com/loans/home-loan/loan-against-property', src: 'Cholamandalam official website', vs: 'Verified' },
    { p: [PRODUCTS.CV], a: [100000, 8000000], i: [11.5, 19.0], t: [12, 60], sec: true, url: 'https://www.cholamandalam.com/vehicle-finance/commercial-vehicle', src: 'Cholamandalam official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.HL], a: [500000, 20000000], i: [8.8, 11.0], t: [60, 240], cs: 675, sec: true, ltv: 85, url: 'https://www.cholamandalam.com/loans/home-loan', src: 'Cholamandalam official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.BL], a: [200000, 10000000], i: [14.0, 24.0], t: [12, 60], vin: 24, sec: false, url: 'https://www.cholamandalam.com/business-loans', src: 'Cholamandalam official website', vs: 'Needs Verification' },
  ]},
  { name: 'Mahindra Finance', brand: 'Mahindra Finance', cat: 'NBFC', web: 'https://mahindrafinance.com', rbi: 'NBFC - Deposit taking (RBI registered)', products: [
    { p: [PRODUCTS.CV], a: [100000, 5000000], i: [12.0, 20.0], t: [12, 60], cs: 650, age: [21, 65], sec: true, url: 'https://www.mahindrafinance.com/commercial-vehicle-loan', src: 'Mahindra Finance official website', vs: 'Verified' },
    { p: [PRODUCTS.UCL], a: [100000, 3000000], i: [13.5, 21.0], t: [12, 60], sec: true, url: 'https://www.mahindrafinance.com/pre-owned-car-loan', src: 'Mahindra Finance official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.BL], a: [100000, 5000000], i: [14.0, 24.0], t: [12, 60], vin: 24, sec: false, url: 'https://www.mahindrafinance.com/business-loan', src: 'Mahindra Finance official website', vs: 'Needs Verification' },
  ]},
  { name: 'Poonawalla Fincorp', brand: 'Poonawalla Fincorp', cat: 'NBFC', web: 'https://poonawallafincorp.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.PL], a: [50000, 5000000], i: [11.0, 24.0], t: [12, 84], f: 2, inc: 25000, cs: 700, age: [22, 60], sec: false, url: 'https://www.poonawallafincorp.com/personal-loan', src: 'Poonawalla Fincorp official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [100000, 7500000], i: [13.0, 24.0], t: [12, 60], f: 2.0, vin: 24, sec: false, url: 'https://www.poonawallafincorp.com/business-loan', src: 'Poonawalla Fincorp official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.LAP], a: [500000, 20000000], i: [9.75, 13.5], t: [60, 180], sec: true, ltv: 70, url: 'https://www.poonawallafincorp.com/loan-against-property', src: 'Poonawalla Fincorp official website', vs: 'Needs Verification' },
  ]},
  { name: 'Muthoot Finance', brand: 'Muthoot Finance', cat: 'NBFC', web: 'https://muthootfinance.com', rbi: 'NBFC - Deposit taking (RBI registered)', products: [
    { p: [PRODUCTS.GL], a: [5000, 10000000], i: [9.5, 26.0], t: [1, 24], f: 0, sec: true, url: 'https://www.muthootfinance.com/gold-loan', src: 'Muthoot Finance official website', vs: 'Verified' },
  ]},
  { name: 'Manappuram Finance', brand: 'Manappuram', cat: 'NBFC', web: 'https://manappuram.com', rbi: 'NBFC - Deposit taking (RBI registered)', products: [
    { p: [PRODUCTS.GL], a: [5000, 10000000], i: [10.0, 26.0], t: [1, 24], sec: true, url: 'https://www.manappuram.com/gold-loan', src: 'Manappuram official website', vs: 'Verified' },
  ]},
  { name: 'Hero FinCorp', brand: 'Hero FinCorp', cat: 'NBFC', web: 'https://herofincorp.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.PL], a: [50000, 5000000], i: [12.0, 24.0], t: [12, 60], f: 2, inc: 25000, cs: 700, age: [21, 58], sec: false, url: 'https://www.herofincorp.com/personal-loan', src: 'Hero FinCorp official website', vs: 'Verified' },
    { p: [PRODUCTS.NCL], a: [50000, 8000000], i: [9.5, 15.0], t: [12, 72], sec: true, url: 'https://www.herofincorp.com/two-wheeler-loan', src: 'Hero FinCorp official website', vs: 'Needs Verification' },
  ]},
  { name: 'IIFL Finance', brand: 'IIFL Finance', cat: 'NBFC', web: 'https://iiflfinance.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.GL], a: [5000, 10000000], i: [9.5, 26.0], t: [1, 24], sec: true, url: 'https://www.iiflfinance.com/gold-loan', src: 'IIFL Finance official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [100000, 7500000], i: [14.0, 24.0], t: [12, 60], vin: 24, sec: false, url: 'https://www.iiflfinance.com/business-loan', src: 'IIFL Finance official website', vs: 'Verified' },
    { p: [PRODUCTS.HL], a: [500000, 20000000], i: [9.0, 12.0], t: [60, 240], cs: 675, sec: true, ltv: 80, url: 'https://www.iiflfinance.com/home-loans', src: 'IIFL Finance official website', vs: 'Needs Verification' },
  ]},
  { name: 'SMFG India Credit', brand: 'SMFG India Credit', cat: 'NBFC', web: 'https://smfgindiacredit.com', rbi: 'NBFC (RBI registered; formerly Fullerton India Credit)', products: [
    { p: [PRODUCTS.PL], a: [50000, 3000000], i: [12.0, 26.0], t: [12, 60], f: 2, inc: 20000, cs: 700, age: [21, 58], sec: false, url: 'https://www.smfgindiacredit.com/personal-loan', src: 'SMFG India Credit official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [100000, 5000000], i: [14.0, 26.0], t: [12, 60], vin: 24, sec: false, url: 'https://www.smfgindiacredit.com/business-loan', src: 'SMFG India Credit official website', vs: 'Needs Verification' },
  ]},
  { name: 'HDB Financial Services', brand: 'HDB Financial', cat: 'NBFC', web: 'https://hdbfs.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.PL], a: [50000, 3000000], i: [13.0, 24.0], t: [12, 60], f: 2, inc: 20000, cs: 700, age: [21, 58], sec: false, url: 'https://www.hdbfs.com/personal-loan', src: 'HDB Financial official website', vs: 'Verified' },
    { p: [PRODUCTS.BL], a: [100000, 5000000], i: [14.0, 26.0], t: [12, 60], vin: 36, sec: false, url: 'https://www.hdbfs.com/business-loan', src: 'HDB Financial official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.GL], a: [5000, 2000000], i: [9.5, 26.0], t: [6, 24], sec: true, url: 'https://www.hdbfs.com/gold-loan', src: 'HDB Financial official website', vs: 'Needs Verification' },
  ]},
  { name: 'Sundaram Finance', brand: 'Sundaram Finance', cat: 'NBFC', web: 'https://sundaramfinance.in', rbi: 'NBFC - Deposit taking (RBI registered)', products: [
    { p: [PRODUCTS.NCL], a: [100000, 10000000], i: [9.0, 14.0], t: [12, 72], sec: true, url: 'https://www.sundaramfinance.in/car-loans/new-car-loans', src: 'Sundaram Finance official website', vs: 'Verified' },
    { p: [PRODUCTS.UCL], a: [100000, 5000000], i: [11.0, 17.0], t: [12, 60], sec: true, url: 'https://www.sundaramfinance.in/car-loans/pre-owned-car-loans', src: 'Sundaram Finance official website', vs: 'Needs Verification' },
  ]},
  { name: 'Piramal Finance', brand: 'Piramal Finance', cat: 'NBFC', web: 'https://piramalfinance.com', rbi: 'NBFC (RBI registered; Piramal Capital & Housing Finance)', products: [
    { p: [PRODUCTS.HL], a: [1000000, 50000000], i: [8.8, 11.5], t: [60, 360], f: 1.0, cs: 700, age: [21, 65], sec: true, ltv: 90, url: 'https://www.piramalfinance.com/home-loan', src: 'Piramal Finance official website', vs: 'Verified' },
    { p: [PRODUCTS.LAP], a: [500000, 30000000], i: [9.75, 13.5], t: [60, 180], sec: true, ltv: 70, url: 'https://www.piramalfinance.com/loan-against-property', src: 'Piramal Finance official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.PL], a: [50000, 2000000], i: [13.0, 26.0], t: [12, 60], cs: 700, age: [21, 58], sec: false, url: 'https://www.piramalfinance.com/personal-loan', src: 'Piramal Finance official website', vs: 'Needs Verification' },
  ]},
  { name: 'KreditBee ( regulated lending partners: KrazyBee Services / Fifo Capital / IEEE CS )', brand: 'KreditBee', cat: 'NBFC', web: 'https://kreditbee.in', rbi: 'Digital lending platform; loans originated by RBI-registered partner NBFCs/banks', products: [
    { p: [PRODUCTS.PL], a: [1000, 500000], i: [15.0, 29.95], t: [3, 36], f: 2, inc: 15000, cs: 650, age: [21, 60], sec: false, url: 'https://www.kreditbee.in/personal-loan', src: 'KreditBee official website', vs: 'Verified' },
  ]},
  { name: 'Fibe ( regulated lending partner: earlysasun Technologies / SBFC )', brand: 'Fibe', cat: 'NBFC', web: 'https://fibe.in', rbi: 'Digital lending platform; loans originated by RBI-registered partner NBFCs/banks', products: [
    { p: [PRODUCTS.PL], a: [8000, 500000], i: [15.0, 30.0], t: [3, 36], f: 2, inc: 15000, cs: 650, age: [21, 55], sec: false, url: 'https://www.fibe.in/personal-loan', src: 'Fibe official website', vs: 'Verified' },
  ]},
  { name: 'Moneyview ( regulated lending partner: Niyogin Fintech / Lendbox partners )', brand: 'Moneyview', cat: 'NBFC', web: 'https://moneyview.in', rbi: 'Digital lending platform; loans originated by RBI-registered partner NBFCs/banks', products: [
    { p: [PRODUCTS.PL], a: [5000, 1000000], i: [14.0, 36.0], t: [6, 60], f: 2, inc: 13500, cs: 650, age: [21, 57], sec: false, url: 'https://moneyview.in/personal-loan', src: 'Moneyview official website', vs: 'Verified' },
  ]},
  { name: 'Lendingkart', brand: 'Lendingkart', cat: 'NBFC', web: 'https://lendingkart.com', rbi: 'NBFC (Lendingkart Finance, RBI registered)', products: [
    { p: [PRODUCTS.BL], a: [50000, 7000000], i: [14.0, 27.0], t: [3, 36], f: 2, vin: 6, sec: false, url: 'https://www.lendingkart.com/business-loans', src: 'Lendingkart official website', vs: 'Verified' },
  ]},
  { name: 'FlexiLoans', brand: 'FlexiLoans', cat: 'NBFC', web: 'https://flexiloans.com', rbi: 'NBFC (FlexiLoans.com, RBI registered)', products: [
    { p: [PRODUCTS.BL], a: [100000, 10000000], i: [15.0, 28.0], t: [3, 36], vin: 12, sec: false, url: 'https://www.flexiloans.com/business-loan', src: 'FlexiLoans official website', vs: 'Needs Verification' },
  ]},
  { name: 'UGRO Capital', brand: 'UGRO Capital', cat: 'NBFC', web: 'https://ugrocapital.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.BL], a: [100000, 50000000], i: [13.0, 24.0], t: [12, 60], vin: 24, sec: false, url: 'https://www.ugrocapital.com/business-loan', src: 'UGRO Capital official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.WC], a: [500000, 50000000], i: [13.0, 22.0], t: [12, 60], sec: false, url: 'https://www.ugrocapital.com/working-capital-loan', src: 'UGRO Capital official website', vs: 'Needs Verification' },
  ]},
  { name: 'InCred Finance', brand: 'InCred', cat: 'NBFC', web: 'https://incredmoney.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.PL], a: [50000, 2000000], i: [14.0, 28.0], t: [12, 60], inc: 20000, cs: 675, age: [21, 55], sec: false, url: 'https://www.incredmoney.com/personal-loan', src: 'InCred official website', vs: 'Needs Verification' },
  ]},
  { name: 'Capri Global Capital', brand: 'Capri Global', cat: 'NBFC', web: 'https://capriglobal.in', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.HL], a: [500000, 15000000], i: [9.5, 12.5], t: [60, 240], cs: 675, age: [21, 60], sec: true, ltv: 85, url: 'https://www.capriglobal.in/housing-finance', src: 'Capri Global official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.BL], a: [100000, 5000000], i: [15.0, 26.0], t: [12, 60], vin: 12, sec: false, url: 'https://www.capriglobal.in/business-loan', src: 'Capri Global official website', vs: 'Needs Verification' },
  ]},
  { name: 'Aye Finance', brand: 'Aye Finance', cat: 'NBFC', web: 'https://ayefinance.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.BL], a: [50000, 10000000], i: [16.0, 28.0], t: [12, 60], vin: 12, sec: false, url: 'https://www.ayefinance.com/business-loan', src: 'Aye Finance official website', vs: 'Needs Verification' },
  ]},
  { name: 'Northern Arc Capital', brand: 'Northern Arc', cat: 'NBFC', web: 'https://northernarc.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.BL], a: [100000, 5000000], i: [15.0, 26.0], t: [12, 60], vin: 12, sec: false, url: 'https://www.northernarc.com/business-loans', src: 'Northern Arc official website', vs: 'Needs Verification' },
  ]},
  { name: 'Kinara Capital', brand: 'Kinara Capital', cat: 'NBFC', web: 'https://kinaracapital.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.BL], a: [30000, 3000000], i: [17.0, 28.0], t: [12, 60], vin: 12, sec: false, url: 'https://kinaracapital.com/business-loans', src: 'Kinara Capital official website', vs: 'Needs Verification' },
  ]},
  { name: 'MAS Financial Services', brand: 'MAS Financial', cat: 'NBFC', web: 'https://mas.co.in', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.BL], a: [100000, 10000000], i: [15.0, 26.0], t: [12, 60], vin: 12, sec: false, url: 'https://www.mas.co.in/business-loans', src: 'MAS Financial official website', vs: 'Needs Verification' },
  ]},
  { name: 'Five-Star Business Finance', brand: 'Five Star', cat: 'NBFC', web: 'https://fivestargroup.in', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.BL], a: [100000, 2000000], i: [17.0, 28.0], t: [12, 60], vin: 12, sec: false, url: 'https://www.fivestargroup.in/business-loans', src: 'Five-Star official website', vs: 'Needs Verification' },
  ]},
  { name: 'IndoStar Capital Finance', brand: 'IndoStar Capital', cat: 'NBFC', web: 'https://indostarcapital.com', rbi: 'NBFC (RBI registered)', products: [
    { p: [PRODUCTS.BL], a: [500000, 20000000], i: [14.0, 26.0], t: [12, 60], vin: 24, sec: false, url: 'https://www.indostarcapital.com/business-loans', src: 'IndoStar Capital official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.HL], a: [500000, 15000000], i: [9.75, 13.0], t: [60, 240], sec: true, ltv: 80, url: 'https://www.indostarcapital.com/housing-finance', src: 'IndoStar Capital official website', vs: 'Needs Verification' },
  ]},

  // ---------------- Housing Finance Companies ----------------
  { name: 'LIC Housing Finance', brand: 'LIC HFL', cat: 'Housing Finance Company', web: 'https://lichousing.com', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [1000000, 50000000], i: [8.1, 9.7], t: [60, 360], f: 0.35, cs: 675, age: [21, 60], sec: true, ltv: 90, url: 'https://www.lichousing.com/home-loan', src: 'LIC HFL official website', vs: 'Verified' },
    { p: [PRODUCTS.LAP], a: [500000, 30000000], i: [9.3, 11.5], t: [60, 180], f: 1.0, cs: 675, sec: true, ltv: 70, url: 'https://www.lichousing.com/loan-against-property', src: 'LIC HFL official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.HLT], a: [100000, 10000000], i: [9.3, 10.8], t: [12, 180], sec: true, ltv: 75, url: 'https://www.lichousing.com/home-loan', src: 'LIC HFL official website', vs: 'Needs Verification' },
  ]},
  { name: 'PNB Housing Finance', brand: 'PNB Housing', cat: 'Housing Finance Company', web: 'https://pnbhousing.com', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [1000000, 50000000], i: [8.25, 10.0], t: [60, 360], f: 0.5, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.pnbhousing.com/home-loans', src: 'PNB Housing official website', vs: 'Verified' },
    { p: [PRODUCTS.LAP], a: [500000, 30000000], i: [9.5, 13.0], t: [60, 180], f: 1.0, cs: 675, sec: true, ltv: 70, url: 'https://www.pnbhousing.com/loans/loan-against-property', src: 'PNB Housing official website', vs: 'Needs Verification' },
  ]},
  { name: 'Aavas Financiers', brand: 'Aavas', cat: 'Housing Finance Company', web: 'https://aavas.in', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [200000, 8000000], i: [9.5, 13.5], t: [60, 240], cs: 675, age: [21, 65], sec: true, ltv: 85, url: 'https://www.aavas.in/home-loan', src: 'Aavas official website', vs: 'Verified' },
  ]},
  { name: 'Home First Finance', brand: 'Home First', cat: 'Housing Finance Company', web: 'https://homefirstfinance.in', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [300000, 8000000], i: [9.0, 13.0], t: [60, 240], cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.homefirstfinance.in/home-loan', src: 'Home First official website', vs: 'Verified' },
  ]},
  { name: 'Aptus Value Housing Finance', brand: 'Aptus', cat: 'Housing Finance Company', web: 'https://aptushousing.com', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [300000, 8000000], i: [9.5, 13.5], t: [60, 240], cs: 675, age: [21, 65], sec: true, ltv: 85, url: 'https://www.aptushousing.com/home-loan', src: 'Aptus Housing official website', vs: 'Needs Verification' },
  ]},
  { name: 'India Shelter Finance', brand: 'India Shelter', cat: 'Housing Finance Company', web: 'https://indiahomeseekers.com', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [300000, 10000000], i: [9.5, 14.0], t: [60, 240], cs: 675, age: [21, 65], sec: true, ltv: 85, url: 'https://www.indiahomeseekers.com/home-loan', src: 'India Shelter official website', vs: 'Needs Verification' },
    { p: [PRODUCTS.LAP], a: [300000, 8000000], i: [10.5, 15.0], t: [60, 180], sec: true, ltv: 70, url: 'https://www.indiahomeseekers.com/loan-against-property', src: 'India Shelter official website', vs: 'Needs Verification' },
  ]},
  { name: 'Can Fin Homes', brand: 'Can Fin Homes', cat: 'Housing Finance Company', web: 'https://canfinhomes.com', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [1000000, 30000000], i: [8.35, 9.9], t: [60, 300], f: 0.5, cs: 675, age: [21, 60], sec: true, ltv: 90, url: 'https://www.canfinhomes.com/home-loans', src: 'Can Fin Homes official website', vs: 'Verified' },
  ]},
  { name: 'GIC Housing Finance', brand: 'GIC HFC', cat: 'Housing Finance Company', web: 'https://gichousingfinance.com', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [1000000, 30000000], i: [8.5, 10.0], t: [60, 240], f: 0.5, cs: 675, age: [21, 60], sec: true, ltv: 90, url: 'https://www.gichousingfinance.com/home-loan', src: 'GIC Housing Finance official website', vs: 'Needs Verification' },
  ]},
  { name: 'Repco Home Finance', brand: 'Repco', cat: 'Housing Finance Company', web: 'https://repcohome.com', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [500000, 20000000], i: [8.75, 10.5], t: [60, 240], f: 0.5, cs: 675, age: [21, 60], sec: true, ltv: 85, url: 'https://www.repcohome.com/home-loan', src: 'Repco Home Finance official website', vs: 'Needs Verification' },
  ]},
  { name: 'Bajaj Housing Finance', brand: 'Bajaj Housing Finance', cat: 'Housing Finance Company', web: 'https://bajajhousingfinance.in', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [1000000, 70000000], i: [8.1, 9.5], t: [60, 360], f: 0.5, cs: 700, age: [21, 65], sec: true, ltv: 90, url: 'https://www.bajajhousingfinance.in/home-loan', src: 'Bajaj Housing Finance official website', vs: 'Verified' },
    { p: [PRODUCTS.LAP], a: [500000, 50000000], i: [9.25, 13.0], t: [60, 240], f: 2.0, cs: 700, age: [25, 65], sec: true, ltv: 70, url: 'https://www.bajajhousingfinance.in/loan-against-property', src: 'Bajaj Housing Finance official website', vs: 'Verified' },
    { p: [PRODUCTS.HLT], a: [100000, 10000000], i: [9.0, 10.5], t: [12, 240], sec: true, ltv: 75, url: 'https://www.bajajhousingfinance.in/home-loan-top-up', src: 'Bajaj Housing Finance official website', vs: 'Needs Verification' },
  ]},
  { name: 'Tata Capital Housing Finance', brand: 'Tata Capital Housing', cat: 'Housing Finance Company', web: 'https://tatacapital.com', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [1000000, 50000000], i: [8.55, 10.0], t: [60, 360], f: 1.0, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.tatacapital.com/home-loans', src: 'Tata Capital official website', vs: 'Verified' },
    { p: [PRODUCTS.LAP], a: [500000, 30000000], i: [9.75, 13.5], t: [60, 180], sec: true, ltv: 70, url: 'https://www.tatacapital.com/loan-against-property', src: 'Tata Capital official website', vs: 'Needs Verification' },
  ]},
  { name: 'ICICI Home Finance', brand: 'ICICI HFC', cat: 'Housing Finance Company', web: 'https://icicihfc.com', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [1000000, 50000000], i: [8.3, 9.8], t: [60, 360], f: 0.5, cs: 675, age: [21, 65], sec: true, ltv: 90, url: 'https://www.icicihfc.com/home-loan', src: 'ICICI Home Finance official website', vs: 'Verified' },
    { p: [PRODUCTS.LAP], a: [500000, 30000000], i: [9.5, 13.0], t: [60, 180], sec: true, ltv: 70, url: 'https://www.icicihfc.com/loan-against-property', src: 'ICICI Home Finance official website', vs: 'Needs Verification' },
  ]},
  { name: "HDFC Bank (HDFC's housing finance business, merged into HDFC Bank)", brand: 'HDFC Home Loans', cat: 'Housing Finance Company', web: 'https://hdfcbank.com', rbi: 'Post-merger, housing finance offered directly by HDFC Bank', products: [
    { p: [PRODUCTS.HL], a: [500000, 100000000], i: [8.0, 9.6], t: [60, 360], f: 0.5, cs: 650, age: [21, 65], sec: true, ltv: 90, url: 'https://www.hdfcbank.com/personal-borrow/home-loans', src: 'HDFC Bank official website', vs: 'Verified' },
    { p: [PRODUCTS.HLT], a: [100000, 5000000], i: [9.0, 10.5], t: [12, 240], f: 1.5, sec: true, ltv: 75, url: 'https://www.hdfcbank.com/personal-borrow/home-loans/home-loan-top-up', src: 'HDFC Bank official website', vs: 'Needs Verification' },
  ]},
  { name: 'Shriram Housing Finance (now ASK Home Finance)', brand: 'ASK Home Finance', cat: 'Housing Finance Company', web: 'https://askhomefinance.com', rbi: 'Regulated by NHB; HFC (National Housing Bank register)', products: [
    { p: [PRODUCTS.HL], a: [500000, 20000000], i: [9.0, 13.0], t: [60, 240], cs: 675, age: [21, 65], sec: true, ltv: 85, url: 'https://www.askhomefinance.com/home-loan', src: 'ASK Home Finance official website', vs: 'Needs Verification' },
  ]},
];

export type MockTables = Record<string, Record<string, unknown>[]>;

export function buildInitialMockDb(): MockTables {
  const verifiedDate = '2026-12-10';
  const lenders: Lender[] = [];
  const loan_products: LoanProduct[] = [];

  RAW_LENDERS.forEach((raw, lIdx) => {
    const lenderId = `lender-${String(lIdx + 1).padStart(3, '0')}`;
    lenders.push({
      id: lenderId,
      legal_name: raw.name,
      brand_name: raw.brand,
      category: raw.cat,
      rbi_status: raw.rbi,
      website: raw.web,
      is_active: true,
      created_at: '2026-12-10T09:00:00.000Z',
    });

    raw.products.forEach((p, pIdx) => {
      p.p.forEach((productName, subIdx) => {
        loan_products.push({
          id: `prod-${String(lIdx + 1).padStart(3, '0')}-${pIdx + 1}-${subIdx + 1}`,
          lender_id: lenderId,
          product_name: productName,
          min_amount: p.a?.[0] ?? null,
          max_amount: p.a?.[1] ?? null,
          interest_min: p.i?.[0] ?? null,
          interest_max: p.i?.[1] ?? null,
          tenure_min_months: p.t?.[0] ?? null,
          tenure_max_months: p.t?.[1] ?? null,
          processing_fee_pct: p.f ?? null,
          min_income_monthly: p.inc ?? null,
          min_credit_score: p.cs ?? null,
          min_age: p.age?.[0] ?? null,
          max_age: p.age?.[1] ?? null,
          employment_types: p.emp ?? null,
          min_work_experience_months: p.exp ?? null,
          min_business_vintage_months: p.vin ?? null,
          max_foir_pct: p.foir ?? null,
          secured: p.sec ?? null,
          max_ltv_pct: p.ltv ?? null,
          official_application_url: p.url ?? null,
          url_last_verified: p.vs === 'Verified' ? verifiedDate : null,
          last_verified_at: p.vs === 'Verified' ? verifiedDate : null,
          verification_status: p.vs ?? 'Needs Verification',
          data_source: p.src ?? null,
          is_active: true,
        });
      });
    });
  });

  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

  const team_members = [
    {
      id: 'tm-001',
      name: 'Rajesh Sharma',
      email: 'rajesh.sharma@vidhatafinance.in',
      phone: '9820112233',
      role: 'Sales Manager',
      is_active: true,
      monthly_target_amount: 15000000,
      daily_call_target: 40,
      commission_pct: 0.75,
      employee_id: 'VF-MGR-001',
      login_id: 'VF-MGR-001',
      department: 'Home Loans',
      designation: 'Sales Manager',
      reporting_manager_id: null,
      created_at: '2026-12-01T09:00:00.000Z',
    },
    {
      id: 'tm-002',
      name: 'Priya Verma',
      email: 'priya.verma@vidhatafinance.in',
      phone: '9811445566',
      role: 'Sales Executive',
      is_active: true,
      monthly_target_amount: 8000000,
      daily_call_target: 50,
      commission_pct: 0.5,
      employee_id: 'VF-SALES-002',
      login_id: 'VF-SALES-002',
      department: 'Personal & Business Loans',
      designation: 'Senior Relationship Officer',
      reporting_manager_id: 'tm-001',
      created_at: '2026-12-02T09:00:00.000Z',
    },
    {
      id: 'tm-003',
      name: 'Amit Kulkarni',
      email: 'amit.kulkarni@vidhatafinance.in',
      phone: '9870223344',
      role: 'Sales Executive',
      is_active: true,
      monthly_target_amount: 10000000,
      daily_call_target: 50,
      commission_pct: 0.5,
      employee_id: 'VF-SALES-003',
      login_id: 'VF-SALES-003',
      department: 'Home Loans',
      designation: 'Relationship Officer',
      reporting_manager_id: 'tm-001',
      created_at: '2026-12-03T09:00:00.000Z',
    },
  ];

  const lead_sources = [
    'Website', 'Facebook Ads', 'Instagram Ads', 'Google Ads', 'WhatsApp',
    'Referral', 'Telecalling', 'Field Sales', 'Existing Customer',
    'Partner Reference', 'Other',
  ].map((name, idx) => ({
    id: `ls-${idx + 1}`,
    name,
    is_active: true,
    is_custom: false,
    created_at: '2026-12-01T09:00:00.000Z',
  }));

  const leads = [
    {
      id: 'lead-001',
      customer_name: 'Aarav Mehta',
      mobile: '9820123456',
      alternate_mobile: null,
      email: 'aarav.mehta@example.com',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400001',
      lead_source: 'Website',
      loan_category: 'Home Loan',
      required_loan_amount: 6500000,
      employment_type: 'Salaried',
      monthly_income: 145000,
      cibil_score: 778,
      assigned_to: 'tm-003',
      priority: 'Hot',
      status: 'Documents Received',
      next_follow_up_date: today,
      is_archived: false,
      created_at: new Date(Date.now() - 3 * 86400000).toISOString(),
      updated_at: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'lead-002',
      customer_name: 'Sneha Deshmukh',
      mobile: '9890456789',
      alternate_mobile: null,
      email: 'sneha.d@example.com',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411001',
      lead_source: 'Referral',
      loan_category: 'Personal Loan',
      required_loan_amount: 800000,
      employment_type: 'Salaried',
      monthly_income: 62000,
      cibil_score: 742,
      assigned_to: 'tm-002',
      priority: 'Warm',
      status: 'Interested',
      next_follow_up_date: nextWeek,
      is_archived: false,
      created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
      updated_at: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'lead-003',
      customer_name: 'Vikramjit Singh',
      mobile: '9815334455',
      alternate_mobile: null,
      email: 'vikram.traders@example.com',
      city: 'Ludhiana',
      state: 'Punjab',
      pincode: '141001',
      lead_source: 'Google Ads',
      loan_category: 'Business Loan',
      required_loan_amount: 2500000,
      employment_type: 'Business Owner',
      monthly_income: 180000,
      cibil_score: 725,
      assigned_to: 'tm-002',
      priority: 'Urgent',
      status: 'Bank Recommended',
      next_follow_up_date: yesterday,
      is_archived: false,
      created_at: new Date(Date.now() - 5 * 86400000).toISOString(),
      updated_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
  ];

  const follow_up_reminders = [
    {
      id: 'rem-001',
      lead_id: 'lead-003',
      due_date: yesterday,
      due_time: '11:30',
      follow_up_type: 'Call',
      description: 'Confirm ITR & 12-month GST returns before submitting to Bajaj Finserv',
      assigned_to: 'tm-002',
      status: 'Pending',
      created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
    {
      id: 'rem-002',
      lead_id: 'lead-001',
      due_date: today,
      due_time: '16:00',
      follow_up_type: 'Meeting',
      description: 'Review SBI & HDFC Home Loan sanction terms with customer',
      assigned_to: 'tm-003',
      status: 'Pending',
      created_at: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'rem-003',
      lead_id: 'lead-002',
      due_date: nextWeek,
      due_time: '10:30',
      follow_up_type: 'WhatsApp',
      description: 'Share Personal Loan rate comparison sheet',
      assigned_to: 'tm-002',
      status: 'Pending',
      created_at: new Date().toISOString(),
    },
  ];

  const call_logs = [
    {
      id: 'call-001',
      lead_id: 'lead-001',
      call_date: today,
      call_time: '10:15',
      duration_minutes: 8,
      call_type: 'Outgoing',
      outcome: 'Connected',
      interest_level: 'High',
      summary: 'Confirmed property valuation & latest 3 salary slips.',
      next_action: 'Submit file to SBI & HDFC Home Loans',
      next_follow_up_date: today,
      created_at: new Date().toISOString(),
    },
  ];

  const loan_applications = [
    {
      id: 'app-001',
      lead_id: 'lead-001',
      bank_name: 'HDFC Bank',
      product_name: 'Home Loan',
      application_status: 'Under Bank Processing',
      applied_amount: 6500000,
      approved_amount: null,
      interest_rate: 8.35,
      rejection_reason: null,
      disbursement_status: 'Pending',
      notes: 'Login completed with branch RM',
      created_at: new Date(Date.now() - 86400000).toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];

  const forecasts = [
    {
      id: 'fc-001',
      customer_name: 'Aarav Mehta',
      customer_age: 32,
      mobile: '9820123456',
      loan_type: 'Home Loan',
      state: 'Maharashtra',
      city: 'Mumbai',
      required_amount: 6500000,
      monthly_income: 145000,
      cibil_score: 778,
      result: {},
      strong_matches: 14,
      potential_matches: 8,
      manual_review_count: 0,
      rejected_count: 3,
      created_at: new Date(Date.now() - 86400000).toISOString(),
    },
  ];

  return {
    lenders: lenders as unknown as Record<string, unknown>[],
    loan_products: loan_products as unknown as Record<string, unknown>[],
    forecasts,
    policy_updates: [],
    app_settings: [],
    team_members,
    lead_sources,
    leads,
    lead_status_history: [],
    call_logs,
    meeting_logs: [],
    customer_notes: [],
    follow_up_reminders,
    customer_documents: [],
    calculator_history: [],
    loan_applications,
    crm_activity_logs: [],
    commission_records: [],
  };
}
