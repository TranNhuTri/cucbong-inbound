import type { InviteLinkResponse, Role, UserListResponse } from "@cucbong/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Check, Copy, Link2, Link2Off, UserPlus, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthGate";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../components/ui/card";
import { Field, Input } from "../components/ui/input";
import { Table, Td, Th, Tr } from "../components/ui/table";
import { formatDate } from "../format";
import { strings } from "../strings";

const text = strings.users;
type UserListItem = UserListResponse["users"][number];

// The link is shown once, in this box. Closing the box is the only way to lose it, so it says so.
function LinkBox({ link, onClose }: { link: InviteLinkResponse; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(link.inviteUrl);
    setCopied(true);
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.linkTitle(link.user.displayName)}</CardTitle>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label={text.close} title={text.close}>
          <X />
        </Button>
      </CardHeader>
      <CardBody className="flex flex-col items-start gap-3">
        <p className="rounded-lg bg-danger-soft px-4 py-2.5 text-sm text-danger">{text.linkWarning}</p>
        <code className="block w-full break-all rounded-lg bg-brand-soft p-3">{link.inviteUrl}</code>
        <p className="text-xs text-ink-soft">{text.linkExpires(formatDate(link.expiresAt))}</p>
        <Button onClick={() => void copy()}>
          {copied ? <Check /> : <Copy />}
          {copied ? text.copied : text.copy}
        </Button>
      </CardBody>
    </Card>
  );
}

function AddUserForm({ onCreated }: { onCreated: (link: InviteLinkResponse) => void }) {
  const create = useMutation({ mutationFn: api.createUser, onSuccess: onCreated });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const form = new FormData(element);
    create.mutate(
      { email: String(form.get("email") ?? ""), displayName: String(form.get("displayName") ?? ""), role: form.get("role") === "manager" ? "manager" : "staff" },
      { onSuccess: () => element.reset() },
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text.add}</CardTitle>
      </CardHeader>
      <CardBody>
        <form onSubmit={onSubmit} className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={text.form.email}>
            <Input name="email" type="email" required />
          </Field>
          <Field label={text.form.displayName}>
            <Input name="displayName" required maxLength={100} />
          </Field>
          <Field label={text.form.role}>
            <select name="role" defaultValue="staff" className="h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm">
              <option value="staff">{strings.auth.roles.staff}</option>
              <option value="manager">{strings.auth.roles.manager}</option>
            </select>
          </Field>
          <Button type="submit" variant="primary" disabled={create.isPending}>
            <UserPlus />
            {text.form.create}
          </Button>
          {create.isError && <p className="text-sm text-danger sm:col-span-2 lg:col-span-4">{strings.error(create.error.message)}</p>}
        </form>
      </CardBody>
    </Card>
  );
}

export function UsersPage() {
  const queryClient = useQueryClient();
  const { user: me } = useAuth();
  const users = useQuery({ queryKey: ["users"], queryFn: api.listUsers });
  const [link, setLink] = useState<InviteLinkResponse | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["users"] });
  const update = useMutation({ mutationFn: ({ id, ...change }: { id: string; role?: Role; status?: "active" | "disabled" }) => api.updateUser(id, change), onSuccess: refresh });
  const reset = useMutation({ mutationFn: api.resetUserLink, onSuccess: setLink });
  const revoke = useMutation({ mutationFn: api.revokeUserLink });
  const revokeMcp = useMutation({ mutationFn: api.revokeUserMcpToken, onSuccess: refresh });

  if (users.isPending) return <p>{strings.loading}</p>;
  if (users.isError) return <p className="text-danger">{strings.error(users.error.message)}</p>;

  const failure = update.error ?? reset.error ?? revoke.error ?? revokeMcp.error;
  const { columns } = text;
  const row = (person: UserListItem) => {
    const itsMe = person.id === me.id;
    return (
      <Tr key={person.id}>
        <Td>
          {person.displayName} {itsMe && <span className="text-ink-soft">{text.you}</span>}
        </Td>
        <Td>{person.email}</Td>
        <Td>{strings.auth.roles[person.role]}</Td>
        <Td>
          <Badge tone={person.status === "active" ? "success" : "neutral"}>{person.status === "active" ? text.active : text.disabled}</Badge>
        </Td>
        <Td>{person.lastSignInAt ? formatDate(person.lastSignInAt) : text.never}</Td>
        <Td>
          <div className="flex items-center gap-1">
            <Badge tone={person.hasMcpToken ? "success" : "neutral"}>{person.hasMcpToken ? text.mcpActive : text.mcpNone}</Badge>
            {person.hasMcpToken && (
              <Button variant="danger" size="sm" onClick={() => window.confirm(text.confirmRevokeMcp(person.displayName)) && revokeMcp.mutate(person.id)}>
                <Bot />
                {text.revokeMcp}
              </Button>
            )}
          </div>
        </Td>
        <Td>
          <div className="flex flex-wrap justify-end gap-1">
            {!itsMe && (
              <>
                <Button variant="ghost" size="sm" onClick={() => update.mutate({ id: person.id, role: person.role === "manager" ? "staff" : "manager" })}>
                  {person.role === "manager" ? text.makeStaff : text.makeManager}
                </Button>
                {person.status === "active" ? (
                  <Button variant="danger" size="sm" onClick={() => window.confirm(text.confirmDisable(person.displayName)) && update.mutate({ id: person.id, status: "disabled" })}>
                    {text.disable}
                  </Button>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => update.mutate({ id: person.id, status: "active" })}>
                    {text.enable}
                  </Button>
                )}
              </>
            )}
            <Button variant="ghost" size="sm" onClick={() => reset.mutate(person.id)}>
              <Link2 />
              {text.resetLink}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => window.confirm(text.confirmRevokeLink) && revoke.mutate(person.id)}>
              <Link2Off />
              {text.revokeLink}
            </Button>
          </div>
        </Td>
      </Tr>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{text.title}</h1>
      {link && <LinkBox link={link} onClose={() => setLink(null)} />}
      <AddUserForm
        onCreated={(created) => {
          setLink(created);
          void refresh();
        }}
      />
      {failure && <p className="text-danger">{strings.error(failure.message)}</p>}
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>{columns.name}</Th>
              <Th>{columns.email}</Th>
              <Th>{columns.role}</Th>
              <Th>{columns.status}</Th>
              <Th>{columns.lastSignIn}</Th>
              <Th>{text.columns2.mcp}</Th>
              <Th />
            </tr>
          </thead>
          <tbody>{users.data.map(row)}</tbody>
        </Table>
      </Card>
    </div>
  );
}
