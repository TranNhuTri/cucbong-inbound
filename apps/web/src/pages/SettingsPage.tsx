import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api } from "../api/client";
import { strings } from "../strings";

const text = strings.settings;

function PairingToken() {
  const [visible, setVisible] = useState(false);
  const token = useQuery({ queryKey: ["pairing-token"], queryFn: api.getPairingToken, enabled: visible });
  return (
    <section>
      <h3>{text.pairingTitle}</h3>
      <p>{text.pairingHelp}</p>
      <button onClick={() => setVisible((value) => !value)}>{visible ? text.hide : text.show}</button>
      {visible && token.data && <code className="token">{token.data}</code>}
    </section>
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
  if (settings.isError) return <p className="error">{strings.error(settings.error.message)}</p>;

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
    <section>
      <h2>{text.title}</h2>
      <form onSubmit={onSubmit} className="inputs">
        <label>
          {text.aiKey}
          <input name="aiKey" type="password" autoComplete="off" placeholder={text.aiKeyPlaceholder} />
        </label>
        <p>{current.hasAiKey && current.aiKeyHint ? text.aiKeyCurrent(current.aiKeyHint) : text.aiKeyNone}</p>
        <label>
          {text.exchangeRate}
          <input name="exchangeRate" type="number" step="any" min="0" defaultValue={current.exchangeRate} />
        </label>
        <label>
          {text.profitMargin}
          <input name="profitMargin" type="number" step="any" min="0" defaultValue={fractionToPercent(current.profitMargin)} />
        </label>
        <button type="submit" disabled={save.isPending}>{text.save}</button>
        {saved && <span>{text.saved}</span>}
        {save.isError && <span className="error">{strings.error(save.error.message)}</span>}
      </form>
      <div className="actions">
        <button onClick={() => testKey.mutate()} disabled={!current.hasAiKey || testKey.isPending}>{text.testKey}</button>
        {testKey.isSuccess && <span>{text.testOk}</span>}
        {testKey.isError && <span className="error">{strings.error(testKey.error.message)}</span>}
      </div>
      <PairingToken />
    </section>
  );
}
