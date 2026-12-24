'use client';

import { useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CalcActions, CalcCard, NumField, ResultTile, printSection } from './shared';
import { amortizationSchedule, calcEmi, eligibilityByFoir, formatMonths, inr } from '@/lib/calculators';

export function EmiCalculator({ prefill }: { prefill?: { amount?: number; rate?: number; months?: number } }) {
  const [amount, setAmount] = useState<number | ''>(prefill?.amount ?? 1000000);
  const [rate, setRate] = useState<number | ''>(prefill?.rate ?? 9);
  const [tenure, setTenure] = useState<number | ''>(prefill?.months ?? 60);
  const [unit, setUnit] = useState<'Months' | 'Years'>('Months');

  const months = unit === 'Years' ? Number(tenure || 0) * 12 : Number(tenure || 0);
  const P = Number(amount || 0);
  const R = Number(rate || 0);

  const emi = calcEmi(P, R, months);
  const totalPay = emi * months;
  const totalInterest = Math.max(0, totalPay - P);
  const schedule = useMemo(
    () => (P > 0 && months > 0 && months <= 720 ? amortizationSchedule(P, R, months) : []),
    [P, R, months]
  );
  const yearly = useMemo(() => {
    const out: { name: string; principal: number; interest: number }[] = [];
    for (let i = 0; i < schedule.length; i += 12) {
      const chunk = schedule.slice(i, i + 12);
      out.push({
        name: `Y${out.length + 1}`,
        principal: Math.round(chunk.reduce((s, r) => s + r.principal, 0)),
        interest: Math.round(chunk.reduce((s, r) => s + r.interest, 0)),
      });
    }
    return out;
  }, [schedule]);

  const pie = [
    { name: 'Principal', value: Math.round(P) },
    { name: 'Interest', value: Math.round(totalInterest) },
  ];
  const PIE_COLORS = ['#0f4c81', '#10b981'];

  return (
    <div className="space-y-4">
      <CalcCard
        title="EMI Calculator"
        description="Standard reducing-balance EMI: EMI = P × R × (1+R)^N / ((1+R)^N − 1)"
        inputs={
          <div className="grid gap-3 sm:grid-cols-2">
            <NumField label="Loan Amount (₹)" value={amount} onChange={setAmount} />
            <NumField label="Annual Interest Rate" value={rate} onChange={setRate} suffix="% p.a." />
            <NumField label="Loan Tenure" value={tenure} onChange={setTenure} />
            <div>
              <label className="text-xs font-medium">Tenure Unit</label>
              <select
                className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={unit}
                onChange={e => setUnit(e.target.value as 'Months' | 'Years')}
              >
                <option>Months</option>
                <option>Years</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <Button size="sm" variant="outline" onClick={() =>
                printSection('EMI Calculation', [
                  `Loan amount: ${inr(P)}`,
                  `Interest rate: ${R}% p.a.`,
                  `Tenure: ${months} months (${formatMonths(months)})`,
                  `Monthly EMI: ${inr(emi)}`,
                  `Total interest payable: ${inr(totalInterest)}`,
                  `Total payment: ${inr(totalPay)}`,
                ])
              }>
                <Printer className="mr-2 h-4 w-4" /> Print / Download
              </Button>
            </div>
          </div>
        }
        results={
          <>
            <div className="grid grid-cols-2 gap-3">
              <ResultTile label="Monthly EMI" value={`${inr(emi)}`} tone="green" />
              <ResultTile label="Total Interest" value={inr(totalInterest)} tone="amber" />
              <ResultTile label="Total Payment" value={inr(totalPay)} />
              <ResultTile label="Principal" value={inr(P)} />
            </div>
            {totalPay > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={pie} dataKey="value" nameKey="name" innerRadius={45} outerRadius={70} paddingAngle={2}>
                        {pie.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]} />)}
                      </Pie>
                      <Tooltip formatter={(v: number) => inr(v)} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={yearly}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" fontSize={11} />
                      <YAxis fontSize={11} tickFormatter={(v: number) => `${Math.round(v / 100000)}L`} />
                      <Tooltip formatter={(v: number) => inr(v)} />
                      <Legend />
                      <Bar dataKey="principal" name="Principal" fill="#0f4c81" stackId="a" />
                      <Bar dataKey="interest" name="Interest" fill="#10b981" stackId="a" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : null}
          </>
        }
      />

      {schedule.length > 0 ? (
        <div className="rounded-xl border bg-white">
          <div className="border-b p-3 text-sm font-semibold">Amortization Schedule ({schedule.length} instalments)</div>
          <div className="max-h-96 overflow-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/40">
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Opening</TableHead>
                  <TableHead>EMI</TableHead>
                  <TableHead>Interest</TableHead>
                  <TableHead>Principal</TableHead>
                  <TableHead>Closing</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedule.map(r => (
                  <TableRow key={r.month}>
                    <TableCell>{r.month}</TableCell>
                    <TableCell>{inr(r.opening)}</TableCell>
                    <TableCell>{inr(r.emi)}</TableCell>
                    <TableCell className="text-amber-700">{inr(r.interest)}</TableCell>
                    <TableCell className="text-[#16875D] dark:text-[#2DBF91]">{inr(r.principal)}</TableCell>
                    <TableCell>{inr(r.closing)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : null}

      <CalcActions
        calculatorType="EMI Calculator"
        inputs={{ amount: P, rate: R, months }}
        results={{ emi: Math.round(emi), totalInterest: Math.round(totalInterest), totalPayment: Math.round(totalPay) }}
      />
    </div>
  );
}

export function HomeLoanEligibilityCalculator({ prefill }: { prefill?: { income?: number; emi?: number; tenure?: number } }) {
  const [income, setIncome] = useState<number | ''>(prefill?.income ?? 75000);
  const [existingEmi, setExistingEmi] = useState<number | ''>(prefill?.emi ?? 0);
  const [otherObligations, setOtherObligations] = useState<number | ''>(0);
  const [foirLimit, setFoirLimit] = useState<number | ''>(50);
  const [rate, setRate] = useState<number | ''>(8.5);
  const [tenureYears, setTenureYears] = useState<number | ''>(prefill?.tenure ?? 20);
  const [age, setAge] = useState<number | ''>(30);
  const [cibil, setCibil] = useState<number | ''>(750);

  const months = Number(tenureYears || 0) * 12;
  const eligibility = useMemo(
    () =>
      eligibilityByFoir({
        monthlyIncome: Number(income || 0),
        existingEmi: Number(existingEmi || 0),
        otherObligations: Number(otherObligations || 0),
        foirLimitPct: Number(foirLimit || 0),
        interestRate: Number(rate || 0),
        tenureMonths: months,
      }),
    [income, existingEmi, otherObligations, foirLimit, rate, months]
  );

  const remarks = [...eligibility.remarks];
  if (Number(age || 0) + Number(tenureYears || 0) > 70)
    remarks.push('Age + tenure exceeds 70 years for most lenders — tenure may be restricted.');
  if (Number(cibil || 0) < 650) remarks.push('CIBIL below 650 will limit lender options and rates.');

  return (
    <CalcCard
      title="Home Loan Eligibility Calculator"
      description="FOIR-based eligibility. Administrators can adjust the FOIR limit — typical lender caps are 45–55%."
      inputs={
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label="Monthly Net Income (₹)" value={income} onChange={setIncome} />
          <NumField label="Existing Monthly EMI (₹)" value={existingEmi} onChange={setExistingEmi} />
          <NumField label="Other Monthly Obligations (₹)" value={otherObligations} onChange={setOtherObligations} />
          <NumField label="FOIR Limit" value={foirLimit} onChange={setFoirLimit} suffix="%" />
          <NumField label="Interest Rate" value={rate} onChange={setRate} suffix="% p.a." />
          <NumField label="Tenure" value={tenureYears} onChange={setTenureYears} suffix="years" />
          <NumField label="Age" value={age} onChange={setAge} suffix="years" />
          <NumField label="CIBIL Score" value={cibil} onChange={setCibil} />
        </div>
      }
      results={
        <>
          <div className="grid grid-cols-2 gap-3">
            <ResultTile label="Max Estimated Eligibility" value={inr(eligibility.eligibleAmount)} tone="green" />
            <ResultTile label="Affordable Monthly EMI" value={inr(eligibility.maxEmi)} />
            <ResultTile label="FOIR (with new loan)" value={`${eligibility.foirProposedPct}%`} tone="amber" />
            <ResultTile label="Eligible Tenure" value={formatMonths(months)} />
          </div>
          <div className="rounded-lg bg-muted/40 p-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Eligibility Remarks</div>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-muted-foreground">
              {remarks.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </div>
          <CalcActions
            calculatorType="Home Loan Eligibility"
            inputs={{ income, existingEmi, otherObligations, foirLimit, rate, months, age, cibil }}
            results={{ eligibleAmount: eligibility.eligibleAmount, maxEmi: eligibility.maxEmi, foir: eligibility.foirProposedPct }}
          />
        </>
      }
    />
  );
}

