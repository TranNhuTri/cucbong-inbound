import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Save } from "lucide-react";
import { api } from "../api/client";
import { Button } from "../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../components/ui/card";
import { Field, Input } from "../components/ui/input";
import { strings } from "../strings";

const text = strings.settings;

function PairingToken() {
  const [visible, setVisible] = useState(false);
  const token = useQuery({ queryKey: ["pairing-token"], queryFn: api.getPairingToken, enabled: visible });
  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.pairingTitle}</CardTitle>
      </CardHeader>
      <CardBody className="flex flex-col items-start gap-3">
        <p className="text-ink-soft">{text.pairingHelp}</p>
        <Button onClick={() => setVisible((value) => !value)}>
          {visible ? <EyeOff /> : <Eye />}
          {visible ? text.hide : text.show}
        </Button>
        {visible && token.data && <code className="block w-full break-all rounded-lg bg-brand-soft p-3">{token.data}</code>}
      </CardBody>
    </Card>
  );
}

// The server stores the margin as a fraction (0.3); the form shows a percent (30).
const fractionToPercent = (fraction: number): number => Number((fraction * 100).toFixed(4));
const percentToFraction = (percent: number): number => Number((percent / 100).toFixed(6));

export function SettingsPage() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.getSettings });
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: api.updateSettings,
    onSuccess: (updated) => {
      queryClient.setQueryData(["settings"], updated);
      setSaved(true);
    },
  });
  const testKey = useMutation({ mutationFn: api.testAiKey });

  if (settings.isPending) return <p>{strings.loading}</p>;
  if (settings.isError) return <p className="text-danger">{strings.error(settings.error.message)}</p>;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const aiKey = String(form.get("aiKey") ?? "").trim();
    setSaved(false);
    save.mutate({
      ...(aiKey ? { aiKey } : {}),
      exchangeRate: Number(form.get("exchangeRate")),
      profitMargin: percentToFraction(Number(form.get("profitMargin"))),
    });
    event.currentTarget.reset();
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
          <form onSubmit={onSubmit} className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Field label={text.aiKey}>
                <Input name="aiKey" type="password" autoComplete="off" placeholder={text.aiKeyPlaceholder} />
              </Field>
              <p className="text-xs text-ink-soft">{current.hasAiKey && current.aiKeyHint ? text.aiKeyCurrent(current.aiKeyHint) : text.aiKeyNone}</p>
            </div>
            <Field label={text.exchangeRate}>
              <Input name="exchangeRate" type="number" step="any" min="0" defaultValue={current.exchangeRate} />
            </Field>
            <Field label={text.profitMargin}>
              <Input name="profitMargin" type="number" step="any" min="0" defaultValue={fractionToPercent(current.profitMargin)} />
            </Field>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <Button type="submit" variant="primary" disabled={save.isPending}>
                <Save />
                {text.save}
              </Button>
              <Button type="button" onClick={() => testKey.mutate()} disabled={!current.hasAiKey || testKey.isPending}>
                <KeyRound />
                {text.testKey}
              </Button>
              {saved && <span className="text-success">{text.saved}</span>}
              {testKey.isSuccess && <span className="text-success">{text.testOk}</span>}
              {save.isError && <span className="text-danger">{strings.error(save.error.message)}</span>}
              {testKey.isError && <span className="text-danger">{strings.error(testKey.error.message)}</span>}
            </div>
          </form>
        </CardBody>
      </Card>
      <PairingToken />
    </div>
  );
}
