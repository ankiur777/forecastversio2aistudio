'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Banknote, BarChart3, Bell, Building2, Calculator, CalendarCheck, CheckSquare, ChevronDown,
  CreditCard, FileSearch, GitBranch, HelpCircle, KeyRound, Landmark, LayoutDashboard, LogOut, Menu,
  MessageSquare, Plug, Plus, Search, Settings, Shield, Sparkles, Target, UserCheck, Users, Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/lib/auth-context';
import { ThemeToggle } from './theme-toggle';

type NavLink = { href: string; label: string; icon: typeof LayoutDashboard; adminOnly?: boolean };
type NavGroup = { label: string; items: NavLink[] };

const SIDEBAR_GROUPS: NavGroup[] = [
  { label: 'Workspace', items: [{ href: '/dashboard', label: 'Overview', icon: LayoutDashboard }, { href: '/ai-assistant', label: 'AI Assistant', icon: Sparkles }, { href: '/crm/leads', label: 'Leads & Customers', icon: Users }, { href: '/crm/pipeline', label: 'Loan Applications', icon: GitBranch }, { href: '/crm/followups', label: 'Follow-ups', icon: CalendarCheck }] },
  { label: 'Lending Tools', items: [{ href: '/forecast', label: 'Eligibility & Matching', icon: FileSearch }, { href: '/calculators', label: 'Calculators', icon: Calculator }, { href: '/lenders', label: 'Banks & NBFCs', icon: Landmark }, { href: '/compare', label: 'Compare Lenders', icon: Building2 }, { href: '/policy-updates', label: 'Policy Updates', icon: CheckSquare }] },
  { label: 'Team & Finance', items: [{ href: '/reports', label: 'Reports & Analytics', icon: BarChart3 }, { href: '/commissions', label: 'Commission & Payouts', icon: Wallet }, { href: '/payments', label: 'Payments & Receipts', icon: CreditCard }, { href: '/employees', label: 'Employees', icon: UserCheck, adminOnly: true }, { href: '/teams', label: 'Teams', icon: Users, adminOnly: true }, { href: '/attendance', label: 'Attendance', icon: CalendarCheck }, { href: '/targets', label: 'Daily Targets', icon: Target }, { href: '/tasks', label: 'Tasks', icon: CheckSquare }] },
  { label: 'Administration', items: [{ href: '/lead-integrations', label: 'Lead Integrations', icon: Plug, adminOnly: true }, { href: '/whatsapp', label: 'WhatsApp Automation', icon: MessageSquare, adminOnly: true }, { href: '/management', label: 'Management', icon: LayoutDashboard, adminOnly: true }, { href: '/admin/payments', label: 'Payment Management', icon: CreditCard, adminOnly: true }, { href: '/settings', label: 'Settings', icon: Settings, adminOnly: true }, { href: '/super-admin', label: 'Super Admin', icon: Shield, adminOnly: true }] },
];

function SidebarContent({ onNavigate, isAdmin, pathname }: { onNavigate?: () => void; isAdmin: boolean; pathname: string }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center border-b border-border px-5">
        <Link href={isAdmin ? '/dashboard' : '/employee/dashboard'} onClick={onNavigate} className="text-base font-bold tracking-tight text-foreground">Vidhata Finance</Link>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {SIDEBAR_GROUPS.map((group) => {
          const visible = group.items.filter((i) => !i.adminOnly || isAdmin);
          if (visible.length === 0) return null;
          return (
            <div key={group.label}>
              <div className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wide text-muted-foreground">{group.label}</div>
              <div className="space-y-0.5">
                {visible.map((item) => {
                  const active = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href + '/'));
                  const Icon = item.icon;
                  return (
                    <Link key={item.href} href={item.href} onClick={onNavigate} className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors ${active ? 'bg-[#10233F] text-white dark:bg-[#2563EB] dark:text-white' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}>
                      <Icon className="h-4 w-4 shrink-0" /><span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-border p-3">
        <Link href="/help" onClick={onNavigate} className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
          <HelpCircle className="h-4 w-4" /><span>Help Centre</span>
        </Link>
      </div>
    </div>
  );
}

export function PrivateShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const isAdmin = user?.role === 'Super Admin';
  const allSearchItems = useMemo(() => SIDEBAR_GROUPS.flatMap((g) => g.items).filter((i) => !i.adminOnly || isAdmin), [isAdmin]);
  const matchedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q ? allSearchItems.filter((i) => i.label.toLowerCase().includes(q)).slice(0, 6) : [];
  }, [searchQuery, allSearchItems]);

  async function handleSignOut() { await logout(); router.push('/'); }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="hidden w-60 shrink-0 border-r border-border bg-card lg:fixed lg:inset-y-0 lg:flex lg:flex-col">
        <SidebarContent isAdmin={isAdmin} pathname={pathname} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-card/95 px-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild><Button variant="outline" size="icon" className="h-9 w-9 shrink-0 lg:hidden" aria-label="Open workspace menu"><Menu className="h-4 w-4" /></Button></SheetTrigger>
              <SheetContent side="left" className="w-64 p-0"><SheetTitle className="sr-only">Workspace Navigation</SheetTitle><SidebarContent isAdmin={isAdmin} pathname={pathname} onNavigate={() => setMobileOpen(false)} /></SheetContent>
            </Sheet>
            <div className="relative hidden w-full max-w-sm sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} onFocus={() => setSearchFocused(true)} onBlur={() => setTimeout(() => setSearchFocused(false), 160)} placeholder="Jump to module..." className="h-9 bg-background pl-9 text-sm" aria-label="Search modules" />
              {searchFocused && matchedItems.length > 0 ? (
                <div className="absolute left-0 right-0 top-10 z-50 rounded-md border border-border bg-popover p-1 shadow-md">
                  {matchedItems.map((item) => (
                    <button key={item.href} type="button" onClick={() => { router.push(item.href); setSearchQuery(''); }} className="flex w-full items-center gap-2 rounded-sm px-2.5 py-2 text-left text-xs font-medium text-foreground hover:bg-accent">
                      <item.icon className="h-3.5 w-3.5 text-muted-foreground" /><span>{item.label}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="sm" className="h-9 shrink-0 whitespace-nowrap bg-[#10233F] px-3 text-xs font-semibold text-white hover:bg-[#19355F] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"><Plus className="mr-1.5 h-3.5 w-3.5" /> New</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild><Link href="/forecast">Loan Forecast</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/crm/leads">Add Lead</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/crm/followups">Schedule Follow-up</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/reports">Open Reports</Link></DropdownMenuItem>
                {isAdmin ? (<><DropdownMenuSeparator /><DropdownMenuItem asChild><Link href="/employees">Add Employee</Link></DropdownMenuItem></>) : null}
              </DropdownMenuContent>
            </DropdownMenu>
            <Popover>
              <PopoverTrigger asChild><Button variant="outline" size="icon" className="h-9 w-9 shrink-0" aria-label="Notifications"><Bell className="h-4 w-4" /></Button></PopoverTrigger>
              <PopoverContent align="end" className="w-72 p-4">
                <div className="text-sm font-semibold text-foreground">Reminders</div>
                <p className="mt-1 text-xs text-muted-foreground">View scheduled customer callbacks and pending document follow-ups directly inside the CRM.</p>
                <Button asChild variant="outline" size="sm" className="mt-3 w-full"><Link href="/crm/followups">Open Follow-ups</Link></Button>
              </PopoverContent>
            </Popover>
            <ThemeToggle />
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="outline" size="sm" className="h-9 gap-1.5 text-xs"><span className="hidden max-w-[120px] truncate sm:inline">{user.name}</span><ChevronDown className="h-3.5 w-3.5 opacity-60" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel><div className="text-sm font-semibold">{user.name}</div><div className="font-mono text-[11px] font-normal text-muted-foreground">{user.login_id} · {user.role === 'Super Admin' ? 'Main Admin' : user.role}</div></DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild><Link href={isAdmin ? '/dashboard' : '/employee/dashboard'}><Banknote className="mr-2 h-3.5 w-3.5" /> Overview</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/change-password"><KeyRound className="mr-2 h-3.5 w-3.5" /> Change Password</Link></DropdownMenuItem>
                  <DropdownMenuItem asChild><Link href="/"><Building2 className="mr-2 h-3.5 w-3.5" /> Public Website</Link></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive"><LogOut className="mr-2 h-3.5 w-3.5" /> Sign Out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : <Button asChild variant="outline" size="sm" className="h-9 text-xs"><Link href="/login">Sign In</Link></Button>}
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
