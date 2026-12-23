import { Parcel, Stamp } from "./parcel";
import { ParcelLabel } from "./parcel-label";
import { BASE, Door, type House, paint, Roof, Tree, TRIM, Window } from "./street";

const HOUSE: House = {
  w: 392,
  h: 222,
  paint: "turmeric",
  bays: 1,
  windows: "arch",
  roof: "parapet",
  ground: "door",
};
const DOOR = 122;

export interface FrontDoorProps {
  /** The order is confirmed: the door opens and light falls out. */
  open: boolean;
  /** On the plate by the door. "?" when the courier could not find it, null for no plate. */
  number: string | null;
  /** What waits on the step; null when nothing will come. */
  parcel: Parameters<typeof ParcelLabel>[0] | null;
  stamp?: { text: string; tone: "green" | "blue" } | undefined;
}

/** The customer's own front door, from the same street the merchant sees. */
export function FrontDoor({ open, number, parcel, stamp }: FrontDoorProps) {
  return (
    <div className="absolute bottom-(--foot) left-1/2 w-[min(100%,28rem)] -translate-x-1/2">
      <svg viewBox="0 290 420 264" className="block w-full overflow-visible" fill="none">
        <Tree x={-70} size={1.15} />
        <Tree x={505} size={0.95} />
        <rect x={14} y={BASE - HOUSE.h} width={HOUSE.w} height={HOUSE.h} style={paint("#f3bb55")} />
        <rect x={386} y={BASE - HOUSE.h} width={20} height={HOUSE.h} style={paint("#f3bb55", 14)} />
        <Roof house={HOUSE} x={14} top={BASE - HOUSE.h} />
        <Window x={252} y={350} w={40} h={62} kind="arch" lit />
        <Window x={326} y={350} w={40} h={62} kind="arch" lit={open} />
        <g transform={`translate(${DOOR} ${BASE}) scale(1.45) translate(0 ${-BASE})`}>
          <Door cx={0} open={open} />
        </g>
        {number && (
          <g>
            <rect x={24} y={372} width={42} height={27} rx={4} style={TRIM} />
            <text
              x={45}
              y={391}
              textAnchor="middle"
              className="label-type"
              fontSize={number.length > 4 ? 13 : 18}
              style={{ fill: "#141c46", fontWeight: 700 }}
            >
              {number}
            </text>
          </g>
        )}
      </svg>
      <div
        className={`absolute bottom-1 right-[3%] transition-[translate,opacity] duration-700 ease-in [--parcel:186] sm:[--parcel:210] ${parcel ? "" : "translate-x-[60vw] opacity-0"}`}
      >
        {parcel && (
          <Parcel turn={stamp ? -16 : -28} tilt={-12}>
            <div className="relative w-[90%]">
              <ParcelLabel {...parcel} onBox />
              {stamp && (
                <Stamp tone={stamp.tone} className="bottom-[6%] right-[4%] text-5xl!">
                  {stamp.text}
                </Stamp>
              )}
            </div>
          </Parcel>
        )}
      </div>
    </div>
  );
}
