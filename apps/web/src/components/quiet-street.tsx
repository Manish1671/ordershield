import { BASE, Cat, type House, HouseDrawing, paint, TRIM } from "./street";

const KIOSK: House = {
  w: 190,
  h: 150,
  paint: "rose",
  bays: 0,
  windows: "arch",
  roof: "parapet",
  ground: "shop",
  awning: "turmeric",
};

/** A closed shop with a cat asleep in front: nothing here yet. */
export function QuietShop() {
  return (
    <svg
      viewBox={`-20 ${BASE - 185} 330 195`}
      className="h-40 overflow-visible"
      fill="none"
      aria-hidden="true"
    >
      <rect x={-50} y={BASE - 1} width={390} height={5} rx={2.5} fill="var(--track)" />
      <HouseDrawing house={KIOSK} x={10} seed={1} />
      <Shutter />
      <Cat x={238} y={BASE + 2} />
    </svg>
  );
}

/** The kiosk's shutter. `rolling` opens and closes it while something loads. */
function Shutter({ rolling = false }: { rolling?: boolean }) {
  return (
    <g className={rolling ? "shutter" : ""}>
      <rect x={24} y={BASE - 84} width={162} height={71} style={paint("#8d99bd")} />
      {Array.from({ length: 7 }, (_, i) => (
        <rect
          key={i}
          x={24}
          y={BASE - 76 + i * 10}
          width={162}
          height={2.5}
          style={paint("#5b688f")}
        />
      ))}
      <rect x={95} y={BASE - 22} width={20} height={5} rx={2} style={paint("#3c4568")} />
    </g>
  );
}

/** Shown while a page fetches its first data. */
export function ShopOpening({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-5 py-20">
      <svg
        viewBox={`0 ${BASE - 185} 210 195`}
        className="h-44 overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        <rect x={-30} y={BASE - 1} width={270} height={5} rx={2.5} fill="var(--track)" />
        <HouseDrawing house={KIOSK} x={10} seed={1} />
        <Shutter rolling />
      </svg>
      <p className="display text-xl text-ink-2">{label}</p>
    </div>
  );
}

/** A red Indian letterbox with nothing in it. */
export function Letterbox() {
  return (
    <svg viewBox="0 0 150 170" className="h-40 overflow-visible" fill="none" aria-hidden="true">
      <rect x={-20} y={163} width={190} height={5} rx={2.5} fill="var(--track)" />
      <rect x={42} y={148} width={66} height={16} rx={3} style={paint("#1a1f3d")} />
      <rect x={46} y={40} width={58} height={110} style={paint("#d0402f")} />
      <rect x={92} y={40} width={12} height={110} style={paint("#d0402f", 18)} />
      <path d="M40 40a35 28 0 0 1 70 0Z" style={paint("#d0402f", 8)} />
      <rect x={36} y={38} width={78} height={8} rx={3} style={paint("#a92a1d")} />
      <rect x={56} y={58} width={38} height={7} rx={3} fill="#1a1f3d" />
      <rect x={58} y={78} width={34} height={40} rx={2} style={TRIM} />
      <path d="M63 87h24M63 95h24M63 103h16" stroke="#8d99bd" strokeWidth={3} />
      {/* A sparrow waiting for post. */}
      <path
        d="M66 12c-10 0-16-6-14-13 2-6 10-7 13-3l10 8 12-3-9 9c-3 2-7 2-12 2Z"
        style={paint("#8a5f43")}
      />
      <path d="M53 -4l-8 2 8 3Z" style={paint("#f59a23")} />
      <circle cx={58} cy={-2} r={1.6} fill="#141c46" />
    </svg>
  );
}
