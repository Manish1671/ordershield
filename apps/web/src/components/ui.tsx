import {
  AlertTriangle,
  Ban,
  Check,
  CircleDashed,
  Clock,
  Hand,
  type LucideIcon,
  MessageCircle,
  Truck,
  Undo2,
} from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { humanize } from "../lib/format";

export function Card(props: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** No inner padding: for tables and lists that run edge to edge. */
  flush?: boolean;
}) {
  const heading = props.title || props.actions;
  return (
    <section
      className={`min-w-0 rounded-[1.75rem] border border-line bg-surface shadow-card ${props.className ?? ""}`}
    >
      {heading && (
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-6 pt-6">
          <div className="min-w-0 flex-1 basis-48">
            {props.title && <h2 className="display text-2xl leading-tight">{props.title}</h2>}
            {props.description && (
              <p className="mt-0.5 max-w-[68ch] text-sm text-ink-3">{props.description}</p>
            )}
          </div>
          {props.actions}
        </div>
      )}
      <div className={props.flush ? (heading ? "pt-5" : "") : heading ? "p-6 pt-5" : "p-6"}>
        {props.children}
      </div>
    </section>
  );
}

const TONES = {
  gray: "bg-track text-ink-2",
  green: "bg-good-soft text-good-ink",
  amber: "bg-warn-soft text-warn-ink",
  red: "bg-bad-soft text-bad-ink",
  blue: "bg-brand-soft text-brand-ink",
} as const;
export type Tone = keyof typeof TONES;

export function Badge(props: { tone?: Tone; icon?: LucideIcon; children: ReactNode }) {
  const Icon = props.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[props.tone ?? "gray"]}`}
    >
      {Icon && <Icon className="size-3.5 shrink-0" aria-hidden="true" />}
      {props.children}
    </span>
  );
}

const BAND = {
  LOW: { tone: "green", bars: 1 },
  MEDIUM: { tone: "amber", bars: 2 },
  HIGH: { tone: "red", bars: 3 },
} as const;

/** Score and band. The number of filled bars repeats the band, so it never depends on colour. */
export function RiskBadge({
  risk,
  bandOnly,
}: {
  risk: { score: number; band: keyof typeof BAND } | null;
  /** Leaves out the score where it is already shown beside the badge. */
  bandOnly?: boolean;
}) {
  if (!risk) return <Badge icon={CircleDashed}>Not scored</Badge>;
  const { tone, bars } = BAND[risk.band];
  return (
    <Badge tone={tone}>
      <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            x={i * 4.25}
            y={8 - i * 4}
            width={3}
            height={4 + i * 4}
            rx={1}
            fill="currentColor"
            opacity={i < bars ? 1 : 0.28}
          />
        ))}
      </svg>
      {bandOnly ? (
        `${humanize(risk.band)} risk`
      ) : (
        <>
          <span className="tabular-nums">{risk.score}</span>
          <span className="font-normal">{humanize(risk.band)}</span>
        </>
      )}
    </Badge>
  );
}

const STATUS: Record<string, { tone: Tone; icon: LucideIcon; label?: string }> = {
  RECEIVED: { tone: "gray", icon: CircleDashed },
  APPROVED: { tone: "green", icon: Check },
  CONFIRMED: { tone: "green", icon: Check },
  AWAITING_CUSTOMER: { tone: "blue", icon: MessageCircle },
  ON_HOLD: { tone: "amber", icon: Hand },
  CANCELLED: { tone: "gray", icon: Ban },
  SHIPPED: { tone: "blue", icon: Truck },
  DELIVERED: { tone: "green", icon: Truck },
  RTO: { tone: "red", icon: Undo2, label: "Returned (RTO)" },
};

/** An order status or delivery outcome. */
export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { tone: "gray" as const, icon: Clock };
  return (
    <Badge tone={s.tone} icon={s.icon}>
      {s.label ?? humanize(status)}
    </Badge>
  );
}

type Variant = "primary" | "secondary" | "danger" | "ghost";

/** Button styling, also usable on links. */
export function buttonClass(variant: Variant = "primary", size: "sm" | "md" | "lg" = "md"): string {
  const styles = {
    primary: "bg-brand text-white hover:bg-brand-hover",
    secondary: "border border-line-strong bg-surface text-ink hover:bg-inset",
    danger: "border border-line-strong bg-surface text-bad-ink hover:border-bad hover:bg-bad-soft",
    ghost: "text-ink-2 hover:bg-track hover:text-ink",
  }[variant];
  const sizes = {
    sm: "h-8 rounded-full px-3.5 text-[13px]",
    md: "h-10 rounded-full px-5 text-sm",
    lg: "h-13 rounded-full px-7 text-base",
  }[size];
  return `inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-medium transition-[background-color,border-color,transform] active:translate-y-px disabled:pointer-events-none disabled:opacity-50 ${styles} ${sizes}`;
}

export function Button({
  variant,
  size,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      type="button"
      {...rest}
      className={`${buttonClass(variant, size)} ${className ?? ""}`}
    />
  );
}

/** One choice out of a few, e.g. a date range. */
export function Segmented<T extends string | number>(props: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={props.label}
      className="inline-flex rounded-full bg-surface p-1 ring-1 ring-line"
    >
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={props.value === o.value}
          onClick={() => props.onChange(o.value)}
          className={`h-8 whitespace-nowrap rounded-full px-3.5 text-[13px] font-medium transition-colors ${
            props.value === o.value ? "bg-brand text-white" : "text-ink-2 hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch(props: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      aria-label={props.label}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
      className={`relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-50 ${props.checked ? "bg-brand" : "bg-line-strong"}`}
    >
      <span
        className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform ${props.checked ? "translate-x-4" : ""}`}
      />
    </button>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-xl bg-bad-soft px-3.5 py-3 text-sm text-bad-ink"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

export function Empty(props: {
  icon?: LucideIcon;
  /** A drawing in place of the icon, where a whole page is empty. */
  art?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const Icon = props.icon;
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {props.art && <div className="mb-7">{props.art}</div>}
      {Icon && (
        <span className="mb-4 grid size-12 place-items-center rounded-xl bg-brand-soft text-brand-ink">
          <Icon className="size-6" aria-hidden="true" />
        </span>
      )}
      <p className={props.art ? "display text-2xl" : "font-semibold"}>{props.title}</p>
      {props.children && <p className="mt-1 max-w-[46ch] text-sm text-ink-3">{props.children}</p>}
      {props.action && <div className="mt-5">{props.action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-lg bg-track ${className}`} />;
}

/** The six boxes printed on Indian envelopes and parcels for the PIN code. */
export function PinCode({ pin, size = "sm" }: { pin: string; size?: "sm" | "lg" }) {
  const box = size === "lg" ? "h-9 w-7 text-xl" : "h-6 w-[18px] text-sm";
  return (
    <span role="img" aria-label={`PIN code ${pin}`} className="label-type inline-flex">
      {[...pin].map((digit, i) => (
        <span
          key={i}
          className={`-ml-px grid place-items-center border border-line-strong leading-none tabular-nums first:ml-0 first:rounded-l-[3px] last:rounded-r-[3px] ${box}`}
        >
          {digit}
        </span>
      ))}
    </span>
  );
}

export const inputClass =
  "h-11 min-w-0 rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-2 focus:outline-offset-0 focus:outline-brand/30 disabled:bg-inset disabled:text-ink-3";

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...rest} className={`${inputClass} select-chevron pr-9! ${className ?? ""}`} />;
}

/** Label, control and hint, stacked. */
export function Field(props: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm">
      <span className="font-medium">{props.label}</span>
      {props.children}
      {props.hint && <span className="text-[13px] leading-snug text-ink-3">{props.hint}</span>}
    </label>
  );
}
