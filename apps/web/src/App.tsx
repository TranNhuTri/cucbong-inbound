import { useState } from "react";
import { OrderDetailPage } from "./pages/OrderDetailPage";
import { OrdersPage } from "./pages/OrdersPage";
import { SettingsPage } from "./pages/SettingsPage";
import { strings } from "./strings";

type Page = { name: "orders" } | { name: "order"; orderId: string } | { name: "settings" };

export function App() {
  const [page, setPage] = useState<Page>({ name: "orders" });
  return (
    <>
      <header>
        <strong>{strings.appName}</strong>
        <nav>
          <button onClick={() => setPage({ name: "orders" })}>{strings.nav.orders}</button>
          <button onClick={() => setPage({ name: "settings" })}>{strings.nav.settings}</button>
        </nav>
      </header>
      <main>
        {page.name === "orders" && <OrdersPage onOpen={(orderId) => setPage({ name: "order", orderId })} />}
        {page.name === "order" && <OrderDetailPage orderId={page.orderId} onBack={() => setPage({ name: "orders" })} />}
        {page.name === "settings" && <SettingsPage />}
      </main>
    </>
  );
}
