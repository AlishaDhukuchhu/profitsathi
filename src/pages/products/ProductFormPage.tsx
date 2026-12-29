import React, { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, Save, Calculator } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import {
  calculateActualCostPerUnit,
  calculateProfitMargin,
  calculateRecommendedPriceForMargin,
  classifyProfitabilityStatus,
  decAdd,
  decSub,
  roundCurrency,
} from '../../lib/calculations/engine';
import { formatNPR, formatPercent } from '../../lib/format';
import {
  Button,
  Card,
  CardHeader,
  Input,
  PageHeader,
  ProfitabilityBadge,
  Select,
} from '../../components/ui/Primitives';

const productSchema = z.object({
  name: z.string().min(2, 'Product name must be at least 2 characters'),
  sku: z.string().min(2, 'SKU is required'),
  barcode: z.string().optional(),
  imageUrl: z.string().optional(),
  categoryId: z.string().min(1, 'Select a category'),
  supplierId: z.string().optional(),
  description: z.string().optional(),
  unit: z.string().min(1, 'Select a unit'),
  purchasePrice: z.coerce.number().min(0, 'Purchase price cannot be negative'),
  purchaseQuantity: z.coerce.number().min(1, 'Purchase quantity must be at least 1'),
  supplierDiscount: z.coerce.number().min(0, 'Discount cannot be negative'),
  nonRecoverableTax: z.coerce.number().min(0, 'Cannot be negative'),
  transportCost: z.coerce.number().min(0, 'Cannot be negative'),
  packagingCost: z.coerce.number().min(0, 'Cannot be negative'),
  loadingCost: z.coerce.number().min(0, 'Cannot be negative'),
  otherDirectCost: z.coerce.number().min(0, 'Cannot be negative'),
  allocatedOverheadPerUnit: z.coerce.number().min(0, 'Cannot be negative'),
  sellingPrice: z.coerce.number().min(0, 'Selling price cannot be negative'),
  wholesalePrice: z.coerce.number().min(0, 'Cannot be negative').optional(),
  defaultDiscount: z.coerce.number().min(0, 'Cannot be negative'),
  targetMargin: z.coerce.number().min(0, 'Cannot be negative').max(99, 'Target margin must be under 100%'),
  openingStock: z.coerce.number().min(0, 'Stock cannot be negative'),
  currentStock: z.coerce.number().min(0, 'Stock cannot be negative'),
  lowStockThreshold: z.coerce.number().min(0, 'Threshold cannot be negative'),
  batchNumber: z.string().optional(),
  expiryDate: z.string().optional(),
});

type ProductFormValues = z.infer<typeof productSchema>;

export function ProductFormPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const { products, categories, suppliers, settings, addProduct, updateProduct } = useApp();

  const existing = useMemo(() => products.find((p) => p.id === id), [products, id]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: existing
      ? {
          name: existing.name,
          sku: existing.sku,
          barcode: existing.barcode ?? '',
          imageUrl: existing.imageUrl ?? '',
          categoryId: existing.categoryId,
          supplierId: existing.supplierId ?? '',
          description: existing.description ?? '',
          unit: existing.unit,
          purchasePrice: existing.purchasePrice,
          purchaseQuantity: 1,
          supplierDiscount: existing.lastSupplierDiscountPerUnit,
          nonRecoverableTax: existing.nonRecoverableTaxPerUnit,
          transportCost: existing.transportCostPerUnit,
          packagingCost: existing.packagingCostPerUnit,
          loadingCost: existing.loadingCostPerUnit,
          otherDirectCost: existing.otherDirectCostPerUnit,
          allocatedOverheadPerUnit: existing.allocatedOverheadPerUnit,
          sellingPrice: existing.sellingPrice,
          wholesalePrice: existing.wholesalePrice ?? 0,
          defaultDiscount: existing.defaultDiscount,
          targetMargin: existing.targetMargin,
          openingStock: existing.openingStock,
          currentStock: existing.currentStock,
          lowStockThreshold: existing.lowStockThreshold,
          batchNumber: existing.batchNumber ?? '',
          expiryDate: existing.expiryDate ?? '',
        }
      : {
          name: '',
          sku: `KM-${Date.now().toString().slice(-5)}`,
          barcode: '',
          imageUrl: '',
          categoryId: categories[0]?.id ?? '',
          supplierId: suppliers[0]?.id ?? '',
          description: '',
          unit: settings.defaultUnit,
          purchasePrice: 0,
          purchaseQuantity: 10,
          supplierDiscount: 0,
          nonRecoverableTax: 0,
          transportCost: 0,
          packagingCost: 0,
          loadingCost: 0,
          otherDirectCost: 0,
          allocatedOverheadPerUnit: 0,
          sellingPrice: 0,
          wholesalePrice: 0,
          defaultDiscount: 0,
          targetMargin: settings.defaultProfitMargin,
          openingStock: 10,
          currentStock: 10,
          lowStockThreshold: 5,
          batchNumber: '',
          expiryDate: '',
        },
  });

  const watched = watch();

  const liveMetrics = useMemo(() => {
    const qty = Math.max(1, Number(watched.purchaseQuantity) || 1);
    const pPrice = Math.max(0, Number(watched.purchasePrice) || 0);
    const sDiscUnit = (Number(watched.supplierDiscount) || 0) / qty;
    const taxUnit = (Number(watched.nonRecoverableTax) || 0) / qty;
    const transUnit = (Number(watched.transportCost) || 0) / qty;
    const packUnit = (Number(watched.packagingCost) || 0) / qty;
    const loadUnit = (Number(watched.loadingCost) || 0) / qty;
    const otherUnit = (Number(watched.otherDirectCost) || 0) / qty;

    const landedPerUnit = roundCurrency(
      Math.max(0, decSub(pPrice, sDiscUnit)) +
        decAdd(taxUnit, transUnit, packUnit, loadUnit, otherUnit)
    );
    const overheadUnit = Math.max(0, Number(watched.allocatedOverheadPerUnit) || 0);
    const actualCost = roundCurrency(calculateActualCostPerUnit(landedPerUnit, overheadUnit));
    const netSell = Math.max(
      0,
      decSub(Number(watched.sellingPrice) || 0, Number(watched.defaultDiscount) || 0)
    );
    const actualProfit = roundCurrency(decSub(netSell, actualCost));
    const margin = calculateProfitMargin(actualProfit, netSell);
    const recPrice = calculateRecommendedPriceForMargin(
      actualCost,
      Math.min(99, Math.max(0, Number(watched.targetMargin) || settings.defaultProfitMargin))
    );
    const status = classifyProfitabilityStatus(
      actualProfit,
      margin,
      netSell,
      settings.lowMarginThreshold
    );

    return {
      landedPerUnit,
      actualCost,
      netSell,
      actualProfit,
      margin,
      recPrice,
      status,
      sDiscUnit: roundCurrency(sDiscUnit),
      taxUnit: roundCurrency(taxUnit),
      transUnit: roundCurrency(transUnit),
      packUnit: roundCurrency(packUnit),
      loadUnit: roundCurrency(loadUnit),
      otherUnit: roundCurrency(otherUnit),
    };
  }, [watched, settings]);

  const onSubmit = (data: ProductFormValues) => {
    const payload = {
      name: data.name.trim(),
      sku: data.sku.trim(),
      barcode: data.barcode?.trim() || undefined,
      imageUrl: data.imageUrl?.trim() || undefined,
      categoryId: data.categoryId,
      supplierId: data.supplierId || undefined,
      description: data.description?.trim() || undefined,
      unit: data.unit,
      purchasePrice: roundCurrency(data.purchasePrice),
      averageCost: liveMetrics.landedPerUnit,
      lastSupplierDiscountPerUnit: liveMetrics.sDiscUnit,
      nonRecoverableTaxPerUnit: liveMetrics.taxUnit,
      transportCostPerUnit: liveMetrics.transUnit,
      packagingCostPerUnit: liveMetrics.packUnit,
      loadingCostPerUnit: liveMetrics.loadUnit,
      otherDirectCostPerUnit: liveMetrics.otherUnit,
      sellingPrice: roundCurrency(data.sellingPrice),
      wholesalePrice: data.wholesalePrice ? roundCurrency(data.wholesalePrice) : undefined,
      defaultDiscount: roundCurrency(data.defaultDiscount),
      targetMargin: data.targetMargin,
      openingStock: data.openingStock,
      currentStock: data.currentStock,
      lowStockThreshold: data.lowStockThreshold,
      batchNumber: data.batchNumber?.trim() || undefined,
      expiryDate: data.expiryDate || undefined,
      allocatedOverheadPerUnit: roundCurrency(data.allocatedOverheadPerUnit),
    };

    if (isEditing && existing) {
      updateProduct(existing.id, payload);
      toast.success('Product updated', `${payload.name} saved cleanly.`);
      navigate(`/products/${existing.id}`);
    } else {
      const created = addProduct(payload);
      toast.success('Product created', `${created.name} added to your catalog.`);
      navigate(`/products/${created.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEditing ? `Edit ${existing?.name ?? 'Product'}` : 'Add New Product'}
        subtitle="Enter purchase, direct costs, and selling price to see live real profitability"
        actions={
          <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/products')}>
            Back to Products
          </Button>
        }
      />

      <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-8">
          {/* Section 1: Basic Information */}
          <Card>
            <CardHeader title="1. Basic Information" subtitle="Product identity, category, and measurement unit" />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Input
                  label="Product Name"
                  required
                  placeholder="e.g., Sunsilk Black Shine Shampoo 340ml"
                  error={errors.name?.message}
                  {...register('name')}
                />
              </div>
              <Input label="SKU" required error={errors.sku?.message} {...register('sku')} />
              <Input label="Barcode (Code 128 / EAN)" placeholder="Optional barcode digits" {...register('barcode')} />
              <Select label="Category" required error={errors.categoryId?.message} {...register('categoryId')}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Select label="Primary Supplier" {...register('supplierId')}>
                <option value="">No default supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
              <Select label="Unit of Measurement" required {...register('unit')}>
                {settings.customUnits.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </Select>
              <Input
                label="Product Image URL (Optional)"
                placeholder="https://..."
                {...register('imageUrl')}
              />
              <div className="sm:col-span-2">
                <Input
                  label="Short Description"
                  placeholder="Optional notes, pack size, or variant details"
                  {...register('description')}
                />
              </div>
            </div>
          </Card>

          {/* Section 2: Purchase & Direct Acquisition Costs */}
          <Card>
            <CardHeader
              title="2. Purchase & Direct Costs"
              subtitle={
                isEditing
                  ? 'Per-unit purchase price and direct costs (with Purchase Qty = 1 for per-unit editing)'
                  : 'Enter batch costs and purchase quantity — ProfitSathi divides batch costs per unit automatically'
              }
            />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Purchase Price / Unit"
                type="number"
                step="0.01"
                min="0"
                prefixText="Rs."
                required
                error={errors.purchasePrice?.message}
                {...register('purchasePrice')}
              />
              <Input
                label="Batch Quantity"
                type="number"
                step="1"
                min="1"
                helpText="Used to divide batch transport/packaging costs into per-unit landed cost."
                error={errors.purchaseQuantity?.message}
                {...register('purchaseQuantity')}
              />
              <Input
                label="Supplier Discount (Batch)"
                type="number"
                step="0.01"
                min="0"
                prefixText="Rs."
                error={errors.supplierDiscount?.message}
                {...register('supplierDiscount')}
              />
              <Input
                label="Transportation (Batch)"
                type="number"
                step="0.01"
                min="0"
                prefixText="Rs."
                error={errors.transportCost?.message}
                {...register('transportCost')}
              />
              <Input
                label="Packaging (Batch)"
                type="number"
                step="0.01"
                min="0"
                prefixText="Rs."
                error={errors.packagingCost?.message}
                {...register('packagingCost')}
              />
              <Input
                label="Loading / Unloading"
                type="number"
                step="0.01"
                min="0"
                prefixText="Rs."
                error={errors.loadingCost?.message}
                {...register('loadingCost')}
              />
              <Input
                label="Non-Recoverable Tax"
                type="number"
                step="0.01"
                min="0"
                prefixText="Rs."
                helpText="Only enter tax you CANNOT claim back. Recoverable VAT is tracked separately."
                error={errors.nonRecoverableTax?.message}
                {...register('nonRecoverableTax')}
              />
              <Input
                label="Other Direct Costs"
                type="number"
                step="0.01"
                min="0"
                prefixText="Rs."
                error={errors.otherDirectCost?.message}
                {...register('otherDirectCost')}
              />
              <Input
                label="Allocated Overhead / Unit"
                type="number"
                step="0.01"
                min="0"
                prefixText="Rs."
                helpText="Estimated shop rent, salary, electricity share per unit sold."
                error={errors.allocatedOverheadPerUnit?.message}
                {...register('allocatedOverheadPerUnit')}
              />
            </div>
          </Card>

          {/* Section 3: Selling Information */}
          <Card>
            <CardHeader title="3. Selling Price & Target Margin" subtitle="Set your customer price and profit goal" />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Selling Price"
                type="number"
                step="0.01"
                min="0"
                prefixText="Rs."
                required
                error={errors.sellingPrice?.message}
                {...register('sellingPrice')}
              />
              <Input
                label="Wholesale Price"
                type="number"
                step="0.01"
                min="0"
                prefixText="Rs."
                error={errors.wholesalePrice?.message}
                {...register('wholesalePrice')}
              />
              <Input
                label="Default Customer Discount"
                type="number"
                step="0.01"
                min="0"
                prefixText="Rs."
                error={errors.defaultDiscount?.message}
                {...register('defaultDiscount')}
              />
              <Input
                label="Target Profit Margin"
                type="number"
                step="0.5"
                min="0"
                max="99"
                suffixText="%"
                error={errors.targetMargin?.message}
                {...register('targetMargin')}
              />
            </div>
          </Card>

          {/* Section 4: Inventory Details */}
          <Card>
            <CardHeader title="4. Inventory & Batch Tracking" subtitle="Keep stock alerts and expiry dates up to date" />
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Input
                label="Opening Stock"
                type="number"
                min="0"
                error={errors.openingStock?.message}
                {...register('openingStock')}
              />
              <Input
                label="Current Stock"
                type="number"
                min="0"
                error={errors.currentStock?.message}
                {...register('currentStock')}
              />
              <Input
                label="Low-Stock Alert"
                type="number"
                min="0"
                error={errors.lowStockThreshold?.message}
                {...register('lowStockThreshold')}
              />
              <Input label="Batch Number" placeholder="Optional" {...register('batchNumber')} />
              <Input label="Expiry Date (Optional)" type="date" {...register('expiryDate')} />
            </div>
          </Card>
        </div>

        {/* Sticky Live Profitability Preview Sidebar */}
        <div className="xl:col-span-4">
          <div className="xl:sticky xl:top-20 space-y-4">
            <Card>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-[#087F5B]" />
                  <h3 className="text-sm font-semibold">Live Unit Profitability</h3>
                </div>
                <ProfitabilityBadge status={liveMetrics.status} />
              </div>

              <div className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#667085]">Landed Cost / Unit</span>
                  <span className="font-semibold tabular-nums">
                    {formatNPR(liveMetrics.landedPerUnit, { showDecimals: true })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#667085]">Allocated Overhead / Unit</span>
                  <span className="font-semibold tabular-nums">
                    {formatNPR(Number(watched.allocatedOverheadPerUnit) || 0, { showDecimals: true })}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#E4E7EC] dark:border-slate-800 pt-2">
                  <span className="font-medium">Actual Total Cost / Unit</span>
                  <span className="font-bold tabular-nums">
                    {formatNPR(liveMetrics.actualCost, { showDecimals: true })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#667085]">Net Selling Price</span>
                  <span className="font-semibold tabular-nums">
                    {formatNPR(liveMetrics.netSell, { showDecimals: true })}
                  </span>
                </div>

                <div className="rounded-xl bg-[#F6F8FA] dark:bg-slate-900/70 p-3.5 mt-3">
                  <div className="flex justify-between items-baseline">
                    <span className="text-xs text-[#667085]">Actual Profit / Unit</span>
                    <span
                      className={`text-xl font-bold tabular-nums ${
                        liveMetrics.actualProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {formatNPR(liveMetrics.actualProfit, { showDecimals: true, showSign: true })}
                    </span>
                  </div>
                  <div className="mt-1.5 flex justify-between text-xs">
                    <span className="text-[#667085]">Actual Margin</span>
                    <span className="font-semibold tabular-nums">{formatPercent(liveMetrics.margin)}</span>
                  </div>
                  <div className="mt-1 flex justify-between text-xs">
                    <span className="text-[#667085]">Break-even Price</span>
                    <span className="font-semibold tabular-nums">
                      {formatNPR(liveMetrics.actualCost, { showDecimals: true })}
                    </span>
                  </div>
                </div>

                {liveMetrics.recPrice !== null ? (
                  <div className="rounded-xl border border-[#E7F5EF] bg-[#E7F5EF]/50 dark:bg-emerald-950/30 dark:border-emerald-900/60 p-3 text-xs">
                    <p className="font-semibold text-[#065F46] dark:text-emerald-300">
                      Recommended Price ({watched.targetMargin || settings.defaultProfitMargin}% target margin)
                    </p>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-base font-bold tabular-nums text-[#087F5B]">
                        {formatNPR(liveMetrics.recPrice, { showDecimals: true })}
                      </span>
                      <button
                        type="button"
                        onClick={() => setValue('sellingPrice', Math.round(liveMetrics.recPrice!))}
                        className="rounded-md bg-[#087F5B] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#065F46]"
                      >
                        Apply Price
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="mt-5 flex flex-col gap-2">
                <Button type="submit" leftIcon={<Save className="h-4 w-4" />} className="w-full">
                  {isEditing ? 'Save Changes' : 'Create Product'}
                </Button>
                <Button type="button" variant="outline" onClick={() => navigate('/products')} className="w-full">
                  Cancel
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </form>
    </div>
  );
}
