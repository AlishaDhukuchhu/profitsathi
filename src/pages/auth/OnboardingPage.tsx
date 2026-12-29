import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ArrowRight, ArrowLeft, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { safeNum } from '../../lib/format';
import type { Language } from '../../types';
import { Button, Card, Input, Select } from '../../components/ui/Primitives';

const STEPS = [
  '1. Business Info',
  '2. Monthly Expenses',
  '3. Preferences',
  '4. First Product',
];

export function OnboardingPage() {
  const { activeBusiness, settings, completeOnboarding, exploreDemoBusiness } = useApp();
  const navigate = useNavigate();
  const toast = useToast();

  const [step, setStep] = useState(0);

  // Step 1
  const [bizName, setBizName] = useState(activeBusiness.name);
  const [ownerName, setOwnerName] = useState(activeBusiness.ownerName);
  const [businessType, setBusinessType] = useState(activeBusiness.businessType || 'Retail Shop');
  const [phone, setPhone] = useState(activeBusiness.phone || '');
  const [email, setEmail] = useState(activeBusiness.email || '');
  const [address, setAddress] = useState(activeBusiness.address || 'Kathmandu, Nepal');
  const [logoUrl, setLogoUrl] = useState(activeBusiness.logoUrl || '');

  // Step 2: Monthly Overheads
  const [rent, setRent] = useState('20000');
  const [electricity, setElectricity] = useState('3000');
  const [internet, setInternet] = useState('1500');
  const [salary, setSalary] = useState('18000');
  const [transport, setTransport] = useState('2500');
  const [otherExp, setOtherExp] = useState('1500');

  // Step 3: Preferences
  const [language, setLanguage] = useState<Language>(settings.language);
  const [fyStart, setFyStart] = useState(String(settings.financialYearStartMonth));
  const [taxEnabled, setTaxEnabled] = useState(settings.taxEnabled);
  const [targetMargin, setTargetMargin] = useState(String(settings.defaultProfitMargin));

  // Step 4: First Product
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('SKU-1001');
  const [prodPurchase, setProdPurchase] = useState('500');
  const [prodSelling, setProdSelling] = useState('650');
  const [prodStock, setProdStock] = useState('20');
  const [prodUnit, setProdUnit] = useState('Piece');

  const handleFinish = (skipProduct = false) => {
    completeOnboarding({
      business: {
        name: bizName.trim() || 'My Shop',
        ownerName: ownerName.trim() || 'Owner',
        businessType,
        phone,
        email,
        address,
        logoUrl: logoUrl.trim() || undefined,
      },
      monthlyExpenses: [
        { name: 'Monthly Shop Rent', category: 'Rent', amount: safeNum(rent, 0) },
        { name: 'Electricity Bill', category: 'Electricity', amount: safeNum(electricity, 0) },
        { name: 'Internet Connection', category: 'Internet', amount: safeNum(internet, 0) },
        { name: 'Employee Salaries', category: 'Salary', amount: safeNum(salary, 0) },
        { name: 'Monthly Transportation', category: 'Transportation', amount: safeNum(transport, 0) },
        { name: 'Other Recurring Expenses', category: 'Other', amount: safeNum(otherExp, 0) },
      ],
      settingsPatch: {
        currency: 'NPR',
        language,
        financialYearStartMonth: safeNum(fyStart, 7),
        taxEnabled,
        defaultProfitMargin: Math.min(95, Math.max(1, safeNum(targetMargin, 20))),
      },
      firstProduct:
        !skipProduct && prodName.trim()
          ? {
              name: prodName.trim(),
              sku: prodSku.trim(),
              purchasePrice: safeNum(prodPurchase, 0),
              sellingPrice: safeNum(prodSelling, 0),
              openingStock: safeNum(prodStock, 0),
              unit: prodUnit,
            }
          : undefined,
    });
    toast.success('Shop setup complete!', 'Welcome to your ProfitSathi dashboard.');
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#F6F8FA] dark:bg-[#0B1117] py-10 px-4">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#087F5B]">
              ProfitSathi Onboarding
            </p>
            <h1 className="text-2xl font-bold text-[#182230] dark:text-white">
              Set up your business in 4 easy steps
            </h1>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            onClick={() => {
              exploreDemoBusiness();
              toast.success('Switched to Kathmandu Mart Demo');
              navigate('/');
            }}
          >
            Explore Demo Business
          </Button>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                idx === step
                  ? 'border-[#087F5B] bg-[#E7F5EF] text-[#065F46] dark:bg-emerald-950/60 dark:text-emerald-300'
                  : idx < step
                    ? 'border-emerald-200 bg-white dark:bg-[#111922] text-[#087F5B]'
                    : 'border-[#E4E7EC] dark:border-slate-800 bg-white dark:bg-[#111922] text-[#667085]'
              }`}
            >
              <span className="flex items-center gap-1">
                {idx < step ? <Check className="h-3.5 w-3.5" /> : null}
                <span className="truncate">{label}</span>
              </span>
            </button>
          ))}
        </div>

        <Card padding="lg">
          {step === 0 ? (
            <div className="space-y-4">
              <h2 className="text-base font-bold">Step 1: Business Information</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input label="Business Name" required value={bizName} onChange={(e) => setBizName(e.target.value)} />
                <Input label="Owner Name" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
                <Select label="Business Type" value={businessType} onChange={(e) => setBusinessType(e.target.value)}>
                  <option>Grocery Shop</option>
                  <option>Clothing Retailer</option>
                  <option>Cosmetics Shop</option>
                  <option>Electronics Store</option>
                  <option>Small Wholesaler</option>
                  <option>Retail Shop</option>
                  <option>Online Seller</option>
                  <option>Stationery Shop</option>
                  <option>Home-based Business</option>
                </Select>
                <Input label="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+977-98XXXXXXXX" />
                <Input label="Business Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
                <div className="sm:col-span-2">
                  <Input label="Business Logo URL (Optional)" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." />
                </div>
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-4">
              <h2 className="text-base font-bold">Step 2: Monthly Business Expenses (Optional)</h2>
              <p className="text-xs text-[#667085]">
                Knowing your monthly fixed costs helps ProfitSathi calculate break-even points and real product profit.
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input label="Monthly Rent" type="number" min="0" prefixText="Rs." value={rent} onChange={(e) => setRent(e.target.value)} />
                <Input label="Electricity" type="number" min="0" prefixText="Rs." value={electricity} onChange={(e) => setElectricity(e.target.value)} />
                <Input label="Internet" type="number" min="0" prefixText="Rs." value={internet} onChange={(e) => setInternet(e.target.value)} />
                <Input label="Employee Salaries" type="number" min="0" prefixText="Rs." value={salary} onChange={(e) => setSalary(e.target.value)} />
                <Input label="Transportation" type="number" min="0" prefixText="Rs." value={transport} onChange={(e) => setTransport(e.target.value)} />
                <Input label="Other Recurring Expenses" type="number" min="0" prefixText="Rs." value={otherExp} onChange={(e) => setOtherExp(e.target.value)} />
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-4">
              <h2 className="text-base font-bold">Step 3: Business Preferences</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input label="Currency" value="NPR (Rs.)" disabled />
                <Select label="Language" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
                  <option value="en">English</option>
                  <option value="ne">नेपाली (Nepali)</option>
                </Select>
                <Select label="Financial Year Starts" value={fyStart} onChange={(e) => setFyStart(e.target.value)}>
                  <option value="7">July / Shrawan (Nepal Standard)</option>
                  <option value="1">January</option>
                  <option value="4">April</option>
                </Select>
                <Input
                  label="Default Profit Margin Target"
                  type="number"
                  min="1"
                  max="95"
                  suffixText="%"
                  value={targetMargin}
                  onChange={(e) => setTargetMargin(e.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 text-xs pt-2 cursor-pointer">
                <input type="checkbox" checked={taxEnabled} onChange={(e) => setTaxEnabled(e.target.checked)} />
                Enable VAT / Tax calculation (13% Nepal default) on invoices
              </label>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-4">
              <h2 className="text-base font-bold">Step 4: Add Your First Product (Optional)</h2>
              <p className="text-xs text-[#667085]">
                Add one product now or skip and add products later from the Products page.
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Input label="Product Name" value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder="e.g., Basmati Rice 5kg" />
                </div>
                <Input label="SKU" value={prodSku} onChange={(e) => setProdSku(e.target.value)} />
                <Select label="Unit" value={prodUnit} onChange={(e) => setProdUnit(e.target.value)}>
                  {settings.customUnits.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </Select>
                <Input label="Purchase Price" type="number" min="0" prefixText="Rs." value={prodPurchase} onChange={(e) => setProdPurchase(e.target.value)} />
                <Input label="Selling Price" type="number" min="0" prefixText="Rs." value={prodSelling} onChange={(e) => setProdSelling(e.target.value)} />
                <Input label="Opening Stock" type="number" min="0" value={prodStock} onChange={(e) => setProdStock(e.target.value)} />
              </div>
            </div>
          ) : null}

          {/* Footer Navigation */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E7EC] dark:border-slate-800 pt-4">
            <Button
              variant="outline"
              disabled={step === 0}
              leftIcon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              Back
            </Button>

            <div className="flex items-center gap-2">
              {step > 0 && step < 3 ? (
                <Button variant="ghost" onClick={() => setStep((s) => s + 1)}>
                  Skip Step
                </Button>
              ) : null}
              {step < 3 ? (
                <Button rightIcon={<ArrowRight className="h-4 w-4" />} onClick={() => setStep((s) => s + 1)}>
                  Continue
                </Button>
              ) : (
                <>
                  <Button variant="outline" onClick={() => handleFinish(true)}>
                    Skip &amp; Finish
                  </Button>
                  <Button onClick={() => handleFinish(false)}>
                    Finish Setup
                  </Button>
                </>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
