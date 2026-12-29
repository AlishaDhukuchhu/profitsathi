import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { ToastProvider } from './context/ToastContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { AppLayout } from './components/layout/AppLayout';
import { Skeleton } from './components/ui/Primitives';

// Eagerly loaded primary entry route
import { DashboardPage } from './pages/DashboardPage';

// Lazy-loaded routes for optimal initial bundle size & fast INP/LCP
const LoginPage = lazy(() => import('./pages/auth/AuthPages').then((m) => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import('./pages/auth/AuthPages').then((m) => ({ default: m.SignupPage })));
const ForgotPasswordPage = lazy(() => import('./pages/auth/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./pages/auth/AuthPages').then((m) => ({ default: m.ResetPasswordPage })));
const OnboardingPage = lazy(() => import('./pages/auth/OnboardingPage').then((m) => ({ default: m.OnboardingPage })));

const SmartInsightsPage = lazy(() => import('./pages/insights/SmartInsightsPage').then((m) => ({ default: m.SmartInsightsPage })));

const ProductsPage = lazy(() => import('./pages/products/ProductsPage').then((m) => ({ default: m.ProductsPage })));
const ProductFormPage = lazy(() => import('./pages/products/ProductFormPage').then((m) => ({ default: m.ProductFormPage })));
const ProductDetailPage = lazy(() => import('./pages/products/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage })));
const CategoriesPage = lazy(() => import('./pages/products/CategoriesPage').then((m) => ({ default: m.CategoriesPage })));

const ProfitCalculatorPage = lazy(() => import('./pages/profitability/ProfitCalculatorPage').then((m) => ({ default: m.ProfitCalculatorPage })));
const HiddenCostsPage = lazy(() => import('./pages/profitability/HiddenCostsPage').then((m) => ({ default: m.HiddenCostsPage })));
const ProductProfitabilityPage = lazy(() => import('./pages/profitability/ProductProfitabilityPage').then((m) => ({ default: m.ProductProfitabilityPage })));
const SmartPricingPage = lazy(() => import('./pages/profitability/SmartPricingPage').then((m) => ({ default: m.SmartPricingPage })));
const BreakEvenPage = lazy(() => import('./pages/profitability/BreakEvenPage').then((m) => ({ default: m.BreakEvenPage })));
const CostAllocationPage = lazy(() => import('./pages/profitability/CostAllocationPage').then((m) => ({ default: m.CostAllocationPage })));
const WhatIfSimulatorPage = lazy(() => import('./pages/profitability/WhatIfSimulatorPage').then((m) => ({ default: m.WhatIfSimulatorPage })));

const InventoryPage = lazy(() => import('./pages/business/InventoryPage').then((m) => ({ default: m.InventoryPage })));
const SalesPage = lazy(() => import('./pages/business/SalesPage').then((m) => ({ default: m.SalesPage })));
const CreateSalePage = lazy(() => import('./pages/business/CreateSalePage').then((m) => ({ default: m.CreateSalePage })));
const SaleDetailPage = lazy(() => import('./pages/business/SaleDetailPage').then((m) => ({ default: m.SaleDetailPage })));
const PurchasesPage = lazy(() => import('./pages/business/PurchasesPage').then((m) => ({ default: m.PurchasesPage })));
const ExpensesPage = lazy(() => import('./pages/business/ExpensesPage').then((m) => ({ default: m.ExpensesPage })));
const OtherIncomePage = lazy(() => import('./pages/business/OtherIncomePage').then((m) => ({ default: m.OtherIncomePage })));
const PartiesPage = lazy(() => import('./pages/business/PartiesPage').then((m) => ({ default: m.PartiesPage })));

const ReportsCenterPage = lazy(() => import('./pages/reports/ReportsCenterPage').then((m) => ({ default: m.ReportsCenterPage })));
const ProfitLossPage = lazy(() => import('./pages/reports/ProfitLossPage').then((m) => ({ default: m.ProfitLossPage })));
const ReportDetailPage = lazy(() => import('./pages/reports/ReportDetailPage').then((m) => ({ default: m.ReportDetailPage })));

const ImportExportPage = lazy(() => import('./pages/tools/ImportExportPage').then((m) => ({ default: m.ImportExportPage })));
const BarcodeGeneratorPage = lazy(() => import('./pages/tools/BarcodeGeneratorPage').then((m) => ({ default: m.BarcodeGeneratorPage })));
const NotificationsPage = lazy(() => import('./pages/notifications/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));

function PageLoader() {
  return (
    <div className="space-y-5 p-2">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

function ProtectedShell() {
  const { state } = useApp();
  if (!state.isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <AppLayout />;
}

export function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppProvider>
          <BrowserRouter>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                {/* Auth & Onboarding Routes */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/onboarding" element={<OnboardingPage />} />

                {/* Authenticated Main SaaS Workspace */}
                <Route element={<ProtectedShell />}>
                  {/* Overview */}
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/insights" element={<SmartInsightsPage />} />

                  {/* Product Management */}
                  <Route path="/products" element={<ProductsPage />} />
                  <Route path="/products/new" element={<ProductFormPage />} />
                  <Route path="/products/:id" element={<ProductDetailPage />} />
                  <Route path="/products/:id/edit" element={<ProductFormPage />} />
                  <Route path="/categories" element={<CategoriesPage />} />
                  <Route path="/inventory" element={<InventoryPage />} />
                  <Route path="/suppliers" element={<PartiesPage defaultRole="supplier" />} />

                  {/* Profitability */}
                  <Route path="/profit-calculator" element={<ProfitCalculatorPage />} />
                  <Route path="/hidden-costs" element={<HiddenCostsPage />} />
                  <Route path="/product-profitability" element={<ProductProfitabilityPage />} />
                  <Route path="/smart-pricing" element={<SmartPricingPage />} />
                  <Route path="/break-even" element={<BreakEvenPage />} />
                  <Route path="/cost-allocation" element={<CostAllocationPage />} />
                  <Route path="/what-if" element={<WhatIfSimulatorPage />} />

                  {/* Business */}
                  <Route path="/sales" element={<SalesPage />} />
                  <Route path="/sales/new" element={<CreateSalePage />} />
                  <Route path="/sales/:id" element={<SaleDetailPage />} />
                  <Route path="/purchases" element={<PurchasesPage />} />
                  <Route path="/expenses" element={<ExpensesPage />} />
                  <Route path="/other-income" element={<OtherIncomePage />} />
                  <Route path="/customers" element={<PartiesPage defaultRole="customer" />} />

                  {/* Reports */}
                  <Route path="/reports" element={<ReportsCenterPage />} />
                  <Route path="/reports/profit-loss" element={<ProfitLossPage />} />
                  <Route path="/reports/product-performance" element={<ReportDetailPage forcedSlug="product-performance" />} />
                  <Route path="/reports/sales" element={<ReportDetailPage forcedSlug="sales" />} />
                  <Route path="/reports/expenses" element={<ReportDetailPage forcedSlug="expenses" />} />
                  <Route path="/reports/inventory" element={<ReportDetailPage forcedSlug="inventory" />} />
                  <Route path="/reports/:reportType" element={<ReportDetailPage />} />

                  {/* Tools */}
                  <Route path="/tools/import-export" element={<ImportExportPage />} />
                  <Route path="/tools/barcode-generator" element={<BarcodeGeneratorPage />} />

                  {/* Notifications */}
                  <Route path="/notifications" element={<NotificationsPage />} />

                  {/* Settings */}
                  <Route path="/settings" element={<Navigate to="/settings/profile" replace />} />
                  <Route path="/settings/profile" element={<SettingsPage activeTab="profile" />} />
                  <Route path="/settings/preferences" element={<SettingsPage activeTab="preferences" />} />
                  <Route path="/settings/categories-units" element={<SettingsPage activeTab="categories-units" />} />
                  <Route path="/settings/tax" element={<SettingsPage activeTab="tax" />} />
                  <Route path="/settings/appearance" element={<SettingsPage activeTab="appearance" />} />
                </Route>

                {/* Catch-all */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AppProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
