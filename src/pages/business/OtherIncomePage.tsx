import React, { useState } from 'react';
import { Coins, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { formatDateStr, formatNPR, safeNum } from '../../lib/format';
import type { PaymentMethod } from '../../types';
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select } from '../../components/ui/Primitives';
import { Modal } from '../../components/ui/Modal';

export function OtherIncomePage() {
  const { otherIncomes, settings, addOtherIncome, deleteOtherIncome } = useApp();
  const toast = useToast();

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Supplier Rebate');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('esewa');
  const [notes, setNotes] = useState('');

  const totalIncome = otherIncomes.reduce((a, b) => a + b.amount, 0);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = safeNum(amount, 0);
    if (!title.trim() || amt <= 0) {
      toast.error('Enter a title and valid positive amount');
      return;
    }
    addOtherIncome({
      title: title.trim(),
      category,
      amount: amt,
      date,
      paymentMethod,
      notes: notes.trim() || undefined,
    });
    toast.success('Other income recorded', `${title.trim()} (${formatNPR(amt)}) added to P&L.`);
    setOpen(false);
    setTitle('');
    setAmount('');
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Other Income"
        subtitle="Record supplier rebates, display shelf commissions, scrap sales, and non-product revenue"
        badge={<Badge variant="success">Total: {formatNPR(totalIncome)}</Badge>}
        actions={
          <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>
            Add Other Income
          </Button>
        }
      />

      {otherIncomes.length === 0 ? (
        <EmptyState
          icon={<Coins className="h-6 w-6" />}
          title="No other income recorded"
          description="Track supplier cashbacks, display fees, or interest earned outside product sales."
          action={<Button onClick={() => setOpen(true)}>Add Other Income</Button>}
        />
      ) : (
        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E7EC] dark:border-slate-800 bg-[#F6F8FA] dark:bg-slate-900/60 text-[#667085]">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-3 py-3">Title</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3">Method</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] dark:divide-slate-800">
                {otherIncomes.map((inc) => (
                  <tr key={inc.id}>
                    <td className="px-4 py-3 text-[#667085]">{formatDateStr(inc.date, settings.dateFormat)}</td>
                    <td className="px-3 py-3">
                      <p className="font-semibold">{inc.title}</p>
                      {inc.notes ? <p className="text-[11px] text-[#667085]">{inc.notes}</p> : null}
                    </td>
                    <td className="px-3 py-3"><Badge variant="primary">{inc.category}</Badge></td>
                    <td className="px-3 py-3 uppercase text-[#667085]">{inc.paymentMethod.replace('_', ' ')}</td>
                    <td className="px-3 py-3 text-right font-bold tabular-nums text-[#16A34A]">
                      +{formatNPR(inc.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          deleteOtherIncome(inc.id);
                          toast.info('Income entry removed');
                        }}
                        className="rounded-lg p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Record Other Income" size="sm">
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Income Title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Supplier Quarterly Cashback" />
          <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="Supplier Rebate">Supplier Rebate</option>
            <option value="Display Commission">Display Commission</option>
            <option value="Packaging / Scrap Sale">Packaging / Scrap Sale</option>
            <option value="Delivery Fee Collected">Delivery Fee Collected</option>
            <option value="Other">Other</option>
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Amount" type="number" min="1" prefixText="Rs." required value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Input label="Date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <Select label="Payment Method" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
            <option value="esewa">eSewa</option>
            <option value="khalti">Khalti</option>
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank Transfer</option>
          </Select>
          <Input label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Save Income</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
