'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { BrandLogo } from './brand-logo';
import { ThemeToggle } from './theme-toggle';

const NAV_LINKS = [
  { href: '/features', label: 'Features' },
  { href: '/solutions', label: 'Solutions' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
];

export function PublicShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 h-16 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:gap-8 sm:px-6 lg:px-8">
          <Link href="/" className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg" aria-label="VITTVEDA Home">
            <BrandLogo size="sm" rounded />
          </Link>

          <nav className="hidden items-center gap-7 md:flex">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap text-sm font-medium transition-colors hover:text-[#0B3D2E] dark:hover:text-[#2DBF91] ${
                    active ? 'text-[#0B3D2E] dark:text-[#2DBF91]' : 'text-muted-foreground'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm" className="hidden whitespace-nowrap text-xs sm:inline-flex">
              <Link href="/login">Login</Link>
            </Button>
            <Button asChild size="sm" className="hidden whitespace-nowrap bg-[#0B3D2E] text-xs font-medium text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82] sm:inline-flex">
              <Link href="/register">Start Free Trial</Link>
            </Button>
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="h-9 w-9 md:hidden" aria-label="Open menu">
                  <Menu className="h-4 w-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72 p-6">
                <SheetTitle className="sr-only">Navigation</SheetTitle>
                <BrandLogo size="sm" rounded />
                <div className="mt-6 flex flex-col gap-3">
                  {NAV_LINKS.map((item) => (
                    <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="text-sm font-medium text-foreground hover:text-[#0B3D2E] dark:hover:text-[#2DBF91]">
                      {item.label}
                    </Link>
                  ))}
                  <div className="my-2 border-t border-border" />
                  <Link href="/help" onClick={() => setOpen(false)} className="text-sm font-medium text-muted-foreground hover:text-foreground">Help Centre</Link>
                  <Link href="/login" onClick={() => setOpen(false)} className="text-sm font-medium text-muted-foreground hover:text-foreground">Employee Login</Link>
                  <Link href="/admin-login" onClick={() => setOpen(false)} className="text-sm font-medium text-muted-foreground hover:text-foreground">Main Admin Login</Link>
                  <Button asChild className="mt-2 w-full bg-[#0B3D2E] text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B]">
                    <Link href="/register" onClick={() => setOpen(false)}>Start Free Trial</Link>
                  </Button>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#073629] bg-[#0B3D2E] text-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <BrandLogo size="sm" />
              <p className="mt-3 text-xs leading-relaxed text-white/70">
                Commercial fintech SaaS platform for Indian DSA agencies — unifying lead CRM, multi-bank eligibility, team targets, and commission reconciliation.
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold tracking-wide text-white/90">Product</h3>
              <ul className="mt-3 space-y-2 text-xs text-white/65">
                <li><Link href="/features" className="hover:text-[#2DBF91]">Features</Link></li>
                <li><Link href="/solutions" className="hover:text-[#2DBF91]">Solutions</Link></li>
                <li><Link href="/pricing" className="hover:text-[#2DBF91]">Pricing</Link></li>
                <li><Link href="/pay" className="hover:text-[#2DBF91]">Pay Online</Link></li>
                <li><Link href="/book-demo" className="hover:text-[#2DBF91]">Book Demo</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold tracking-wide text-white/90">Company</h3>
              <ul className="mt-3 space-y-2 text-xs text-white/65">
                <li><Link href="/about" className="hover:text-[#2DBF91]">About</Link></li>
                <li><Link href="/blog" className="hover:text-[#2DBF91]">Insights</Link></li>
                <li><Link href="/help" className="hover:text-[#2DBF91]">Help Centre</Link></li>
                <li><Link href="/contact" className="hover:text-[#2DBF91]">Contact</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold tracking-wide text-white/90">Trust & Legal</h3>
              <ul className="mt-3 space-y-2 text-xs text-white/65">
                <li><Link href="/security" className="hover:text-[#2DBF91]">Security</Link></li>
                <li><Link href="/privacy" className="hover:text-[#2DBF91]">Privacy Policy</Link></li>
                <li><Link href="/terms" className="hover:text-[#2DBF91]">Terms of Service</Link></li>
                <li><Link href="/refund-policy" className="hover:text-[#2DBF91]">Refund Policy</Link></li>
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-white/55">
            <p>© {new Date().getFullYear()} VITTVEDA. Forecasts indicate lender suitability based on published policies; final sanctions rest solely with the lender.</p>
            <div className="flex items-center gap-4">
              <Link href="/login" className="hover:text-white">Employee Login</Link>
              <Link href="/admin-login" className="hover:text-white">Main Admin</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
