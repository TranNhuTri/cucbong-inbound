import type { OrderDetailResponse, OrderPriceItem } from "@cucbong/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type MutableRefObject } from "react";
import { api } from "../api/client";
import { formatYuan } from "../format";
import { strings } from "../strings";

const text = strings.detail;
const AUTOSAVE_DELAY_MS = 500;

function Warnings({ detail }: { detail: OrderDetailResponse }) {
  const { totalMismatch, missingFields } = detail.warnings;
  return (
    <>
      {totalMismatch && <p className="warning">{text.warningTotal(formatYuan(totalMismatch.expectedFen), formatYuan(totalMismatch.actualFen))}</p>}
      {missingFields.length > 0 && <p className="warning">{text.warningFields(missingFields.join(", "))}</p>}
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
    <ul className="price-summary">
      {items.filter((item) => !isEmptyPromotion(item)).map(({ key, amountFen }) => (
        <li key={key}>
          {text.price[key]}: {formatYuan(amountFen)}
        </li>
      ))}
    </ul>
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
    mutationFn: (inputs: Parameters<typeof api.updateOrder>[1]) => api.updateOrder(detail.order.orderId, inputs),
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
    <form ref={formRef} onChange={onChange} onSubmit={(event) => event.preventDefault()} className="inputs">
      <label>
        {text.exchangeRate}
        <input name="exchangeRate" type="number" step="any" min="0" defaultValue={inputs.exchangeRate ?? ""} />
      </label>
      <label>
        {text.warehouseFee}
        <input name="warehouseFeeVnd" type="number" min="0" defaultValue={inputs.warehouseFeeVnd ?? ""} />
      </label>
      <label>
        {text.weight}
        <input name="weightKg" type="number" step="any" min="0" defaultValue={inputs.weightGrams === null ? "" : inputs.weightGrams / 1000} />
      </label>
      <label>
        {text.notes}
        <input name="notes" defaultValue={inputs.notes ?? ""} />
      </label>
      {save.isPending && <span>{text.saving}</span>}
      {saved && !save.isPending && <span>{text.saved}</span>}
      {save.isError && <span className="error">{strings.error(save.error.message)}</span>}
    </form>
  );
}

function LinesTable({ detail }: { detail: OrderDetailResponse }) {
  const { order, translations, products } = detail;
  const snapshotStatus = new Map(products.map((product) => [product.productId, product.snapshotStatus]));
  const head = text.lines;

  return (
    <table>
      <thead>
        <tr>
          <th>{head.image}</th>
          <th>{head.name}</th>
          <th>{head.variant}</th>
          <th>{head.unitPrice}</th>
          <th>{head.quantity}</th>
          <th>{head.lineTotal}</th>
          <th>{head.snapshot}</th>
          <th>{head.images}</th>
        </tr>
      </thead>
      <tbody>
        {order.lines.map((line) => {
          const translation = translations[line.lineId];
          return (
            <tr key={line.lineId}>
              <td><img src={line.imageUrl} alt="" width={48} height={48} referrerPolicy="no-referrer" /></td>
              <td>
                {detail.snapshotUrls[line.lineId] ? (
                  <a href={detail.snapshotUrls[line.lineId]} target="_blank" rel="noopener noreferrer">
                    {line.name}
                  </a>
                ) : (
                  line.name
                )}
                {translation?.nameVi && <div className="vi">{translation.nameVi}</div>}
              </td>
              <td>
                {line.variant}
                {translation?.variantVi && <div className="vi">{translation.variantVi}</div>}
              </td>
              <td>{formatYuan(line.unitPriceFen)}</td>
              <td>{line.quantity}</td>
              <td>{formatYuan(line.lineTotalFen)}</td>
              <td>{snapshotStatus.get(line.productId) === "found" ? text.snapshotFound : text.snapshotMissing}</td>
              <td>
                <a className="button" href={api.imagesUrl(order.orderId, line.productId)}>{text.downloadImages}</a>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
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
  if (order.isError) return <p className="error">{order.error.message === "Order not found" ? text.notFound : strings.error(order.error.message)}</p>;

  const detail = order.data;
  return (
    <section>
      <button onClick={onBack}>{text.back}</button>
      <PriceSummary items={detail.priceSummary} />
      <Warnings detail={detail} />
      <div className="inputs-row">
        <InputsForm detail={detail} flushRef={flushInputs} />
        <button onClick={onExport} disabled={exporting}>{text.exportExcel}</button>
      </div>
      <LinesTable detail={detail} />
    </section>
  );
}
