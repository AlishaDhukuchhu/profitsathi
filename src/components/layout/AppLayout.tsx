import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Sparkles,
  Package,
  FolderKanban,
  Boxes,
  Truck,
  Calculator,
  EyeOff,
  TrendingUp,
  Tag,
  Scale,
  PieChart,
  Sliders,
  ShoppingCart,
  Receipt,
  Wallet,
  Coins,
  Users,
  BarChart3,
  FileSpreadsheet,
  LineChart,
  ClipboardList,
  Archive,
  Upload,
  Barcode,
  Building2,
  SlidersHorizontal,
  Layers,
  Percent,
  Palette,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Plus,
  Bell,
  Sun,
  Moon,
  Globe,
  Menu,
  X,
  Calendar,
  LogOut,
  Check,
  AlertTriangle,
  Info,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { DateRangePreset } from '../../types';
import { formatNPR } from '../../lib/format';

interface NavItem {
  labelKey: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  id: string;
  labelKey: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    labelKey: 'nav.overview',
    items: [
      { labelKey: 'nav.dashboard', to: '/', icon: LayoutDashboard },
      { labelKey: 'nav.smartInsights', to: '/insights', icon: Sparkles },
    ],
  },
  {
    id: 'products',
    labelKey: 'nav.productManagement',
    items: [
      { labelKey: 'nav.products', to: '/products', icon: Package },
      { labelKey: 'nav.categories', to: '/categories', icon: FolderKanban },
      { labelKey: 'nav.inventory', to: '/inventory', icon: Boxes },
      { labelKey: 'nav.suppliers', to: '/suppliers', icon: Truck },
    ],
  },
  {
    id: 'profitability',
    labelKey: 'nav.profitability',
    items: [
      { labelKey: 'nav.profitCalculator', to: '/profit-calculator', icon: Calculator },
      { labelKey: 'nav.hiddenCosts', to: '/hidden-costs', icon: EyeOff },
      { labelKey: 'nav.productProfitability', to: '/product-profitability', icon: TrendingUp },
      { labelKey: 'nav.smartPricing', to: '/smart-pricing', icon: Tag },
      { labelKey: 'nav.breakEven', to: '/break-even', icon: Scale },
      { labelKey: 'nav.costAllocation', to: '/cost-allocation', icon: PieChart },
      { labelKey: 'nav.whatIf', to: '/what-if', icon: Sliders },
    ],
  },
  {
    id: 'business',
    labelKey: 'nav.business',
    items: [
      { labelKey: 'nav.sales', to: '/sales', icon: ShoppingCart },
      { labelKey: 'nav.purchases', to: '/purchases', icon: Receipt },
      { labelKey: 'nav.expenses', to: '/expenses', icon: Wallet },
      { labelKey: 'nav.otherIncome', to: '/other-income', icon: Coins },
      { labelKey: 'nav.customers', to: '/customers', icon: Users },
    ],
  },
  {
    id: 'reports',
    labelKey: 'nav.reports',
    items: [
      { labelKey: 'nav.reportsCenter', to: '/reports', icon: BarChart3 },
      { labelKey: 'nav.profitLoss', to: '/reports/profit-loss', icon: FileSpreadsheet },
      { labelKey: 'nav.productPerformance', to: '/reports/product-performance', icon: LineChart },
      { labelKey: 'nav.salesReport', to: '/reports/sales', icon: ClipboardList },
      { labelKey: 'nav.expenseReport', to: '/reports/expenses', icon: Wallet },
      { labelKey: 'nav.inventoryReport', to: '/reports/inventory', icon: Archive },
    ],
  },
  {
    id: 'tools',
    labelKey: 'nav.tools',
    items: [
      { labelKey: 'nav.importExport', to: '/tools/import-export', icon: Upload },
      { labelKey: 'nav.barcodeGenerator', to: '/tools/barcode-generator', icon: Barcode },
    ],
  },
  {
    id: 'settings',
    labelKey: 'nav.settings',
    items: [
      { labelKey: 'nav.businessProfile', to: '/settings/profile', icon: Building2 },
      { labelKey: 'nav.preferences', to: '/settings/preferences', icon: SlidersHorizontal },
      { labelKey: 'nav.categoriesUnits', to: '/settings/categories-units', icon: Layers },
      { labelKey: 'nav.taxSettings', to: '/settings/tax', icon: Percent },
      { labelKey: 'nav.appearance', to: '/settings/appearance', icon: Palette },
    ],
  },
];

const DATE_PRESETS: { value: DateRangePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_quarter', label: 'This Quarter' },
  { value: 'this_year', label: 'This Year' },
  { value: 'financial_year', label: 'Financial Year' },
  { value: 'all_time', label: 'All Time (6M+)' },
];

export function AppLayout() {
  const {
    state,
    activeBusiness,
    settings,
    dateRange,
    setDateRangePreset,
    setCustomDateRange,
    products,
    parties,
    sales,
    notifications,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
    tr,
    setLanguage,
    setTheme,
    switchBusiness,
    logout,
  } = useApp();

  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    overview: true,
    products: true,
    profitability: true,
    business: true,
    reports: true,
    tools: true,
    settings: false,
  });

  // Topbar Popovers
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [customStart, setCustomStart] = useState(dateRange.startDate);
  const [customEnd, setCustomEnd] = useState(dateRange.endDate);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
    setQuickAddOpen(false);
    setNotifOpen(false);
    setProfileOpen(false);
    setDateOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  // Expand settings group when navigating inside settings
  useEffect(() => {
    if (location.pathname.startsWith('/settings')) {
      setOpenGroups((prev) => ({ ...prev, settings: true }));
    }
  }, [location.pathname]);

  // Cmd+K / Ctrl+K shortcut for Global Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setQuickAddOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setDateOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Global search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { products: [], parties: [], sales: [], pages: [] };

    const matchedProducts = products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q))
      )
      .slice(0, 5);

    const matchedParties = parties
      .filter((p) => p.name.toLowerCase().includes(q) || p.phone.includes(q))
      .slice(0, 4);

    const matchedSales = sales
      .filter(
        (s) =>
          s.invoiceNumber.toLowerCase().includes(q) ||
          s.customerName.toLowerCase().includes(q)
      )
      .slice(0, 4);

    const matchedPages = NAV_GROUPS.flatMap((g) => g.items)
      .filter((it) => tr(it.labelKey).toLowerCase().includes(q))
      .slice(0, 4);

    return {
      products: matchedProducts,
      parties: matchedParties,
      sales: matchedSales,
      pages: matchedPages,
    };
  }, [searchQuery, products, parties, sales, tr]);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const activePresetLabel =
    dateRange.preset === 'custom'
      ? `${dateRange.startDate} – ${dateRange.endDate}`
      : DATE_PRESETS.find((d) => d.value === dateRange.preset)?.label ?? 'This Month';

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white dark:bg-[#111922] border-r border-[#E4E7EC] dark:border-slate-800">
      {/* Brand / Business Header */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[#E4E7EC] dark:border-slate-800 px-3.5">
        <Link to="/" className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#087F5B] text-white shadow-xs">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 17l5.5-5.5 3.5 3 7-8" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.5 6.5H20V11" />
            </svg>
          </div>
          {!collapsed || isMobile ? (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold tracking-tight text-[#182230] dark:text-white">
                  ProfitSathi
                </span>
                {state.isDemoMode ? (
                  <span className="rounded bg-[#E7F5EF] dark:bg-emerald-950 px-1.5 py-0.5 text-[10px] font-semibold text-[#065F46] dark:text-emerald-300">
                    DEMO
                  </span>
                ) : null}
              </div>
              <p className="truncate text-[11px] text-[#667085] dark:text-slate-400">
                {activeBusiness.name}
              </p>
            </div>
          ) : null}
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-3" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => {
          const isOpen = collapsed && !isMobile ? true : openGroups[group.id] ?? true;
          return (
            <div key={group.id}>
              {!collapsed || isMobile ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="mb-1 flex w-full items-center justify-between px-2.5 py-1 text-[10.5px] font-semibold tracking-wider text-[#667085] dark:text-slate-400 hover:text-[#182230] dark:hover:text-slate-200"
                >
                  <span>{tr(group.labelKey)}</span>
                  {isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 opacity-70" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 opacity-70" />
                  )}
                </button>
              ) : (
                <div className="my-2 border-t border-[#E4E7EC] dark:border-slate-800" />
              )}

              {isOpen ? (
                <ul className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          end={item.to === '/' || item.to === '/reports'}
                          title={collapsed && !isMobile ? tr(item.labelKey) : undefined}
                          className={({ isActive }) =>
                            `group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                              isActive
                                ? 'bg-[#E7F5EF] text-[#065F46] dark:bg-emerald-950/70 dark:text-emerald-300'
                                : 'text-[#475467] dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 hover:text-[#182230] dark:hover:text-white'
                            } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <Icon
                                className={`h-4 w-4 shrink-0 ${
                                  isActive
                                    ? 'text-[#087F5B] dark:text-emerald-400'
                                    : 'text-[#667085] dark:text-slate-400 group-hover:text-[#182230] dark:group-hover:text-white'
                                }`}
                              />
                              {!collapsed || isMobile ? (
                                <span className="truncate">{tr(item.labelKey)}</span>
                              ) : null}
                            </>
                          )}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          );
        })}
      </nav>

      {/* Sidebar Bottom Quick Action */}
      {!collapsed || isMobile ? (
        <div className="shrink-0 border-t border-[#E4E7EC] dark:border-slate-800 p-3 space-y-2">
          {isMobile ? (
            <button
              type="button"
              onClick={() => setLanguage(settings.language === 'en' ? 'ne' : 'en')}
              className="flex w-full items-center justify-between rounded-xl border border-[#E4E7EC] dark:border-slate-700 px-3 py-2 text-xs font-medium text-[#182230] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#087F5B]" />
                Language / भाषा
              </span>
              <span className="font-semibold text-[#087F5B]">
                {settings.language === 'en' ? 'English' : 'नेपाली'}
              </span>
            </button>
          ) : null}
          <Link
            to="/profit-calculator"
            className="flex items-center justify-between rounded-xl bg-[#087F5B] px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#065F46]"
          >
            <span className="flex items-center gap-2">
              <Calculator className="h-4 w-4" />
              {tr('topbar.calculateProfit')}
            </span>
            <ChevronRight className="h-3.5 w-3.5 opacity-80" />
          </Link>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F6F8FA] dark:bg-[#0B1117] text-[#182230] dark:text-slate-100">
      {/* Desktop Left Sidebar */}
      <aside
        className={`no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-[272px] max-w-[85vw]">{renderSidebarContent(true)}</div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div
        className={`flex min-w-0 flex-1 flex-col transition-all duration-200 ${
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-[256px]'
        }`}
      >
        {/* Top Navigation Bar */}
        <header className="no-print sticky top-0 z-20 flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-3 border-b border-[#E4E7EC] dark:border-slate-800 bg-white/95 dark:bg-[#111922]/95 px-3 sm:px-6 backdrop-blur-sm">
          {/* Left: Mobile Drawer Button + Global Search */}
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder={tr('topbar.searchPlaceholder')}
                className="w-full rounded-xl border border-[#E4E7EC] dark:border-slate-700 bg-[#F6F8FA] dark:bg-[#0B1117] py-1.5 pl-8 sm:pl-9 pr-3 sm:pr-14 text-xs sm:text-sm text-[#182230] dark:text-slate-100 placeholder:text-[#667085] focus:border-[#087F5B] focus:bg-white dark:focus:bg-[#111922] focus:outline-none focus:ring-2 focus:ring-[#087F5B]/15"
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-[#667085] sm:inline-block">
                ⌘K
              </kbd>

              {searchOpen && searchQuery.trim() ? (
                <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-0 sm:top-full z-40 sm:mt-2 max-h-[70vh] sm:max-h-96 overflow-y-auto rounded-2xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] p-2 shadow-dropdown">
                  {searchResults.products.length === 0 &&
                  searchResults.parties.length === 0 &&
                  searchResults.sales.length === 0 &&
                  searchResults.pages.length === 0 ? (
                    <p className="px-3 py-6 text-center text-xs text-[#667085]">
                      No matches found for &ldquo;{searchQuery}&rdquo;
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {searchResults.products.length > 0 ? (
                        <div>
                          <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
                            Products
                          </p>
                          {searchResults.products.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                navigate(`/products/${p.id}`);
                                setSearchOpen(false);
                                setSearchQuery('');
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <span className="font-medium text-[#182230] dark:text-slate-100 truncate">
                                {p.name}{' '}
                                <span className="text-[#667085]">({p.sku})</span>
                              </span>
                              <span className="tabular-nums font-semibold text-[#087F5B]">
                                {formatNPR(p.sellingPrice)}
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {searchResults.sales.length > 0 ? (
                        <div>
                          <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
                            Sales Invoices
                          </p>
                          {searchResults.sales.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                navigate(`/sales/${s.id}`);
                                setSearchOpen(false);
                                setSearchQuery('');
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <span className="font-medium">
                                {s.invoiceNumber} — {s.customerName}
                              </span>
                              <span className="tabular-nums text-[#667085]">
                                {formatNPR(s.totalAmount)}
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {searchResults.parties.length > 0 ? (
                        <div>
                          <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
                            Customers & Suppliers
                          </p>
                          {searchResults.parties.map((pt) => (
                            <button
                              key={pt.id}
                              type="button"
                              onClick={() => {
                                navigate(pt.type === 'supplier' ? '/suppliers' : '/customers');
                                setSearchOpen(false);
                                setSearchQuery('');
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <span className="font-medium">{pt.name}</span>
                              <span className="capitalize text-[#667085]">{pt.type}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {searchResults.pages.length > 0 ? (
                        <div>
                          <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
                            Pages
                          </p>
                          {searchResults.pages.map((pg) => (
                            <button
                              key={pg.to}
                              type="button"
                              onClick={() => {
                                navigate(pg.to);
                                setSearchOpen(false);
                                setSearchQuery('');
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <pg.icon className="h-3.5 w-3.5 text-[#087F5B]" />
                              <span>{tr(pg.labelKey)}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Right Controls: Date Range, Quick Add, Notifications, Theme, Language, Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Global Date Range Selector (Mobile + Desktop) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setDateOpen((o) => !o);
                  setQuickAddOpen(false);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                title={`Date range: ${activePresetLabel}`}
                aria-label="Select date range"
                className="flex items-center gap-1.5 rounded-xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] p-2 md:px-3 md:py-1.5 text-xs font-medium text-[#182230] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Calendar className="h-3.5 w-3.5 text-[#087F5B]" />
                <span className="hidden md:inline">{activePresetLabel}</span>
                <ChevronDown className="hidden md:inline h-3.5 w-3.5 text-[#667085]" />
              </button>

              {dateOpen ? (
                <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full z-40 sm:mt-2 sm:w-72 rounded-2xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] p-3 shadow-dropdown">
                  <p className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                    Date Range
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {DATE_PRESETS.map((p) => (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => {
                          setDateRangePreset(p.value);
                          setDateOpen(false);
                        }}
                        className={`rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                          dateRange.preset === p.value
                            ? 'bg-[#E7F5EF] text-[#065F46] dark:bg-emerald-950 dark:text-emerald-300'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-3 border-t border-[#E4E7EC] dark:border-slate-800 pt-3">
                    <p className="mb-1.5 text-[11px] font-medium text-[#667085]">Custom Range</p>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                        className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-transparent px-2 py-1 text-xs"
                      />
                      <input
                        type="date"
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                        className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-transparent px-2 py-1 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (customStart && customEnd && customStart <= customEnd) {
                          setCustomDateRange(customStart, customEnd);
                          setDateOpen(false);
                        }
                      }}
                      className="mt-2 w-full rounded-lg bg-[#087F5B] py-1.5 text-xs font-medium text-white hover:bg-[#065F46]"
                    >
                      Apply Custom Range
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Quick Add Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setQuickAddOpen((o) => !o);
                  setDateOpen(false);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-[#087F5B] p-2 sm:px-3 sm:py-1.5 text-xs font-semibold text-white hover:bg-[#065F46] shadow-xs"
              >
                <Plus className="h-4 w-4" />
                <span className="hidden sm:inline">{tr('topbar.quickAdd')}</span>
              </button>

              {quickAddOpen ? (
                <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full z-40 sm:mt-2 sm:w-56 rounded-2xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] p-1.5 shadow-dropdown">
                  {[
                    { label: tr('topbar.addProduct'), to: '/products/new', icon: Package },
                    { label: tr('topbar.recordSale'), to: '/sales/new', icon: ShoppingCart },
                    { label: tr('topbar.recordPurchase'), to: '/purchases?new=1', icon: Receipt },
                    { label: tr('topbar.addExpense'), to: '/expenses?new=1', icon: Wallet },
                    { label: tr('topbar.calculateProfit'), to: '/profit-calculator', icon: Calculator },
                  ].map((act) => (
                    <button
                      key={act.to}
                      type="button"
                      onClick={() => {
                        navigate(act.to);
                        setQuickAddOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#182230] dark:text-slate-100 hover:bg-[#E7F5EF] hover:text-[#065F46] dark:hover:bg-emerald-950/60"
                    >
                      <act.icon className="h-4 w-4 text-[#087F5B]" />
                      <span>{act.label}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Notification Center */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setQuickAddOpen(false);
                  setDateOpen(false);
                  setProfileOpen(false);
                }}
                className="relative rounded-xl p-2 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#182230] dark:hover:text-white"
                aria-label="Notifications"
              >
                <Bell className="h-[18px] w-[18px]" />
                {unreadNotificationCount > 0 ? (
                  <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
                    {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full z-40 sm:mt-2 sm:w-96 rounded-2xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] shadow-dropdown overflow-hidden">
                  <div className="flex items-center justify-between border-b border-[#E4E7EC] dark:border-slate-800 px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold">Notifications</p>
                      <p className="text-[11px] text-[#667085]">
                        {unreadNotificationCount} unread alert(s)
                      </p>
                    </div>
                    {unreadNotificationCount > 0 ? (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-xs font-medium text-[#087F5B] hover:underline"
                      >
                        Mark all read
                      </button>
                    ) : null}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#E4E7EC] dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-[#667085]">
                        All caught up! No active alerts right now.
                      </p>
                    ) : (
                      notifications.slice(0, 6).map((n) => {
                        const Icon =
                          n.severity === 'danger'
                            ? AlertCircle
                            : n.severity === 'warning'
                              ? AlertTriangle
                              : Info;
                        const color =
                          n.severity === 'danger'
                            ? 'text-[#DC2626]'
                            : n.severity === 'warning'
                              ? 'text-[#F59E0B]'
                              : 'text-[#2563EB]';
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              markNotificationRead(n.id);
                              navigate(n.linkTo);
                              setNotifOpen(false);
                            }}
                            className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                              !n.read ? 'bg-[#E7F5EF]/30 dark:bg-emerald-950/20' : ''
                            }`}
                          >
                            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#182230] dark:text-slate-100">
                                {n.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#667085] dark:text-slate-400 line-clamp-2">
                                {n.message}
                              </p>
                            </div>
                            {!n.read ? (
                              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#087F5B]" />
                            ) : null}
                          </button>
                        );
                      })
                    )}
                  </div>
                  <div className="border-t border-[#E4E7EC] dark:border-slate-800 p-2 text-center">
                    <Link
                      to="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="block rounded-lg py-1.5 text-xs font-semibold text-[#087F5B] hover:bg-[#E7F5EF]/50"
                    >
                      View all notifications ({notifications.length})
                    </Link>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Language Selector */}
            <button
              type="button"
              onClick={() => setLanguage(settings.language === 'en' ? 'ne' : 'en')}
              className="hidden sm:flex items-center gap-1 rounded-xl border border-[#E4E7EC] dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-[#182230] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              title="Switch English / नेपाली"
            >
              <Globe className="h-3.5 w-3.5 text-[#087F5B]" />
              <span>{settings.language === 'en' ? 'EN' : 'नेपाली'}</span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              className="rounded-xl p-2 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#182230] dark:hover:text-white"
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>

            {/* User Profile & Business Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setQuickAddOpen(false);
                  setNotifOpen(false);
                  setDateOpen(false);
                }}
                className="flex items-center gap-1.5 sm:gap-2 rounded-xl border border-[#E4E7EC] dark:border-slate-700 p-1 sm:py-1 sm:pl-1.5 sm:pr-2.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#087F5B] text-xs font-bold text-white">
                  {(activeBusiness.ownerName || 'KM').slice(0, 2).toUpperCase()}
                </div>
                <span className="hidden xl:block max-w-[110px] truncate text-xs font-medium">
                  {activeBusiness.ownerName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#667085]" />
              </button>

              {profileOpen ? (
                <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full z-40 sm:mt-2 sm:w-64 rounded-2xl border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#111922] p-2 shadow-dropdown">
                  <div className="border-b border-[#E4E7EC] dark:border-slate-800 px-3 py-2.5">
                    <p className="text-xs font-semibold text-[#182230] dark:text-white">
                      {activeBusiness.ownerName}
                    </p>
                    <p className="truncate text-[11px] text-[#667085]">{activeBusiness.email}</p>
                  </div>

                  {state.businesses.length > 1 ? (
                    <div className="border-b border-[#E4E7EC] dark:border-slate-800 py-1.5">
                      <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
                        Switch Business
                      </p>
                      {state.businesses.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            switchBusiness(b.id);
                            setProfileOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <span className="truncate font-medium">{b.name}</span>
                          {b.id === activeBusiness.id ? (
                            <Check className="h-3.5 w-3.5 text-[#087F5B]" />
                          ) : null}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <div className="pt-1.5 space-y-0.5">
                    <Link
                      to="/settings/profile"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Building2 className="h-4 w-4 text-[#667085]" />
                      Business Profile & Settings
                    </Link>
                    <Link
                      to="/onboarding"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Sparkles className="h-4 w-4 text-[#667085]" />
                      Setup Wizard / New Shop
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        navigate('/login');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-3 py-4 sm:p-6 pb-24 lg:pb-6">
          <Outlet />
        </main>

        {/* Mobile Bottom Quick Navigation Bar */}
        <nav
          aria-label="Mobile quick navigation"
          className="no-print fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t border-[#E4E7EC] dark:border-slate-800 bg-white/95 dark:bg-[#111922]/95 px-1 py-1.5 pb-safe backdrop-blur-md lg:hidden"
        >
          {[
            { label: 'Home', to: '/', icon: LayoutDashboard, end: true },
            { label: 'Products', to: '/products', icon: Package, end: false },
            { label: 'Calculator', to: '/profit-calculator', icon: Calculator, end: false },
            { label: 'Sales', to: '/sales', icon: ShoppingCart, end: false },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 rounded-lg px-2.5 py-1 text-[10px] font-medium transition-colors ${
                    isActive
                      ? 'text-[#087F5B] dark:text-emerald-400'
                      : 'text-[#667085] dark:text-slate-400'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-lg px-2.5 py-1 text-[10px] font-medium text-[#667085] dark:text-slate-400"
          >
            <Menu className="h-4 w-4" />
            <span>Menu</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
