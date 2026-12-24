'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, KeyRound, Landmark, LogOut, Menu, ShieldCheck, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/lib/auth-context';

const BASE_NAV: { href: string; label: string }[] = [
  { href: '/', label: 'Dashboard' },
  { href: '/forecast', label: 'New Loan Forecast' },
  { href: '/calculators', label: 'Calculators' },
  { href: '/crm/leads', label: 'CRM' },
  { href: '/crm/pipeline', label: 'Pipeline' },
  { href: '/crm/followups', label: 'Follow-ups' },
  { href: '/lenders', label: 'Lenders' },
  { href: '/compare', label: 'Compare' },
  { href: '/policy-updates', label: 'Policy' },
];

export function AppNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);

  const isOwner = user?.role === 'Super Admin';
  const navItems = [...BASE_NAV];
  if (isOwner) {
    navItems.push({ href: '/reports', label: 'Reports' });
    navItems.push({ href: '/management', label: 'Admin' });
    navItems.push({ href: '/settings', label: 'Settings' });
  } else if (user) {
    navItems.unshift({ href: '/employee/dashboard', label: 'My Desk' });
    navItems.push({ href: '/reports', label: 'Reports' });
  } else {
    navItems.push({ href: '/reports', label: 'Reports' });
    navItems.push({ href: '/management', label: 'Management' });
  }

  const isActive = (href: string) =>
    pathname === href || (href !== '/' && pathname.startsWith(href + '/'));

  async function handleSignOut() {
    await logout();
    setOpen(false);
    router.push('/');
  }

  const moduleLinks = isOwner
    ? [
        { href: '/reports', label: 'Reports & Analytics' },
        { href: '/management', label: 'Management Dashboard' },
        { href: '/employees', label: 'Employee Management' },
        { href: '/teams', label: 'Team Management' },
        { href: '/attendance', label: 'Attendance' },
        { href: '/targets', label: 'Daily Sales Targets' },
        { href: '/commissions', label: 'Commissions' },
        { href: '/tasks', label: 'Task Management' },
        { href: '/settings', label: 'System Settings' },
      ]
    : user
    ? [
        { href: '/employee/dashboard', label: 'My Dashboard' },
        { href: '/reports', label: 'My Reports & Analytics' },
        { href: '/attendance', label: 'My Attendance' },
        { href: '/targets', label: 'My Daily Targets' },
        { href: '/commissions', label: 'My Commissions' },
        { href: '/tasks', label: 'My Tasks' },
      ]
    : [];

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-white">
            <Landmark className="h-5 w-5" />
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-bold tracking-tight text-primary sm:text-base">VIDHATA FINANCE</span>
            <span className="hidden text-[11px] font-medium text-muted-foreground sm:block">AI Loan Forecasting &amp; CRM</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-0.5 xl:flex">
          {navItems.map(item => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'rounded-md px-2.5 py-2 text-xs font-medium transition-colors',
                isActive(item.href)
                  ? 'bg-primary/10 text-primary'
                  : 'text-slate-600 hover:bg-muted hover:text-foreground'
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs">
                  {isOwner ? <ShieldCheck className="h-3.5 w-3.5 text-primary" /> : <UserCheck className="h-3.5 w-3.5 text-[#16875D] dark:text-[#2DBF91]" />}
                  <span className="hidden max-w-[120px] truncate sm:inline">{user.name}</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <div className="text-sm font-semibold">{user.name}</div>
                  <div className="font-mono text-[11px] font-normal text-muted-foreground">{user.login_id} · {user.role === 'Super Admin' ? 'Main Admin' : user.role}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {moduleLinks.map(m => (
                  <DropdownMenuItem key={m.href} asChild>
                    <Link href={m.href}>{m.label}</Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/change-password"><KeyRound className="mr-2 h-3.5 w-3.5" /> Change Password</Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleSignOut} className="text-red-600 focus:text-red-600">
                  <LogOut className="mr-2 h-3.5 w-3.5" /> Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="hidden items-center gap-1.5 sm:flex">
              <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                <Link href="/login">Employee Login</Link>
              </Button>
              <Button asChild size="sm" className="h-8 bg-primary text-xs text-white hover:bg-primary/90">
                <Link href="/admin-login">Admin Login</Link>
              </Button>
            </div>
          )}

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="xl:hidden" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72 overflow-y-auto">
              <SheetTitle className="text-primary">Menu</SheetTitle>
              <nav className="mt-4 flex flex-col gap-1">
                {navItems.map(item => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      'rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      isActive(item.href)
                        ? 'bg-primary text-white'
                        : 'text-slate-600 hover:bg-muted hover:text-foreground'
                    )}
                  >
                    {item.label}
                  </Link>
                ))}
                {moduleLinks.length > 0 ? (
                  <>
                    <div className="my-2 border-t pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Workspace
                    </div>
                    {moduleLinks.map(m => (
                      <Link
                        key={m.href}
                        href={m.href}
                        onClick={() => setOpen(false)}
                        className="rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-muted"
                      >
                        {m.label}
                      </Link>
                    ))}
                    <button
                      onClick={handleSignOut}
                      className="mt-2 rounded-md px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <div className="mt-4 flex flex-col gap-2 border-t pt-4">
                    <Button asChild variant="outline" onClick={() => setOpen(false)}>
                      <Link href="/login">Employee Login</Link>
                    </Button>
                    <Button asChild className="bg-primary text-white" onClick={() => setOpen(false)}>
                      <Link href="/admin-login">Admin Login</Link>
                    </Button>
                  </div>
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
