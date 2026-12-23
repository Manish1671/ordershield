import { ArrowUpRight, Check, Store, X } from "lucide-react";
import type { ReactNode } from "react";
import type { Conversation, MessageRow } from "../lib/conversations";
import { dateTime } from "../lib/format";

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { timeStyle: "short", timeZone: "Asia/Kolkata" });

/** A conversation as it looks on the customer's phone. */
export function PhonePreview(props: {
  conversation: Conversation;
  brand: string;
  channel: string;
}) {
  const { messages, answer } = props.conversation;
  return (
    <section
      aria-label={`${props.channel} messages to ${props.conversation.recipient}`}
      className="mx-auto max-w-sm rounded-[2.75rem] bg-[#0b1020] p-2.5 shadow-pop dark:ring-1 dark:ring-line-strong"
    >
      <div className="flex h-[min(38rem,calc(100vh-13rem))] min-h-[26rem] flex-col overflow-hidden rounded-[2.2rem] bg-inset">
        <div className="flex items-center gap-3 border-b border-line bg-surface px-5 pb-3 pt-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-white">
            <Store className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold leading-tight">{props.brand}</p>
            <p className="text-[13px] text-ink-3">{props.channel}</p>
          </div>
        </div>
        <ol className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
          {messages.map((m) => (
            <Bubble key={m.id} message={m} />
          ))}
          {answer && (
            <li className="mt-1 flex flex-col items-center gap-1 text-center text-[13px]">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium ${answer.tone === "good" ? "bg-good-soft text-good-ink" : "bg-track text-ink-2"}`}
              >
                {answer.tone === "good" ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : (
                  <X className="size-4" aria-hidden="true" />
                )}
                {answer.text}
              </span>
              <span className="text-xs text-ink-3">on the order page, {dateTime(answer.at)}</span>
            </li>
          )}
        </ol>
      </div>
    </section>
  );
}

function Bubble({ message: m }: { message: MessageRow }) {
  const link = m.body.match(/https?:\/\/\S+/)?.[0];
  return (
    <li className="max-w-[92%] self-start">
      <div className="rounded-2xl rounded-tl-md bg-surface p-3.5 text-[15px] leading-normal shadow-card">
        {m.subject && m.channel === "EMAIL" && (
          <p className="mb-1.5 font-semibold leading-snug">{m.subject}</p>
        )}
        <div className="flex flex-col gap-2 break-words">
          {m.body.split(/\n{2,}/).map((line, i) => (
            <p key={i}>{withoutLink(line, link)}</p>
          ))}
        </div>
        {link && (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-brand-soft py-2.5 text-sm font-medium text-brand-ink hover:underline"
          >
            Open the order page
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </a>
        )}
      </div>
      <p className="mt-1 px-2 text-xs text-ink-3">
        {m.purpose === "reminder" && "Reminder, "}
        {time(m.createdAt)}
        {m.error && <span className="text-bad-ink">. {m.error}</span>}
      </p>
    </li>
  );
}

/** The long link is shown in short: its full address is on the button below the text. */
function withoutLink(line: string, link: string | undefined): ReactNode {
  if (!link || !line.includes(link)) return line;
  const [before, after] = line.split(link);
  return (
    <>
      {before}
      <span className="text-brand-ink">{new URL(link).host}/…</span>
      {after}
    </>
  );
}
