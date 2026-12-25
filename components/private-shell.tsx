'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Banknote, BarChart3, Bell, Building2, Calculator, CalendarCheck, CheckSquare,
  ChevronDown, ChevronRight, CreditCard, FileSearch, GitBranch, HelpCircle,
  KeyRound, Landmark, LayoutDashboard, LogOut, Menu, MessageSquare, PanelLeftClose,
  PanelLeftOpen, Plug, Plus, Search, Settings, Shield, ShieldCheck, Sparkles, Target,
  UserCheck, Users, Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/lib/auth-context';
import { BrandLogo } from './brand-logo';
import { ThemeToggle } from './theme-toggle';

type NavLink = { href: string; label: string; icon: typeof LayoutDashboard; adminOnly?: boolean };
type NavGroup = { label: string; items: NavLink[] };

const SIDEBAR_GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { href: '/ai-assistant', label: 'AI Assistant', icon: Sparkles },
      { href: '/crm/leads', label: 'Leads & Customers', icon: Users },
      { href: '/crm/pipeline', label: 'Loan Applications', icon: GitBranch },
      { href: '/crm/followups', label: 'Follow-ups', icon: CalendarCheck },
    ],
  },
  {
    label: 'Lending Tools',
    items: [
      { href: '/forecast', label: 'Eligibility & Matching', icon: FileSearch },
      { href: '/calculators', label: 'Calculators', icon: Calculator },
      { href: '/lenders', label: 'Banks & NBFCs', icon: Landmark },
      { href: '/compare', label: 'Compare Lenders', icon: Building2 },
      { href: '/policy-updates', label: 'Policy Updates', icon: CheckSquare },
    ],
  },
  {
    label: 'Team & Finance',
    items: [
      { href: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
      { href: '/commissions', label: 'Commission & Payouts', icon: Wallet },
      { href: '/payments', label: 'Payments & Receipts', icon: CreditCard },
      { href: '/employees', label: 'Employees', icon: UserCheck, adminOnly: true },
      { href: '/teams', label: 'Teams', icon: Users, adminOnly: true },
      { href: '/attendance', label: 'Attendance', icon: CalendarCheck },
      { href: '/targets', label: 'Daily Targets', icon: Target },
      { href: '/tasks', label: 'Tasks', icon: CheckSquare },
    ],
  },
  {
    label: 'Administration',
    items: [
      { href: '/lead-integrations', label: 'Lead Integrations', icon: Plug, adminOnly: true },
      { href: '/whatsapp', label: 'WhatsApp Automation', icon: MessageSquare, adminOnly: true },
      { href: '/management', label: 'Management', icon: LayoutDashboard, adminOnly: true },
      { href: '/admin/payments', label: 'Payment Management', icon: CreditCard, adminOnly: true },
      { href: '/settings', label: 'Settings', icon: Settings, adminOnly: true },
      { href: '/security-activity', label: 'Security Activity', icon: ShieldCheck, adminOnly: true },
      { href: '/super-admin', label: 'Super Admin', icon: Shield, adminOnly: true },
    ],
  },
];

function getInitials(name?: string | null) {
  if (!name) return 'VV';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getBreadcrumbs(pathname: string): { group?: string; label: string } {
  for (const g of SIDEBAR_GROUPS) {
    for (const item of g.items) {
      if (pathname === item.href) return { group: g.label, label: item.label };
      if (item.href !== '/dashboard' && pathname.startsWith(item.href + '/')) {
        return { group: g.label, label: `${item.label} / Details` };
      }
    }
  }
  if (pathname.startsWith('/employee/dashboard')) return { group: 'Workspace', label: 'Employee Dashboard' };
  if (pathname.startsWith('/change-password')) return { group: 'Account', label: 'Change Password' };
  if (pathname.startsWith('/help')) return { group: 'Support', label: 'Help Centre' };
  const seg = pathname.split('/').filter(Boolean)[0];
  return { label: seg ? seg.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Overview' };
}

function SidebarContent({
  onNavigate,
  isAdmin,
  pathname,
  collapsed = false,
  onToggleCollapse,
  userName,
  userRole,
  userLoginId,
}: {
  onNavigate?: () => void;
  isAdmin: boolean;
  pathname: string;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  userName?: string | null;
  userRole?: string | null;
  userLoginId?: string | null;
}) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(SIDEBAR_GROUPS.map((g) => [g.label, true]))
  );

  function toggleGroup(label: string) {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  }

  return (
    <div className="flex h-full flex-col bg-[#0B3D2E] text-white">
      <div className={`flex h-16 shrink-0 items-center border-b border-white/10 ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
        <Link
          href={isAdmin ? '/dashboard' : '/employee/dashboard'}
          onClick={onNavigate}
          className="flex min-w-0 items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DBF91] rounded-md"
          title="VITTVEDA"
        >
          {collapsed ? <BrandLogo variant="mark" size="md" rounded /> : <BrandLogo size="sm" />}
        </Link>
        {onToggleCollapse && !collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="flex h-7 w-7 items-center justify-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {onToggleCollapse && collapsed ? (
        <div className="flex justify-center border-b border-white/10 py-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="flex h-8 w-8 items-center justify-center rounded-md text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Expand sidebar"
            title="Expand sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <nav className={`flex-1 overflow-y-auto py-4 ${collapsed ? 'space-y-3 px-2' : 'space-y-4 px-3'}`}>
        {SIDEBAR_GROUPS.map((group) => {
          const visible = group.items.filter((i) => !i.adminOnly || isAdmin);
          if (visible.length === 0) return null;
          const isOpen = collapsed ? true : openGroups[group.label] !== false;
          return (
            <div key={group.label}>
              {!collapsed ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label)}
                  className="mb-1 flex w-full items-center justify-between px-2.5 py-1 text-[11px] font-medium tracking-wide text-white/50 transition-colors hover:text-white/80"
                >
                  <span>{group.label}</span>
                  <ChevronRight className={`h-3 w-3 transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`} />
                </button>
              ) : null}
              {isOpen ? (
                <div className="space-y-0.5">
                  {visible.map((item) => {
                    const active = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href + '/'));
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onNavigate}
                        title={collapsed ? item.label : undefined}
                        className={`group flex items-center rounded-lg text-[13px] font-medium transition-colors duration-150 ${
                          collapsed ? 'h-9 w-9 mx-auto justify-center' : 'gap-2.5 px-2.5 py-2'
                        } ${
                          active
                            ? 'bg-[#2DBF91]/18 text-white'
                            : 'text-white/70 hover:bg-white/[0.07] hover:text-white'
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#2DBF91]' : 'text-white/55 group-hover:text-white/85'}`} />
                        {!collapsed ? <span className="truncate whitespace-nowrap">{item.label}</span> : null}
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-white/10 p-3">
        <Link
          href="/help"
          onClick={onNavigate}
          title={collapsed ? 'Help Centre' : undefined}
          className={`flex items-center rounded-lg text-xs font-medium text-white/65 transition-colors hover:bg-white/[0.07] hover:text-white ${
            collapsed ? 'mx-auto h-9 w-9 justify-center' : 'gap-2.5 px-2.5 py-2'
          }`}
        >
          <HelpCircle className="h-4 w-4 shrink-0 text-white/55" />
          {!collapsed ? <span className="whitespace-nowrap">Help Centre</span> : null}
        </Link>
        {userName ? (
          <div
            className={`flex items-center rounded-lg bg-[#073629] ${
              collapsed ? 'mx-auto h-9 w-9 justify-center p-0' : 'gap-2.5 px-2.5 py-2'
            }`}
            title={collapsed ? `${userName} (${userRole || ''})` : undefined}
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#2DBF91]/20 text-[11px] font-semibold text-[#2DBF91]">
              {getInitials(userName)}
            </div>
            {!collapsed ? (
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-white">{userName}</div>
                <div className="truncate font-mono text-[10px] text-white/50">
                  {userLoginId || (userRole === 'Super Admin' ? 'Main Admin' : userRole || 'Member')}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function PrivateShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('vv_sidebar_collapsed');
      if (saved === '1') setCollapsed(true);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('vv_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  const isAdmin = user?.role === 'Super Admin';
  const allSearchItems = useMemo(() => SIDEBAR_GROUPS.flatMap((g) => g.items).filter((i) => !i.adminOnly || isAdmin), [isAdmin]);
  const matchedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q ? allSearchItems.filter((i) => i.label.toLowerCase().includes(q)).slice(0, 7) : [];
  }, [searchQuery, allSearchItems]);
  const crumbs = useMemo(() => getBreadcrumbs(pathname), [pathname]);

  async function handleSignOut() {
    await logout();
    router.push('/');
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside
        className={`hidden shrink-0 border-r border-[#073629] bg-[#0B3D2E] transition-[width] duration-200 lg:fixed lg:inset-y-0 lg:flex lg:flex-col ${
          collapsed ? 'lg:w-[72px]' : 'lg:w-64'
        }`}
      >
        <SidebarContent
          isAdmin={isAdmin}
          pathname={pathname}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapsed}
          userName={user?.name}
          userRole={user?.role}
          userLoginId={user?.login_id}
        />
      </aside>

      <div className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ${collapsed ? 'lg:pl-[72px]' : 'lg:pl-64'}`}>
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-card/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="h-9 w-9 shrink-0 lg:hidden" aria-label="Open workspace menu">
                  <Menu className="h-4 w-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 border-r-0 bg-[#0B3D2E] p-0 text-white">
                <SheetTitle className="sr-only">Workspace Navigation</SheetTitle>
                <SidebarContent
                  isAdmin={isAdmin}
                  pathname={pathname}
                  onNavigate={() => setMobileOpen(false)}
                  userName={user?.name}
                  userRole={user?.role}
                  userLoginId={user?.login_id}
                />
              </SheetContent>
            </Sheet>

            <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-xs md:flex">
              <span className="font-semibold tracking-tight text-[#0B3D2E] dark:text-[#2DBF91] whitespace-nowrap">VITTVEDA</span>
              {crumbs.group ? (
                <>
                  <span className="text-muted-foreground/50">/</span>
                  <span className="text-muted-foreground whitespace-nowrap">{crumbs.group}</span>
                </>
              ) : null}
              <span className="text-muted-foreground/50">/</span>
              <span className="truncate font-medium text-foreground">{crumbs.label}</span>
            </nav>

            <div className="relative ml-auto hidden w-full max-w-[260px] sm:block lg:ml-4">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
                placeholder="Jump to module..."
                className="h-8 bg-background pl-8 pr-11 text-xs"
                aria-label="Search modules"
              />
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                ⌘K
              </kbd>
              {searchFocused && matchedItems.length > 0 ? (
                <div className="absolute left-0 right-0 top-9 z-50 rounded-lg border border-border bg-popover p-1 shadow-[0_12px_32px_-8px_rgba(7,54,41,0.18)]">
                  {matchedItems.map((item) => (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => { router.push(item.href); setSearchQuery(''); }}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      <item.icon className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="h-8 shrink-0 whitespace-nowrap bg-[#0B3D2E] px-3 text-xs font-medium text-white hover:bg-[#073629] dark:bg-[#2DBF91] dark:text-[#06241B] dark:hover:bg-[#25AD82]">
                  <Plus className="mr-1.5 h-3.5 w-3.5" /> New
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild><Link href="/forecast">Loan Forecast</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/crm/leads">Add Lead</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/crm/followups">Schedule Follow-up</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/reports">Open Reports</Link></DropdownMenuItem>
                {isAdmin ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild><Link href="/employees">Add Employee</Link></DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="icon" className="h-8 w-8 shrink-0" aria-label="Notifications">
                  <Bell className="h-3.5 w-3.5" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-72 p-4">
                <div className="text-sm font-semibold text-foreground">Reminders</div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  View scheduled customer callbacks and pending document follow-ups directly inside the CRM.
                </p>
                <Button asChild variant="outline" size="sm" className="mt-3 w-full">
                  <Link href="/crm/followups">Open Follow-ups</Link>
                </Button>
              </PopoverContent>
            </Popover>

            <ThemeToggle />

            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2 text-xs">
                    <span className="flex h-5 w-5 items-center justify-center rounded bg-[#E5F7F0] text-[10px] font-semibold text-[#0B3D2E] dark:bg-[#2DBF91]/20 dark:text-[#2DBF91]">
                      {getInitials(user.name)}
                    </span>
                    <span className="hidden max-w-[110px] truncate sm:inline">{user.name}</span>
                    <ChevronDown className="h-3 w-3 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="text-sm font-semibold">{user.name}</div>
                    <div className="font-mono text-[11px] font-normal text-muted-foreground">
                      {user.login_id} · {user.role === 'Super Admin' ? 'Main Admin' : user.role}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href={isAdmin ? '/dashboard' : '/employee/dashboard'}>
                      <Banknote className="mr-2 h-3.5 w-3.5" /> Overview
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/change-password">
                      <KeyRound className="mr-2 h-3.5 w-3.5" /> Change Password
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/">
                      <Building2 className="mr-2 h-3.5 w-3.5" /> Public Website
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
                    <LogOut className="mr-2 h-3.5 w-3.5" /> Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button asChild variant="outline" size="sm" className="h-8 text-xs">
                <Link href="/login">Sign In</Link>
              </Button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
