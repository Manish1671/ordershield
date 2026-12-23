import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Place, StepState } from "../lib/journey";
import { BASE, Box, type House, HouseDrawing, paint, Rider, Scene, Tree, TRIM } from "./street";

/** Drawing units across the road. The five stops stand at the middles of five equal columns. */
const WIDTH = 1240;
const COLUMN = WIDTH / 5;
const stop = (i: number) => COLUMN * (i + 0.5);

const SHOP: House = {
  w: 176,
  h: 212,
  paint: "rose",
  bays: 2,
  windows: "arch",
  roof: "parapet",
  ground: "shop",
  awning: "blue",
};
const HOME: House = {
  w: 186,
  h: 298,
  paint: "turmeric",
  bays: 2,
  windows: "arch",
  roof: "dome",
  ground: "door",
  balcony: true,
};

/** Where the parcel's middle is at each place, and the word above it. */
const PARCEL: Record<Place, { x: number; tag: string }> = {
  scale: { x: stop(1) - 24, tag: "Checking" },
  phone: { x: stop(2) - 66, tag: "Waiting" },
  gate: { x: stop(3) - 78, tag: "On hold" },
  road: { x: stop(4) - 150, tag: "Cleared" },
  door: { x: stop(4) - 74, tag: "Delivered" },
  returned: { x: stop(0) + 124, tag: "Returned" },
  cancelled: { x: stop(0) + 124, tag: "Cancelled" },
};
const LAMP: Partial<Record<Place, string>> = {
  gate: "var(--medium)",
  cancelled: "var(--high)",
  road: "var(--low)",
  door: "var(--low)",
  returned: "var(--low)",
};

export interface Stops {
  place: Place;
  score: number | null;
  /** How the "customer asked" step went. */
  customer: StepState;
}

/** The order page opens onto its own road, from the shop to the customer's door. */
export function OrderRoad(props: {
  title: string;
  badge?: ReactNode;
  line?: string;
  about?: string;
  /** Null while the order loads: the road is there, the parcel is not. */
  stops: Stops | null;
}) {
  const { stops } = props;
  const focus = stops ? PARCEL[stops.place].x : stop(0);
  return (
    <Scene
      className="bleed [--ground:7.5rem] [--skyline:9rem]"
      scene={
        // Phones show the part of the road where the parcel is; wide screens show all of it.
        <div
          className="absolute bottom-(--foot) w-[52rem] transition-[left] duration-1000 left-[clamp(100vw-52rem,50vw-var(--at)*52rem,0px)] md:left-1/2 md:w-[min(100%-2.5rem,77.5rem)] md:-translate-x-1/2"
          style={{ ["--at" as string]: focus / WIDTH }}
        >
          <Road stops={stops} />
        </div>
      }
    >
      <header className="column min-h-[43rem] pt-24 md:min-h-[36rem] lg:min-h-[43rem] lg:pt-28">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Orders
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="display text-5xl leading-none lg:text-6xl">{props.title}</h1>
          {props.badge}
        </div>
        {props.line && (
          <p role="status" className="display mt-3 text-2xl leading-tight text-ink-2">
            {props.line}
          </p>
        )}
        {props.about && <p className="mt-1.5 text-ink-2">{props.about}</p>}
      </header>
    </Scene>
  );
}

function Road({ stops }: { stops: Stops | null }) {
  const place = stops?.place;
  return (
    <svg
      viewBox={`0 ${BASE - 330} ${WIDTH} 354`}
      className="block w-full overflow-visible"
      aria-hidden="true"
      fill="none"
    >
      <Tree x={stop(1) + 122} size={0.8} />
      <Tree x={stop(2) + 122} size={0.95} />
      <HouseDrawing house={SHOP} x={stop(0) - SHOP.w / 2} seed={1} />
      <HouseDrawing house={HOME} x={stop(4) - HOME.w / 2} seed={2} open={place === "door"} />
      <Scale score={stops?.score ?? null} />
      <Booth customer={stops?.customer} />
      {stops && <Parcel place={stops.place} />}
      <Gate
        open={place === "road" || place === "door" || place === "returned"}
        lamp={(place && LAMP[place]) ?? "var(--unscored)"}
      />
    </svg>
  );
}

/** The parcel where it stands now, with the courier once it may leave. */
function Parcel({ place }: { place: Place }) {
  const { x, tag } = PARCEL[place];
  const riding = place === "road";
  const wide = tag.length * 9.4 + 26;
  const lift = place === "scale" ? 20 : -6;
  return (
    <g
      className="transition-transform duration-1000 ease-in-out"
      style={{ transform: `translateX(${x}px)` }}
    >
      <g className="travel" style={{ ["--back" as string]: `${PARCEL.returned.x - x}px` }}>
        {riding ? (
          <g transform={`translate(-36 ${BASE + 8}) scale(0.88)`}>
            <Rider />
          </g>
        ) : (
          <>
            {place !== "scale" && (
              <ellipse cx={2} cy={BASE + 6} rx={40} ry={4} fill="#0d1230" opacity={0.25} />
            )}
            <Box x={-33} y={BASE - lift} />
          </>
        )}
        <g transform={`translate(0 ${BASE - lift - (riding ? 172 : 84)})`}>
          <path d="M-7 -4h14l-7 9Z" fill="var(--surface)" />
          <rect x={-wide / 2} y={-32} width={wide} height={29} rx={14.5} fill="var(--surface)" />
          <text
            y={-12}
            textAnchor="middle"
            fontSize={16}
            fontWeight={650}
            className="font-display"
            fill="var(--ink)"
          >
            {tag}
          </text>
        </g>
      </g>
    </g>
  );
}

/** A parcel scale. Its needle and number show the risk score, from 0 to 100. */
function Scale({ score }: { score: number | null }) {
  const x = stop(1);
  const dial = `translate(${x + 49.5} ${BASE - 158})`;
  const angle = (value: number) => -120 + value * 2.4;
  return (
    <g>
      <path
        d={`M${x + 38} ${BASE - 14}L${x + 43} ${BASE - 118}h13L${x + 61} ${BASE - 14}Z`}
        style={paint("#5b688f")}
      />
      <rect x={x - 72} y={BASE - 20} width={104} height={8} rx={3} style={paint("#a9b4d3")} />
      <path d={`M${x - 50} ${BASE - 12}h60l8 8h-76Z`} style={paint("#5b688f", 20)} />
      <rect x={x - 66} y={BASE - 7} width={138} height={11} rx={3} style={paint("#5b688f")} />
      <g transform={dial}>
        <circle r={47} style={paint("#c2893a")} />
        <circle r={39} style={TRIM} />
        {Array.from({ length: 11 }, (_, i) => (
          <path
            key={i}
            d={i % 5 ? "M0 -36v5" : "M0 -36v9"}
            transform={`rotate(${angle(i * 10)})`}
            stroke="#5b688f"
            strokeWidth={2}
          />
        ))}
        <g
          className="transition-transform duration-1000 ease-out"
          style={{ transform: `rotate(${angle(score ?? 0)}deg)` }}
        >
          <path d="M-3 5L0 -29L3 5Z" fill="#141c46" />
        </g>
        <circle r={5} fill="#141c46" />
        <text
          y={31}
          textAnchor="middle"
          fontSize={22}
          fontWeight={700}
          className="font-display"
          fill="#141c46"
        >
          {score ?? "–"}
        </text>
      </g>
    </g>
  );
}

/** A roadside phone booth: where the customer is asked. */
function Booth({ customer }: { customer: StepState | undefined }) {
  const x = stop(2) - 14;
  const mark =
    customer === "current" ? "?" : customer === "done" ? "✓" : customer === "failed" ? "…" : null;
  return (
    <g>
      <rect x={x} y={BASE - 168} width={78} height={168} rx={4} style={paint("#e9a92f")} />
      <rect x={x + 66} y={BASE - 168} width={12} height={168} rx={3} style={paint("#e9a92f", 16)} />
      <rect x={x - 6} y={BASE - 178} width={90} height={34} rx={5} style={paint("#2b4acb")} />
      <text
        x={x + 39}
        y={BASE - 154}
        textAnchor="middle"
        fontSize={19}
        fontWeight={700}
        className="font-display"
        fill="#fff"
      >
        STD PCO
      </text>
      <rect x={x + 9} y={BASE - 134} width={52} height={88} rx={3} fill="var(--window-lit)" />
      <rect x={x + 24} y={BASE - 112} width={24} height={36} rx={4} style={paint("#a92a1d")} />
      <path
        d={`M${x + 22} ${BASE - 114}q14 -13 28 0`}
        stroke="#1a1f3d"
        strokeWidth={6}
        strokeLinecap="round"
      />
      <circle cx={x + 36} cy={BASE - 93} r={7} style={TRIM} />
      <rect x={x - 4} y={BASE - 6} width={86} height={8} style={paint("#b98320")} />
      {mark && (
        <g transform={`translate(${x + 62} ${BASE - 196})`}>
          <path d="M-14 -4l-4 18 18 -12Z" fill="var(--surface)" />
          <rect x={-22} y={-40} width={52} height={40} rx={14} fill="var(--surface)" />
          <text
            x={4}
            y={-11}
            textAnchor="middle"
            fontSize={25}
            fontWeight={700}
            className="font-display"
            fill="var(--brand-ink)"
          >
            {mark}
          </text>
        </g>
      )}
    </g>
  );
}

/** The barrier: down until the order may ship. */
function Gate({ open, lamp }: { open: boolean; lamp: string }) {
  const x = stop(3) + 40;
  return (
    <g>
      <rect x={x - 8} y={BASE - 92} width={18} height={96} rx={3} style={paint("#3c4568")} />
      <rect x={x - 15} y={BASE - 2} width={32} height={9} rx={2} style={paint("#2a3152")} />
      <rect x={x - 11} y={BASE - 136} width={24} height={36} rx={8} style={paint("#2a3152")} />
      <circle
        cx={x + 1}
        cy={BASE - 118}
        r={8.5}
        fill={lamp}
        className="transition-[fill] duration-500"
      />
      <g transform={`translate(${x + 1} ${BASE - 74})`}>
        <g
          className="transition-transform duration-1000 ease-in-out"
          style={{ transform: `rotate(${open ? 72 : 0}deg)` }}
        >
          <rect x={-146} y={-6} width={168} height={12} rx={3} style={TRIM} />
          {[-140, -104, -68, -32].map((d) => (
            <path key={d} d={`M${d} 6l8 -12h16l-8 12Z`} style={paint("#d0402f")} />
          ))}
          <circle r={7} style={paint("#8d99bd")} />
        </g>
      </g>
    </g>
  );
}
