const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

export function formatYuan(fen: number): string {
  return `¥${(fen / 100).toFixed(2)}`;
}

export function formatDate(iso: string): string {
  return date.format(new Date(iso));
}
