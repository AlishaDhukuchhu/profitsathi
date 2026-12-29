import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import JsBarcode from 'jsbarcode';
import { Printer, Download, Barcode, AlertCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useToast } from '../../context/ToastContext';
import { formatNPR, safeNum } from '../../lib/format';
import { Badge, Button, Card, CardHeader, Input, PageHeader, Select } from '../../components/ui/Primitives';

// Code 128 supports printable ASCII characters (0x20 - 0x7E)
function isValidCode128(val: string): boolean {
  if (!val.trim() || val.length > 48) return false;
  return /^[\x20-\x7E]+$/.test(val);
}

function SingleBarcodeSvg({
  value,
  width,
  height,
}: {
  value: string;
  width: number;
  height: number;
}) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || !isValidCode128(value)) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        lineColor: '#111827',
        width,
        height,
        displayValue: true,
        fontSize: 12,
        margin: 4,
      });
    } catch {
      // Ignore render error for malformed input
    }
  }, [value, width, height]);

  return <svg ref={svgRef} className="mx-auto max-w-full" />;
}

export function BarcodeGeneratorPage() {
  const [searchParams] = useSearchParams();
  const { activeBusiness, products } = useApp();
  const toast = useToast();

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);
  const [selectedId, setSelectedId] = useState(
    searchParams.get('productId') ?? activeProducts[0]?.id ?? ''
  );
  const selectedProduct = activeProducts.find((p) => p.id === selectedId) ?? activeProducts[0];

  const [barcodeValue, setBarcodeValue] = useState(
    selectedProduct?.barcode || selectedProduct?.sku || 'KM-001'
  );
  const [labelSize, setLabelSize] = useState<'small' | 'medium' | 'large'>('medium');
  const [quantity, setQuantity] = useState(6);
  const [mrpValue, setMrpValue] = useState(String(selectedProduct?.sellingPrice ?? 0));

  const [showBusiness, setShowBusiness] = useState(true);
  const [showProductName, setShowProductName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showMrp, setShowMrp] = useState(false);
  const [showSku, setShowSku] = useState(true);
  const [showCurrency, setShowCurrency] = useState(true);

  const previewSvgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!selectedProduct) return;
    setBarcodeValue(selectedProduct.barcode || selectedProduct.sku);
    setMrpValue(String(selectedProduct.sellingPrice));
  }, [selectedProduct]);

  const valid = isValidCode128(barcodeValue);

  useEffect(() => {
    if (!previewSvgRef.current || !valid) return;
    try {
      JsBarcode(previewSvgRef.current, barcodeValue, {
        format: 'CODE128',
        lineColor: '#111827',
        width: 2,
        height: 58,
        displayValue: true,
        fontSize: 13,
        margin: 8,
      });
    } catch {
      // ignore
    }
  }, [barcodeValue, valid]);

  const sizeCfg = {
    small: { label: 'Compact (38 × 25mm)', barW: 1.3, barH: 36, cls: 'w-44 max-w-full p-2' },
    medium: { label: 'Standard (50 × 25mm)', barW: 1.6, barH: 44, cls: 'w-56 max-w-full p-3' },
    large: { label: 'Large Shelf (65 × 35mm)', barW: 2, barH: 54, cls: 'w-64 max-w-full p-4' },
  }[labelSize];

  const handleDownloadSvg = () => {
    if (!previewSvgRef.current || !valid) return;
    const svgData = new XMLSerializer().serializeToString(previewSvgRef.current);
    const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `barcode-${barcodeValue}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Barcode downloaded', `Saved barcode-${barcodeValue}.svg`);
  };

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Barcode Generator (Code 128)"
          subtitle="Generate, preview, download, and print crisp retail shelf & product stickers from your SKUs"
          badge={<Badge variant="primary">Code 128 Standard</Badge>}
          actions={
            <>
              <Button variant="outline" size="sm" leftIcon={<Download className="h-4 w-4" />} disabled={!valid} onClick={handleDownloadSvg}>
                Download Barcode
              </Button>
              <Button size="sm" leftIcon={<Printer className="h-4 w-4" />} disabled={!valid} onClick={() => window.print()}>
                Print {quantity} Labels
              </Button>
            </>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Controls (Hidden during print) */}
        <Card className="no-print xl:col-span-5 space-y-4">
          <CardHeader title="Label Configuration" />
          <Select label="Select Product" value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
            {activeProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </Select>

          <Input
            label="Barcode Value (Code 128)"
            value={barcodeValue}
            onChange={(e) => setBarcodeValue(e.target.value)}
            error={!valid ? 'Enter 1–48 standard ASCII letters, numbers, or hyphens for Code 128.' : undefined}
          />

          <div className="grid grid-cols-2 gap-3">
            <Select label="Label Size" value={labelSize} onChange={(e) => setLabelSize(e.target.value as typeof labelSize)}>
              <option value="small">Compact (38 × 25mm)</option>
              <option value="medium">Standard (50 × 25mm)</option>
              <option value="large">Large Shelf (65 × 35mm)</option>
            </Select>
            <Input
              label="Number of Labels"
              type="number"
              min="1"
              max="40"
              value={quantity}
              onChange={(e) => setQuantity(Math.min(40, Math.max(1, safeNum(e.target.value, 1))))}
            />
          </div>

          <Input
            label="MRP (Optional)"
            type="number"
            min="0"
            prefixText="Rs."
            value={mrpValue}
            onChange={(e) => setMrpValue(e.target.value)}
          />

          <div className="space-y-2 border-t border-[#E4E7EC] dark:border-slate-800 pt-3 text-xs">
            <p className="font-semibold text-[#667085]">Include on Label:</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                ['Business name', showBusiness, setShowBusiness],
                ['Product name', showProductName, setShowProductName],
                ['Selling price', showPrice, setShowPrice],
                ['MRP', showMrp, setShowMrp],
                ['SKU', showSku, setShowSku],
                ['Currency (Rs.)', showCurrency, setShowCurrency],
              ].map(([label, checked, setter]) => (
                <label key={label as string} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checked as boolean}
                    onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                  />
                  <span>{label as string}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Hidden clean SVG for single high-res download */}
          <div className="hidden">
            <svg ref={previewSvgRef} />
          </div>
        </Card>

        {/* Live Label Sheet Preview */}
        <Card className="xl:col-span-7">
          <div className="no-print mb-4">
            <CardHeader
              title="Printable Label Sheet Preview"
              subtitle={`${quantity} × ${sizeCfg.label}`}
            />
          </div>

          {!valid ? (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-[#DC2626]">
              <AlertCircle className="h-4 w-4" />
              Enter a valid Code 128 barcode value to preview printable labels.
            </div>
          ) : (
            <div className="flex flex-wrap gap-3 justify-center sm:justify-start">
              {Array.from({ length: quantity }).map((_, idx) => (
                <div
                  key={idx}
                  className={`${sizeCfg.cls} rounded-xl border border-dashed border-slate-300 bg-white text-center text-[#111827]`}
                >
                  {showBusiness ? (
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 truncate">
                      {activeBusiness.name}
                    </p>
                  ) : null}
                  {showProductName ? (
                    <p className="mt-0.5 text-xs font-semibold truncate">
                      {selectedProduct?.name ?? 'Product'}
                    </p>
                  ) : null}
                  <div className="my-1">
                    <SingleBarcodeSvg value={barcodeValue} width={sizeCfg.barW} height={sizeCfg.barH} />
                  </div>
                  <div className="flex items-center justify-center gap-2 text-[11px] font-bold">
                    {showPrice ? (
                      <span>
                        {showCurrency
                          ? formatNPR(selectedProduct?.sellingPrice ?? 0)
                          : (selectedProduct?.sellingPrice ?? 0)}
                      </span>
                    ) : null}
                    {showMrp ? (
                      <span className="text-[10px] font-normal text-slate-500">
                        MRP: {showCurrency ? formatNPR(safeNum(mrpValue, 0)) : safeNum(mrpValue, 0)}
                      </span>
                    ) : null}
                  </div>
                  {showSku ? (
                    <p className="text-[9.5px] font-mono text-slate-500">SKU: {selectedProduct?.sku}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}

          <div className="no-print mt-4 flex items-center gap-2 text-xs text-[#667085]">
            <Barcode className="h-4 w-4 text-[#087F5B]" />
            <span>Tip: Click &ldquo;Print Labels&rdquo; to print directly onto thermal or A4 sticker sheets.</span>
          </div>
        </Card>
      </div>
    </div>
  );
}
