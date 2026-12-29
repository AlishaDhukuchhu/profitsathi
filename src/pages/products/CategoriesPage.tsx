import React, { useMemo, useState } from 'react';
import { FolderKanban, Plus, Pencil, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { calculateProductProfitabilityList } from '../../lib/calculations/engine';
import { formatNPR, formatPercent } from '../../lib/format';
import { Badge, Button, Card, Input, PageHeader } from '../../components/ui/Primitives';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';

const COLOR_SWATCHES = ['#087F5B', '#2563EB', '#D97706', '#7C3AED', '#0284C7', '#DB2777', '#DC2626', '#475569'];

export function CategoriesPage() {
  const { categories, products, sales, salesReturns, settings, addCategory, updateCategory, deleteCategory } = useApp();
  const toast = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#087F5B');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const profRows = useMemo(
    () => calculateProductProfitabilityList(products, sales, salesReturns, settings),
    [products, sales, salesReturns, settings]
  );

  const statsByCategory = useMemo(() => {
    const map = new Map<string, { count: number; revenue: number; profit: number; stockVal: number }>();
    for (const r of profRows) {
      const cur = map.get(r.product.categoryId) ?? { count: 0, revenue: 0, profit: 0, stockVal: 0 };
      cur.count += 1;
      cur.revenue += r.revenue;
      cur.profit += r.actualProfit;
      cur.stockVal += Math.max(0, r.product.currentStock) * r.product.averageCost;
      map.set(r.product.categoryId, cur);
    }
    return map;
  }, [profRows]);

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setColor('#087F5B');
    setModalOpen(true);
  };

  const openEdit = (cat: (typeof categories)[0]) => {
    setEditingId(cat.id);
    setName(cat.name);
    setDescription(cat.description ?? '');
    setColor(cat.color);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Category name is required');
      return;
    }
    if (editingId) {
      updateCategory(editingId, { name: name.trim(), description: description.trim(), color });
      toast.success('Category updated', name.trim());
    } else {
      addCategory({ name: name.trim(), description: description.trim(), color });
      toast.success('Category added', name.trim());
    }
    setModalOpen(false);
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    const res = deleteCategory(deleteTarget.id);
    if (res.ok) toast.success('Category deleted', deleteTarget.name);
    else toast.warning('Cannot delete category', res.message);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Categories"
        subtitle="Organize your products and compare profitability by category"
        badge={<Badge variant="primary">{categories.length} categories</Badge>}
        actions={
          <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Add Category
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {categories.map((cat) => {
          const st = statsByCategory.get(cat.id) ?? { count: 0, revenue: 0, profit: 0, stockVal: 0 };
          const margin = st.revenue > 0 ? (st.profit / st.revenue) * 100 : 0;
          return (
            <Card key={cat.id}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: cat.color }}
                  >
                    <FolderKanban className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold">{cat.name}</h3>
                    <p className="text-xs text-[#667085]">{st.count} products</p>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(cat)}
                    className="rounded-lg p-1.5 text-[#667085] hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ id: cat.id, name: cat.name })}
                    className="rounded-lg p-1.5 text-[#667085] hover:bg-red-50 hover:text-[#DC2626]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {cat.description ? (
                <p className="mt-2.5 text-xs text-[#667085]">{cat.description}</p>
              ) : null}
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#E4E7EC] dark:border-slate-800 pt-3 text-xs">
                <div>
                  <p className="text-[#667085]">Revenue</p>
                  <p className="font-semibold tabular-nums">{formatNPR(st.revenue, { compact: true })}</p>
                </div>
                <div>
                  <p className="text-[#667085]">Actual Profit</p>
                  <p className={`font-semibold tabular-nums ${st.profit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                    {formatNPR(st.profit, { compact: true })}
                  </p>
                </div>
                <div>
                  <p className="text-[#667085]">Avg Margin</p>
                  <p className="font-semibold tabular-nums">{formatPercent(margin)}</p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Category' : 'Add Category'}
        size="sm"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Category Name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Cosmetics" />
          <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional category notes" />
          <div>
            <p className="mb-2 text-xs font-medium">Badge Color</p>
            <div className="flex flex-wrap gap-2">
              {COLOR_SWATCHES.map((sw) => (
                <button
                  key={sw}
                  type="button"
                  onClick={() => setColor(sw)}
                  className={`h-7 w-7 rounded-full border-2 ${color === sw ? 'border-[#182230] scale-110' : 'border-transparent'}`}
                  style={{ backgroundColor: sw }}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editingId ? 'Update' : 'Create Category'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Category"
        description={`Delete "${deleteTarget?.name}"? Categories that still contain products cannot be deleted.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
