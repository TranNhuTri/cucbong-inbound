import { PAIR_MESSAGE_TYPE, pairAckSchema, type SnapshotLock } from "@cucbong/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Link, LockOpen, Save, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthGate";
import { Button } from "../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../components/ui/card";
import { Field, Input } from "../components/ui/input";
import { formatDate } from "../format";
import { strings } from "../strings";
import { McpConnectionCard } from "./McpConnectionCard";
import { SeoSettingsCard } from "./SeoSettingsCard";

const text = strings.settings;

// How long to wait for the extension to confirm before suggesting the manual way.
const PAIR_ACK_WAIT_MS = 2000;
type PairState = "idle" | "waiting" | "paired" | "missing";

function ExtensionPairing() {
  const queryClient = useQueryClient();
  const info = useQuery({ queryKey: ["extension-token"], queryFn: api.getExtensionToken });
  const [shown, setShown] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pairState, setPairState] = useState<PairState>("idle");

  // The extension answers on this same page; no answer in time means it is not installed or not updated.
  useEffect(() => {
    if (pairState !== "waiting") return;
    const onMessage = (event: MessageEvent) => {
      if (event.source === window && event.origin === window.location.origin && pairAckSchema.safeParse(event.data).success) setPairState("paired");
    };
    window.addEventListener("message", onMessage);
    const timer = window.setTimeout(() => setPairState((state) => (state === "waiting" ? "missing" : state)), PAIR_ACK_WAIT_MS);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
    };
  }, [pairState]);

  const create = useMutation({
    mutationFn: api.createExtensionToken,
    onSuccess: (created) => {
      setShown(created.token);
      setCopied(false);
      setPairState("waiting");
      window.postMessage({ type: PAIR_MESSAGE_TYPE, token: created.token, serverUrl: window.location.origin }, window.location.origin);
      void queryClient.invalidateQueries({ queryKey: ["extension-token"] });
    },
  });
  const revoke = useMutation({
    mutationFn: api.revokeExtensionToken,
    onSuccess: () => {
      setShown(null);
      setPairState("idle");
      void queryClient.invalidateQueries({ queryKey: ["extension-token"] });
    },
  });
  const current = info.data;
  const paired = current !== null && current !== undefined;

  async function copy(token: string) {
    await navigator.clipboard.writeText(token);
    setCopied(true);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.pairing.title}</CardTitle>
      </CardHeader>
      <CardBody className="flex flex-col items-start gap-3">
        {info.isPending ? (
          <p>{strings.loading}</p>
        ) : info.isError ? (
          <p className="text-danger">{strings.error(info.error.message)}</p>
        ) : (
          <p className="text-ink-soft">{paired ? text.pairing.current(current.hint, formatDate(current.createdAt), current.lastUsedAt ? formatDate(current.lastUsedAt) : null, pairState === "paired") : text.pairing.none}</p>
        )}
        {pairState === "waiting" && <p className="text-sm text-ink-soft">{text.pairing.waiting}</p>}
        {pairState === "paired" && <p className="text-sm text-success">{text.pairing.paired}</p>}
        {shown && pairState !== "paired" && (
          <div className="flex w-full flex-col items-start gap-2">
            {pairState === "missing" && <p className="text-sm text-danger">{text.pairing.missing}</p>}
            <p className="text-sm text-danger">{text.pairing.shownOnce}</p>
            <code className="block w-full break-all rounded-lg bg-brand-soft p-3">{shown}</code>
            <Button onClick={() => void copy(shown)}>
              {copied ? <Check /> : <Copy />}
              {copied ? text.pairing.copied : text.pairing.copy}
            </Button>
          </div>
        )}
        {paired && <p className="text-xs text-ink-soft">{text.pairing.warnReplace}</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={create.isPending || info.isPending} onClick={() => create.mutate()}>
            <Link />
            {paired ? text.pairing.recreate : text.pairing.create}
          </Button>
          {paired && (
            <Button variant="danger" disabled={revoke.isPending} onClick={() => window.confirm(text.pairing.confirmRevoke) && revoke.mutate()}>
              <Trash2 />
              {text.pairing.revoke}
            </Button>
          )}
        </div>
        {(create.isError || revoke.isError) && <p className="text-sm text-danger">{strings.error((create.error ?? revoke.error)?.message ?? "")}</p>}
      </CardBody>
    </Card>
  );
}

function heldMessage(lock: Extract<SnapshotLock, { held: true }>): string {
  return text.lock.heldBy(lock.owner.displayName, formatDate(lock.expiresAt));
}

// Manager only: frees the lock when its owner closed the browser and does not want to wait for it to expire.
function SnapshotLockCard() {
  const queryClient = useQueryClient();
  const lock = useQuery({ queryKey: ["snapshot-lock"], queryFn: api.getSnapshotLock });
  const force = useMutation({
    mutationFn: api.forceReleaseSnapshotLock,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["snapshot-lock"] }),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.lock.title}</CardTitle>
      </CardHeader>
      <CardBody className="flex flex-col items-start gap-3">
        {lock.isPending ? (
          <p>{strings.loading}</p>
        ) : lock.isError ? (
          <p className="text-danger">{strings.error(lock.error.message)}</p>
        ) : lock.data.held ? (
          <>
            <p>{heldMessage(lock.data)}</p>
            <Button variant="danger" disabled={force.isPending} onClick={() => window.confirm(text.lock.confirmForce) && force.mutate()}>
              <LockOpen />
              {text.lock.force}
            </Button>
          </>
        ) : (
          <p className="text-ink-soft">{text.lock.free}</p>
        )}
        {force.isError && <p className="text-sm text-danger">{strings.error(force.error.message)}</p>}
      </CardBody>
    </Card>
  );
}

// The server stores the margin as a fraction (0.3); the form shows a percent (30).
const fractionToPercent = (fraction: number): number => Number((fraction * 100).toFixed(4));
const percentToFraction = (percent: number): number => Number((percent / 100).toFixed(6));

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isManager = user.role === "manager";
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.getSettings });
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: api.updateSettings,
    onSuccess: (updated) => {
      queryClient.setQueryData(["settings"], updated);
      setSaved(true);
    },
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaved(false);
    save.mutate({ exchangeRate: Number(form.get("exchangeRate")), profitMargin: percentToFraction(Number(form.get("profitMargin"))) });
  }

  const current = settings.data;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{text.title}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{text.generalTitle}</CardTitle>
        </CardHeader>
        <CardBody>
          {settings.isPending ? (
            <p>{strings.loading}</p>
          ) : settings.isError ? (
            <p className="text-danger">{strings.error(settings.error.message)}</p>
          ) : (
            <form onSubmit={onSubmit} className="grid max-w-2xl gap-4 sm:grid-cols-2">
              <Field label={text.exchangeRate}>
                <Input name="exchangeRate" type="number" step="any" min="0" defaultValue={current?.exchangeRate} disabled={!isManager} />
              </Field>
              <Field label={text.profitMargin}>
                <Input name="profitMargin" type="number" step="any" min="0" defaultValue={current ? fractionToPercent(current.profitMargin) : undefined} disabled={!isManager} />
              </Field>
              {isManager ? (
                <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                  <Button type="submit" variant="primary" disabled={save.isPending}>
                    <Save />
                    {text.save}
                  </Button>
                  {saved && !save.isPending && <span className="text-sm text-ink-soft">{text.saved}</span>}
                  {save.isError && <span className="text-sm text-danger">{strings.error(save.error.message)}</span>}
                </div>
              ) : (
                <p className="text-sm text-ink-soft sm:col-span-2">{text.managerOnly}</p>
              )}
            </form>
          )}
        </CardBody>
      </Card>
      <ExtensionPairing />
      <McpConnectionCard />
      <SeoSettingsCard isManager={isManager} />
      {isManager && <SnapshotLockCard />}
    </div>
  );
}
