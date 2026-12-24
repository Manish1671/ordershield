"use client";

import {
  type ApiKeySummary,
  type CreatedApiKey,
  STORE_PLATFORMS,
  type StoreSummary,
  type StoreWithSecret,
} from "@ordershield/shared";
import { KeyRound, Plus, RefreshCw, Store } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ConfirmDialog } from "../../../components/confirm-dialog";
import { CopyButton } from "../../../components/copy-button";
import { PageHeader } from "../../../components/page-header";
import {
  Badge,
  Button,
  Card,
  Empty,
  ErrorNote,
  inputClass,
  Select,
  Skeleton,
} from "../../../components/ui";
import { API_URL } from "../../../lib/api";
import { dateTime, humanize } from "../../../lib/format";
import { useCanEdit } from "../../../lib/session";
import { send, useApi } from "../../../lib/use-api";
import { webhookExample } from "../../../lib/webhook-example";

const platformName = (p: string) => (p === "WOOCOMMERCE" ? "WooCommerce" : humanize(p));

/** Shows a secret once, with a copy button. */
function SecretOnce(props: { label: string; value: string; onDone: () => void }) {
  return (
    <div className="mx-5 mb-5 rounded-xl bg-warn-soft p-4 text-sm text-warn-ink">
      <p className="font-medium">{props.label}. Copy it now: it is not shown again.</p>
      <code className="mt-3 block break-all rounded-lg bg-surface px-3 py-2.5 font-mono text-[13px] text-ink">
        {props.value}
      </code>
      <div className="mt-3 flex gap-2">
        <CopyButton value={props.value} label="Copy" />
        <Button variant="ghost" size="sm" onClick={props.onDone}>
          I saved it
        </Button>
      </div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3 px-5 pb-5">
      <Skeleton className="h-14" />
      <Skeleton className="h-14" />
    </div>
  );
}

function Stores() {
  const { data, error, loading, reload } = useApi<StoreSummary[]>("/stores");
  const canEdit = useCanEdit();
  const [secret, setSecret] = useState<{ label: string; value: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [rotating, setRotating] = useState<StoreSummary | null>(null);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    try {
      const store = await send<StoreWithSecret>("/stores", "POST", {
        name: fields.get("name"),
        platform: fields.get("platform"),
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
    try {
      const s = await send<StoreWithSecret>(`/stores/${store.id}/rotate-secret`, "POST");
      setSecret({ label: `New webhook secret for ${s.name}`, value: s.webhookSecret });
      setFormError(null);
    } catch (e) {
      setFormError((e as Error).message);
    }
  }

  async function setActive(store: StoreSummary, isActive: boolean) {
    setFormError(null);
    await send(`/stores/${store.id}`, "PATCH", { isActive }).catch((e: Error) =>
      setFormError(e.message),
    );
    reload();
  }

  return (
    <Card flush title="Stores" description="Each store signs its orders with its own secret.">
      {secret && (
        <SecretOnce label={secret.label} value={secret.value} onDone={() => setSecret(null)} />
      )}
      {(error ?? formError) && (
        <div className="px-5 pb-4">
          <ErrorNote>{error ?? formError}</ErrorNote>
        </div>
      )}
      {!data && loading && <ListSkeleton />}
      {data?.length === 0 && (
        <Empty icon={Store} title="No stores yet">
          Add the first store that will send you orders.
        </Empty>
      )}
      <ul className="divide-y divide-line border-t border-line empty:hidden">
        {data?.map((s) => (
          <li key={s.id} className="px-5 py-4 text-sm">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="font-medium">{s.name}</p>
              <Badge>{platformName(s.platform)}</Badge>
              {!s.isActive && <Badge tone="red">Not accepting orders</Badge>}
            </div>
            <p className="mt-1 flex items-center gap-2 text-[13px] text-ink-3">
              <span className="min-w-0 break-all">Store id {s.id}</span>
            </p>
            {canEdit && (
              <div className="mt-3 flex flex-wrap gap-2">
                <CopyButton value={s.id} label="Copy id" />
                <Button variant="secondary" size="sm" onClick={() => setRotating(s)}>
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  New secret
                </Button>
                <Button
                  variant={s.isActive ? "danger" : "secondary"}
                  size="sm"
                  onClick={() => void setActive(s, !s.isActive)}
                >
                  {s.isActive ? "Stop orders" : "Accept orders"}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form
          onSubmit={(e) => void create(e)}
          className="flex flex-wrap gap-2 rounded-b-2xl border-t border-line bg-inset p-5"
        >
          <input
            name="name"
            required
            maxLength={100}
            aria-label="Store name"
            placeholder="Store name"
            className={`${inputClass} min-w-40 flex-1`}
          />
          <Select name="platform" defaultValue="CUSTOM" aria-label="Platform">
            {STORE_PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {platformName(p)}
              </option>
            ))}
          </Select>
          <Button type="submit">
            <Plus className="size-4" aria-hidden="true" />
            Add store
          </Button>
        </form>
      )}
      {rotating && (
        <ConfirmDialog
          title="Create a new secret?"
          confirmLabel="Replace secret"
          onConfirm={() => void rotate(rotating)}
          onClose={() => setRotating(null)}
        >
          The current secret for {rotating.name} stops working at once. Orders are rejected until
          the store signs with the new one.
        </ConfirmDialog>
      )}
    </Card>
  );
}

function ApiKeys() {
  const { data, error, loading, reload } = useApi<ApiKeySummary[]>("/api-keys");
  const canEdit = useCanEdit();
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<ApiKeySummary | null>(null);
  // Working keys first; revoked ones stay listed for the record.
  const keys = data && [...data].sort((a, b) => Number(!!a.revokedAt) - Number(!!b.revokedAt));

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
    setFormError(null);
    await send(`/api-keys/${key.id}`, "DELETE").catch((e: Error) => setFormError(e.message));
    reload();
  }

  return (
    <Card flush title="API keys" description="A key identifies your brand on every request.">
      {created && (
        <SecretOnce
          label={`API key ${created.name}`}
          value={created.key}
          onDone={() => setCreated(null)}
        />
      )}
      {(error ?? formError) && (
        <div className="px-5 pb-4">
          <ErrorNote>{error ?? formError}</ErrorNote>
        </div>
      )}
      {!data && loading && <ListSkeleton />}
      {data?.length === 0 && (
        <Empty icon={KeyRound} title="No API keys yet">
          Create one for each system that talks to OrderShield.
        </Empty>
      )}
      <ul className="divide-y divide-line border-t border-line empty:hidden">
        {keys?.map((k) => (
          <li key={k.id} className="flex items-start justify-between gap-3 px-5 py-4 text-sm">
            <div className={`min-w-0 ${k.revokedAt ? "opacity-60" : ""}`}>
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {k.name} {k.revokedAt && <Badge tone="red">Revoked</Badge>}
              </p>
              <p className="mt-1 text-[13px] text-ink-3">
                <span className="font-mono">{k.prefix}…</span>, created {dateTime(k.createdAt)}
              </p>
              <p className="text-[13px] text-ink-3">
                {k.lastUsedAt ? `Last used ${dateTime(k.lastUsedAt)}` : "Never used"}
              </p>
            </div>
            {canEdit && !k.revokedAt && (
              <Button variant="danger" size="sm" onClick={() => setRevoking(k)}>
                Revoke
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && (
        <form
          onSubmit={(e) => void create(e)}
          className="flex flex-wrap gap-2 rounded-b-2xl border-t border-line bg-inset p-5"
        >
          <input
            name="name"
            required
            maxLength={100}
            aria-label="Key name"
            placeholder="Key name, e.g. Shopify webhooks"
            className={`${inputClass} min-w-40 flex-1`}
          />
          <Button type="submit">
            <Plus className="size-4" aria-hidden="true" />
            Create key
          </Button>
        </form>
      )}
      {revoking && (
        <ConfirmDialog
          title="Revoke this key?"
          confirmLabel="Revoke key"
          onConfirm={() => void revoke(revoking)}
          onClose={() => setRevoking(null)}
        >
          Anything still using “{revoking.name}” stops working at once. This cannot be undone.
        </ConfirmDialog>
      )}
    </Card>
  );
}

function SendAnOrder() {
  const code = webhookExample(new URL(API_URL, window.location.origin).href.replace(/\/$/, ""));
  return (
    <Card
      className="mt-5"
      title="Send an order"
      description="Sign the exact body you send with the store's secret. The timestamp is part of the signature, so a captured request cannot be replayed later. Sending the same order twice is safe."
      actions={<CopyButton value={code} label="Copy code" />}
    >
      <pre
        tabIndex={0}
        aria-label="Example request in Node.js"
        className="overflow-x-auto rounded-xl bg-[#0f1630] [color-scheme:dark] p-5 font-mono text-[13px] leading-relaxed text-[#dfe6fb]"
      >
        {code}
      </pre>
    </Card>
  );
}

export default function IntegrationsPage() {
  return (
    <>
      <PageHeader
        title="Stores & API keys"
        block="market"
        subtitle="Connect the stores that send orders to OrderShield."
      />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Stores />
        <ApiKeys />
      </div>
      <SendAnOrder />
    </>
  );
}
