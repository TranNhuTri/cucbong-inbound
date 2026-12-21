import { ArrowLeft } from "lucide-react";
import { Button } from "../components/ui/button";
import { strings } from "../strings";

const text = strings.product;

// Placeholder: the real page (variants, attributes, SEO editor) replaces this body in the next task.
export function ProductDetailPage({ orderId, productId, onBack }: { orderId: string; productId: string; onBack: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={onBack} title={text.back(orderId)} aria-label={text.back(orderId)}>
          <ArrowLeft />
        </Button>
        <h1 className="text-xl font-semibold">{text.title(productId)}</h1>
      </div>
    </div>
  );
}
