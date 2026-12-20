import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Link, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "../api/client";
import { Button } from "../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../components/ui/card";
import { formatDate } from "../format";
import { strings } from "../strings";

const text = strings.settings.mcp;
const MCP_URL = `${window.location.origin}/mcp`;

// A value the person copies into an AI app, with its own copy button.
function CopyValue({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(value);
    setCopied(true);
  }
  return (
    <div className="flex w-full flex-col items-start gap-1.5">
      <span className="text-xs font-medium text-ink-soft">{label}</span>
      <code className="block w-full break-all rounded-lg bg-brand-soft p-3">{value}</code>
      <Button size="sm" onClick={() => void copy()}>
        {copied ? <Check /> : <Copy />}
        {copied ? text.copied : text.copy}
      </Button>
    </div>
  );
}

// The token the person's AI client uses. It is shown once, with the values to paste into each Claude app.
export function McpConnectionCard() {
  const queryClient = useQueryClient();
  const info = useQuery({ queryKey: ["mcp-token"], queryFn: api.getMcpToken });
  const [shown, setShown] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["mcp-token"] });
  const create = useMutation({
    mutationFn: api.createMcpToken,
    onSuccess: (created) => {
      setShown(created.token);
      void refresh();
    },
  });
  const revoke = useMutation({
    mutationFn: api.revokeMcpToken,
    onSuccess: () => {
      setShown(null);
      void refresh();
    },
  });
  const current = info.data;
  const active = current !== null && current !== undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.title}</CardTitle>
      </CardHeader>
      <CardBody className="flex flex-col items-start gap-3">
        <p className="text-sm text-ink-soft">{text.intro}</p>
        {info.isPending ? (
          <p>{strings.loading}</p>
        ) : info.isError ? (
          <p className="text-danger">{strings.error(info.error.message)}</p>
        ) : (
          <p className="text-ink-soft">{active ? text.current(current.hint, formatDate(current.createdAt), current.lastUsedAt ? formatDate(current.lastUsedAt) : null) : text.none}</p>
        )}
        {shown && (
          <div className="flex w-full flex-col items-start gap-3">
            <p className="rounded-lg bg-danger-soft px-4 py-2.5 text-sm text-danger">{text.shownOnce}</p>
            <CopyValue label={text.urlLabel} value={MCP_URL} />
            <CopyValue label={text.tokenLabel} value={shown} />
            <CopyValue label={text.headerLabel} value={`Bearer ${shown}`} />
            <CopyValue label={text.commandLabel} value={`claude mcp add --transport http cucbong ${MCP_URL} --header "Authorization: Bearer ${shown}"`} />
          </div>
        )}
        <div className="flex flex-col gap-1 text-sm text-ink-soft">
          <p className="font-medium text-ink">{text.stepsTitle}</p>
          <p>{text.steps.code}</p>
          <p>{text.steps.web}</p>
          <p>{text.steps.sleep}</p>
        </div>
        {active && <p className="text-xs text-ink-soft">{text.warnReplace}</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={create.isPending || info.isPending} onClick={() => create.mutate()}>
            <Link />
            {active ? text.recreate : text.create}
          </Button>
          {active && (
            <Button variant="danger" disabled={revoke.isPending} onClick={() => window.confirm(text.confirmRevoke) && revoke.mutate()}>
              <Trash2 />
              {text.revoke}
            </Button>
          )}
        </div>
        {(create.isError || revoke.isError) && <p className="text-sm text-danger">{strings.error((create.error ?? revoke.error)?.message ?? "")}</p>}
      </CardBody>
    </Card>
  );
}
