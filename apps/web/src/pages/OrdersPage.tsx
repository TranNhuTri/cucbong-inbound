import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, Trash2 } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthGate";
import { Button } from "../components/ui/button";
import { Card, CardHeader, CardTitle } from "../components/ui/card";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { formatDate, formatYuan } from "../format";
import { strings } from "../strings";

export function OrdersPage({ onOpen }: { onOpen: (orderId: string) => void }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const orders = useQuery({ queryKey: ["orders"], queryFn: api.listOrders });
  const remove = useMutation({
    mutationFn: api.deleteOrder,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });
  if (orders.isPending) return <p>{strings.loading}</p>;
  if (orders.isError) return <p className="text-danger">{strings.error(orders.error.message)}</p>;

  const { columns } = strings.orders;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{strings.orders.title}</h1>
      {remove.isError && <p className="text-danger">{strings.error(remove.error.message)}</p>}
      <Card>
        <CardHeader>
          <CardTitle>{strings.orders.count(orders.data.orders.length)}</CardTitle>
        </CardHeader>
        {orders.data.orders.length === 0 ? (
          <p className="p-5 text-ink-soft">{strings.orders.empty}</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th className="w-20">{columns.index}</Th>
                <Th>{columns.orderId}</Th>
                <Th>{columns.paidAt}</Th>
                <Th className="text-right">{columns.lineCount}</Th>
                <Th className="text-right">{columns.total}</Th>
                <Th>{columns.importedBy}</Th>
                <Th>{columns.updated}</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {orders.data.orders.map((order) => (
                <Tr key={order.orderId} className="group">
                  <Td>
                    {order.firstImageUrl && (
                      <img src={order.firstImageUrl} alt="" width={48} height={48} referrerPolicy="no-referrer" className="size-12 rounded-md border border-line object-cover" />
                    )}
                  </Td>
                  <Td>
                    {order.orderUrl ? (
                      <a href={order.orderUrl} target="_blank" rel="noopener noreferrer">
                        {order.orderId}
                      </a>
                    ) : (
                      order.orderId
                    )}
                  </Td>
                  <Td>{formatDate(order.paidAt)}</Td>
                  <Td className="text-right">{order.lineCount}</Td>
                  <Td className="text-right font-medium">{formatYuan(order.totalPaidFen)}</Td>
                  <Td>{order.meta.importedBy?.displayName ?? "-"}</Td>
                  <Td>
                    {order.meta.updatedBy ? `${order.meta.updatedBy.displayName}, ` : ""}
                    {formatDate(order.meta.updatedAt)}
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1 opacity-60 transition-opacity group-hover:opacity-100">
                      <Button variant="ghost" size="sm" onClick={() => onOpen(order.orderId)}>
                        <Eye />
                        {strings.orders.open}
                      </Button>
                      <Button variant="ghost" size="sm" asChild>
                        <a href={api.imagesUrl(order.orderId)}>
                          <Download />
                          {strings.orders.downloadImages}
                        </a>
                      </Button>
                      {user.role === "manager" && (
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={remove.isPending}
                          onClick={() => window.confirm(strings.orders.confirmDelete(order.orderId)) && remove.mutate(order.orderId)}
                        >
                          <Trash2 />
                          {strings.orders.delete}
                        </Button>
                      )}
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
