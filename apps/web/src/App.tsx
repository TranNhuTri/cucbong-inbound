import { useEffect, useState } from "react";
import { AppShell } from "./components/AppShell";
import { OrderDetailPage } from "./pages/OrderDetailPage";
import { OrdersPage } from "./pages/OrdersPage";
import { SettingsPage } from "./pages/SettingsPage";

type Page = { name: "orders" } | { name: "order"; orderId: string } | { name: "settings" };

// The page lives in the URL (/, /orders/:id, /settings), so the browser's back and forward buttons work.
function parsePath(pathname: string): Page {
  if (pathname === "/settings") return { name: "settings" };
  const order = /^\/orders\/([^/]+)$/.exec(pathname);
  return order?.[1] ? { name: "order", orderId: decodeURIComponent(order[1]) } : { name: "orders" };
}

function toPath(page: Page): string {
  if (page.name === "settings") return "/settings";
  return page.name === "order" ? `/orders/${encodeURIComponent(page.orderId)}` : "/";
}

export function App() {
  const [page, setPage] = useState<Page>(() => parsePath(window.location.pathname));

  useEffect(() => {
    const onPopState = () => setPage(parsePath(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function navigate(next: Page) {
    window.history.pushState(null, "", toPath(next));
    setPage(next);
  }

  return (
    <AppShell active={page.name === "settings" ? "settings" : "orders"} onNavigate={(name) => navigate({ name })}>
      {page.name === "orders" && <OrdersPage onOpen={(orderId) => navigate({ name: "order", orderId })} />}
      {page.name === "order" && <OrderDetailPage orderId={page.orderId} onBack={() => navigate({ name: "orders" })} />}
      {page.name === "settings" && <SettingsPage />}
    </AppShell>
  );
}
