/* Deterministic financial calculation functions. No AI involved. */

export function calcEmi(principal: number, annualRatePct: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRatePct / 12 / 100;
  if (r === 0) return principal / months;
  const pow = Math.pow(1 + r, months);
  return (principal * r * pow) / (pow - 1);
}

export function amortizationSchedule(
  principal: number,
  annualRatePct: number,
  months: number
): { month: number; opening: number; emi: number; interest: number; principal: number; closing: number }[] {
  const emi = calcEmi(principal, annualRatePct, months);
  const r = annualRatePct / 12 / 100;
  const rows: { month: number; opening: number; emi: number; interest: number; principal: number; closing: number }[] = [];
  let balance = principal;
  for (let m = 1; m <= months; m++) {
    const interest = balance * r;
    let principalPart = emi - interest;
    let closing = balance - principalPart;
    if (m === months || closing < 0.01) {
      principalPart = balance;
      closing = 0;
    }
    rows.push({
      month: m,
      opening: Math.round(balance * 100) / 100,
      emi: Math.round((principalPart + interest) * 100) / 100,
      interest: Math.round(interest * 100) / 100,
      principal: Math.round(principalPart * 100) / 100,
      closing: Math.round(Math.max(0, closing) * 100) / 100,
    });
    balance = closing;
    if (balance <= 0) break;
  }
  return rows;
}

export function yearlyAmortization(
  principal: number,
  annualRatePct: number,
  months: number
): { year: number; principalPaid: number; interestPaid: number; balance: number }[] {
  const monthly = amortizationSchedule(principal, annualRatePct, months);
  const years: { year: number; principalPaid: number; interestPaid: number; balance: number }[] = [];
  for (let i = 0; i < monthly.length; i += 12) {
    const chunk = monthly.slice(i, i + 12);
    years.push({
      year: years.length + 1,
      principalPaid: Math.round(chunk.reduce((s, r) => s + r.principal, 0)),
      interestPaid: Math.round(chunk.reduce((s, r) => s + r.interest, 0)),
      balance: Math.round(chunk[chunk.length - 1].closing),
    });
  }
  return years;
}

export function maxLoanForEmi(monthlyEmiCapacity: number, annualRatePct: number, months: number): number {
  if (monthlyEmiCapacity <= 0 || months <= 0) return 0;
  const r = annualRatePct / 12 / 100;
  if (r === 0) return monthlyEmiCapacity * months;
  const pow = Math.pow(1 + r, months);
  return (monthlyEmiCapacity * (pow - 1)) / (r * pow);
}

export function tenureForLoan(
  principal: number,
  annualRatePct: number,
  emi: number
): { months: number; feasible: boolean; note: string } {
  if (principal <= 0 || emi <= 0) return { months: 0, feasible: false, note: 'Enter a positive loan amount and EMI.' };
  const r = annualRatePct / 12 / 100;
  const interestOnly = principal * r;
  if (r > 0 && emi <= interestOnly) {
    return {
      months: 0,
      feasible: false,
      note: `EMI of ₹${Math.round(emi).toLocaleString('en-IN')} does not even cover the monthly interest of ₹${Math.round(interestOnly).toLocaleString('en-IN')}. Increase the EMI.`,
    };
  }
  if (r === 0) return { months: Math.ceil(principal / emi), feasible: true, note: '' };
  const n = -Math.log(1 - (principal * r) / emi) / Math.log(1 + r);
  const months = Math.ceil(n);
  if (months > 3600) return { months: 0, feasible: false, note: 'Tenure exceeds 300 years — increase the EMI.' };
  return { months, feasible: true, note: '' };
}

export type PrepaymentScenario = {
  newTenureMonths: number;
  interestPaid: number;
  interestSaved: number;
  tenureReductionMonths: number;
  newEmi: number | null;
  totalSaving: number;
};

/** Scenario A: keep EMI, reduce tenure. Scenario B: keep tenure, reduce EMI. */
export function prepaymentScenarios(
  outstanding: number,
  emi: number,
  annualRatePct: number,
  prepayAmount: number,
  prepayChargesPct: number
): { a: PrepaymentScenario; b: PrepaymentScenario } {
  const charge = (prepayAmount * (prepayChargesPct || 0)) / 100;
  const netPrepay = Math.max(0, prepayAmount - charge);

  const r = annualRatePct / 12 / 100;

  // Baseline interest for the remaining loan without prepayment
  const baseMonths = tenureForLoan(outstanding, annualRatePct, emi).months || 1;
  const baseInterest = emi * baseMonths - outstanding;

  // A: reduce tenure, same EMI
  const monthsA = netPrepay < outstanding ? tenureForLoan(outstanding - netPrepay, annualRatePct, emi).months : 0;
  const interestA = monthsA > 0 ? emi * monthsA - (outstanding - netPrepay) : 0;
  const scenarioA: PrepaymentScenario = {
    newTenureMonths: monthsA,
    interestPaid: Math.max(0, Math.round(interestA)),
    interestSaved: Math.max(0, Math.round(baseInterest - interestA)),
    tenureReductionMonths: Math.max(0, baseMonths - monthsA),
    newEmi: null,
    totalSaving: Math.max(0, Math.round(baseInterest - interestA - charge)),
  };

  // B: reduce EMI, same remaining tenure
  const monthsB = baseMonths;
  const newEmi = netPrepay < outstanding ? calcEmi(outstanding - netPrepay, annualRatePct, monthsB) : 0;
  const interestB = newEmi * monthsB - (outstanding - netPrepay);
  const scenarioB: PrepaymentScenario = {
    newTenureMonths: monthsB,
    interestPaid: Math.max(0, Math.round(interestB)),
    interestSaved: Math.max(0, Math.round(baseInterest - interestB)),
    tenureReductionMonths: 0,
    newEmi: Math.round(newEmi),
    totalSaving: Math.max(0, Math.round(baseInterest - interestB - charge)),
  };

  return { a: scenarioA, b: scenarioB };
}

export type EligibilityInput = {
  monthlyIncome: number;
  existingEmi: number;
  otherObligations: number;
  foirLimitPct: number;
  interestRate: number;
  tenureMonths: number;
};

export type EligibilityOutput = {
  maxEmi: number;
  eligibleAmount: number;
  foirExistingPct: number;
  foirProposedPct: number;
  remarks: string[];
};

export function eligibilityByFoir(input: EligibilityInput): EligibilityOutput {
  const income = Math.max(0, input.monthlyIncome);
  const obligations = Math.max(0, input.existingEmi) + Math.max(0, input.otherObligations);
  const maxTotalEmi = (income * input.foirLimitPct) / 100;
  const maxEmi = Math.max(0, maxTotalEmi - obligations);
  const eligibleAmount = maxLoanForEmi(maxEmi, input.interestRate, input.tenureMonths);
  const foirExisting = income > 0 ? (obligations / income) * 100 : 0;
  const foirProposed = income > 0 ? ((obligations + maxEmi) / income) * 100 : 0;

  const remarks: string[] = [];
  if (income <= 0) remarks.push('Monthly income is required to compute eligibility.');
  if (maxEmi <= 0) remarks.push('Existing obligations already exceed the FOIR limit — no additional EMI capacity.');
  else remarks.push(`With income of ₹${Math.round(income).toLocaleString('en-IN')} and a ${input.foirLimitPct}% FOIR limit, up to ₹${Math.round(maxEmi).toLocaleString('en-IN')}/month can go towards this loan EMI.`);
  remarks.push(`At ${input.interestRate}% over ${input.tenureMonths} months, this EMI supports a loan of about ₹${Math.round(eligibleAmount).toLocaleString('en-IN')}.`);

  return {
    maxEmi: Math.round(maxEmi),
    eligibleAmount: Math.round(eligibleAmount),
    foirExistingPct: Math.round(foirExisting * 10) / 10,
    foirProposedPct: Math.round(foirProposed * 10) / 10,
    remarks,
  };
}

export type BalanceTransferResult = {
  oldEmi: number;
  newEmi: number;
  monthlySaving: number;
  oldTotalInterest: number;
  newTotalInterest: number;
  interestSaving: number;
  totalCosts: number;
  netBenefit: number;
  breakEvenMonths: number;
};

export function balanceTransfer(input: {
  outstanding: number;
  oldRate: number;
  oldEmi: number;
  remainingMonths: number;
  newRate: number;
  newTenureMonths: number;
  processingFee: number;
  foreclosureCharges: number;
  otherCharges: number;
}): BalanceTransferResult {
  const {
    outstanding, oldRate, oldEmi, remainingMonths, newRate, newTenureMonths,
    processingFee, foreclosureCharges, otherCharges,
  } = input;

  const computedOldEmi = oldEmi > 0 ? oldEmi : calcEmi(outstanding, oldRate, remainingMonths);
  const oldTotalInterest = computedOldEmi * remainingMonths - outstanding;

  const newEmi = calcEmi(outstanding, newRate, newTenureMonths);
  const newTotalInterest = newEmi * newTenureMonths - outstanding;

  const totalCosts = (processingFee || 0) + (foreclosureCharges || 0) + (otherCharges || 0);
  const monthlySaving = computedOldEmi - newEmi;
  const interestSaving = oldTotalInterest - newTotalInterest;
  const netBenefit = interestSaving - totalCosts;
  const breakEvenMonths = monthlySaving > 0 ? Math.ceil(totalCosts / monthlySaving) : 0;

  return {
    oldEmi: Math.round(computedOldEmi),
    newEmi: Math.round(newEmi),
    monthlySaving: Math.round(monthlySaving),
    oldTotalInterest: Math.round(Math.max(0, oldTotalInterest)),
    newTotalInterest: Math.round(Math.max(0, newTotalInterest)),
    interestSaving: Math.round(interestSaving),
    totalCosts: Math.round(totalCosts),
    netBenefit: Math.round(netBenefit),
    breakEvenMonths,
  };
}

export function inr(n: number): string {
  return '₹' + Math.round(n).toLocaleString('en-IN');
}

export function formatMonths(months: number): string {
  if (months <= 0) return '—';
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m} months`;
  if (m === 0) return `${y} year${y > 1 ? 's' : ''}`;
  return `${y}y ${m}m`;
}
