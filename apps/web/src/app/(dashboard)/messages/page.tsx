"use client";

import { Mail, MessageCircle, MessageSquareText, Smartphone } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "../../../components/page-header";
import { Badge, buttonClass, Card, Empty, ErrorNote, Skeleton } from "../../../components/ui";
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

const CHANNELS = {
  WHATSAPP: { icon: MessageCircle, label: "WhatsApp" },
  SMS: { icon: Smartphone, label: "SMS" },
  EMAIL: { icon: Mail, label: "Email" },
} as const;

function Messages() {
  const orderId = useSearchParams().get("orderId");
  const { data, error, loading } = useApi<MessageRow[]>(
    `/messages?limit=100${orderId ? `&orderId=${encodeURIComponent(orderId)}` : ""}`,
  );
  return (
    <>
      <PageHeader
        title="Messages"
        back={orderId ? { href: `/orders/${orderId}`, label: "Back to the order" } : undefined}
        subtitle={
          <>
            {orderId ? "What this customer was sent." : "The last 100 messages sent to customers."}{" "}
            Messages sent via “log” were only recorded, never delivered: that is the development
            provider. Their links work.
          </>
        }
        actions={
          orderId && (
            <Link href="/messages" className={buttonClass("secondary")}>
              Show all messages
            </Link>
          )
        }
      />
      <ErrorNote>{error}</ErrorNote>
      <Card flush>
        {!data ? (
          loading && (
            <div role="status" aria-label="Loading messages" className="flex flex-col gap-3 p-5">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
          )
        ) : data.length === 0 ? (
          <Empty icon={MessageSquareText} title="No messages yet">
            Customers are messaged when one of your rules asks them to confirm an order or fix an
            address.
          </Empty>
        ) : (
          <ul className="divide-y divide-line">
            {data.map((m) => (
              <Message key={m.id} m={m} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function Message({ m }: { m: MessageRow }) {
  const channel = CHANNELS[m.channel as keyof typeof CHANNELS] ?? {
    icon: MessageSquareText,
    label: humanize(m.channel),
  };
  const Icon = channel.icon;
  return (
    <li className="grid gap-x-6 gap-y-3 p-5 text-sm md:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="flex gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink">
          <Icon className="size-[18px]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <Link href={`/orders/${m.orderId}`} className="font-medium hover:underline">
            {m.order.orderNumber ?? m.order.externalId}
          </Link>
          <p className="truncate text-[13px] text-ink-3" title={m.recipient}>
            {channel.label} to {m.recipient}
          </p>
          <p className="text-[13px] text-ink-3">{dateTime(m.createdAt)}</p>
          <p className="mt-2 flex flex-wrap gap-1.5">
            <Badge>{humanize(m.purpose)}</Badge>
            <Badge tone={STATUS_TONE[m.status as keyof typeof STATUS_TONE] ?? "gray"}>
              {humanize(m.status)} via {m.provider}
            </Badge>
          </p>
        </div>
      </div>
      <div className="max-w-xl justify-self-start rounded-2xl rounded-tl-md bg-inset px-4 py-3">
        {m.subject && <p className="mb-1 font-semibold">{m.subject}</p>}
        <p className="whitespace-pre-wrap break-words leading-relaxed text-ink-2">
          {linkify(m.body)}
        </p>
        {m.error && <p className="mt-2 text-[13px] text-bad-ink">{m.error}</p>}
      </div>
    </li>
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
        className="break-all text-brand-ink underline"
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
