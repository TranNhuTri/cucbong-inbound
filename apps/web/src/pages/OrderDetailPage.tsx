import type { OrderDetailResponse, SettingsResponse } from "@cucbong/core";
import { calculateLandedCost } from "@cucbong/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api } from "../api/client";
import { formatDate, formatVnd, formatYuan } from "../format";
import { strings } from "../strings";

const text = strings.detail;

function Warnings({ detail }: { detail: OrderDetailResponse }) {
  const { totalMismatch, missingFields } = detail.warnings;
  return (
    <>
      {totalMismatch && <p className="warning">{text.warningTotal(formatYuan(totalMismatch.expectedFen), formatYuan(totalMismatch.actualFen))}</p>}
      {missingFields.length > 0 && <p className="warning">{text.warningFields(missingFields.join(", "))}</p>}
    </>
  );
}

function InputsForm({ detail }: { detail: OrderDetailResponse }) {
  const queryClient = useQueryClient();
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

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaved(false);
    save.mutate({
      exchangeRate: number(form, "exchangeRate"),
      warehouseFeeVnd: number(form, "warehouseFeeVnd"),
      weightGrams: number(form, "weightGrams"),
      notes: String(form.get("notes") ?? "").trim() || null,
    });
  }

  const { inputs } = detail;
  return (
    <form onSubmit={onSubmit} className="inputs">
      <h3>{text.inputsTitle}</h3>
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
        <input name="weightGrams" type="number" min="0" defaultValue={inputs.weightGrams ?? ""} />
      </label>
      <label>
        {text.notes}
        <input name="notes" defaultValue={inputs.notes ?? ""} />
      </label>
      <button type="submit" disabled={save.isPending}>{text.save}</button>
      {saved && <span>{text.saved}</span>}
      {save.isError && <span className="error">{strings.error(save.error.message)}</span>}
    </form>
  );
}

function LinesTable({ detail, settings }: { detail: OrderDetailResponse; settings: SettingsResponse }) {
  const { order, inputs, translations, products } = detail;
  const costs = calculateLandedCost(order, {
    exchangeRate: inputs.exchangeRate ?? settings.exchangeRate,
    warehouseFeeVnd: inputs.warehouseFeeVnd ?? 0,
    profitMargin: settings.profitMargin,
  });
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
          <th>{head.landedUnit}</th>
          <th>{head.suggested}</th>
          <th>{head.snapshot}</th>
        </tr>
      </thead>
      <tbody>
        {order.lines.map((line, index) => {
          const cost = costs.lines[index];
          const translation = translations[line.lineId];
          return (
            <tr key={line.lineId}>
              <td><img src={line.imageUrl} alt="" width={48} height={48} referrerPolicy="no-referrer" /></td>
              <td>
                {line.name}
                {translation?.nameVi && <div className="vi">{translation.nameVi}</div>}
              </td>
              <td>
                {line.variant}
                {translation?.variantVi && <div className="vi">{translation.variantVi}</div>}
              </td>
              <td>{formatYuan(line.unitPriceFen)}</td>
              <td>{line.quantity}</td>
              <td>{formatYuan(line.lineTotalFen)}</td>
              <td>{cost ? formatVnd(cost.landedUnitVnd) : ""}</td>
              <td>{cost ? formatVnd(cost.suggestedPriceVnd) : ""}</td>
              <td>{snapshotStatus.get(line.productId) === "found" ? text.snapshotFound : text.snapshotMissing}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function OrderDetailPage({ orderId, onBack }: { orderId: string; onBack: () => void }) {
  const queryClient = useQueryClient();
  const order = useQuery({ queryKey: ["order", orderId], queryFn: () => api.getOrder(orderId) });
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.getSettings });
  const translate = useMutation({
    mutationFn: () => api.translateOrder(orderId),
    onSuccess: (updated) => queryClient.setQueryData(["order", orderId], updated),
  });

  if (order.isPending || settings.isPending) return <p>{strings.loading}</p>;
  if (order.isError) return <p className="error">{order.error.message === "Order not found" ? text.notFound : strings.error(order.error.message)}</p>;
  if (settings.isError) return <p className="error">{strings.error(settings.error.message)}</p>;

  const detail = order.data;
  return (
    <section>
      <button onClick={onBack}>{text.back}</button>
      <h2>{detail.order.orderId}</h2>
      <p>
        {text.seller}: {detail.order.sellerName ?? "-"} · {text.paidAt}: {formatDate(detail.order.paidAt)} · {text.tracking}: {detail.order.trackingNumber ?? "-"}
      </p>
      <p>
        {text.shipping}: {formatYuan(detail.order.shippingFeeFen)} · {text.discount}: {formatYuan(detail.order.discountFen)} · {text.totalPaid}: {formatYuan(detail.order.totalPaidFen)}
      </p>
      <Warnings detail={detail} />
      <InputsForm key={JSON.stringify(detail.inputs)} detail={detail} />
      <div className="actions">
        <button onClick={() => translate.mutate()} disabled={translate.isPending}>
          {translate.isPending ? text.translating : text.translate}
        </button>
        <a className="button" href={api.exportUrl(orderId)}>{text.exportExcel}</a>
        {translate.isError && <span className="error">{strings.error(translate.error.message)}</span>}
      </div>
      <LinesTable detail={detail} settings={settings.data} />
    </section>
  );
}
