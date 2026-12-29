import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { Plus, Search, Pencil, Trash2, Download, Repeat, Info, PieChart } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { formatDateStr, formatNPR, safeNum } from '../../lib/format';
import { exportToExcel } from '../../lib/export';
import type { Expense, ExpenseCategoryName, PaymentMethod } from '../../types';
import { Badge, Button, Card, CardHeader, Input, PageHeader, Select } from '../../components/ui/Primitives';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';

const EXPENSE_CATEGORIES: ExpenseCategoryName[] = [
  'Rent',
  'Transportation',
  'Packaging',
  'Electricity',
  'Internet',
  'Salary',
  'Marketing',
  'Delivery',
  'Maintenance',
  'Storage',
  'Payment Fees',
  'Wastage & Damage',
  'Marketplace Commission',
  'Other',
];

export function ExpensesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { expenses, products, settings, addExpense, updateExpense, deleteExpense } = useApp();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExpenseCategoryName>('Rent');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [vendor, setVendor] = useState('');
  const [receiptName, setReceiptName] = useState('');
  const [description, setDescription] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [nextDueDate, setNextDueDate] = useState('');
  const [expenseType, setExpenseType] = useState<'direct' | 'indirect'>('indirect');
  const [costBehavior, setCostBehavior] = useState<'fixed' | 'variable' | 'one_time'>('fixed');
  const [associatedProductId, setAssociatedProductId] = useState('');
  const [includedInInventoryCost, setIncludedInInventoryCost] = useState(false);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openCreate();
      setSearchParams({});
    }
  }, [searchParams, setSearchParams]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory('Transportation');
    setAmount('');
    setDate(new Date().toISOString().slice(0, 10));
    setPaymentMethod('cash');
    setVendor('');
    setReceiptName('');
    setDescription('');
    setIsRecurring(false);
    setNextDueDate('');
    setExpenseType('indirect');
    setCostBehavior('variable');
    setAssociatedProductId('');
    setIncludedInInventoryCost(false);
    setModalOpen(true);
  };

  const openEdit = (e: Expense) => {
    setEditing(e);
    setName(e.name);
    setCategory(e.category);
    setAmount(String(e.amount));
    setDate(e.date);
    setPaymentMethod(e.paymentMethod);
    setVendor(e.vendor ?? '');
    setReceiptName(e.receiptName ?? '');
    setDescription(e.description ?? '');
    setIsRecurring(e.isRecurring);
    setNextDueDate(e.nextDueDate ?? '');
    setExpenseType(e.expenseType);
    setCostBehavior(e.costBehavior);
    setAssociatedProductId(e.associatedProductId ?? '');
    setIncludedInInventoryCost(e.includedInInventoryCost);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = safeNum(amount, -1);
    if (!name.trim() || numAmt <= 0) {
      toast.error('Enter a valid expense name and positive amount');
      return;
    }
    const payload = {
      name: name.trim(),
      category,
      amount: numAmt,
      date,
      paymentMethod,
      vendor: vendor.trim() || undefined,
      receiptName: receiptName.trim() || undefined,
      description: description.trim() || undefined,
      isRecurring,
      recurringFrequency: isRecurring ? ('monthly' as const) : undefined,
      nextDueDate: isRecurring && nextDueDate ? nextDueDate : undefined,
      expenseType,
      costBehavior,
      associatedProductId: associatedProductId || undefined,
      includedInInventoryCost,
    };

    if (editing) {
      updateExpense(editing.id, payload);
      toast.success('Expense updated');
    } else {
      addExpense(payload);
      toast.success('Expense recorded', `${payload.name} — ${formatNPR(payload.amount)}`);
    }
    setModalOpen(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (catFilter !== 'all' && e.category !== catFilter) return false;
      if (q && !e.name.toLowerCase().includes(q) && !(e.vendor ?? '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [expenses, search, catFilter]);

  const operatingTotal = useMemo(
    () => filtered.filter((e) => !e.includedInInventoryCost).reduce((a, b) => a + b.amount, 0),
    [filtered]
  );

  // Monthly Expense Comparison Chart
  const monthlyChart = useMemo(() => {
    const map = new Map<string, { key: string; month: string; amount: number }>();
    for (const e of expenses) {
      if (e.includedInInventoryCost) continue;
      const d = parseISO(e.date);
      const key = format(d, 'yyyy-MM');
      const cur = map.get(key) ?? { key, month: format(d, 'MMM yy'), amount: 0 };
      cur.amount += e.amount;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [expenses]);

  const recurringTemplates = useMemo(() => {
    const seen = new Set<string>();
    return expenses
      .filter((e) => e.isRecurring)
      .filter((e) => {
        if (seen.has(e.name)) return false;
        seen.add(e.name);
        return true;
      });
  }, [expenses]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expense Management"
        subtitle="Track shop rent, electricity, salaries, delivery, and packaging without double-counting purchase landed costs"
        actions={
          <>
            <Link to="/cost-allocation">
              <Button variant="outline" size="sm" leftIcon={<PieChart className="h-4 w-4" />}>
                Allocate to Products
              </Button>
            </Link>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => {
                exportToExcel(
                  filtered.map((e) => ({
                    Date: e.date,
                    Expense: e.name,
                    Category: e.category,
                    Amount: e.amount,
                    Vendor: e.vendor ?? '',
                    Type: e.expenseType,
                    Recurring: e.isRecurring ? 'Yes' : 'No',
                    'In Inventory Cost': e.includedInInventoryCost ? 'Yes (Excluded from OpEx)' : 'No',
                  })),
                  'ProfitSathi-Expenses',
                  'Expenses'
                );
                toast.success('Expenses exported to Excel');
              }}
            >
              Export Excel
            </Button>
            <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Add Expense
            </Button>
          </>
        }
      />

      {/* Charts & Recurring Templates */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader
            title="Monthly Operating Expenses Trend"
            subtitle={`Filtered P&L Operating Expenses: ${formatNPR(operatingTotal)}`}
          />
          <div className="mt-4 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" opacity={0.6} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#667085' }} />
                <YAxis tick={{ fontSize: 11, fill: '#667085' }} tickFormatter={(v) => formatNPR(v, { compact: true })} />
                <RechartsTooltip formatter={(v: number) => [formatNPR(v), 'Operating Expenses']} />
                <Bar dataKey="amount" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader
            title="Recurring Expense Templates"
            subtitle="Quickly record recurring monthly bills in one click"
          />
          <div className="mt-3 space-y-2 text-xs">
            {recurringTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E4E7EC] dark:border-slate-800 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold flex items-center gap-1.5">
                    <Repeat className="h-3.5 w-3.5 text-[#087F5B]" />
                    {tpl.name}
                  </p>
                  <p className="text-[11px] text-[#667085]">
                    {tpl.category} • {formatNPR(tpl.amount)}
                  </p>
                </div>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    addExpense({
                      name: tpl.name,
                      category: tpl.category,
                      amount: tpl.amount,
                      date: new Date().toISOString().slice(0, 10),
                      paymentMethod: tpl.paymentMethod,
                      vendor: tpl.vendor,
                      description: tpl.description,
                      isRecurring: true,
                      recurringFrequency: 'monthly',
                      expenseType: tpl.expenseType,
                      costBehavior: tpl.costBehavior,
                      includedInInventoryCost: false,
                    });
                    toast.success('Recurring bill recorded', `${tpl.name} (${formatNPR(tpl.amount)}) added for today.`);
                  }}
                >
                  Log Today
                </Button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Filters + Expense Table */}
      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] dark:border-slate-800 p-4">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expense or vendor..."
              className="w-full rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] px-3 py-1.5 text-xs"
          >
            <option value="all">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                <th className="px-4 py-3">Date</th>
                <th className="px-3 py-3">Expense / Vendor</th>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3">Classification</th>
                <th className="px-3 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
              {filtered.slice(0, 40).map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3 text-[#667085]">{formatDateStr(e.date, settings.dateFormat)}</td>
                  <td className="px-3 py-3">
                    <p className="font-semibold">{e.name}</p>
                    <p className="text-[11px] text-[#667085]">
                      {e.vendor ? `${e.vendor} • ` : ''}
                      {e.paymentMethod.replace('_', ' ')}
                      {e.receiptName ? ` • Receipt: ${e.receiptName}` : ''}
                    </p>
                  </td>
                  <td className="px-3 py-3"><Badge>{e.category}</Badge></td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      <Badge variant={e.expenseType === 'direct' ? 'info' : 'default'}>
                        {e.expenseType}
                      </Badge>
                      {e.isRecurring ? <Badge variant="primary">Recurring</Badge> : null}
                      {e.includedInInventoryCost ? (
                        <Badge variant="warning">In Inventory Cost</Badge>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-bold tabular-nums">{formatNPR(e.amount)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(e)}
                        className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(e)}
                        className="rounded-lg p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add/Edit Expense Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Expense' : 'Record New Expense'}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input label="Expense Name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Shop Rent or Pathao Delivery" />
            </div>
            <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategoryName)}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
            <Input label="Amount" type="number" min="1" step="0.01" prefixText="Rs." required value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Input label="Date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            <Select label="Payment Method" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
              <option value="cash">Cash</option>
              <option value="esewa">eSewa</option>
              <option value="khalti">Khalti</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="other">Other</option>
            </Select>
            <Input label="Vendor / Payee" placeholder="e.g., Nepal Electricity Authority" value={vendor} onChange={(e) => setVendor(e.target.value)} />
            <div>
              <label className="mb-1.5 block text-xs font-medium">Receipt Attachment</label>
              <input
                type="file"
                onChange={(e) => setReceiptName(e.target.files?.[0]?.name ?? '')}
                className="w-full rounded-lg border border-[#E4E7EC] dark:border-slate-700 px-2.5 py-1.5 text-xs"
              />
            </div>
            <Select label="Expense Type" value={expenseType} onChange={(e) => setExpenseType(e.target.value as 'direct' | 'indirect')}>
              <option value="indirect">Indirect Operating Expense</option>
              <option value="direct">Direct Expense</option>
            </Select>
            <Select label="Cost Behavior" value={costBehavior} onChange={(e) => setCostBehavior(e.target.value as typeof costBehavior)}>
              <option value="fixed">Fixed Cost</option>
              <option value="variable">Variable Cost</option>
              <option value="one_time">One-time Cost</option>
            </Select>
            <Select label="Associated Product (Optional)" value={associatedProductId} onChange={(e) => setAssociatedProductId(e.target.value)}>
              <option value="">General shop expense</option>
              {products.filter((p) => !p.archived).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
            <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <div className="space-y-2 rounded-xl bg-[#F6F8FA] dark:bg-slate-900/60 p-3 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} />
              Recurring monthly expense
            </label>
            {isRecurring ? (
              <Input label="Next Due Date" type="date" value={nextDueDate} onChange={(e) => setNextDueDate(e.target.value)} />
            ) : null}
            <label className="flex items-start gap-2 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={includedInInventoryCost}
                onChange={(e) => setIncludedInInventoryCost(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong>Already included in inventory/purchase landed cost</strong>
                <span className="block text-[11px] text-[#667085]">
                  Check this if this freight/packaging fee was already added on a Purchase bill so ProfitSathi never double-counts it in your P&amp;L.
                </span>
              </span>
            </label>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#667085]">
            <Info className="h-3.5 w-3.5 text-[#2563EB]" />
            <span>Indirect operating expenses automatically appear in your Profit &amp; Loss report.</span>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Update Expense' : 'Save Expense'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteExpense(deleteTarget.id);
            toast.success('Expense deleted');
          }
        }}
        title="Delete Expense"
        description={`Delete "${deleteTarget?.name}" (${formatNPR(deleteTarget?.amount ?? 0)})? This will update your Profit & Loss immediately.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
