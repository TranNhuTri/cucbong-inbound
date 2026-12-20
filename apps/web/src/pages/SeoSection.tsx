import { MAX_DESCRIPTION_CHARS, MAX_NAME_CHARS, type OrderDetailResponse, type Product, type SeoContentView } from "@cucbong/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Save, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { api } from "../api/client";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../components/ui/card";
import { Field, Input, Textarea } from "../components/ui/input";
import { strings } from "../strings";

const text = strings.detail.seo;
// Same blank line the server puts between the description and the shop info block.
const SHOP_INFO_SEPARATOR_CHARS = 2;

interface Draft {
  name: string;
  description: string;
}

function Counter({ used, max }: { used: number; max: number }) {
  return <span className={used > max ? "text-danger" : "text-ink-soft"}>{text.counter(used, max)}</span>;
}

// One product: its original name, and the SEO name and description a person can edit.
// The draft holds only what the person typed; without one, the saved content is shown, so the page
// can keep refreshing (the AI may save at any time) without wiping what someone is typing.
function SeoCard({ orderId, product, imageUrl, content, shopInfoBlock }: { orderId: string; product: Product; imageUrl: string; content: SeoContentView | undefined; shopInfoBlock: string }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const name = draft?.name ?? content?.name ?? "";
  const description = draft?.description ?? content?.description ?? "";
  const save = useMutation({
    mutationFn: () => api.updateSeo(product.productId, { name, description }),
    onSuccess: ({ seo }) => {
      queryClient.setQueryData<OrderDetailResponse>(["order", orderId], (old) => (old ? { ...old, seo: { ...old.seo, [product.productId]: seo } } : old));
      setDraft(null);
    },
  });
  const edit = (change: Partial<Draft>) => setDraft({ name, description, ...change });
  const shown = shopInfoBlock ? description.length + SHOP_INFO_SEPARATOR_CHARS + shopInfoBlock.length : description.length;
  const canSave = draft !== null && name.trim() !== "" && description.trim() !== "";

  return (
    <Card>
      <CardBody className="flex gap-4">
        <img src={imageUrl} alt="" width={64} height={64} referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-md border border-line object-cover" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <p className="text-sm text-ink-soft">
            <span className="font-medium text-ink">{text.originalName}:</span> {product.name}
          </p>
          {!content && draft === null && <p className="text-sm text-ink-soft">{text.empty}</p>}
          <Field label={text.name}>
            <Input value={name} onChange={(event) => edit({ name: event.target.value })} />
            <Counter used={name.length} max={MAX_NAME_CHARS} />
          </Field>
          <Field label={text.description}>
            <Textarea value={description} onChange={(event) => edit({ description: event.target.value })} className="min-h-40" />
            <Counter used={shown} max={MAX_DESCRIPTION_CHARS} />
          </Field>
          {shopInfoBlock && (
            <div className="rounded-lg bg-brand-soft p-3 text-sm">
              <p className="mb-1 text-xs font-medium text-ink-soft">{text.shopBlock}</p>
              <p className="whitespace-pre-wrap">{shopInfoBlock}</p>
            </div>
          )}
          {content && draft === null && content.warnings.length > 0 && (
            <ul className="flex flex-col gap-1">
              {content.warnings.map((code) => (
                <li key={code} className="flex items-center gap-2 text-sm text-danger">
                  <TriangleAlert className="size-4 shrink-0" />
                  {text.warnings[code]}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" size="sm" disabled={!canSave || save.isPending} onClick={() => save.mutate()}>
              <Save />
              {save.isPending ? text.saving : text.save}
            </Button>
            {draft !== null && <Badge>{text.unsaved}</Badge>}
            {save.isError && <span className="text-sm text-danger">{strings.error(save.error.message)}</span>}
          </div>
        </div>
      </CardBody>
    </Card>
  );
}

// "Nội dung SEO" of an order. The order is refreshed every few seconds by the page, so what the AI saves shows up here.
export function SeoSection({ detail }: { detail: OrderDetailResponse }) {
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.getSettings });
  const [copied, setCopied] = useState(false);
  const orderId = detail.order.orderId;
  const seo = detail.seo ?? {};
  const shopInfoBlock = settings.data?.shopInfoBlock?.trim() ?? "";
  const imageOf = new Map(detail.order.lines.map((line) => [line.productId, line.imageUrl]));
  const done = detail.products.filter((product) => seo[product.productId]).length;

  // Products with a problem first, then the ones still empty, then the rest.
  const rank = (product: Product) => {
    const content = seo[product.productId];
    return content ? (content.warnings.length > 0 ? 0 : 2) : 1;
  };
  const sorted = [...detail.products].sort((a, b) => rank(a) - rank(b));

  async function copy() {
    await navigator.clipboard.writeText(text.command(orderId));
    setCopied(true);
  }

  return (
    <div className="flex flex-col gap-3">
      <Card>
        <CardHeader>
          <CardTitle>{text.title}</CardTitle>
          <span className="text-sm text-ink-soft">{text.summary(done, detail.products.length)}</span>
        </CardHeader>
        <CardBody className="flex flex-col items-start gap-3">
          <p className="text-sm text-ink-soft">{text.help}</p>
          <Button onClick={() => void copy()}>
            {copied ? <Check /> : <Copy />}
            {copied ? text.copiedCommand : text.copyCommand}
          </Button>
        </CardBody>
      </Card>
      {sorted.map((product) => (
        <SeoCard
          key={product.productId}
          orderId={orderId}
          product={product}
          imageUrl={imageOf.get(product.productId) ?? ""}
          content={seo[product.productId]}
          shopInfoBlock={shopInfoBlock}
        />
      ))}
    </div>
  );
}
