import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AuthGate, useAuth } from "./auth/AuthGate";
import { InvitePage } from "./auth/InvitePage";
import { AppShell } from "./components/AppShell";
import { OrderDetailPage } from "./pages/OrderDetailPage";
import { OrdersPage } from "./pages/OrdersPage";
import { ProductDetailPage } from "./pages/ProductDetailPage";
import { SettingsPage } from "./pages/SettingsPage";
import { UsersPage } from "./pages/UsersPage";

type Page = { name: "orders" } | { name: "order"; orderId: string } | { name: "product"; orderId: string; productId: string } | { name: "users" } | { name: "settings" };

// The page lives in the URL (/, /orders/:id, /orders/:id/products/:productId, /users, /settings), so the browser's back and forward buttons work.
function parsePath(pathname: string): Page {
  if (pathname === "/settings") return { name: "settings" };
  if (pathname === "/users") return { name: "users" };
  const product = /^\/orders\/([^/]+)\/products\/([^/]+)$/.exec(pathname);
  if (product?.[1] && product[2]) return { name: "product", orderId: decodeURIComponent(product[1]), productId: decodeURIComponent(product[2]) };
  const order = /^\/orders\/([^/]+)$/.exec(pathname);
  return order?.[1] ? { name: "order", orderId: decodeURIComponent(order[1]) } : { name: "orders" };
}

function toPath(page: Page): string {
  if (page.name === "settings") return "/settings";
  if (page.name === "users") return "/users";
  if (page.name === "product") return `/orders/${encodeURIComponent(page.orderId)}/products/${encodeURIComponent(page.productId)}`;
  return page.name === "order" ? `/orders/${encodeURIComponent(page.orderId)}` : "/";
}

export function App() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState<Page>(() => parsePath(window.location.pathname));
  // The invite page works without signing in; every other page is behind the sign-in gate.
  const [inviting, setInviting] = useState(() => window.location.pathname === "/invite");

  useEffect(() => {
    const onPopState = () => setPage(parsePath(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function navigate(next: Page) {
    window.history.pushState(null, "", toPath(next));
    setPage(next);
  }

  if (inviting) {
    return (
      <InvitePage
        onDone={(user) => {
          queryClient.clear();
          queryClient.setQueryData(["me"], user);
          window.history.replaceState(null, "", "/");
          setPage({ name: "orders" });
          setInviting(false);
        }}
      />
    );
  }

  return (
    <AuthGate>
      <Pages page={page} navigate={navigate} />
    </AuthGate>
  );
}

function Pages({ page, navigate }: { page: Page; navigate: (page: Page) => void }) {
  const { user } = useAuth();
  // Staff who type /users in the address bar land on the order list.
  const shown: Page = page.name === "users" && user.role !== "manager" ? { name: "orders" } : page;
  return (
    <AppShell active={shown.name === "order" || shown.name === "product" ? "orders" : shown.name} onNavigate={(name) => navigate({ name })}>
      {shown.name === "orders" && <OrdersPage onOpen={(orderId) => navigate({ name: "order", orderId })} />}
      {shown.name === "order" && <OrderDetailPage orderId={shown.orderId} onBack={() => navigate({ name: "orders" })} />}
      {shown.name === "product" && (
        <ProductDetailPage
          orderId={shown.orderId}
          productId={shown.productId}
          onBack={() => navigate({ name: "order", orderId: shown.orderId })}
        />
      )}
      {shown.name === "users" && <UsersPage />}
      {shown.name === "settings" && <SettingsPage />}
    </AppShell>
  );
}
