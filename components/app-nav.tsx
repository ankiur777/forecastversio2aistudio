'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Landmark, Menu } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from '@/components/ui/sheet';

const NAV: { href: string; label: string }[] = [
  { href: '/', label: 'Dashboard' },
  { href: '/forecast', label: 'New Loan Forecast' },
  { href: '/calculators', label: 'Loan Calculators' },
  { href: '/crm/leads', label: 'Smart CRM' },
  { href: '/crm/pipeline', label: 'Lead Pipeline' },
  { href: '/crm/followups', label: 'Follow-ups' },
  { href: '/lenders', label: 'Lender Database' },
  { href: '/compare', label: 'Loan Comparison' },
  { href: '/policy-updates', label: 'Policy Updates' },
  { href: '/settings', label: 'Settings' },
];

export function AppNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) =>
    pathname === href || (href !== '/' && pathname.startsWith(href + '/'));

  const links = (
    <nav className="flex flex-col gap-1">
      {NAV.map(item => (
        <Link
          key={item.href}
          href={item.href}
          onClick={() => setOpen(false)}
          className={cn(
            'rounded-md px-3 py-2 text-sm font-medium transition-colors',
            isActive(item.href)
              ? 'bg-primary text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-white">
            <Landmark className="h-5 w-5" />
          </span>
          <span className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-primary">VIDHATA FINANCE</span>
            <span className="block text-[11px] font-medium text-muted-foreground">AI Loan Forecasting &amp; Lender Matching</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {NAV.map(item => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'rounded-md px-3 py-2 text-sm font-medium transition-colors',
                isActive(item.href)
                  ? 'bg-primary/10 text-primary'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="lg:hidden" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-64">
              <SheetTitle className="text-primary">Menu</SheetTitle>
              {links}
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
