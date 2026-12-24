'use client';

import { useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CalcActions, CalcCard, NumField, ResultTile, printSection } from './shared';
import {
  balanceTransfer, calcEmi, eligibilityByFoir, formatMonths, inr, maxLoanForEmi, prepaymentScenarios, tenureForLoan,
} from '@/lib/calculators';

/* 3. Personal Loan Eligibility */
export function PersonalLoanEligibilityCalculator({ prefill }: { prefill?: { income?: number; emi?: number; tenure?: number } }) {
  const [salary, setSalary] = useState<number | ''>(prefill?.income ?? 60000);
  const [existingEmis, setExistingEmis] = useState<number | ''>(prefill?.emi ?? 0);
  const [cibil, setCibil] = useState<number | ''>(750);
  const [age, setAge] = useState<number | ''>(30);
  const [companyCat, setCompanyCat] = useState('Private Limited Company');
  const [yearsEmployed, setYearsEmployed] = useState<number | ''>(3);
  const [obligations, setObligations] = useState<number | ''>(0);
  const [rate, setRate] = useState<number | ''>(13);
  const [tenure, setTenure] = useState<number | ''>(prefill?.tenure ?? 60);

  const effectiveFoir = useMemo(() => {
    // Company category & CIBIL nudge the effective FOIR cap (indicative industry practice)
    let cap = 55;
    if (companyCat === 'Government / PSU') cap = 60;
    if (companyCat === 'Proprietorship / Partnership') cap = 50;
    if (Number(cibil || 0) >= 780) cap += 5;
    if (Number(cibil || 0) < 700) cap -= 10;
    return Math.max(30, cap);
  }, [companyCat, cibil]);

  const eligibility = useMemo(
    () => eligibilityByFoir({
      monthlyIncome: Number(salary || 0),
      existingEmi: Number(existingEmis || 0),
      otherObligations: Number(obligations || 0),
      foirLimitPct: effectiveFoir,
      interestRate: Number(rate || 0),
      tenureMonths: Number(tenure || 0),
    }),
    [salary, existingEmis, obligations, effectiveFoir, rate, tenure]
  );

  const gap = eligibility.eligibleAmount - 0; // displayed vs required entered by user if needed
  const status = eligibility.maxEmi > 0 ? 'Eligible' : 'Not Eligible — obligations exceed FOIR limit';

  return (
    <CalcCard
      title="Personal Loan Eligibility Calculator"
      description={`FOIR cap adjusts with company category and CIBIL (currently ${effectiveFoir}%).`}
      inputs={
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label="Monthly Net Salary (₹)" value={salary} onChange={setSalary} />
          <NumField label="Existing EMIs (₹)" value={existingEmis} onChange={setExistingEmis} />
          <NumField label="CIBIL Score" value={cibil} onChange={setCibil} />
          <NumField label="Age" value={age} onChange={setAge} suffix="years" />
          <div>
            <label className="text-xs font-medium">Company Category</label>
            <Select value={companyCat} onValueChange={setCompanyCat}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {['Private Limited Company', 'Public Limited Company', 'Government / PSU', 'Multinational Corporation', 'Proprietorship / Partnership'].map(c => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <NumField label="Years of Employment" value={yearsEmployed} onChange={setYearsEmployed} />
          <NumField label="Monthly Obligations (₹)" value={obligations} onChange={setObligations} />
          <NumField label="Interest Rate" value={rate} onChange={setRate} suffix="% p.a." />
          <NumField label="Loan Tenure" value={tenure} onChange={setTenure} suffix="months" />
        </div>
      }
      results={
        <>
          <div className="grid grid-cols-2 gap-3">
            <ResultTile label="Estimated Eligibility" value={inr(eligibility.eligibleAmount)} tone="green" />
            <ResultTile label="Max Affordable EMI" value={inr(eligibility.maxEmi)} />
            <ResultTile label="FOIR (proposed)" value={`${eligibility.foirProposedPct}%`} tone="amber" />
            <ResultTile label="Eligibility Status" value={status} tone={eligibility.maxEmi > 0 ? 'green' : 'red'} />
          </div>
          <p className="text-xs text-muted-foreground">
            Eligibility gap vs a ₹5,00,000 benchmark: {inr(Math.abs(500000 - gap))} {gap >= 500000 ? 'above' : 'below'}.
          </p>
          <CalcActions
            calculatorType="Personal Loan Eligibility"
            inputs={{ salary, existingEmis, cibil, age, companyCat, yearsEmployed, obligations, rate, tenure }}
            results={{ eligibleAmount: eligibility.eligibleAmount, maxEmi: eligibility.maxEmi, foir: eligibility.foirProposedPct }}
          />
        </>
      }
    />
  );
}

/* 4. Business Loan Calculator */
export function BusinessLoanCalculator() {
  const [turnover, setTurnover] = useState<number | ''>(6000000);
  const [monthlyProfit, setMonthlyProfit] = useState<number | ''>(80000);
  const [annualProfit, setAnnualProfit] = useState<number | ''>(900000);
  const [bizEmi, setBizEmi] = useState<number | ''>(0);
  const [personalEmi, setPersonalEmi] = useState<number | ''>(0);
  const [vintageMonths, setVintageMonths] = useState<number | ''>(36);
  const [gst, setGst] = useState('Registered');
  const [itrIncome, setItrIncome] = useState<number | ''>(850000);
  const [cibil, setCibil] = useState<number | ''>(720);
  const [required, setRequired] = useState<number | ''>(1500000);
  const [rate, setRate] = useState<number | ''>(15);
  const [tenure, setTenure] = useState<number | ''>(60);

  // Considered income = highest of declared profit measures, cross-checked vs ITR (use lower of the two)
  const declaredMonthly = Math.max(Number(monthlyProfit || 0), Number(annualProfit || 0) / 12);
  const assessedMonthly = Number(itrIncome || 0) > 0 ? Math.min(declaredMonthly, Number(itrIncome || 0) / 12) : declaredMonthly;

  const eligibility = useMemo(
    () => eligibilityByFoir({
      monthlyIncome: assessedMonthly,
      existingEmi: Number(bizEmi || 0) + Number(personalEmi || 0),
      otherObligations: 0,
      foirLimitPct: 60,
      interestRate: Number(rate || 0),
      tenureMonths: Number(tenure || 0),
    }),
    [assessedMonthly, bizEmi, personalEmi, rate, tenure]
  );

  const emi = calcEmi(Number(required || 0), Number(rate || 0), Number(tenure || 0));
  const totalInterest = Math.max(0, emi * Number(tenure || 0) - Number(required || 0));
  const totalRepay = Number(required || 0) + totalInterest;

  const remarks: string[] = [];
  if (Number(vintageMonths || 0) < 36) remarks.push('Most lenders want 36+ months of business vintage; below that, options narrow to NBFCs and SFBs.');
  if (gst === 'Not Registered') remarks.push('GST not registered — lenders will rely on banking turnover and ITR instead of GST returns.');
  if (cibil && Number(cibil) < 700) remarks.push('CIBIL below 700 may restrict business loan options to NBFCs at higher rates.');

  return (
    <CalcCard
      title="Business Loan Calculator"
      description="Income is assessed as the lower of declared profit measures and ITR income, then checked against a 60% obligation ratio."
      inputs={
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label="Annual Turnover (₹)" value={turnover} onChange={setTurnover} />
          <NumField label="Monthly Average Profit (₹)" value={monthlyProfit} onChange={setMonthlyProfit} />
          <NumField label="Annual Net Profit (₹)" value={annualProfit} onChange={setAnnualProfit} />
          <NumField label="Existing Business Loan EMI (₹)" value={bizEmi} onChange={setBizEmi} />
          <NumField label="Existing Personal EMI (₹)" value={personalEmi} onChange={setPersonalEmi} />
          <NumField label="Business Vintage" value={vintageMonths} onChange={setVintageMonths} suffix="months" />
          <div>
            <label className="text-xs font-medium">GST Registration</label>
            <Select value={gst} onValueChange={setGst}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{['Registered', 'Not Registered'].map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <NumField label="ITR Declared Income (₹/year)" value={itrIncome} onChange={setItrIncome} />
          <NumField label="CIBIL Score" value={cibil} onChange={setCibil} />
          <NumField label="Required Loan Amount (₹)" value={required} onChange={setRequired} />
          <NumField label="Interest Rate" value={rate} onChange={setRate} suffix="% p.a." />
          <NumField label="Loan Tenure" value={tenure} onChange={setTenure} suffix="months" />
        </div>
      }
      results={
        <>
          <div className="grid grid-cols-2 gap-3">
            <ResultTile label="Estimated Eligibility" value={inr(eligibility.eligibleAmount)} tone="green" />
            <ResultTile label="EMI for Required Amount" value={`${inr(emi)}/mo`} />
            <ResultTile label="Total Interest" value={inr(totalInterest)} tone="amber" />
            <ResultTile label="Total Repayment" value={inr(totalRepay)} />
            <ResultTile label="Business Repayment Capacity" value={`${inr(eligibility.maxEmi)}/mo`} />
            <ResultTile label="Obligation Ratio (proposed)" value={`${eligibility.foirProposedPct}%`} tone="amber" />
          </div>
          {remarks.length > 0 ? (
            <div className="rounded-lg bg-muted/40 p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Eligibility Remarks</div>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                {remarks.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          ) : null}
          <CalcActions
            calculatorType="Business Loan"
            inputs={{ turnover, monthlyProfit, annualProfit, bizEmi, personalEmi, vintageMonths, gst, itrIncome, cibil, required, rate, tenure }}
            results={{ eligibleAmount: eligibility.eligibleAmount, emi: Math.round(emi), totalInterest: Math.round(totalInterest) }}
          />
        </>
      }
    />
  );
}

/* 5. LAP Calculator */
export function LapCalculator() {
  const [propertyValue, setPropertyValue] = useState<number | ''>(8000000);
  const [propertyType, setPropertyType] = useState('Flat / Apartment');
  const [propertyLocation, setPropertyLocation] = useState('');
  const [income, setIncome] = useState<number | ''>(90000);
  const [existingEmis, setExistingEmis] = useState<number | ''>(0);
  const [cibil, setCibil] = useState<number | ''>(720);
  const [employment, setEmployment] = useState('Salaried');
  const [required, setRequired] = useState<number | ''>(4000000);
  const [rate, setRate] = useState<number | ''>(10);
  const [tenure, setTenure] = useState<number | ''>(180);
  const [ltvLimit, setLtvLimit] = useState<number | ''>(70);

  const ltvEligible = (Number(propertyValue || 0) * Number(ltvLimit || 0)) / 100;
  const incomeEligible = eligibilityByFoir({
    monthlyIncome: Number(income || 0),
    existingEmi: Number(existingEmis || 0),
    otherObligations: 0,
    foirLimitPct: Number(cibil || 0) >= 750 ? 65 : 55,
    interestRate: Number(rate || 0),
    tenureMonths: Number(tenure || 0),
  }).eligibleAmount;
  const finalEligible = Math.floor(Math.min(ltvEligible, incomeEligible));
  const actualLtv = Number(propertyValue || 0) > 0 ? (Number(required || 0) / Number(propertyValue || 1)) * 100 : 0;
  const emi = calcEmi(Number(required || 0), Number(rate || 0), Number(tenure || 0));
  const totalInterest = Math.max(0, emi * Number(tenure || 0) - Number(required || 0));

  return (
    <CalcCard
      title="Loan Against Property Calculator"
      description="Final eligibility respects both the property LTV cap and repayment capacity — the lower of the two applies."
      inputs={
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label="Property Market Value (₹)" value={propertyValue} onChange={setPropertyValue} />
          <div>
            <label className="text-xs font-medium">Property Type</label>
            <Select value={propertyType} onValueChange={setPropertyType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{['Flat / Apartment', 'Independent House', 'Plot of Land', 'Commercial Property', 'Industrial Property'].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Property Location</Label>
            <input
              className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={propertyLocation}
              onChange={e => setPropertyLocation(e.target.value)}
              placeholder="City / area"
            />
          </div>
          <NumField label="Customer Monthly Income (₹)" value={income} onChange={setIncome} />
          <NumField label="Existing EMIs (₹)" value={existingEmis} onChange={setExistingEmis} />
          <NumField label="CIBIL Score" value={cibil} onChange={setCibil} />
          <div>
            <label className="text-xs font-medium">Employment Type</label>
            <Select value={employment} onValueChange={setEmployment}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{['Salaried', 'Self-Employed Professional', 'Business Owner'].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <NumField label="Required Loan Amount (₹)" value={required} onChange={setRequired} />
          <NumField label="Interest Rate" value={rate} onChange={setRate} suffix="% p.a." />
          <NumField label="Loan Tenure" value={tenure} onChange={setTenure} suffix="months" />
          <NumField label="Applicable LTV Limit" value={ltvLimit} onChange={setLtvLimit} suffix="%" />
        </div>
      }
      results={
        <>
          <div className="grid grid-cols-2 gap-3">
            <ResultTile label="Max Estimated LAP" value={inr(finalEligible)} tone="green" />
            <ResultTile label="LTV Ratio (requested)" value={`${Math.round(actualLtv * 10) / 10}%`} tone={actualLtv > Number(ltvLimit || 0) ? 'red' : 'green'} />
            <ResultTile label="Estimated EMI" value={`${inr(emi)}/mo`} />
            <ResultTile label="Total Interest" value={inr(totalInterest)} tone="amber" />
            <ResultTile label="Property-Based Eligibility" value={inr(ltvEligible)} />
            <ResultTile label="Income-Based Eligibility" value={inr(incomeEligible)} />
          </div>
          <p className="text-xs text-muted-foreground">
            The lower of property-based ({inr(ltvEligible)}) and income-based ({inr(incomeEligible)}) eligibility applies.
          </p>
          <CalcActions
            calculatorType="Loan Against Property"
            inputs={{ propertyValue, propertyType, income, existingEmis, cibil, required, rate, tenure, ltvLimit }}
            results={{ eligibleAmount: finalEligible, ltv: Math.round(actualLtv * 10) / 10, emi: Math.round(emi) }}
          />
        </>
      }
    />
  );
}

/* 6. Balance Transfer Calculator */
export function BalanceTransferCalculator() {
  const [outstanding, setOutstanding] = useState<number | ''>(2500000);
  const [oldRate, setOldRate] = useState<number | ''>(10.5);
  const [oldEmi, setOldEmi] = useState<number | ''>(0);
  const [remaining, setRemaining] = useState<number | ''>(120);
  const [newRate, setNewRate] = useState<number | ''>(8.75);
  const [newTenure, setNewTenure] = useState<number | ''>(120);
  const [fee, setFee] = useState<number | ''>(0.5);
  const [foreclosure, setForeclosure] = useState<number | ''>(0);
  const [other, setOther] = useState<number | ''>(5000);
  const [topUp, setTopUp] = useState<number | ''>(0);

  const processingFee = (Number(outstanding || 0) * Number(fee || 0)) / 100;
  const result = useMemo(
    () => balanceTransfer({
      outstanding: Number(outstanding || 0),
      oldRate: Number(oldRate || 0),
      oldEmi: Number(oldEmi || 0),
      remainingMonths: Number(remaining || 0),
      newRate: Number(newRate || 0),
      newTenureMonths: Number(newTenure || 0),
      processingFee,
      foreclosureCharges: Number(foreclosure || 0),
      otherCharges: Number(other || 0),
    }),
    [outstanding, oldRate, oldEmi, remaining, newRate, newTenure, processingFee, foreclosure, other]
  );

  const topUpEmi = calcEmi(Number(topUp || 0), Number(newRate || 0), Number(newTenure || 0));
  const chart = [
    { name: 'Existing', EMI: result.oldEmi, Interest: result.oldTotalInterest },
    { name: 'After Transfer', EMI: result.newEmi + topUpEmi, Interest: result.newTotalInterest },
  ];

  return (
    <div className="space-y-4">
      <CalcCard
        title="Balance Transfer Calculator"
        description="Compares total cost of the existing loan vs the proposed transfer, including all charges."
        inputs={
          <div className="grid gap-3 sm:grid-cols-2">
            <NumField label="Existing Outstanding (₹)" value={outstanding} onChange={setOutstanding} />
            <NumField label="Existing Interest Rate" value={oldRate} onChange={setOldRate} suffix="% p.a." />
            <NumField label="Existing EMI (₹, 0 = compute)" value={oldEmi} onChange={setOldEmi} />
            <NumField label="Remaining Tenure" value={remaining} onChange={setRemaining} suffix="months" />
            <NumField label="New Bank Interest Rate" value={newRate} onChange={setNewRate} suffix="% p.a." />
            <NumField label="New Loan Tenure" value={newTenure} onChange={setNewTenure} suffix="months" />
            <NumField label="Processing Fees" value={fee} onChange={setFee} suffix="%" />
            <NumField label="Foreclosure Charges (₹)" value={foreclosure} onChange={setForeclosure} />
            <NumField label="Other Transfer Charges (₹)" value={other} onChange={setOther} />
            <NumField label="Top-up Loan Amount (₹, optional)" value={topUp} onChange={setTopUp} />
          </div>
        }
        results={
          <>
            <div className="grid grid-cols-2 gap-3">
              <ResultTile label="Existing Monthly EMI" value={inr(result.oldEmi)} />
              <ResultTile label="New Monthly EMI" value={inr(result.newEmi + topUpEmi)} tone="green" />
              <ResultTile label="Monthly Savings" value={inr(result.monthlySaving - topUpEmi)} tone={result.monthlySaving - topUpEmi > 0 ? 'green' : 'red'} />
              <ResultTile label="Total Interest Savings" value={inr(result.interestSaving)} tone="green" />
              <ResultTile label="Total Transfer Costs" value={inr(result.totalCosts)} tone="amber" />
              <ResultTile label="Net Financial Benefit" value={inr(result.netBenefit)} tone={result.netBenefit > 0 ? 'green' : 'red'} hint={topUpEmi > 0 ? `Includes ${inr(topUpEmi)}/mo top-up EMI` : undefined} />
              <ResultTile label="Break-Even Period" value={result.breakEvenMonths > 0 ? formatMonths(result.breakEvenMonths) : 'Immediate'} />
              <ResultTile label="Interest with Top-up Total" value={inr(result.newTotalInterest)} />
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" fontSize={11} />
                  <YAxis fontSize={11} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v: number) => inr(v)} />
                  <Legend />
                  <Bar dataKey="EMI" fill="#0f4c81" />
                  <Bar dataKey="Interest" fill="#10b981" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <CalcActions
              calculatorType="Balance Transfer"
              inputs={{ outstanding, oldRate, oldEmi, remaining, newRate, newTenure, fee, foreclosure, other, topUp }}
              results={{ monthlySaving: result.monthlySaving, netBenefit: result.netBenefit, breakEvenMonths: result.breakEvenMonths }}
            />
          </>
        }
      />
    </div>
  );
}

/* 7. FOIR Calculator */
export function FoirCalculator() {
  const [income, setIncome] = useState<number | ''>(80000);
  const [homeEmi, setHomeEmi] = useState<number | ''>(0);
  const [plEmi, setPlEmi] = useState<number | ''>(0);
  const [carEmi, setCarEmi] = useState<number | ''>(0);
  const [ccDues, setCcDues] = useState<number | ''>(0);
  const [other, setOther] = useState<number | ''>(0);
  const [proposedEmi, setProposedEmi] = useState<number | ''>(0);
  const [targetFoir, setTargetFoir] = useState<number | ''>(50);

  const existingTotal = Number(homeEmi || 0) + Number(plEmi || 0) + Number(carEmi || 0) + Number(ccDues || 0) + Number(other || 0);
  const inc = Number(income || 0);
  const existingFoir = inc > 0 ? (existingTotal / inc) * 100 : 0;
  const proposedFoir = inc > 0 ? ((existingTotal + Number(proposedEmi || 0)) / inc) * 100 : 0;
  const maxTotalEmi = (inc * Number(targetFoir || 0)) / 100;
  const availableCapacity = Math.max(0, maxTotalEmi - existingTotal);
  const remainingIncome = Math.max(0, inc - existingTotal - Number(proposedEmi || 0));
  const status = proposedFoir <= Number(targetFoir || 0) ? 'Within limit' : 'Exceeds target FOIR';

  return (
    <CalcCard
      title="FOIR Calculator"
      description="FOIR = (total monthly obligations + proposed EMI) ÷ monthly net income × 100"
      inputs={
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label="Monthly Net Income (₹)" value={income} onChange={setIncome} />
          <NumField label="Home Loan EMI (₹)" value={homeEmi} onChange={setHomeEmi} />
          <NumField label="Personal Loan EMI (₹)" value={plEmi} onChange={setPlEmi} />
          <NumField label="Car Loan EMI (₹)" value={carEmi} onChange={setCarEmi} />
          <NumField label="Credit Card Obligations (₹)" value={ccDues} onChange={setCcDues} />
          <NumField label="Other Monthly Obligations (₹)" value={other} onChange={setOther} />
          <NumField label="Proposed New Loan EMI (₹)" value={proposedEmi} onChange={setProposedEmi} />
          <NumField label="Target FOIR" value={targetFoir} onChange={setTargetFoir} suffix="%" />
        </div>
      }
      results={
        <div className="grid grid-cols-2 gap-3">
          <ResultTile label="Existing FOIR" value={`${Math.round(existingFoir * 10) / 10}%`} />
          <ResultTile label="Proposed FOIR" value={`${Math.round(proposedFoir * 10) / 10}%`} tone={proposedFoir > Number(targetFoir || 0) ? 'red' : 'green'} />
          <ResultTile label="Remaining Monthly Income" value={inr(remainingIncome)} />
          <ResultTile label="Available EMI Capacity" value={`${inr(availableCapacity)}/mo`} tone="green" />
          <ResultTile label="FOIR Status" value={status} tone={proposedFoir > Number(targetFoir || 0) ? 'red' : 'green'} hint={`Target: ${targetFoir}%`} />
          <ResultTile label="Total Existing Obligations" value={inr(existingTotal)} />
        </div>
      }
    />
  );
}

/* 8. LTV Calculator */
export function LtvCalculator() {
  const [propertyValue, setPropertyValue] = useState<number | ''>(8000000);
  const [loanAmount, setLoanAmount] = useState<number | ''>(6000000);
  const [ltvLimit, setLtvLimit] = useState<number | ''>(75);

  const pv = Number(propertyValue || 0);
  const la = Number(loanAmount || 0);
  const actualLtv = pv > 0 ? (la / pv) * 100 : 0;
  const maxLoan = (pv * Number(ltvLimit || 0)) / 100;
  const margin = Math.max(0, pv - maxLoan);
  const downPayment = Math.max(0, pv - la);
  const status = actualLtv <= Number(ltvLimit || 0) ? 'Within LTV limit' : 'Exceeds LTV limit';

  return (
    <CalcCard
      title="LTV Calculator"
      description="LTV = (loan amount ÷ property value) × 100. Most home loans allow 75–90%; LAP typically 65–70%."
      inputs={
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label="Property Market Value (₹)" value={propertyValue} onChange={setPropertyValue} />
          <NumField label="Loan Amount (₹)" value={loanAmount} onChange={setLoanAmount} />
          <NumField label="Applicable LTV Limit" value={ltvLimit} onChange={setLtvLimit} suffix="%" />
        </div>
      }
      results={
        <div className="grid grid-cols-2 gap-3">
          <ResultTile label="Actual LTV" value={`${Math.round(actualLtv * 10) / 10}%`} tone={actualLtv > Number(ltvLimit || 0) ? 'red' : 'green'} />
          <ResultTile label="Maximum Loan Amount" value={inr(maxLoan)} tone="green" />
          <ResultTile label="Available Loan Margin" value={inr(margin)} hint="Value above the LTV cap" />
          <ResultTile label="Required Down Payment" value={inr(downPayment)} hint="For the requested loan" />
          <ResultTile label="LTV Eligibility" value={status} tone={actualLtv > Number(ltvLimit || 0) ? 'red' : 'green'} />
        </div>
      }
    />
  );
}

/* 9. Interest Rate Comparison */
export function RateComparisonCalculator({ lenderRates }: { lenderRates?: { name: string; rate: number }[] }) {
  const [amount, setAmount] = useState<number | ''>(1000000);
  const [tenure, setTenure] = useState<number | ''>(60);
  const [rows, setRows] = useState<{ name: string; rate: number; feePct: number; other: number }[]>(
    lenderRates && lenderRates.length > 0
      ? lenderRates.slice(0, 8).map(l => ({ name: l.name, rate: l.rate, feePct: 0.5, other: 0 }))
      : [
          { name: 'Bank A', rate: 8.5, feePct: 0.5, other: 0 },
          { name: 'Bank B', rate: 8.75, feePct: 0.25, other: 2000 },
          { name: 'NBFC C', rate: 9.25, feePct: 0, other: 0 },
        ]
  );

  const computed = rows.map(r => {
    const emi = calcEmi(Number(amount || 0), r.rate, Number(tenure || 0));
    const totalPay = emi * Number(tenure || 0);
    const fee = (Number(amount || 0) * r.feePct) / 100;
    return {
      ...r,
      emi: Math.round(emi),
      totalInterest: Math.round(Math.max(0, totalPay - Number(amount || 0))),
      totalRepayment: Math.round(totalPay),
      fees: Math.round(fee + r.other),
      effectiveCost: Math.round(totalPay + fee + r.other),
    };
  }).sort((a, b) => a.effectiveCost - b.effectiveCost);

  const cheapest = computed[0];
  const chart = computed.map(c => ({
    name: c.name,
    'Interest': c.totalInterest,
    'Fees': c.fees,
  }));

  function updateRow(i: number, patch: Partial<{ name: string; rate: number; feePct: number; other: number }>) {
    setRows(prev => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }

  return (
    <div className="space-y-4">
      <CalcCard
        title="Interest Rate Comparison"
        description="Compares total borrowing cost — fees are included, so the lowest headline rate is not always cheapest."
        inputs={
          <div className="grid gap-3 sm:grid-cols-2">
            <NumField label="Loan Amount (₹)" value={amount} onChange={setAmount} />
            <NumField label="Tenure" value={tenure} onChange={setTenure} suffix="months" />
          </div>
        }
        results={
          computed.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" fontSize={11} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
                  <YAxis type="category" dataKey="name" fontSize={11} width={80} />
                  <Tooltip formatter={(v: number) => inr(v)} />
                  <Legend />
                  <Bar dataKey="Interest" stackId="a" fill="#0f4c81" />
                  <Bar dataKey="Fees" stackId="a" fill="#f59e0b" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : null
        }
      />
      <div className="overflow-x-auto rounded-xl border bg-white">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead>Lender</TableHead>
              <TableHead>Rate (%)</TableHead>
              <TableHead>Fee (%)</TableHead>
              <TableHead>Other (₹)</TableHead>
              <TableHead>EMI</TableHead>
              <TableHead>Total Interest</TableHead>
              <TableHead>Total Repayment</TableHead>
              <TableHead>Fees</TableHead>
              <TableHead>Effective Total Cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {computed.map((c, i) => (
              <TableRow key={i} className={i === 0 ? 'bg-emerald-50/60' : ''}>
                <TableCell>
                  <input
                    className="w-32 rounded border border-input px-2 py-1 text-sm"
                    value={c.name}
                    onChange={e => updateRow(i, { name: e.target.value })}
                  />
                </TableCell>
                {(['rate', 'feePct', 'other'] as const).map(f => (
                  <TableCell key={f}>
                    <input
                      type="number"
                      className="w-20 rounded border border-input px-2 py-1 text-sm"
                      value={c[f]}
                      onChange={e => updateRow(i, { [f]: Number(e.target.value) || 0 })}
                    />
                  </TableCell>
                ))}
                <TableCell>{inr(c.emi)}</TableCell>
                <TableCell>{inr(c.totalInterest)}</TableCell>
                <TableCell>{inr(c.totalRepayment)}</TableCell>
                <TableCell>{inr(c.fees)}</TableCell>
                <TableCell className="font-semibold">
                  {inr(c.effectiveCost)}
                  {i === 0 ? ' ★ lowest' : ''}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {cheapest ? (
        <p className="text-sm text-muted-foreground">
          Lowest total cost: <span className="font-semibold text-foreground">{cheapest.name}</span> at {cheapest.rate}% —
          effective total cost {inr(cheapest.effectiveCost)} including fees.
        </p>
      ) : null}
      <CalcActions
        calculatorType="Interest Rate Comparison"
        inputs={{ amount, tenure, rows }}
        results={{ cheapest: cheapest?.name, effectiveCost: cheapest?.effectiveCost }}
      />
    </div>
  );
}

/* 10. Prepayment Calculator */
export function PrepaymentCalculator() {
  const [outstanding, setOutstanding] = useState<number | ''>(2500000);
  const [emi, setEmi] = useState<number | ''>(28000);
  const [rate, setRate] = useState<number | ''>(9);
  const [prepay, setPrepay] = useState<number | ''>(300000);
  const [charges, setCharges] = useState<number | ''>(0);

  const { a, b } = useMemo(
    () => prepaymentScenarios(Number(outstanding || 0), Number(emi || 0), Number(rate || 0), Number(prepay || 0), Number(charges || 0)),
    [outstanding, emi, rate, prepay, charges]
  );

  return (
    <div className="space-y-4">
      <CalcCard
        title="Loan Prepayment Calculator"
        description="Compares two strategies: reduce tenure (same EMI) vs reduce EMI (same tenure)."
        inputs={
          <div className="grid gap-3 sm:grid-cols-2">
            <NumField label="Outstanding Principal (₹)" value={outstanding} onChange={setOutstanding} />
            <NumField label="Current EMI (₹)" value={emi} onChange={setEmi} />
            <NumField label="Interest Rate" value={rate} onChange={setRate} suffix="% p.a." />
            <NumField label="Prepayment Amount (₹)" value={prepay} onChange={setPrepay} />
            <NumField label="Prepayment Charges" value={charges} onChange={setCharges} suffix="%" />
          </div>
        }
        results={
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border p-3">
              <div className="text-sm font-semibold text-primary">Scenario A — Keep EMI, Reduce Tenure</div>
              <div className="mt-2 space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Interest saved</span><span className="font-semibold text-[#16875D] dark:text-[#2DBF91]">{inr(a.interestSaved)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Tenure reduced by</span><span className="font-semibold">{formatMonths(a.tenureReductionMonths)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">New tenure</span><span className="font-semibold">{formatMonths(a.newTenureMonths)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Total saving</span><span className="font-semibold text-[#16875D] dark:text-[#2DBF91]">{inr(a.totalSaving)}</span></div>
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <div className="text-sm font-semibold text-primary">Scenario B — Keep Tenure, Reduce EMI</div>
              <div className="mt-2 space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Interest saved</span><span className="font-semibold text-[#16875D] dark:text-[#2DBF91]">{inr(b.interestSaved)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">New EMI</span><span className="font-semibold">{b.newEmi ? inr(b.newEmi) : '₹0 (loan closed)'}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">EMI reduction</span><span className="font-semibold">{b.newEmi ? inr(Math.max(0, Number(emi || 0) - b.newEmi)) : inr(Number(emi || 0))}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Total saving</span><span className="font-semibold text-[#16875D] dark:text-[#2DBF91]">{inr(b.totalSaving)}</span></div>
              </div>
            </div>
            <div className="sm:col-span-2">
              <ResultTile
                label="Better strategy"
                value={a.totalSaving >= b.totalSaving ? 'Scenario A saves more' : 'Scenario B saves more'}
                tone="green"
                hint={`Difference: ${inr(Math.abs(a.totalSaving - b.totalSaving))}`}
              />
            </div>
          </div>
        }
      />
      <CalcActions
        calculatorType="Prepayment"
        inputs={{ outstanding, emi, rate, prepay, charges }}
        results={{ scenarioASaving: a.totalSaving, scenarioBSaving: b.totalSaving }}
      />
    </div>
  );
}

/* 11. Loan Tenure Calculator */
export function TenureCalculator() {
  const [amount, setAmount] = useState<number | ''>(1500000);
  const [rate, setRate] = useState<number | ''>(9);
  const [emi, setEmi] = useState<number | ''>(20000);

  const result = useMemo(
    () => tenureForLoan(Number(amount || 0), Number(rate || 0), Number(emi || 0)),
    [amount, rate, emi]
  );
  const totalPay = result.feasible ? Number(emi || 0) * result.months : 0;
  const totalInterest = Math.max(0, totalPay - Number(amount || 0));

  return (
    <CalcCard
      title="Loan Tenure Calculator"
      description="Finds the tenure needed to repay a loan at a given EMI."
      inputs={
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label="Loan Amount (₹)" value={amount} onChange={setAmount} />
          <NumField label="Interest Rate" value={rate} onChange={setRate} suffix="% p.a." />
          <NumField label="Affordable Monthly EMI (₹)" value={emi} onChange={setEmi} />
        </div>
      }
      results={
        result.feasible ? (
          <div className="grid grid-cols-2 gap-3">
            <ResultTile label="Estimated Tenure" value={formatMonths(result.months)} hint={`${result.months} months`} tone="green" />
            <ResultTile label="In Years" value={`${Math.round((result.months / 12) * 10) / 10} years`} />
            <ResultTile label="Total Interest" value={inr(totalInterest)} tone="amber" />
            <ResultTile label="Total Repayment" value={inr(totalPay)} />
          </div>
        ) : (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{result.note}</div>
        )
      }
    />
  );
}

/* 12. Stamp Duty & Cost Estimator */
const STATE_STAMP_RATES: Record<string, { stamp: number; registration: number; note: string }> = {
  Maharashtra: { stamp: 6.0, registration: 1.0, note: 'Indicative — Mumbai city may carry an additional metro cess.' },
  Karnataka: { stamp: 5.6, registration: 1.0, note: 'Indicative — includes cess and surcharge.' },
  Delhi: { stamp: 6.0, registration: 1.0, note: 'Indicative — 4% for women buyers in some categories.' },
  'Tamil Nadu': { stamp: 7.0, registration: 4.0, note: 'Indicative.' },
  Telangana: { stamp: 7.5, registration: 0.5, note: 'Indicative — plus transfer duty.' },
  Gujarat: { stamp: 4.9, registration: 1.0, note: 'Indicative.' },
  Rajasthan: { stamp: 6.0, registration: 1.0, note: 'Indicative.' },
  'Uttar Pradesh': { stamp: 7.0, registration: 1.0, note: 'Indicative.' },
  'West Bengal': { stamp: 6.0, registration: 1.0, note: 'Indicative.' },
  Kerala: { stamp: 8.0, registration: 2.0, note: 'Indicative.' },
  Other: { stamp: 6.0, registration: 1.0, note: 'Indicative default — verify locally.' },
};

export function StampDutyCalculator() {
  const [propertyValue, setPropertyValue] = useState<number | ''>(7500000);
  const [state, setState] = useState('Maharashtra');
  const [city, setCity] = useState('');
  const [propertyType, setPropertyType] = useState('Flat / Apartment');
  const [buyerCategory, setBuyerCategory] = useState('Individual');
  const [stampRate, setStampRate] = useState<number | ''>(STATE_STAMP_RATES['Maharashtra'].stamp);
  const [regRate, setRegRate] = useState<number | ''>(STATE_STAMP_RATES['Maharashtra'].registration);
  const [processingFee, setProcessingFee] = useState<number | ''>(0.5);
  const [legal, setLegal] = useState<number | ''>(25000);
  const [valuation, setValuation] = useState<number | ''>(10000);
  const [other, setOther] = useState<number | ''>(0);

  const pv = Number(propertyValue || 0);
  const stampDuty = (pv * Number(stampRate || 0)) / 100;
  const registration = (pv * Number(regRate || 0)) / 100;
  const processing = (pv * Number(processingFee || 0)) / 100;
  const totalAdditional = stampDuty + registration + processing + Number(legal || 0) + Number(valuation || 0) + Number(other || 0);
  const totalAcquisition = pv + totalAdditional;

  function applyState(s: string) {
    setState(s);
    const preset = STATE_STAMP_RATES[s];
    if (preset) {
      setStampRate(preset.stamp);
      setRegRate(preset.registration);
    }
  }

  return (
    <CalcCard
      title="Stamp Duty & Property Cost Estimator"
      description={`Rates shown are INDICATIVE. ${STATE_STAMP_RATES[state]?.note || ''} Always verify current rates with the state registration department before advising a customer.`}
      inputs={
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label="Property Value (₹)" value={propertyValue} onChange={setPropertyValue} />
          <div>
            <label className="text-xs font-medium">Property State</label>
            <Select value={state} onValueChange={applyState}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.keys(STATE_STAMP_RATES).map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Property City</Label>
            <input
              className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={city}
              onChange={e => setCity(e.target.value)}
              placeholder="City"
            />
          </div>
          <div>
            <label className="text-xs font-medium">Property Type</label>
            <Select value={propertyType} onValueChange={setPropertyType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{['Flat / Apartment', 'Independent House', 'Plot of Land', 'Commercial Property'].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium">Buyer Category</label>
            <Select value={buyerCategory} onValueChange={setBuyerCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{['Individual', 'Woman Buyer', 'Joint (incl. woman co-owner)', 'Company / Firm'].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <NumField label="Stamp Duty Rate" value={stampRate} onChange={setStampRate} suffix="%" />
          <NumField label="Registration Charges" value={regRate} onChange={setRegRate} suffix="%" />
          <NumField label="Processing Fees" value={processingFee} onChange={setProcessingFee} suffix="%" />
          <NumField label="Legal Charges (₹)" value={legal} onChange={setLegal} />
          <NumField label="Valuation Charges (₹)" value={valuation} onChange={setValuation} />
          <NumField label="Other Charges (₹)" value={other} onChange={setOther} />
        </div>
      }
      results={
        <>
          <div className="grid grid-cols-2 gap-3">
            <ResultTile label="Estimated Stamp Duty" value={inr(stampDuty)} hint={`${stampRate}% — indicative`} tone="amber" />
            <ResultTile label="Registration Fees" value={inr(registration)} hint={`${regRate}% — indicative`} />
            <ResultTile label="Processing Charges" value={inr(processing)} />
            <ResultTile label="Legal + Valuation + Other" value={inr(Number(legal || 0) + Number(valuation || 0) + Number(other || 0))} />
            <ResultTile label="Total Additional Costs" value={inr(totalAdditional)} tone="amber" />
            <ResultTile label="Total Property Acquisition Cost" value={inr(totalAcquisition)} tone="green" />
          </div>
          <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            Stamp duty and registration rates above are indicative presets, not officially verified figures. Verify
            with the state registration department before sharing with customers.
          </div>
          <Button size="sm" variant="outline" onClick={() =>
            printSection('Stamp Duty & Property Cost Estimate', [
              `Property value: ${inr(pv)} (${propertyType}, ${city || state})`,
              `Stamp duty (${stampRate}% indicative): ${inr(stampDuty)}`,
              `Registration (${regRate}% indicative): ${inr(registration)}`,
              `Processing: ${inr(processing)} · Legal: ${inr(Number(legal || 0))} · Valuation: ${inr(Number(valuation || 0))} · Other: ${inr(Number(other || 0))}`,
              `Total additional costs: ${inr(totalAdditional)}`,
              `Total acquisition cost: ${inr(totalAcquisition)}`,
            ])
          }>
            <Printer className="mr-2 h-4 w-4" /> Print / Download
          </Button>
          <CalcActions
            calculatorType="Stamp Duty Estimator"
            inputs={{ propertyValue, state, city, propertyType, buyerCategory, stampRate, regRate, processingFee, legal, valuation, other }}
            results={{ stampDuty: Math.round(stampDuty), totalAdditional: Math.round(totalAdditional), totalAcquisition: Math.round(totalAcquisition) }}
          />
        </>
      }
    />
  );
}
