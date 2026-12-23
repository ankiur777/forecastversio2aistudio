'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { ThemeToggle } from './theme-toggle';

const NAV_LINKS = [
  { href: '/features', label: 'Features' },
  { href: '/solutions', label: 'Solutions' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
  { href: '/help', label: 'Help' },
  { href: '/contact', label: 'Contact' },
];

export function PublicShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 h-16 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="shrink-0 whitespace-nowrap text-base font-bold tracking-tight text-foreground">Vidhata Finance</Link>
          <nav className="hidden items-center gap-6 md:flex">
            {NAV_LINKS.map((item) => (
              <Link key={item.href} href={item.href} className={`whitespace-nowrap text-sm font-medium transition-colors ${pathname === item.href ? 'text-[#2563EB]' : 'text-muted-foreground hover:text-foreground'}`}>{item.label}</Link>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm" className="hidden whitespace-nowrap text-xs sm:inline-flex"><Link href="/login">Login</Link></Button>
            <Button asChild size="sm" className="hidden whitespace-nowrap bg-[#10233F] text-xs font-semibold text-white hover:bg-[#19355F] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] sm:inline-flex"><Link href="/register">Start Free Trial</Link></Button>
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild><Button variant="outline" size="icon" className="h-9 w-9 md:hidden" aria-label="Open menu"><Menu className="h-4 w-4" /></Button></SheetTrigger>
              <SheetContent side="right" className="w-72 p-6">
                <SheetTitle className="text-base font-bold">Vidhata Finance</SheetTitle>
                <div className="mt-6 flex flex-col gap-3">
                  {NAV_LINKS.map((item) => <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="text-sm font-medium text-foreground hover:text-[#2563EB]">{item.label}</Link>)}
                  <div className="my-2 border-t border-border" />
                  <Link href="/login" onClick={() => setOpen(false)} className="text-sm font-medium text-muted-foreground hover:text-foreground">Employee Login</Link>
                  <Link href="/admin-login" onClick={() => setOpen(false)} className="text-sm font-medium text-muted-foreground hover:text-foreground">Main Admin Login</Link>
                  <Button asChild className="mt-2 w-full bg-[#10233F] text-white dark:bg-[#2563EB]"><Link href="/register" onClick={() => setOpen(false)}>Start Free Trial</Link></Button>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div><div className="text-base font-bold text-foreground">Vidhata Finance</div><p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">Commercial SaaS platform for Indian DSA agencies—unifying lead CRM, multi-bank eligibility, team targets, and commission reconciliation.</p></div>
            <div><h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">Product</h3><ul className="mt-3 space-y-2 text-xs text-muted-foreground"><li><Link href="/features" className="hover:text-foreground">Features</Link></li><li><Link href="/solutions" className="hover:text-foreground">Solutions</Link></li><li><Link href="/pricing" className="hover:text-foreground">Pricing</Link></li><li><Link href="/pay" className="hover:text-foreground">Pay Online</Link></li><li><Link href="/book-demo" className="hover:text-foreground">Book Demo</Link></li></ul></div>
            <div><h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">Company</h3><ul className="mt-3 space-y-2 text-xs text-muted-foreground"><li><Link href="/about" className="hover:text-foreground">About</Link></li><li><Link href="/blog" className="hover:text-foreground">Insights</Link></li><li><Link href="/help" className="hover:text-foreground">Help Centre</Link></li><li><Link href="/contact" className="hover:text-foreground">Contact</Link></li></ul></div>
            <div><h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">Trust & Legal</h3><ul className="mt-3 space-y-2 text-xs text-muted-foreground"><li><Link href="/security" className="hover:text-foreground">Security</Link></li><li><Link href="/privacy" className="hover:text-foreground">Privacy Policy</Link></li><li><Link href="/terms" className="hover:text-foreground">Terms of Service</Link></li><li><Link href="/refund-policy" className="hover:text-foreground">Refund Policy</Link></li></ul></div>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-xs text-muted-foreground">
            <p>© {new Date().getFullYear()} Vidhata Finance. Forecasts indicate lender suitability based on published policies; final sanctions rest solely with the lender.</p>
            <div className="flex items-center gap-4"><Link href="/login" className="hover:text-foreground">Employee Login</Link><Link href="/admin-login" className="hover:text-foreground">Main Admin</Link></div>
          </div>
        </div>
      </footer>
    </div>
  );
}
