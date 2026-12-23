import type { CSSProperties, ReactNode } from "react";

/*
 * The street every page opens onto. It is drawn in code, so it needs no image files, stays sharp at
 * any size, and turns from afternoon to night with the theme (see the scene colours in globals.css).
 */

/** The foot of the houses, in drawing units. */
export const BASE = 540;

const PAINT = {
  turmeric: "#f3bb55",
  rose: "#ea8b9c",
  blue: "#6b9bdc",
  mint: "#93cbb0",
  brick: "#dd8262",
  lilac: "#ae9bdc",
  chalk: "#fbf1de",
};
type Paint = keyof typeof PAINT;

export interface House {
  w: number;
  h: number;
  paint: Paint;
  bays: number;
  windows: "arch" | "shutter" | "slim";
  roof: "parapet" | "tank" | "gable" | "dome";
  ground: "shop" | "door";
  awning?: Paint;
  balcony?: boolean;
  tree?: boolean;
}

/** One stretch of the street per part of the app: moving between pages is walking down the road. */
const BLOCKS = {
  home: [
    {
      w: 210,
      h: 390,
      paint: "turmeric",
      bays: 3,
      windows: "arch",
      roof: "tank",
      ground: "shop",
      awning: "rose",
      balcony: true,
      tree: true,
    },
    {
      w: 180,
      h: 310,
      paint: "rose",
      bays: 2,
      windows: "arch",
      roof: "dome",
      ground: "door",
      balcony: true,
    },
    {
      w: 190,
      h: 455,
      paint: "blue",
      bays: 3,
      windows: "shutter",
      roof: "parapet",
      ground: "shop",
      awning: "turmeric",
      balcony: true,
    },
    {
      w: 200,
      h: 345,
      paint: "brick",
      bays: 2,
      windows: "arch",
      roof: "tank",
      ground: "door",
      tree: true,
    },
  ],
  market: [
    {
      w: 200,
      h: 270,
      paint: "blue",
      bays: 3,
      windows: "slim",
      roof: "parapet",
      ground: "shop",
      awning: "turmeric",
      tree: true,
    },
    {
      w: 190,
      h: 370,
      paint: "brick",
      bays: 2,
      windows: "arch",
      roof: "tank",
      ground: "shop",
      awning: "mint",
      balcony: true,
    },
    {
      w: 210,
      h: 300,
      paint: "chalk",
      bays: 3,
      windows: "shutter",
      roof: "gable",
      ground: "shop",
      awning: "rose",
    },
    {
      w: 180,
      h: 420,
      paint: "lilac",
      bays: 2,
      windows: "arch",
      roof: "dome",
      ground: "door",
      balcony: true,
    },
  ],
  homes: [
    {
      w: 180,
      h: 280,
      paint: "rose",
      bays: 2,
      windows: "arch",
      roof: "dome",
      ground: "door",
      tree: true,
    },
    {
      w: 200,
      h: 360,
      paint: "mint",
      bays: 3,
      windows: "shutter",
      roof: "parapet",
      ground: "door",
      balcony: true,
    },
    {
      w: 180,
      h: 310,
      paint: "turmeric",
      bays: 2,
      windows: "arch",
      roof: "gable",
      ground: "door",
      balcony: true,
    },
    {
      w: 190,
      h: 415,
      paint: "blue",
      bays: 2,
      windows: "shutter",
      roof: "tank",
      ground: "door",
      balcony: true,
      tree: true,
    },
  ],
  office: [
    {
      w: 170,
      h: 260,
      paint: "chalk",
      bays: 2,
      windows: "shutter",
      roof: "gable",
      ground: "door",
      tree: true,
    },
    {
      w: 210,
      h: 400,
      paint: "lilac",
      bays: 4,
      windows: "slim",
      roof: "tank",
      ground: "shop",
      awning: "turmeric",
    },
    {
      w: 180,
      h: 320,
      paint: "turmeric",
      bays: 2,
      windows: "arch",
      roof: "parapet",
      ground: "door",
      balcony: true,
    },
    {
      w: 190,
      h: 370,
      paint: "brick",
      bays: 3,
      windows: "slim",
      roof: "dome",
      ground: "shop",
      awning: "blue",
    },
  ],
} satisfies Record<string, House[]>;
export type Block = keyof typeof BLOCKS;

/** A paint as it looks at this time of day. */
export const paint = (hex: string, extra = 0): CSSProperties => ({
  fill: `color-mix(in oklab, color-mix(in oklab, ${hex}, #1b1f52 ${extra}%), var(--dusk) var(--dusk-amount))`,
});
export const TRIM = paint("#fffaf0");

export function Window({
  x,
  y,
  w,
  h,
  kind,
  lit,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: House["windows"];
  lit: boolean;
}) {
  const glass = { fill: lit ? "var(--window-lit)" : "var(--window)" };
  const arch = (px: number, py: number, pw: number, ph: number) =>
    `M${px} ${py + ph}V${py + pw / 2}a${pw / 2} ${pw / 2} 0 0 1 ${pw} 0V${py + ph}Z`;
  if (kind === "arch") {
    return (
      <>
        <path d={arch(x - 5, y - 5, w + 10, h + 5)} style={TRIM} />
        <path d={arch(x, y, w, h)} style={glass} />
        <path
          d={`M${x + w / 2} ${y}V${y + h}M${x} ${y + h * 0.55}H${x + w}`}
          style={{ stroke: TRIM.fill }}
          strokeWidth={2.5}
        />
        <rect x={x - 8} y={y + h} width={w + 16} height={5} rx={1} style={TRIM} />
      </>
    );
  }
  if (kind === "shutter") {
    return (
      <>
        <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} style={TRIM} />
        <rect x={x} y={y} width={w} height={h} style={glass} />
        {[x - 14, x + w + 3].map((sx) => (
          <g key={sx}>
            <rect x={sx} y={y - 2} width={11} height={h + 4} rx={1} style={paint("#3f7f78")} />
            {[0.2, 0.4, 0.6, 0.8].map((t) => (
              <rect
                key={t}
                x={sx + 2}
                y={y + h * t}
                width={7}
                height={2}
                style={paint("#3f7f78", 35)}
              />
            ))}
          </g>
        ))}
        <rect x={x - 16} y={y - 11} width={w + 32} height={6} rx={1} style={TRIM} />
      </>
    );
  }
  return (
    <>
      <rect x={x + 2} y={y - 6} width={w - 4} height={h + 10} style={glass} />
      <rect x={x} y={y - 12} width={w} height={6} style={TRIM} />
      <rect x={x + 2} y={y + h * 0.45} width={w - 4} height={2.5} style={TRIM} />
    </>
  );
}

export function Roof({ house, x, top }: { house: House; x: number; top: number }) {
  const { w, roof } = house;
  const wall = paint(PAINT[house.paint], 10);
  const mid = x + w / 2;
  if (roof === "gable") {
    return (
      <>
        <path
          d={`M${x - 12} ${top}L${mid} ${top - 62}L${x + w + 12} ${top}Z`}
          style={paint("#b9553c")}
        />
        <path
          d={`M${mid} ${top - 62}L${x + w + 12} ${top}H${mid + 12}Z`}
          style={paint("#b9553c", 18)}
        />
        <circle cx={mid} cy={top - 24} r={9} style={TRIM} />
      </>
    );
  }
  if (roof === "dome") {
    return (
      <>
        <rect x={mid - 34} y={top - 42} width={68} height={44} style={wall} />
        {[-22, 0, 22].map((d) => (
          <path
            key={d}
            d={`M${mid + d - 7} ${top}v-22a7 7 0 0 1 14 0v22Z`}
            style={{ fill: "var(--window)" }}
          />
        ))}
        <path
          d={`M${mid - 40} ${top - 42}C${mid - 40} ${top - 78} ${mid - 8} ${top - 78} ${mid} ${top - 98}C${mid + 8} ${top - 78} ${mid + 40} ${top - 78} ${mid + 40} ${top - 42}Z`}
          style={TRIM}
        />
        <rect x={x - 5} y={top - 8} width={w + 10} height={12} rx={2} style={TRIM} />
      </>
    );
  }
  return (
    <>
      {roof === "tank" && (
        <>
          <path
            d={`M${x + w - 66} ${top - 14}v-14M${x + w - 30} ${top - 14}v-14`}
            style={{ stroke: "var(--iron)" }}
            strokeWidth={4}
          />
          <rect
            x={x + w - 74}
            y={top - 66}
            width={52}
            height={40}
            rx={7}
            style={{ fill: "var(--iron)" }}
          />
          <rect
            x={x + w - 58}
            y={top - 73}
            width={20}
            height={9}
            rx={3}
            style={{ fill: "var(--iron)" }}
          />
          <path
            d={`M${x + 34} ${top - 10}v-58M${x + 18} ${top - 60}h32M${x + 22} ${top - 48}h24`}
            style={{ stroke: "var(--iron)" }}
            strokeWidth={2.5}
          />
        </>
      )}
      <rect x={x} y={top - 20} width={w} height={20} style={wall} />
      {Array.from({ length: Math.floor(w / 20) }, (_, i) => (
        <circle key={i} cx={x + 14 + i * 20} cy={top - 10} r={4.5} style={TRIM} />
      ))}
      <rect x={x - 6} y={top - 25} width={w + 12} height={7} rx={2} style={TRIM} />
      <rect x={x - 6} y={top - 2} width={w + 12} height={7} rx={2} style={TRIM} />
    </>
  );
}

function Shop({ house, x }: { house: House; x: number }) {
  const { w } = house;
  const cloth = PAINT[house.awning ?? "rose"];
  const stripes = Math.round((w - 20) / 19);
  const sw = (w - 20) / stripes;
  return (
    <>
      <rect x={x + 14} y={BASE - 84} width={w - 28} height={84} style={{ fill: "var(--shop)" }} />
      {/* Shelves of goods. */}
      {[0, 1].map((row) => (
        <g key={row}>
          {Array.from({ length: Math.floor((w - 50) / 17) }, (_, i) => (
            <rect
              key={i}
              x={x + 24 + i * 17}
              y={BASE - 56 + row * 28 - ((i * 7 + row * 5) % 9)}
              width={12}
              height={14 + ((i * 7 + row * 5) % 9)}
              rx={2}
              style={paint(Object.values(PAINT)[(i + row * 3) % 7]!, 8)}
            />
          ))}
          <rect x={x + 18} y={BASE - 42 + row * 28} width={w - 36} height={3} style={TRIM} />
        </g>
      ))}
      <rect x={x + 8} y={BASE - 13} width={w - 16} height={13} style={paint("#7b4a2d")} />
      {Array.from({ length: stripes }, (_, i) => (
        <path
          key={i}
          d={`M${x + 14 + i * (sw - 0.4)} ${BASE - 112}h${sw}L${x + 10 + (i + 1) * sw} ${BASE - 76}a${sw / 2} 7 0 0 1 ${-sw} 0Z`}
          style={paint(i % 2 ? "#fffaf0" : cloth, i % 2 ? 0 : 6)}
        />
      ))}
      <rect x={x + 8} y={BASE - 117} width={w - 16} height={7} rx={2} style={paint(cloth, 25)} />
    </>
  );
}

/** A double door with its steps, plants and marigolds. `open` swings both leaves back. */
export function Door({ cx, open = false }: { cx: number; open?: boolean }) {
  const leaf = (side: 1 | -1) => (
    <g
      className={`transition-transform duration-[1100ms] ease-[cubic-bezier(0.3,0.7,0.2,1)] [transform-box:fill-box] ${side < 0 ? "origin-left" : "origin-right"}`}
      style={{ transform: open ? `scaleX(0.24) skewY(${side * -5}deg)` : "none" }}
    >
      <path
        d={`M${cx} ${BASE - 10}H${cx + side * 27}V${BASE - 75}A27 27 0 0 ${side < 0 ? 1 : 0} ${cx} ${BASE - 102}Z`}
        style={paint("#2f6b66")}
      />
      <path
        d={`M${cx + side} ${BASE - 102}v92M${cx} ${BASE - 72}h${side * 27}`}
        style={{ stroke: paint("#2f6b66", 40).fill }}
        strokeWidth={2}
      />
      <circle cx={cx + side * 6} cy={BASE - 46} r={2.5} style={paint("#f3bb55")} />
    </g>
  );
  return (
    <>
      <path d={`M${cx - 35} ${BASE - 10}v-66a35 35 0 0 1 70 0v66Z`} style={TRIM} />
      <path d={`M${cx - 27} ${BASE - 10}v-65a27 27 0 0 1 54 0v65Z`} fill="#ffd78a" />
      {leaf(-1)}
      {leaf(1)}
      {/* A toran of marigolds and mango leaves over the door. */}
      {Array.from({ length: 9 }, (_, i) => {
        const t = i / 8;
        const px = cx - 32 + t * 64;
        const py = BASE - 80 + Math.sin(t * Math.PI) * 13;
        return i % 2 ? (
          <path key={i} d={`M${px} ${py - 4}q5 9 0 17q-5 -8 0 -17Z`} style={paint("#4d9a5d")} />
        ) : (
          <circle key={i} cx={px} cy={py} r={5} style={paint("#f59a23")} />
        );
      })}
      <rect x={cx - 46} y={BASE - 11} width={92} height={6} style={paint("#e9dcc6")} />
      <rect x={cx - 56} y={BASE - 5} width={112} height={7} style={paint("#d3c3a9")} />
      {[cx - 64, cx + 64].map((px) => (
        <g key={px}>
          {[-9, 0, 9].map((d) => (
            <path
              key={d}
              d={`M${px} ${BASE - 18}q${d - 6} -14 ${d * 1.5} -26q${6 + d / 3} 12 ${-d * 1.5} 26Z`}
              style={paint("#4d9a5d", d === 0 ? 0 : 14)}
            />
          ))}
          <path d={`M${px - 10} ${BASE - 20}h20l-3 21h-14Z`} style={paint("#c4623f")} />
        </g>
      ))}
    </>
  );
}

export function HouseDrawing({
  house,
  x,
  seed,
  open,
}: {
  house: House;
  x: number;
  seed: number;
  /** Whether the front door stands open. */
  open?: boolean;
}) {
  const { w, h, bays } = house;
  const top = BASE - h;
  const groundFloor = house.ground === "shop" ? 132 : 122;
  const floors = Math.max(1, Math.floor((h - groundFloor - 8) / 84));
  const storey = (h - groundFloor - 8) / floors;
  const bay = w / bays;
  const ww = house.windows === "slim" ? 24 : 28;
  return (
    <g>
      <rect x={x} y={top} width={w} height={h} style={paint(PAINT[house.paint])} />
      {/* The wall turned away from the sun. */}
      <rect x={x + w - 16} y={top} width={16} height={h} style={paint(PAINT[house.paint], 14)} />
      {Array.from({ length: floors }, (_, f) => {
        const y = top + 8 + f * storey;
        const railed = house.balcony && f === floors - 1;
        return (
          <g key={f}>
            {Array.from({ length: bays }, (_, b) => (
              <Window
                key={b}
                x={x + bay * (b + 0.5) - ww / 2}
                y={y + storey * 0.2}
                w={ww}
                h={Math.min(52, storey * 0.58)}
                kind={house.windows}
                lit={(seed * 5 + f * 3 + b * 2) % 4 !== 0}
              />
            ))}
            {railed ? (
              <g>
                <rect
                  x={x + 10}
                  y={y + storey * 0.62}
                  width={w - 20}
                  height={5}
                  rx={2}
                  style={TRIM}
                />
                {Array.from({ length: Math.floor((w - 24) / 9) }, (_, i) => (
                  <rect
                    key={i}
                    x={x + 14 + i * 9}
                    y={y + storey * 0.62}
                    width={3}
                    height={storey * 0.3}
                    style={TRIM}
                  />
                ))}
                <rect
                  x={x + 4}
                  y={y + storey * 0.9}
                  width={w - 8}
                  height={8}
                  rx={2}
                  style={paint(PAINT[house.paint], 26)}
                />
              </g>
            ) : (
              <rect
                x={x}
                y={y + storey - 3}
                width={w}
                height={4}
                style={paint(PAINT[house.paint], 12)}
              />
            )}
          </g>
        );
      })}
      <Roof house={house} x={x} top={top} />
      {house.ground === "shop" ? (
        <Shop house={house} x={x} />
      ) : (
        <Door cx={x + house.w / 2} open={open} />
      )}
    </g>
  );
}

export function Tree({ x, size = 1 }: { x: number; size?: number }) {
  const leaf = (cx: number, cy: number, r: number, shade: number) => (
    <circle cx={cx} cy={cy} r={r} style={paint("#5aa56a", shade)} />
  );
  return (
    <g transform={`translate(${x} ${BASE}) scale(${size})`}>
      <path
        d="M-7 2C-3 -40 -4 -70 -12 -104L0 -84L14 -112C6 -74 6 -40 9 2Z"
        style={paint("#8a5f43")}
      />
      {leaf(-34, -122, 34, 26)}
      {leaf(34, -126, 36, 26)}
      {leaf(0, -112, 34, 32)}
      {leaf(-18, -154, 38, 8)}
      {leaf(22, -162, 40, 8)}
      {leaf(-30, -132, 22, 0)}
      {leaf(-6, -182, 26, 0)}
      {leaf(30, -172, 20, 0)}
    </g>
  );
}

/** A cardboard parcel with its bottom left corner at x, y. */
export function Box({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 -56H60V0H0Z" fill="#cda06c" />
      <path d="M0 -56L8 -66H68L60 -56Z" fill="#dfb884" />
      <path d="M60 -56L68 -66V-10L60 0Z" fill="#a87a48" />
      <path d="M23 -56H37V0H23Z" fill="#2b4acb" opacity={0.85} />
      <rect x={4} y={-26} width={24} height={17} rx={1.5} fill="#fff" />
      <path d="M8 -21h15M8 -16h10" stroke="#121a2f" strokeWidth={2} />
    </g>
  );
}

/** The courier on their scooter, with the rear wheel standing at 4, 0. */
export function Rider({ cargo = "" }: { cargo?: string }) {
  const wheel = (x: number) => (
    <>
      <circle cx={x} cy={0} r={19} fill="#1a1f3d" />
      <circle cx={x} cy={0} r={10} fill="#c9d0e2" />
      <circle cx={x} cy={0} r={3.5} fill="#1a1f3d" />
    </>
  );
  return (
    <>
      <ellipse cx={62} cy={21} rx={94} ry={5} fill="#0d1230" opacity={0.22} />
      <path d="M98 -26L124 0" stroke="#7c86a6" strokeWidth={7} strokeLinecap="round" />
      {wheel(4)}
      {wheel(124)}
      {/* Scooter body, seat and front shield. */}
      <path
        d="M-22 -14C-20 -44 6 -50 42 -46L50 -14H84L94 -62L108 -60L104 -8Q102 0 92 0H26A22 22 0 0 0 -18 -6Z"
        fill="#2b4acb"
      />
      <path d="M94 -62L108 -60L104 -8Q102 0 92 0H86Z" fill="#2039a5" />
      <path d="M-16 -50Q14 -60 46 -52L44 -44H-16Z" fill="#1a1f3d" />
      <path
        d="M99 -62L94 -84M82 -86L100 -84"
        stroke="#1a1f3d"
        strokeWidth={5}
        strokeLinecap="round"
      />
      <circle cx={107} cy={-66} r={7} fill="#ffe39a" />
      <g className={cargo}>
        <Box x={-58} y={-56} />
      </g>
      {/* Rider: leg, body, arm, head and helmet. */}
      <path
        d="M24 -58L62 -50L64 -16"
        stroke="#26305f"
        strokeWidth={17}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path d="M58 -9H80" stroke="#f7f8fc" strokeWidth={9} strokeLinecap="round" />
      <path d="M10 -54C8 -86 14 -112 34 -114C50 -114 52 -96 48 -54Z" fill="#f59a23" />
      <path
        d="M34 -98L58 -78L86 -86"
        stroke="#d97f10"
        strokeWidth={12}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx={88} cy={-86} r={6} fill="#a86b45" />
      <path d="M30 -112h14v-10h-14Z" fill="#96603d" />
      <circle cx={40} cy={-132} r={15} fill="#a86b45" />
      <path d="M20 -130A20 20 0 0 1 60 -136L58 -132H40L36 -118Q22 -118 20 -130Z" fill="#fffaf0" />
      <path d="M22 -140A20 20 0 0 1 57 -146Z" fill="#2b4acb" />
    </>
  );
}

/** What the courier is doing: `id` changes with every trip, so each one plays from its start. */
export interface CourierTrip {
  id: number;
  kind: "arrive" | "approve" | "cancel";
}

const TRIPS = {
  arrive: { rider: "trip-arrive", cargo: "cargo-arrive" },
  approve: { rider: "trip-approve", cargo: "cargo-approve" },
  cancel: { rider: "", cargo: "cargo-cancel" },
};

/** The courier, who rides in when the page opens and then makes the trips they are given. */
function Courier({ trip }: { trip?: CourierTrip | null }) {
  const plays = trip ? TRIPS[trip.kind] : { rider: "ride-in", cargo: "" };
  return (
    <g key={trip?.id ?? 0} className={plays.rider}>
      <g transform={`translate(28 ${BASE + 6})`}>
        <Rider cargo={`cargo ${plays.cargo}`} />
      </g>
    </g>
  );
}

/** A cat asleep on the kerb, with its paws at x, y. */
export function Cat({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M34 -6C52 -2 58 -16 48 -24"
        stroke="#d98336"
        strokeWidth={8}
        strokeLinecap="round"
        fill="none"
      />
      <path d="M-34 0C-38 -26 -10 -34 10 -32C32 -30 42 -16 38 0Z" style={paint("#e8964a")} />
      <path d="M2 -32q3 8 0 14M14 -31q4 8 1 14M25 -26q4 6 2 12" stroke="#c4702a" strokeWidth={4} />
      <path d="M-44 -26l-2 -15 12 7h10l12 -7 -1 17Z" style={paint("#e8964a")} />
      <ellipse cx={-28} cy={-16} rx={19} ry={15} style={paint("#e8964a")} />
      <path
        d="M-40 -17q4 4 8 0M-25 -17q4 4 8 0"
        stroke="#5a3214"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
      <path d="M-31 -11h5l-2.5 3Z" fill="#a8453a" />
      <ellipse cx={-14} cy={-3} rx={11} ry={4.5} style={TRIM} />
      <g className="font-display" fontWeight={700} fill="var(--ink-3)">
        <text x={-22} y={-46} fontSize={13} className="doze">
          z
        </text>
        <text x={-12} y={-58} fontSize={17} className="doze [animation-delay:0.6s]">
          z
        </text>
      </g>
    </g>
  );
}

/** A row of houses standing on the road, anchored to the bottom right of its container. */
export function Street({
  block,
  courier = false,
  trip,
  asleep = false,
  className = "",
}: {
  block: Block;
  courier?: boolean;
  trip?: CourierTrip | null;
  /** Nothing to do: a cat sleeps on the kerb. */
  asleep?: boolean;
  className?: string;
}) {
  const houses: House[] = BLOCKS[block];
  const start = 150;
  const width = start + houses.reduce((n, h) => n + h.w, 0) + 30;
  const placed = houses.map((house, i) => ({
    house,
    x: start + houses.slice(0, i).reduce((n, h) => n + h.w, 0),
  }));
  return (
    <svg
      viewBox={`0 0 ${width} ${BASE + 24}`}
      preserveAspectRatio="xMaxYMax meet"
      className={`street overflow-visible ${className}`}
      aria-hidden="true"
      fill="none"
    >
      {placed.map(({ house, x }, i) => (
        <HouseDrawing key={i} house={house} x={x} seed={i + 1} />
      ))}
      {placed.map(
        ({ house, x }, i) =>
          house.tree && <Tree key={i} x={i ? x + house.w - 6 : x - 26} size={i ? 0.95 : 1.1} />,
      )}
      {asleep && <Cat x={450} y={BASE + 10} />}
      {courier && (
        // On phones the first house starts off screen, so the courier stops further along.
        <g className={trip === undefined ? "" : "max-sm:translate-x-[190px]"}>
          <Courier trip={trip} />
        </g>
      )}
    </svg>
  );
}

/** Hills, towers and temple tops far behind the street. */
function Skyline() {
  return (
    <svg
      viewBox="0 0 1600 200"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-x-0 bottom-0 h-full w-full"
      aria-hidden="true"
    >
      <path
        d="M0 200V120h60V92h70v40h50V70l30-26 30 26v66h70v-32h64v30h40V96c0-26 22-26 28-50c6 24 28 24 28 50v36h60v-30h80v44h40V84h56v50h44V60l26-22 26 22v76h70v-34h70v28h50V88h64v46h40v-28c0-24 20-24 26-46c6 22 26 22 26 46v32h60V74h58v58h52v-26h70v36h50V90h80v110Z"
        fill="var(--far)"
      />
      <path
        d="M0 200v-38h110v-20h80v26h130v-34h70v28h150v-20h90v30h140v-38h60v26h170v-22h90v30h120v-34h80v28h130v-18h90v16h90v40Z"
        fill="var(--near)"
      />
    </svg>
  );
}

/**
 * Sky, skyline and road, with `children` on top. `scene` is what stands on the road; the text over
 * it uses the normal ink colours, which are dark by day and light by night, as the sky is.
 * On small screens the sun moves to the corner, clear of the text; --sun-x places it on large ones.
 * --ground sets the height of the road, and --foot is where the houses meet it.
 */
export function Scene(props: {
  scene?: ReactNode;
  children?: ReactNode;
  className?: string;
  kite?: boolean;
}) {
  return (
    <div
      className={`relative scene isolate overflow-hidden bg-(image:--sky) ${props.className ?? ""}`}
    >
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <span className="absolute right-5 top-18 size-14 lg:left-(--sun-x) lg:top-[16%] lg:size-28 rounded-full bg-(--sun) shadow-[0_0_90px_40px_var(--glow)]" />
        <span className="absolute inset-0 bg-(image:--stars) opacity-(--stars-on)" />
        <Clouds />
        <Birds />
        {props.kite && <Kite />}
        <div className="absolute inset-x-0 bottom-(--ground) h-(--skyline)">
          <Skyline />
        </div>
        <span className="absolute inset-x-0 bottom-0 h-(--ground) bg-(--road)" />
        <span className="absolute inset-x-0 bottom-(--ground) h-1.5 bg-(--kerb)" />
        {props.scene}
      </div>
      {props.children}
    </div>
  );
}

const CLOUD = "M20 60a20 20 0 0 1 4-39 30 30 0 0 1 56-7 24 24 0 0 1 38 12 18 18 0 0 1 2 34Z";

/** Clouds that drift so slowly they are noticed only later. */
function Clouds() {
  return (
    <>
      {[
        "left-[58%] top-[24%] w-40 [animation-duration:140s] max-lg:left-[30%] max-lg:top-[4%] max-lg:w-20",
        "left-[84%] top-[12%] w-24 [animation-duration:170s] max-lg:hidden",
      ].map((place) => (
        <svg key={place} viewBox="0 0 140 62" className={`drift absolute ${place}`}>
          <path d={CLOUD} fill="var(--cloud)" />
        </svg>
      ))}
    </>
  );
}

/** A few birds that cross the sky now and then. By night they are asleep. */
function Birds() {
  return (
    <svg
      viewBox="0 0 90 40"
      className="fly absolute left-0 top-[14%] w-20 opacity-(--birds) max-lg:hidden"
      fill="none"
      stroke="var(--ink-3)"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <path d="M4 22q7-9 12 0q6-9 12 0M36 10q7-9 12 0q6-9 12 0M52 32q7-9 12 0q6-9 12 0" />
    </svg>
  );
}

function Kite() {
  return (
    <svg
      viewBox="0 0 120 200"
      className="sway absolute left-[61%] top-[11%] hidden w-20 lg:block"
      fill="none"
    >
      <path d="M60 78C70 120 20 130 44 196" stroke="var(--ink-3)" strokeWidth={1} />
      <path d="M60 8L96 44L60 82L24 44Z" fill="#e4576e" />
      <path d="M60 8L96 44L60 82Z" fill="#f3bb55" />
      <path d="M60 82l-9 14h18Z" fill="#2b4acb" />
    </svg>
  );
}
