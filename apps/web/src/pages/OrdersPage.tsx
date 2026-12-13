import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import { formatDate, formatYuan } from "../format";
import { strings } from "../strings";

export function OrdersPage({ onOpen }: { onOpen: (orderId: string) => void }) {
  const queryClient = useQueryClient();
  const orders = useQuery({ queryKey: ["orders"], queryFn: api.listOrders });
  const remove = useMutation({
    mutationFn: api.deleteOrder,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
  if (orders.isPending) return <p>{strings.loading}</p>;
  if (orders.isError) return <p className="error">{strings.error(orders.error.message)}</p>;

  const { columns } = strings.orders;
  return (
    <section>
      <h2>{strings.orders.title}</h2>
      {remove.isError && <p className="error">{strings.error(remove.error.message)}</p>}
      {orders.data.orders.length === 0 ? (
        <p>{strings.orders.empty}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>{columns.index}</th>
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
                <td>
                  {order.firstImageUrl && <img src={order.firstImageUrl} alt="" width={48} height={48} referrerPolicy="no-referrer" />}
                </td>
                <td>
                  {order.orderUrl ? (
                    <a href={order.orderUrl} target="_blank" rel="noopener noreferrer">
                      {order.orderId}
                    </a>
                  ) : (
                    order.orderId
                  )}
                </td>
                <td>{formatDate(order.paidAt)}</td>
                <td>{order.lineCount}</td>
                <td>{formatYuan(order.totalPaidFen)}</td>
                <td>
                  <button onClick={() => onOpen(order.orderId)}>{strings.orders.open}</button>
                  <a className="button" href={api.imagesUrl(order.orderId)}>{strings.orders.downloadImages}</a>
                  <button className="danger" disabled={remove.isPending} onClick={() => window.confirm(strings.orders.confirmDelete(order.orderId)) && remove.mutate(order.orderId)}>
                    {strings.orders.delete}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
