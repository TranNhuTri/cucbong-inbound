import { MAX_PRIORITY_KEYWORDS_CHARS, MAX_SHOP_INFO_CHARS } from "@cucbong/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "../api/client";
import { Button } from "../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../components/ui/card";
import { Field, Textarea } from "../components/ui/input";
import { strings } from "../strings";

const text = strings.settings;

// The shop info block and the priority keywords. Everyone reads them; only a manager changes them.
export function SeoSettingsCard({ isManager }: { isManager: boolean }) {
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

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaved(false);
    save.mutate({ shopInfoBlock: String(form.get("shopInfoBlock") ?? "").trim(), priorityKeywords: String(form.get("priorityKeywords") ?? "").trim() });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.seo.title}</CardTitle>
      </CardHeader>
      <CardBody>
        {settings.isPending ? (
          <p>{strings.loading}</p>
        ) : settings.isError ? (
          <p className="text-danger">{strings.error(settings.error.message)}</p>
        ) : (
          <form onSubmit={onSubmit} className="grid max-w-2xl gap-4">
            <Field label={text.seo.shopInfoBlock}>
              <Textarea name="shopInfoBlock" defaultValue={settings.data.shopInfoBlock ?? ""} maxLength={MAX_SHOP_INFO_CHARS} disabled={!isManager} />
              <span className="text-xs text-ink-soft">{text.seo.shopInfoHelp}</span>
            </Field>
            <Field label={text.seo.priorityKeywords}>
              <Textarea name="priorityKeywords" defaultValue={settings.data.priorityKeywords ?? ""} maxLength={MAX_PRIORITY_KEYWORDS_CHARS} className="min-h-32" disabled={!isManager} />
              <span className="text-xs text-ink-soft">{text.seo.priorityKeywordsHelp}</span>
            </Field>
            {isManager ? (
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" variant="primary" disabled={save.isPending}>
                  <Save />
                  {text.save}
                </Button>
                {saved && !save.isPending && <span className="text-sm text-ink-soft">{text.saved}</span>}
                {save.isError && <span className="text-sm text-danger">{strings.error(save.error.message)}</span>}
              </div>
            ) : (
              <p className="text-sm text-ink-soft">{text.managerOnly}</p>
            )}
          </form>
        )}
      </CardBody>
    </Card>
  );
}
