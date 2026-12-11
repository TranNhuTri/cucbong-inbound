import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { formatDate, formatYuan } from "../format";
import { strings } from "../strings";

export function OrdersPage({ onOpen }: { onOpen: (orderId: string) => void }) {
  const orders = useQuery({ queryKey: ["orders"], queryFn: api.listOrders });
  if (orders.isPending) return <p>{strings.loading}</p>;
  if (orders.isError) return <p className="error">{strings.error(orders.error.message)}</p>;

  const { columns } = strings.orders;
  return (
    <section>
      <h2>{strings.orders.title}</h2>
      {orders.data.orders.length === 0 ? (
        <p>{strings.orders.empty}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>{columns.orderId}</th>
              <th>{columns.paidAt}</th>
              <th>{columns.lineCount}</th>
              <th>{columns.total}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {orders.data.orders.map((order) => (
              <tr key={order.orderId}>
                <td>{order.orderId}</td>
                <td>{formatDate(order.paidAt)}</td>
                <td>{order.lineCount}</td>
                <td>{formatYuan(order.totalPaidFen)}</td>
                <td>
                  <button onClick={() => onOpen(order.orderId)}>{strings.orders.open}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
