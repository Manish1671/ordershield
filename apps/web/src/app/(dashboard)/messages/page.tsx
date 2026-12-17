"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Badge, Card, Empty, ErrorNote, PageHeader } from "../../../components/ui";
import { dateTime, humanize } from "../../../lib/format";
import { useApi } from "../../../lib/use-api";

interface MessageRow {
  id: string;
  orderId: string;
  channel: string;
  recipient: string;
  purpose: string;
  subject: string | null;
  body: string;
  provider: string;
  status: string;
  error: string | null;
  createdAt: string;
  order: { orderNumber: string | null; externalId: string };
}

const STATUS_TONE = { SENT: "green", FAILED: "red", QUEUED: "gray" } as const;

function Messages() {
  const orderId = useSearchParams().get("orderId");
  const { data, error } = useApi<MessageRow[]>(
    `/messages?limit=100${orderId ? `&orderId=${orderId}` : ""}`,
  );
  return (
    <>
      <PageHeader
        title="Messages"
        subtitle={
          <>
            Verification messages and reminders sent to customers
            {orderId ? " for one order. " : ". "}
            With the development <code>log</code> provider nothing leaves the system; the links here
            work.
            {orderId && (
              <>
                {" "}
                <Link href="/messages" className="underline">
                  Show all
                </Link>
              </>
            )}
          </>
        }
      />
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-col gap-3">
        {data?.length === 0 && (
          <Card>
            <Empty>No messages yet.</Empty>
          </Card>
        )}
        {data?.map((m) => (
          <Card key={m.id}>
            <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
              <Link
                href={`/orders/${m.orderId}`}
                className="font-medium text-emerald-800 hover:underline"
              >
                {m.order.orderNumber ?? m.order.externalId}
              </Link>
              <Badge>{humanize(m.channel)}</Badge>
              <Badge>{humanize(m.purpose)}</Badge>
              <Badge tone={STATUS_TONE[m.status as keyof typeof STATUS_TONE] ?? "gray"}>
                {humanize(m.status)} · {m.provider}
              </Badge>
              <span className="text-xs text-slate-500">
                to {m.recipient} · {dateTime(m.createdAt)}
              </span>
            </div>
            {m.subject && <p className="text-sm font-medium">{m.subject}</p>}
            <p className="whitespace-pre-wrap break-words text-sm text-slate-700">
              {linkify(m.body)}
            </p>
            {m.error && <p className="mt-2 text-xs text-red-700">{m.error}</p>}
          </Card>
        ))}
      </div>
    </>
  );
}

function linkify(text: string) {
  return text.split(/(https?:\/\/\S+)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noreferrer"
        className="text-emerald-800 underline"
      >
        {part}
      </a>
    ) : (
      part
    ),
  );
}

export default function MessagesPage() {
  return (
    <Suspense>
      <Messages />
    </Suspense>
  );
}
