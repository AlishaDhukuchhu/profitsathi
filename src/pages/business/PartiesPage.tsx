import React, { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, Banknote, FileText, Download } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { calculatePartyBalances } from '../../lib/calculations/engine';
import { formatDateStr, formatNPR, safeNum } from '../../lib/format';
import { exportTableToPDF } from '../../lib/export';
import type { Party, PartyType, PaymentMethod } from '../../types';
import { Badge, Button, Card, Input, PageHeader, Select } from '../../components/ui/Primitives';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';

export function PartiesPage({ defaultRole }: { defaultRole: 'customer' | 'supplier' }) {
  const {
    activeBusiness,
    parties,
    sales,
    salesReturns,
    purchases,
    payments,
    settings,
    addParty,
    updateParty,
    deleteParty,
    recordPartyPayment,
  } = useApp();
  const toast = useToast();

  const [roleFilter, setRoleFilter] = useState<'all' | 'customer' | 'supplier'>(defaultRole);
  const [search, setSearch] = useState('');

  // Add/Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Party | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<PartyType>(defaultRole);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [notes, setNotes] = useState('');

  // Payment / Collection Modal
  const [payParty, setPayParty] = useState<Party | null>(null);
  const [payDir, setPayDir] = useState<'received' | 'paid'>('received');
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('esewa');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState('');

  // Party Statement Modal
  const [statementParty, setStatementParty] = useState<Party | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Party | null>(null);

  const balances = useMemo(() => {
    const openingMap = new Map(parties.map((p) => [p.id, p.openingBalance]));
    return calculatePartyBalances(
      parties.map((p) => p.id),
      openingMap,
      sales,
      salesReturns,
      purchases,
      payments
    );
  }, [parties, sales, salesReturns, purchases, payments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parties.filter((p) => {
      if (roleFilter === 'customer' && p.type === 'supplier') return false;
      if (roleFilter === 'supplier' && p.type === 'customer') return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.phone.includes(q)) return false;
      return true;
    });
  }, [parties, roleFilter, search]);

  const summary = useMemo(() => {
    let receivable = 0;
    let payable = 0;
    for (const p of filtered) {
      const b = balances.get(p.id);
      if (!b) continue;
      receivable += b.receivable;
      payable += b.payable;
    }
    return { receivable, payable };
  }, [filtered, balances]);

  const statementEntries = useMemo(() => {
    if (!statementParty) return [];
    const list: { date: string; type: string; ref: string; amount: number; note: string }[] = [];
    for (const s of sales) {
      if (s.customerId === statementParty.id) {
        list.push({ date: s.saleDate, type: 'Sale Invoice', ref: s.invoiceNumber, amount: s.totalAmount, note: `Paid: ${formatNPR(s.amountPaid)}` });
      }
    }
    for (const p of purchases) {
      if (p.supplierId === statementParty.id) {
        list.push({ date: p.purchaseDate, type: 'Purchase Bill', ref: p.invoiceNumber, amount: -p.totalAmount, note: `Paid: ${formatNPR(p.amountPaid)}` });
      }
    }
    for (const pm of payments) {
      if (pm.partyId === statementParty.id) {
        list.push({
          date: pm.paymentDate,
          type: pm.direction === 'received' ? 'Payment Received' : 'Payment Paid',
          ref: pm.referenceInvoiceNumber ?? pm.paymentMethod.toUpperCase(),
          amount: pm.direction === 'received' ? -pm.amount : pm.amount,
          note: pm.notes ?? '',
        });
      }
    }
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }, [statementParty, sales, purchases, payments]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setType(defaultRole);
    setPhone('');
    setEmail('');
    setAddress('');
    setOpeningBalance('0');
    setNotes('');
    setFormOpen(true);
  };

  const openEdit = (p: Party) => {
    setEditing(p);
    setName(p.name);
    setType(p.type);
    setPhone(p.phone);
    setEmail(p.email ?? '');
    setAddress(p.address ?? '');
    setOpeningBalance(String(p.openingBalance));
    setNotes(p.notes ?? '');
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Party name is required');
      return;
    }
    const payload = {
      name: name.trim(),
      type,
      phone: phone.trim(),
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      openingBalance: safeNum(openingBalance, 0),
      notes: notes.trim() || undefined,
    };
    if (editing) {
      updateParty(editing.id, payload);
      toast.success('Party updated');
    } else {
      addParty(payload);
      toast.success('Party added', payload.name);
    }
    setFormOpen(false);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payParty) return;
    const amt = safeNum(payAmt, 0);
    if (amt <= 0) {
      toast.error('Enter a positive payment amount');
      return;
    }
    recordPartyPayment({
      partyId: payParty.id,
      partyName: payParty.name,
      direction: payDir,
      amount: amt,
      paymentDate: payDate,
      paymentMethod: payMethod,
      notes: payNotes.trim() || undefined,
    });
    toast.success(
      payDir === 'received' ? 'Collection recorded' : 'Supplier payout recorded',
      `${formatNPR(amt)} (${payParty.name})`
    );
    setPayParty(null);
    setPayAmt('');
    setPayNotes('');
  };

  const pageTitle = defaultRole === 'supplier' ? 'Suppliers' : 'Customers';

  return (
    <div className="space-y-6">
      <PageHeader
        title={pageTitle}
        subtitle={
          defaultRole === 'supplier'
            ? 'Manage wholesale distributors, purchase history, and supplier dues'
            : 'Manage retail & credit customers, receivables, collections, and account statements'
        }
        actions={
          <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Add {defaultRole === 'supplier' ? 'Supplier' : 'Customer'}
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Listed Parties</p>
          <p className="mt-1 text-xl font-bold tabular-nums">{filtered.length}</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Total Receivable (To Collect)</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#16A34A]">{formatNPR(summary.receivable)}</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-[#667085]">Total Payable (To Pay Suppliers)</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#DC2626]">{formatNPR(summary.payable)}</p>
        </Card>
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E7EC] dark:border-slate-800 p-4">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667085]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or phone..."
              className="w-full rounded-lg border border-[#E4E7EC] dark:border-slate-700 bg-white dark:bg-[#0B1117] py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
          <div className="inline-flex rounded-lg border border-[#E4E7EC] dark:border-slate-700 p-0.5 text-xs">
            {(['customer', 'supplier', 'all'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`rounded-md px-2.5 py-1 capitalize font-medium ${
                  roleFilter === r ? 'bg-[#087F5B] text-white' : 'text-[#667085]'
                }`}
              >
                {r === 'all' ? 'All Parties' : `${r}s`}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                <th className="px-4 py-3">Party Name</th>
                <th className="px-3 py-3">Type</th>
                <th className="px-3 py-3">Contact</th>
                <th className="px-3 py-3 text-right">Receivable</th>
                <th className="px-3 py-3 text-right">Payable</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
              {filtered.map((p) => {
                const bal = balances.get(p.id);
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-[11px] text-[#667085]">{p.address ?? 'Kathmandu'}</p>
                    </td>
                    <td className="px-3 py-3">
                      <Badge variant={p.type === 'supplier' ? 'info' : p.type === 'both' ? 'warning' : 'primary'}>
                        {p.type}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 text-[#667085]">
                      <p>{p.phone || '—'}</p>
                      {p.email ? <p className="text-[11px]">{p.email}</p> : null}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#16A34A]">
                      {bal && bal.receivable > 0 ? formatNPR(bal.receivable) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums text-[#DC2626]">
                      {bal && bal.payable > 0 ? formatNPR(bal.payable) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="xs"
                          variant="secondary"
                          leftIcon={<Banknote className="h-3 w-3" />}
                          onClick={() => {
                            setPayParty(p);
                            setPayDir(p.type === 'supplier' ? 'paid' : 'received');
                            setPayAmt(String(bal?.receivable || bal?.payable || ''));
                          }}
                        >
                          {p.type === 'supplier' ? 'Pay' : 'Collect'}
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          leftIcon={<FileText className="h-3 w-3" />}
                          onClick={() => setStatementParty(p)}
                        >
                          Statement
                        </Button>
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="rounded-lg p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add/Edit Party Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Party' : 'Add Party'} size="md">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
            <Select label="Party Type" value={type} onChange={(e) => setType(e.target.value as PartyType)}>
              <option value="customer">Customer</option>
              <option value="supplier">Supplier</option>
              <option value="both">Both (Customer &amp; Supplier)</option>
            </Select>
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX" />
            <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
            <Input
              label="Opening Balance (+Receivable / -Payable)"
              type="number"
              prefixText="Rs."
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
            />
          </div>
          <Input label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit">{editing ? 'Save Changes' : 'Create Party'}</Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment / Collection Modal */}
      <Modal
        open={Boolean(payParty)}
        onClose={() => setPayParty(null)}
        title={`Record Payment — ${payParty?.name ?? ''}`}
        size="sm"
      >
        <form onSubmit={handlePaymentSubmit} className="space-y-4">
          <Select label="Direction" value={payDir} onChange={(e) => setPayDir(e.target.value as 'received' | 'paid')}>
            <option value="received">Payment Received (From Customer)</option>
            <option value="paid">Payment Paid (To Supplier)</option>
          </Select>
          <Input label="Amount" type="number" min="1" step="0.01" prefixText="Rs." required value={payAmt} onChange={(e) => setPayAmt(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <Select label="Method" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
              <option value="cash">Cash</option>
              <option value="esewa">eSewa</option>
              <option value="khalti">Khalti</option>
              <option value="bank_transfer">Bank Transfer</option>
            </Select>
            <Input label="Date" type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          </div>
          <Input label="Notes" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPayParty(null)}>Cancel</Button>
            <Button type="submit">Save Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Party Statement Modal */}
      <Modal
        open={Boolean(statementParty)}
        onClose={() => setStatementParty(null)}
        title={`Party Statement — ${statementParty?.name ?? ''}`}
        subtitle={`${statementParty?.phone ?? ''} • ${statementParty?.address ?? ''}`}
        size="lg"
        footer={
          statementParty ? (
            <Button
              size="sm"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={() => {
                exportTableToPDF({
                  title: `Account Statement — ${statementParty.name}`,
                  businessName: activeBusiness.name,
                  headers: ['Date', 'Type', 'Reference', 'Amount (NPR)', 'Notes'],
                  rows: statementEntries.map((en) => [
                    en.date,
                    en.type,
                    en.ref,
                    formatNPR(en.amount, { showSign: true }),
                    en.note,
                  ]),
                  filename: `Statement-${statementParty.name.replace(/\s+/g, '-')}.pdf`,
                });
                toast.success('Statement PDF downloaded');
              }}
            >
              Download PDF Statement
            </Button>
          ) : null
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E4E7EC] dark:border-slate-800 text-[#667085]">
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Reference</th>
                <th className="py-2 pr-3 text-right">Amount</th>
                <th className="py-2">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
              {statementEntries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#667085]">No transactions recorded yet.</td>
                </tr>
              ) : (
                statementEntries.map((en, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-3">{formatDateStr(en.date, settings.dateFormat)}</td>
                    <td className="py-2 pr-3 font-medium">{en.type}</td>
                    <td className="py-2 pr-3 font-mono">{en.ref}</td>
                    <td className={`py-2 pr-3 text-right font-semibold tabular-nums ${en.amount >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                      {formatNPR(en.amount, { showSign: true })}
                    </td>
                    <td className="py-2 text-[#667085]">{en.note}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const res = deleteParty(deleteTarget.id);
          if (res.ok) toast.success('Party deleted');
          else toast.warning('Cannot delete party', res.message);
        }}
        title="Delete Party"
        description={`Delete "${deleteTarget?.name}"? Parties with sales or purchase history cannot be removed.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
