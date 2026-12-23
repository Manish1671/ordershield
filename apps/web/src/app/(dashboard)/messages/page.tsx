"use client";

import {
  ArrowLeft,
  Check,
  CircleAlert,
  Clock,
  Mail,
  MessageCircle,
  MessageSquareText,
  Smartphone,
  X,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { PageHeader } from "../../../components/page-header";
import { Letterbox } from "../../../components/quiet-street";
import { PhonePreview } from "../../../components/phone-preview";
import {
  Badge,
  buttonClass,
  Card,
  Empty,
  ErrorNote,
  Segmented,
  Skeleton,
} from "../../../components/ui";
import { type Conversation, type MessageRow, toConversations } from "../../../lib/conversations";
import { humanize, shortDate } from "../../../lib/format";
import { orderName } from "../../../lib/order-detail";
import { replaceQuery } from "../../../lib/replace-query";
import { useSession } from "../../../lib/session";
import { useApi } from "../../../lib/use-api";

const CHANNELS: Record<string, { icon: typeof Mail; label: string }> = {
  WHATSAPP: { icon: MessageCircle, label: "WhatsApp" },
  SMS: { icon: Smartphone, label: "SMS" },
  EMAIL: { icon: Mail, label: "Email" },
};
const channelOf = (c: Conversation) =>
  CHANNELS[c.channel] ?? { icon: MessageSquareText, label: humanize(c.channel) };

type Show = "all" | "waiting" | "answered";
const SHOW = [
  { value: "all", label: "All" },
  { value: "waiting", label: "No answer" },
  { value: "answered", label: "Answered" },
] as const;

function Messages() {
  const orderId = useSearchParams().get("orderId");
  const { brand } = useSession();
  const recent = useApi<MessageRow[]>("/messages?limit=200", { every: 15_000 });
  // An older order's messages may not be among the recent ones, so they are fetched by order.
  const single = useApi<MessageRow[]>(
    orderId ? `/messages?limit=100&orderId=${encodeURIComponent(orderId)}` : null,
  );
  const [show, setShow] = useState<Show>("all");

  const all = toConversations(recent.data ?? []);
  const listed = all.filter((c) => show === "all" || (show === "answered") === (c.answer !== null));
  const asked =
    single.data?.[0]?.orderId === orderId ? toConversations(single.data ?? [])[0] : null;
  const open = orderId
    ? (all.find((c) => c.orderId === orderId) ?? asked ?? null)
    : (listed[0] ?? null);
  const pick = (id: string | null) => replaceQuery(id ? `/messages?orderId=${id}` : "/messages");

  return (
    <>
      <PageHeader
        title="Messages"
        block="homes"
        subtitle="What customers were asked, as they see it on their phone, and what they answered."
        actions={
          <Segmented label="Show" value={show} options={SHOW} onChange={(v) => setShow(v)} />
        }
      />
      <ErrorNote>{recent.error ?? single.error}</ErrorNote>
      {!recent.data ? (
        recent.loading && (
          <div
            role="status"
            aria-label="Loading messages"
            className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]"
          >
            <Skeleton className="h-[36rem] rounded-2xl" />
            <Skeleton className="hidden h-[36rem] rounded-[2.75rem] lg:block" />
          </div>
        )
      ) : all.length === 0 && !open ? (
        <Card flush>
          <Empty art={<Letterbox />} title="No messages yet">
            Customers are messaged when one of your rules asks them to confirm an order or fix an
            address.
          </Empty>
        </Card>
      ) : (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <Card flush className={`overflow-clip ${orderId ? "hidden lg:block" : ""}`}>
            {listed.length === 0 ? (
              <Empty icon={MessageSquareText} title="No conversations here" />
            ) : (
              <ul className="divide-y divide-line">
                {listed.map((c) => (
                  <Row
                    key={c.orderId}
                    conversation={c}
                    active={c.orderId === open?.orderId}
                    onPick={() => pick(c.orderId)}
                  />
                ))}
              </ul>
            )}
          </Card>
          <div className={`lg:sticky lg:top-24 ${orderId ? "" : "hidden lg:block"}`}>
            {orderId && (
              <button
                type="button"
                onClick={() => pick(null)}
                className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink lg:hidden"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                All messages
              </button>
            )}
            {open ? (
              <div key={open.orderId} className="rise-in">
                <PhonePreview
                  conversation={open}
                  brand={brand.name}
                  channel={channelOf(open).label}
                />
                <p className="mx-auto mt-4 max-w-sm text-center text-[13px] leading-relaxed text-ink-3">
                  {open.messages.some((m) => m.provider === "log") &&
                    "Recorded in development, not delivered. The link works. "}
                  <Link
                    href={`/orders/${open.orderId}`}
                    className="font-medium text-brand-ink hover:underline"
                  >
                    Open order {orderName(open.order)}
                  </Link>
                </p>
              </div>
            ) : (
              orderId &&
              !single.loading && (
                <Card>
                  <Empty
                    icon={MessageSquareText}
                    title="This customer was not messaged"
                    action={
                      <Link href={`/orders/${orderId}`} className={buttonClass("secondary")}>
                        Back to the order
                      </Link>
                    }
                  />
                </Card>
              )
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Row(props: { conversation: Conversation; active: boolean; onPick: () => void }) {
  const c = props.conversation;
  const { icon: Icon, label } = channelOf(c);
  const last = c.messages.at(-1)!;
  const reminders = c.messages.filter((m) => m.purpose === "reminder").length;
  return (
    <li>
      <button
        type="button"
        onClick={props.onPick}
        aria-current={props.active || undefined}
        className={`flex w-full items-center gap-4 px-5 py-3.5 text-left text-sm transition-colors ${props.active ? "bg-brand-soft" : "hover:bg-inset"}`}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-track text-ink-2">
          <Icon className="size-[18px]" aria-label={label} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{c.order.customer.name ?? c.recipient}</span>
          <span className="block truncate text-[13px] text-ink-3">
            {orderName(c.order)}
            {reminders > 0 && `, ${reminders} reminder${reminders === 1 ? "" : "s"}`}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          {c.failed ? (
            <Badge tone="red" icon={CircleAlert}>
              Not delivered
            </Badge>
          ) : c.answer ? (
            <Badge
              tone={c.answer.tone === "good" ? "green" : "gray"}
              icon={c.answer.tone === "good" ? Check : X}
            >
              {c.answer.text}
            </Badge>
          ) : (
            <Badge tone="blue" icon={Clock}>
              No answer
            </Badge>
          )}
          <span className="text-xs text-ink-3">{shortDate(last.createdAt)}</span>
        </span>
      </button>
    </li>
  );
}

export default function MessagesPage() {
  return (
    <Suspense>
      <Messages />
    </Suspense>
  );
}
