"use client";

import {
  type ApiKeySummary,
  type CreatedApiKey,
  STORE_PLATFORMS,
  type StoreSummary,
  type StoreWithSecret,
} from "@ordershield/shared";
import { type FormEvent, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Empty,
  ErrorNote,
  inputClass,
  PageHeader,
} from "../../../components/ui";
import { API_URL } from "../../../lib/api";
import { dateTime, humanize } from "../../../lib/format";
import { useCanEdit } from "../../../lib/session";
import { send, useApi } from "../../../lib/use-api";

/** Shows a secret once, with a copy button. */
function SecretOnce({
  label,
  value,
  onDone,
}: {
  label: string;
  value: string;
  onDone: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
      <p className="font-medium text-amber-900">
        {label}: copy it now, it will not be shown again.
      </p>
      <div className="mt-2 flex gap-2">
        <code className="flex-1 break-all rounded bg-white px-3 py-2 font-mono text-xs">
          {value}
        </code>
        <Button
          variant="secondary"
          onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true))}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}

function Stores() {
  const { data, error, reload } = useApi<StoreSummary[]>("/stores");
  const canEdit = useCanEdit();
  const [secret, setSecret] = useState<{ label: string; value: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const store = await send<StoreWithSecret>("/stores", "POST", {
        name: data.get("name"),
        platform: data.get("platform"),
      });
      setSecret({ label: `Webhook secret for ${store.name}`, value: store.webhookSecret });
      form.reset();
      setFormError(null);
      reload();
    } catch (e) {
      setFormError((e as Error).message);
    }
  }

  async function rotate(store: StoreSummary) {
    if (
      !window.confirm(`Rotate the webhook secret of ${store.name}? The old secret stops working.`)
    )
      return;
    try {
      const s = await send<StoreWithSecret>(`/stores/${store.id}/rotate-secret`, "POST");
      setSecret({ label: `New webhook secret for ${s.name}`, value: s.webhookSecret });
    } catch (e) {
      setFormError((e as Error).message);
    }
  }

  async function setActive(store: StoreSummary, isActive: boolean) {
    await send(`/stores/${store.id}`, "PATCH", { isActive }).catch(() => null);
    reload();
  }

  return (
    <Card title="Stores">
      <p className="mb-4 text-sm text-slate-500">
        Each store signs its order webhooks with its own secret:{" "}
        <code className="text-xs">POST {API_URL}/webhooks/orders</code> with an API key, the{" "}
        <code className="text-xs">X-OrderShield-Store</code> id and an{" "}
        <code className="text-xs">X-OrderShield-Signature</code> HMAC.
      </p>
      {secret && (
        <SecretOnce label={secret.label} value={secret.value} onDone={() => setSecret(null)} />
      )}
      <ErrorNote>{error ?? formError}</ErrorNote>
      {data?.length === 0 && <Empty>No stores yet.</Empty>}
      <ul className="divide-y divide-slate-100">
        {data?.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div>
              <p className="font-medium">
                {s.name} <Badge>{humanize(s.platform)}</Badge>{" "}
                {!s.isActive && <Badge tone="red">Inactive</Badge>}
              </p>
              <p className="font-mono text-xs text-slate-500">{s.id}</p>
            </div>
            {canEdit && (
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => void rotate(s)}>
                  Rotate secret
                </Button>
                <Button
                  variant={s.isActive ? "danger" : "secondary"}
                  onClick={() => void setActive(s, !s.isActive)}
                >
                  {s.isActive ? "Deactivate" : "Activate"}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form
          onSubmit={(e) => void create(e)}
          className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4"
        >
          <input
            name="name"
            required
            maxLength={100}
            placeholder="Store name"
            className={`${inputClass} flex-1`}
          />
          <select name="platform" defaultValue="CUSTOM" className={inputClass}>
            {STORE_PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {humanize(p)}
              </option>
            ))}
          </select>
          <Button type="submit">Add store</Button>
        </form>
      )}
    </Card>
  );
}

function ApiKeys() {
  const { data, error, reload } = useApi<ApiKeySummary[]>("/api-keys");
  const canEdit = useCanEdit();
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      setCreated(
        await send<CreatedApiKey>("/api-keys", "POST", { name: new FormData(form).get("name") }),
      );
      form.reset();
      setFormError(null);
      reload();
    } catch (e) {
      setFormError((e as Error).message);
    }
  }

  async function revoke(key: ApiKeySummary) {
    if (!window.confirm(`Revoke ${key.name}? Integrations using it stop working.`)) return;
    await send(`/api-keys/${key.id}`, "DELETE").catch(() => null);
    reload();
  }

  return (
    <Card title="API keys">
      {created && (
        <SecretOnce
          label={`API key ${created.name}`}
          value={created.key}
          onDone={() => setCreated(null)}
        />
      )}
      <ErrorNote>{error ?? formError}</ErrorNote>
      {data?.length === 0 && <Empty>No API keys yet.</Empty>}
      <ul className="divide-y divide-slate-100">
        {data?.map((k) => (
          <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div>
              <p className="font-medium">
                {k.name} {k.revokedAt && <Badge tone="red">Revoked</Badge>}
              </p>
              <p className="text-xs text-slate-500">
                <span className="font-mono">{k.prefix}…</span> · created {dateTime(k.createdAt)} ·{" "}
                {k.lastUsedAt ? `last used ${dateTime(k.lastUsedAt)}` : "never used"}
              </p>
            </div>
            {canEdit && !k.revokedAt && (
              <Button variant="danger" onClick={() => void revoke(k)}>
                Revoke
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form
          onSubmit={(e) => void create(e)}
          className="mt-4 flex gap-2 border-t border-slate-100 pt-4"
        >
          <input
            name="name"
            required
            maxLength={100}
            placeholder="Key name, e.g. Shopify webhooks"
            className={`${inputClass} flex-1`}
          />
          <Button type="submit">Create key</Button>
        </form>
      )}
    </Card>
  );
}

export default function IntegrationsPage() {
  return (
    <>
      <PageHeader
        title="Stores & API keys"
        subtitle="Connect stores that send orders to OrderShield."
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Stores />
        <ApiKeys />
      </div>
    </>
  );
}
