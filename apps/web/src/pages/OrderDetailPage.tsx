import type { OrderDetailResponse, OrderPriceItem } from "@cucbong/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type MutableRefObject } from "react";
import { ArrowLeft, Download, FileSpreadsheet, TriangleAlert } from "lucide-react";
import { api } from "../api/client";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../components/ui/card";
import { Field, Input } from "../components/ui/input";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { formatYuan } from "../format";
import { strings } from "../strings";

const text = strings.detail;
const AUTOSAVE_DELAY_MS = 500;

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 rounded-lg bg-danger-soft px-4 py-2.5 font-medium text-danger">
      <TriangleAlert className="size-4 shrink-0" />
      {children}
    </p>
  );
}

function Warnings({ detail }: { detail: OrderDetailResponse }) {
  const { totalMismatch, missingFields } = detail.warnings;
  return (
    <>
      {totalMismatch && <Warning>{text.warningTotal(formatYuan(totalMismatch.expectedFen), formatYuan(totalMismatch.actualFen))}</Warning>}
      {missingFields.length > 0 && <Warning>{text.warningFields(missingFields.join(", "))}</Warning>}
    </>
  );
}

// The server stores whole grams; the form shows kilograms.
function kgToGrams(kg: number | null): number | null {
  return kg === null ? null : Math.round(kg * 1000);
}

// Promotions of 0 are noise, so they are left out.
const isEmptyPromotion = ({ key, amountFen }: OrderPriceItem) => key.endsWith("Promotion") && amountFen === 0;

function PriceSummary({ items }: { items: OrderPriceItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.priceTitle}</CardTitle>
      </CardHeader>
      <dl className="grid gap-x-8 gap-y-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.filter((item) => !isEmptyPromotion(item)).map(({ key, amountFen }) => (
          <div key={key}>
            <dt className="text-xs text-ink-soft">{text.price[key]}</dt>
            <dd className={key === "totalPaid" ? "text-lg font-semibold" : "font-medium"}>{formatYuan(amountFen)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

// Saves by itself shortly after the last keystroke. The page keeps `flushRef` pointing at a function
// that saves right away, so the export always uses what is typed.
function InputsForm({ detail, flushRef }: { detail: OrderDetailResponse; flushRef: MutableRefObject<() => Promise<void>> }) {
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: (inputs: Parameters<typeof api.updateOrder>[1]) => api.updateOrder(detail.order.orderId, inputs, detail.meta.version),
    onSuccess: (updated) => {
      queryClient.setQueryData(["order", detail.order.orderId], updated);
      setSaved(true);
    },
  });

  // Empty box clears the field (null); a number sets it.
  const number = (form: FormData, name: string): number | null => {
    const value = String(form.get(name) ?? "").trim();
    return value === "" ? null : Number(value);
  };

  function readInputs(): Parameters<typeof api.updateOrder>[1] {
    const form = new FormData(formRef.current!);
    return {
      exchangeRate: number(form, "exchangeRate"),
      warehouseFeeVnd: number(form, "warehouseFeeVnd"),
      weightGrams: kgToGrams(number(form, "weightKg")),
      notes: String(form.get("notes") ?? "").trim() || null,
    };
  }

  flushRef.current = async () => {
    clearTimeout(timer.current);
    if (formRef.current) await save.mutateAsync(readInputs());
  };

  function onChange() {
    setSaved(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save.mutate(readInputs()), AUTOSAVE_DELAY_MS);
  }

  const { inputs } = detail;
  return (
    <form ref={formRef} onChange={onChange} onSubmit={(event) => event.preventDefault()} className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label={text.exchangeRate}>
        <Input name="exchangeRate" type="number" step="any" min="0" defaultValue={inputs.exchangeRate ?? ""} />
      </Field>
      <Field label={text.warehouseFee}>
        <Input name="warehouseFeeVnd" type="number" min="0" defaultValue={inputs.warehouseFeeVnd ?? ""} />
      </Field>
      <Field label={text.weight}>
        <Input name="weightKg" type="number" step="any" min="0" defaultValue={inputs.weightGrams === null ? "" : inputs.weightGrams / 1000} />
      </Field>
      <Field label={text.notes}>
        <Input name="notes" defaultValue={inputs.notes ?? ""} />
      </Field>
      <p className="text-xs text-ink-soft sm:col-span-2 lg:col-span-4">
        {save.isPending && text.saving}
        {saved && !save.isPending && text.saved}
        {save.isError && <span className="text-danger">{strings.error(save.error.message)}</span>}
      </p>
    </form>
  );
}

function LinesTable({ detail }: { detail: OrderDetailResponse }) {
  const { order, translations, products } = detail;
  const snapshotStatus = new Map(products.map((product) => [product.productId, product.snapshotStatus]));
  const head = text.lines;

  return (
    <Table>
      <thead>
        <tr>
          <Th>{head.image}</Th>
          <Th>{head.name}</Th>
          <Th>{head.variant}</Th>
          <Th>{head.unitPrice}</Th>
          <Th>{head.quantity}</Th>
          <Th>{head.lineTotal}</Th>
          <Th>{head.snapshot}</Th>
          <Th>{head.images}</Th>
        </tr>
      </thead>
      <tbody>
        {order.lines.map((line) => {
          const translation = translations[line.lineId];
          return (
            <Tr key={line.lineId}>
              <Td><img src={line.imageUrl} alt="" width={48} height={48} referrerPolicy="no-referrer" className="size-12 rounded-md border border-line object-cover" /></Td>
              <Td>
                {detail.snapshotUrls[line.lineId] ? (
                  <a href={detail.snapshotUrls[line.lineId]} target="_blank" rel="noopener noreferrer">
                    {line.name}
                  </a>
                ) : (
                  line.name
                )}
                {translation?.nameVi && <div className="text-ink-soft">{translation.nameVi}</div>}
              </Td>
              <Td>
                {line.variant}
                {translation?.variantVi && <div className="text-ink-soft">{translation.variantVi}</div>}
              </Td>
              <Td>{formatYuan(line.unitPriceFen)}</Td>
              <Td>{line.quantity}</Td>
              <Td>{formatYuan(line.lineTotalFen)}</Td>
              <Td><Badge tone={snapshotStatus.get(line.productId) === "found" ? "success" : "neutral"}>{snapshotStatus.get(line.productId) === "found" ? text.snapshotFound : text.snapshotMissing}</Badge></Td>
              <Td>
                <Button variant="ghost" size="sm" asChild><a href={api.imagesUrl(order.orderId, line.productId)}><Download />{text.downloadImages}</a></Button>
              </Td>
            </Tr>
          );
        })}
      </tbody>
    </Table>
  );
}

export function OrderDetailPage({ orderId, onBack }: { orderId: string; onBack: () => void }) {
  const order = useQuery({ queryKey: ["order", orderId], queryFn: () => api.getOrder(orderId) });
  const flushInputs = useRef<() => Promise<void>>(async () => {});
  const [exporting, setExporting] = useState(false);

  // Save what is typed first, so the file uses it; then let the browser download.
  async function onExport() {
    setExporting(true);
    try {
      await flushInputs.current();
      window.location.href = api.exportUrl(orderId);
    } catch {
      // The form shows the save error; no file is downloaded.
    } finally {
      setExporting(false);
    }
  }

  if (order.isPending) return <p>{strings.loading}</p>;
  if (order.isError) return <p className="text-danger">{order.error.message === "Order not found" ? text.notFound : strings.error(order.error.message)}</p>;

  const detail = order.data;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={onBack} title={text.back} aria-label={text.back}>
            <ArrowLeft />
          </Button>
          <h1 className="text-xl font-semibold">{text.title(orderId)}</h1>
        </div>
        <Button variant="primary" onClick={onExport} disabled={exporting}>
          <FileSpreadsheet />
          {text.exportExcel}
        </Button>
      </div>
      <Warnings detail={detail} />
      <PriceSummary items={detail.priceSummary} />
      <Card>
        <CardBody>
          <InputsForm detail={detail} flushRef={flushInputs} />
        </CardBody>
      </Card>
      <Card>
        <LinesTable detail={detail} />
      </Card>
    </div>
  );
}
