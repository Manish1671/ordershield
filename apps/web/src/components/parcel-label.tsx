import { PinCode } from "./ui";

/** Bar widths for a decorative barcode, derived from the PIN so each label differs. */
function bars(pin: string): number[] {
  return Array.from({ length: 46 }, (_, i) => 1 + ((Number(pin[i % pin.length]) * (i + 3)) % 4));
}

/** A courier label. Always black on white, like the real thing, in both themes. */
export function ParcelLabel(props: {
  name: string;
  lines: string[];
  pin: string;
  payment: "COD" | "PREPAID";
  amount: string;
  /** Stuck on a box: small corners and no shadow of its own. */
  onBox?: boolean;
}) {
  return (
    <div
      className={`overflow-hidden bg-white text-[#121a2f] ${props.onBox ? "rounded-md" : "rounded-xl shadow-pop"}`}
      style={{ ["--line-strong" as string]: "#8d97ad" }}
    >
      <div className="flex items-stretch border-b-2 border-[#121a2f]">
        <div className="min-w-0 flex-1 px-5 py-4">
          <p className="text-xs text-[#5d667d]">Ship to</p>
          <p className="label-type mt-0.5 truncate text-2xl font-semibold leading-tight">
            {props.name}
          </p>
          <div className="label-type min-h-[3.1rem] text-[1.05rem] leading-snug">
            {props.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </div>
        <div
          className={`grid w-32 shrink-0 place-content-center px-3 text-center ${props.payment === "COD" ? "bg-[#121a2f] text-white" : "border-l-2 border-[#121a2f]"}`}
        >
          <p className="display text-[1.7rem] leading-none">
            {props.payment === "COD" ? "COD" : "Prepaid"}
          </p>
          <p className="label-type mt-1.5 text-xl leading-none tabular-nums">{props.amount}</p>
          <p className="mt-1 text-[11px]">
            {props.payment === "COD" ? "collect at door" : "nothing to collect"}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-4 px-5 py-3">
        <span className="shrink-0">
          <PinCode pin={props.pin} size="lg" />
        </span>
        <div
          className="flex h-9 min-w-0 items-stretch gap-[2px] overflow-hidden"
          aria-hidden="true"
        >
          {bars(props.pin).map((w, i) => (
            <span key={i} className="shrink-0 bg-[#121a2f]" style={{ width: w }} />
          ))}
        </div>
      </div>
    </div>
  );
}
