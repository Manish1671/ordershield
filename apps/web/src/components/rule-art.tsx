import type { ReactNode } from "react";
import type { Picture } from "../lib/rule-picture";
import { Box, paint, TRIM } from "./street";

const INK = "#141c46";
const word = { textAnchor: "middle" as const, fontWeight: 700, className: "font-display" };

function DoorPicture({ plate }: { plate: string }) {
  return (
    <>
      <rect x={6} y={10} width={60} height={56} rx={3} style={paint("#f3bb55")} />
      <rect x={2} y={6} width={68} height={7} rx={2} style={TRIM} />
      <path d="M13 66V38a12 12 0 0 1 24 0v28Z" style={TRIM} />
      <path d="M16 66V38a9 9 0 0 1 18 0v28Z" style={paint("#2f6b66")} />
      <circle cx={30} cy={52} r={1.8} style={paint("#f3bb55")} />
      <rect x={42} y={24} width={21} height={17} rx={3} style={TRIM} />
      <text x={52.5} y={37} fontSize={13} fill={INK} {...word}>
        {plate}
      </text>
    </>
  );
}

const ART: Record<Picture, ReactNode> = {
  scale: (
    <>
      <path d="M32 66l2-20h4l2 20Z" style={paint("#5b688f")} />
      <rect x={18} y={62} width={36} height={6} rx={2} style={paint("#5b688f")} />
      <circle cx={36} cy={28} r={24} style={paint("#c2893a")} />
      <circle cx={36} cy={28} r={19} style={TRIM} />
      <path
        d="M22 34a15 15 0 1 1 28 0"
        stroke="#5b688f"
        strokeWidth={2.5}
        strokeDasharray="2 4.6"
      />
      <path d="M34 30L47 19L38 32Z" fill={INK} />
      <circle cx={36} cy={30} r={3.5} fill={INK} />
    </>
  ),
  phone: (
    <>
      <rect x={18} y={4} width={36} height={64} rx={7} style={paint("#5b688f")} />
      <rect x={22} y={11} width={28} height={46} rx={2} style={TRIM} />
      <circle cx={36} cy={62.5} r={2.5} style={TRIM} />
      <text x={36} y={29} fontSize={12} fill={INK} {...word}>
        9999
      </text>
      <text x={36} y={43} fontSize={12} fill={INK} {...word}>
        9999
      </text>
    </>
  ),
  money: (
    <>
      <Box x={2} y={68} />
      <circle cx={53} cy={20} r={17} style={paint("#c2893a")} />
      <circle cx={53} cy={20} r={13} style={paint("#f3bb55")} />
      <text x={53} y={27} fontSize={19} fill={INK} {...word}>
        ₹
      </text>
    </>
  ),
  cash: (
    <>
      <rect
        x={10}
        y={16}
        width={56}
        height={32}
        rx={4}
        style={paint("#93cbb0", 18)}
        transform="rotate(-8 38 32)"
      />
      <rect x={6} y={24} width={60} height={34} rx={4} style={paint("#93cbb0")} />
      <rect x={10} y={28} width={52} height={26} rx={2} stroke="#2f6b66" strokeWidth={1.5} />
      <circle cx={36} cy={41} r={10} style={TRIM} />
      <text x={36} y={47} fontSize={15} fill="#2f6b66" {...word}>
        ₹
      </text>
    </>
  ),
  door: <DoorPicture plate="12" />,
  missing: <DoorPicture plate="?" />,
  map: (
    <>
      <path d="M4 22l20-8 24 8 20-8v44l-20 8-24-8-20 8Z" style={paint("#93cbb0")} />
      <path d="M24 14l24 8v44l-24-8Z" style={paint("#6b9bdc")} />
      <path
        d="M36 52C24 38 22 32 22 25a14 14 0 0 1 28 0c0 7-2 13-14 27Z"
        style={paint("#e4576e")}
      />
      <circle cx={36} cy={25} r={5.5} style={TRIM} />
    </>
  ),
  person: (
    <>
      <path d="M10 68c0-18 10-26 26-26s26 8 26 26Z" style={paint("#f59a23")} />
      <path d="M30 36h12v10a6 6 0 0 1-12 0Z" style={paint("#96603d")} />
      <circle cx={36} cy={24} r={15} style={paint("#a86b45")} />
      <path d="M20 24C18 4 54 4 52 24c-4-8-10-10-16-10s-12 2-16 10Z" style={paint("#1a1f3d")} />
    </>
  ),
  booth: (
    <>
      <rect x={14} y={18} width={36} height={50} rx={2} style={paint("#e9a92f")} />
      <rect x={10} y={10} width={44} height={13} rx={3} style={paint("#2b4acb")} />
      <text x={32} y={20.5} fontSize={10.5} fill="#fff" {...word}>
        PCO
      </text>
      <rect x={20} y={28} width={24} height={28} rx={2} style={paint("#3b5488")} />
      <rect x={26} y={36} width={12} height={15} rx={2} style={paint("#a92a1d")} />
      <path d="M25 36q7-7 14 0" stroke="#1a1f3d" strokeWidth={3.5} strokeLinecap="round" />
      <path d="M48 17l-3 8 9-6Z" fill="var(--surface)" />
      <rect x={43} y={1} width={27} height={19} rx={7} fill="var(--surface)" />
      <text x={56.5} y={16} fontSize={15} fill="var(--brand-ink)" {...word}>
        ?
      </text>
    </>
  ),
  coupon: (
    <g transform="rotate(-10 36 36)">
      <path d="M4 18h64v12a6 6 0 0 0 0 12v12H4V42a6 6 0 0 0 0-12Z" style={paint("#ea8b9c")} />
      <path d="M46 21v30" stroke="#fffaf0" strokeWidth={2} strokeDasharray="3 4" />
      <text x={25} y={44} fontSize={24} fill={INK} {...word}>
        %
      </text>
    </g>
  ),
  barrier: (
    <>
      <rect x={52} y={24} width={9} height={44} rx={2} style={paint("#5b688f")} />
      <rect x={49} y={4} width={15} height={20} rx={5} style={paint("#46527d")} />
      <circle cx={56.5} cy={14} r={5} fill="var(--medium)" />
      <rect x={0} y={34} width={66} height={9} rx={2} style={TRIM} />
      {[3, 20, 37].map((x) => (
        <path key={x} d={`M${x} 43l6-9h9l-6 9Z`} style={paint("#d0402f")} />
      ))}
      <rect x={46} y={65} width={21} height={5} rx={1} style={paint("#46527d")} />
    </>
  ),
  returned: (
    <>
      <Box x={2} y={68} />
      <circle cx={52} cy={20} r={16} style={paint("#5b688f")} />
      <path
        d="M59 25a8 8 0 1 0-2-9M44 13v7h7"
        stroke="#fffaf0"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  flag: (
    <>
      <rect x={16} y={6} width={5} height={62} rx={2} style={paint("#8a5f43")} />
      <path d="M21 9c14-7 24 7 40 0v28c-16 7-26-7-40 0Z" style={paint("#f59a23")} />
      <rect x={8} y={64} width={21} height={6} rx={2} style={paint("#5b688f")} />
    </>
  ),
};

/** A small object from the street that stands for one part of a rule. */
export function RulePicture({ picture }: { picture: Picture }) {
  return (
    <svg
      viewBox="0 0 72 72"
      className="size-16 shrink-0 overflow-visible"
      fill="none"
      aria-hidden="true"
    >
      {ART[picture]}
    </svg>
  );
}
