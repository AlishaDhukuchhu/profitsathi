import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  SlidersHorizontal,
  Layers,
  Percent,
  Palette,
  Download,
  Upload,
  RotateCcw,
  Plus,
  X,
  Database,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { storageRepository } from '../../lib/storage';
import { safeNum } from '../../lib/format';
import type { AllocationMethod, Language, ThemeMode } from '../../types';
import { Badge, Button, Card, CardHeader, Input, PageHeader, Select } from '../../components/ui/Primitives';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';

export type SettingsTab = 'profile' | 'preferences' | 'categories-units' | 'tax' | 'appearance';

export function SettingsPage({ activeTab }: { activeTab: SettingsTab }) {
  const {
    state,
    activeBusiness,
    settings,
    categories,
    updateBusinessProfile,
    updateSettings,
    createBusiness,
    restoreBackupJson,
    resetDemoData,
    isSupabaseReady,
  } = useApp();
  const toast = useToast();

  // Business Profile state
  const [bizName, setBizName] = useState(activeBusiness.name);
  const [ownerName, setOwnerName] = useState(activeBusiness.ownerName);
  const [bizType, setBizType] = useState(activeBusiness.businessType);
  const [phone, setPhone] = useState(activeBusiness.phone);
  const [email, setEmail] = useState(activeBusiness.email);
  const [address, setAddress] = useState(activeBusiness.address);
  const [pan, setPan] = useState(activeBusiness.panVatNumber ?? '');
  const [logoUrl, setLogoUrl] = useState(activeBusiness.logoUrl ?? '');

  // New Business Modal
  const [newBizOpen, setNewBizOpen] = useState(false);
  const [newBizName, setNewBizName] = useState('');
  const [newBizType, setNewBizType] = useState('Retail Shop');

  // Custom unit input
  const [newUnit, setNewUnit] = useState('');

  // Destructive reset confirm
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const tabs: { id: SettingsTab; label: string; to: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'profile', label: 'Business Profile', to: '/settings/profile', icon: Building2 },
    { id: 'preferences', label: 'Preferences', to: '/settings/preferences', icon: SlidersHorizontal },
    { id: 'categories-units', label: 'Categories & Units', to: '/settings/categories-units', icon: Layers },
    { id: 'tax', label: 'Tax Settings', to: '/settings/tax', icon: Percent },
    { id: 'appearance', label: 'Appearance & Data', to: '/settings/appearance', icon: Palette },
  ];

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateBusinessProfile({
      name: bizName.trim(),
      ownerName: ownerName.trim(),
      businessType: bizType,
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      panVatNumber: pan.trim() || undefined,
      logoUrl: logoUrl.trim() || undefined,
    });
    toast.success('Business profile saved');
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ProfitSathi-Backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Backup JSON downloaded');
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = restoreBackupJson(text);
    if (res.ok) toast.success('Backup restored', res.message);
    else toast.error('Restore failed', res.message);
  };

  const handleSupabaseSync = async () => {
    const res = await storageRepository.syncBusinessSnapshotToSupabase(state);
    if (res.ok) toast.success('Supabase synced', res.message);
    else toast.info('Local Demo Mode', res.message);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Settings"
        subtitle="Configure your shop profile, Nepali defaults, tax rules, appearance, and backups"
        badge={
          <Badge variant={isSupabaseReady ? 'success' : 'info'}>
            <Database className="h-3 w-3" />
            {isSupabaseReady ? 'Supabase Connected' : 'LocalStorage Demo Mode'}
          </Badge>
        }
      />

      {/* Settings Sub-nav */}
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-2 pb-1 sm:pb-0">
        {tabs.map((tb) => {
          const Icon = tb.icon;
          const isActive = activeTab === tb.id;
          return (
            <Link
              key={tb.id}
              to={tb.to}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-[#087F5B] text-white'
                  : 'bg-white dark:bg-[#111922] border border-[#E4E7EC] dark:border-slate-800 text-[#475467] dark:text-slate-300 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tb.label}
            </Link>
          );
        })}
      </div>

      {/* TAB 1: BUSINESS PROFILE */}
      {activeTab === 'profile' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <Card className="xl:col-span-8">
            <CardHeader title="Business Profile" subtitle="Appears on invoices, barcode labels, and financial statements" />
            <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input label="Business Name" required value={bizName} onChange={(e) => setBizName(e.target.value)} />
                <Input label="Owner Name" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
                <Input label="Business Type" value={bizType} onChange={(e) => setBizType(e.target.value)} />
                <Input label="PAN / VAT Number" value={pan} onChange={(e) => setPan(e.target.value)} placeholder="e.g., 608492317" />
                <Input label="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                <div className="sm:col-span-2">
                  <Input label="Shop Address" value={address} onChange={(e) => setAddress(e.target.value)} />
                </div>
                <div className="sm:col-span-2">
                  <Input label="Business Logo URL (Optional)" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} />
                </div>
              </div>
              <Button type="submit">Save Business Profile</Button>
            </form>
          </Card>

          <Card className="xl:col-span-4 space-y-4 h-fit">
            <CardHeader title="Multi-Business & Cloud Sync" subtitle="Manage multiple shops under one account" />
            <div className="space-y-2 text-xs">
              <p className="text-[#667085]">Active businesses: <strong>{state.businesses.length}</strong></p>
              <Button size="sm" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setNewBizOpen(true)} className="w-full">
                Create Additional Business
              </Button>
              <Button size="sm" variant="outline" leftIcon={<Database className="h-3.5 w-3.5" />} onClick={handleSupabaseSync} className="w-full">
                Test Supabase Sync
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      {/* TAB 2: GENERAL & FINANCIAL PREFERENCES */}
      {activeTab === 'preferences' ? (
        <Card className="max-w-3xl space-y-5">
          <CardHeader title="General & Financial Preferences" subtitle="Controls calculation defaults, alerts, and invoice numbering" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Currency" value="NPR (Rs.)" disabled />
            <Select
              label="Interface Language"
              value={settings.language}
              onChange={(e) => {
                updateSettings({ language: e.target.value as Language });
                toast.success('Language updated');
              }}
            >
              <option value="en">English</option>
              <option value="ne">नेपाली (Nepali)</option>
            </Select>
            <Select
              label="Date Format"
              value={settings.dateFormat}
              onChange={(e) => updateSettings({ dateFormat: e.target.value as typeof settings.dateFormat })}
            >
              <option value="MMM DD, YYYY">Dec 28, 2026</option>
              <option value="YYYY-MM-DD">2026-12-28</option>
              <option value="DD/MM/YYYY">28/12/2026</option>
            </Select>
            <Select
              label="Financial Year Starts"
              value={String(settings.financialYearStartMonth)}
              onChange={(e) => updateSettings({ financialYearStartMonth: safeNum(e.target.value, 7) })}
            >
              <option value="7">July / Shrawan (Nepal FY)</option>
              <option value="1">January</option>
              <option value="4">April</option>
            </Select>
            <Input
              label="Default Target Profit Margin (%)"
              type="number"
              min="1"
              max="95"
              suffixText="%"
              value={settings.defaultProfitMargin}
              onChange={(e) => updateSettings({ defaultProfitMargin: Math.min(95, Math.max(1, safeNum(e.target.value, 20))) })}
            />
            <Input
              label="Low-Margin Warning Threshold (%)"
              type="number"
              min="1"
              max="50"
              suffixText="%"
              value={settings.lowMarginThreshold}
              onChange={(e) => updateSettings({ lowMarginThreshold: Math.min(50, Math.max(1, safeNum(e.target.value, 12))) })}
            />
            <Select
              label="Default Overhead Allocation Method"
              value={settings.defaultAllocationMethod}
              onChange={(e) => updateSettings({ defaultAllocationMethod: e.target.value as AllocationMethod })}
            >
              <option value="revenue_contribution">Revenue Contribution</option>
              <option value="expected_units">Expected Units Sold</option>
              <option value="actual_units">Actual Units Sold</option>
              <option value="purchase_value">Purchase Value</option>
            </Select>
            <Input label="Inventory Costing Method" value="Weighted Average Cost" disabled />
            <Input
              label="Sales Invoice Prefix"
              value={settings.invoicePrefix}
              onChange={(e) => updateSettings({ invoicePrefix: e.target.value })}
            />
            <Input
              label="Next Invoice Number"
              type="number"
              min="1"
              value={settings.nextInvoiceNumber}
              onChange={(e) => updateSettings({ nextInvoiceNumber: Math.max(1, safeNum(e.target.value, 1001)) })}
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-xl bg-[#F6F8FA] dark:bg-slate-900/60 p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={settings.allowBackorder}
              onChange={(e) => updateSettings({ allowBackorder: e.target.checked })}
              className="mt-0.5"
            />
            <span>
              <strong>Allow backorder sales (exceeding available stock)</strong>
              <span className="block text-[11px] text-[#667085]">
                Off by default to prevent accidental negative inventory counts.
              </span>
            </span>
          </label>
        </Card>
      ) : null}

      {/* TAB 3: CATEGORIES & UNITS */}
      {activeTab === 'categories-units' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Measurement Units"
              subtitle="Units available when adding products (Piece, Box, Packet, Bottle, Kg, Litre, Dozen, Custom)"
            />
            <div className="mt-4 flex flex-wrap gap-2">
              {settings.customUnits.map((unit) => (
                <span
                  key={unit}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E7EC] dark:border-slate-700 bg-[#F6F8FA] dark:bg-slate-900 px-3 py-1 text-xs font-medium"
                >
                  {unit}
                  {settings.customUnits.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        updateSettings({
                          customUnits: settings.customUnits.filter((u) => u !== unit),
                        })
                      }
                      className="text-[#667085] hover:text-[#DC2626]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  ) : null}
                </span>
              ))}
            </div>
            <div className="mt-4 flex flex-col sm:flex-row gap-2">
              <Input
                placeholder="Add custom unit (e.g., Sack, Strip, Crate)"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
              />
              <Button
                onClick={() => {
                  const trimmed = newUnit.trim();
                  if (!trimmed || settings.customUnits.includes(trimmed)) return;
                  updateSettings({ customUnits: [...settings.customUnits, trimmed] });
                  setNewUnit('');
                  toast.success('Unit added', trimmed);
                }}
              >
                Add
              </Button>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Product Categories"
              subtitle={`Currently managing ${categories.length} categories`}
              action={
                <Link to="/categories">
                  <Button size="xs" variant="secondary">Manage Categories →</Button>
                </Link>
              }
            />
            <div className="mt-4 space-y-2">
              {categories.map((c) => (
                <div key={c.id} className="flex items-center gap-2.5 rounded-lg border border-[#E4E7EC] dark:border-slate-800 px-3 py-2 text-xs">
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="font-semibold">{c.name}</span>
                  <span className="text-[#667085] truncate">{c.description}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}

      {/* TAB 4: TAX SETTINGS */}
      {activeTab === 'tax' ? (
        <Card className="max-w-2xl space-y-4">
          <CardHeader
            title="Tax & VAT Settings (Nepal)"
            subtitle="Separates recoverable VAT cleanly from product landed costs and revenue"
          />
          <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={settings.taxEnabled}
              onChange={(e) => updateSettings({ taxEnabled: e.target.checked })}
            />
            Enable Tax / VAT on new Sales Invoices
          </label>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Default Tax / VAT Rate"
              type="number"
              min="0"
              max="50"
              suffixText="%"
              value={settings.defaultTaxRate}
              onChange={(e) => updateSettings({ defaultTaxRate: Math.max(0, safeNum(e.target.value, 13)) })}
            />
            <Select
              label="Pricing Mode"
              value={settings.taxInclusivePricing ? 'inclusive' : 'exclusive'}
              onChange={(e) => updateSettings({ taxInclusivePricing: e.target.value === 'inclusive' })}
            >
              <option value="exclusive">Tax-Exclusive (Add VAT on top of price)</option>
              <option value="inclusive">Tax-Inclusive (Price already includes VAT)</option>
            </Select>
          </div>
          <label className="flex items-start gap-2.5 rounded-xl bg-[#F6F8FA] dark:bg-slate-900/60 p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={settings.taxRecoverableByDefault}
              onChange={(e) => updateSettings({ taxRecoverableByDefault: e.target.checked })}
              className="mt-0.5"
            />
            <span>
              <strong>Separate recoverable VAT from revenue and product cost</strong>
              <span className="block text-[11px] text-[#667085]">
                Recommended for VAT-registered businesses: collected VAT is tracked as a tax liability rather than fake profit.
              </span>
            </span>
          </label>
        </Card>
      ) : null}

      {/* TAB 5: APPEARANCE & DATA MANAGEMENT */}
      {activeTab === 'appearance' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Theme & Appearance" subtitle="Choose light mode, dark mode, or follow your device" />
            <div className="mt-4 grid grid-cols-1 min-[380px]:grid-cols-3 gap-2.5 sm:gap-3">
              {(
                [
                  ['light', 'Light Mode', Sun],
                  ['dark', 'Dark Mode', Moon],
                  ['system', 'System', Monitor],
                ] as [ThemeMode, string, React.ComponentType<{ className?: string }>][]
              ).map(([mode, label, Icon]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    updateSettings({ theme: mode });
                    toast.info(`Theme switched to ${label}`);
                  }}
                  className={`flex flex-col items-center gap-2 rounded-2xl border p-4 text-xs font-semibold transition-colors ${
                    settings.theme === mode
                      ? 'border-[#087F5B] bg-[#E7F5EF] text-[#065F46] dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'border-[#E4E7EC] dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {label}
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Data Backup, Restore & Demo Reset"
              subtitle="Download a complete JSON snapshot or reset back to Kathmandu Mart demo data"
            />
            <div className="mt-4 space-y-3">
              <Button variant="outline" className="w-full justify-start" leftIcon={<Download className="h-4 w-4 text-[#087F5B]" />} onClick={handleDownloadBackup}>
                Backup Complete Business Data (JSON)
              </Button>
              <label className="flex w-full cursor-pointer items-center gap-2 rounded-lg border border-[#E4E7EC] dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800">
                <Upload className="h-4 w-4 text-[#2563EB]" />
                <span>Restore Backup from JSON File</span>
                <input type="file" accept=".json" onChange={handleRestoreBackup} className="hidden" />
              </label>
              <div className="border-t border-[#E4E7EC] dark:border-slate-800 pt-3">
                <Button
                  variant="danger"
                  className="w-full justify-start"
                  leftIcon={<RotateCcw className="h-4 w-4" />}
                  onClick={() => setResetConfirmOpen(true)}
                >
                  Reset Demo Data (Kathmandu Mart)
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {/* Create Business Modal */}
      <Modal open={newBizOpen} onClose={() => setNewBizOpen(false)} title="Create New Business" size="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newBizName.trim()) return;
            createBusiness({
              name: newBizName.trim(),
              ownerName: activeBusiness.ownerName,
              businessType: newBizType,
              phone: activeBusiness.phone,
              email: activeBusiness.email,
              address: 'Kathmandu, Nepal',
            });
            setNewBizName('');
            setNewBizOpen(false);
            toast.success('New business created & switched');
          }}
          className="space-y-4"
        >
          <Input label="Business Name" required value={newBizName} onChange={(e) => setNewBizName(e.target.value)} placeholder="e.g., Pokhara Cosmetics Corner" />
          <Input label="Business Type" value={newBizType} onChange={(e) => setNewBizType(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNewBizOpen(false)}>Cancel</Button>
            <Button type="submit">Create Business</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          resetDemoData();
          toast.success('Demo data reset', 'Restored original Kathmandu Mart 6-month dataset.');
        }}
        title="Reset All Data to Demo State?"
        description="This will erase any unsaved local changes and restore the fresh Kathmandu Mart demo dataset. Download a JSON backup first if you want to keep your current records."
        confirmLabel="Yes, Reset Demo Data"
      />
    </div>
  );
}
