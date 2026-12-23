import type { CSSProperties, ReactNode } from "react";

/** Faces of the cardboard box, each a little lighter or darker as if lit from the top left. */
const CARD = { front: "#cda06c", left: "#b78854", right: "#a87a48", top: "#dfb884" };

/** The box's own size in pixels. It is always drawn at this size and then scaled as a whole. */
const W = 440;
const H = 290;
const D = 158;

/**
 * A cardboard box drawn with CSS 3D transforms. The label sits on its front face, so everything on
 * it stays real, selectable text. Turn it with `turn` (degrees); set its width with --parcel (a
 * number of pixels, without the unit).
 */
export function Parcel(props: { turn: number; tilt?: number; children: ReactNode }) {
  const face = "absolute left-1/2 top-1/2 [backface-visibility:hidden]";
  const box = (width: number, height: number, transform: string, bg: string): CSSProperties => ({
    width,
    height,
    background: bg,
    transform: `translate(-50%, -50%) ${transform}`,
  });
  return (
    <div
      className="relative"
      style={{
        width: "calc(var(--parcel) * 1px)",
        height: `calc(var(--parcel) * ${H / W} * 1px)`,
      }}
    >
      <div
        className="absolute left-0 top-0 origin-top-left [perspective:1500px]"
        style={{ width: W, height: H, transform: `scale(calc(var(--parcel) / ${W}))` }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-[4%] top-[96%] h-[22%] rounded-[50%] bg-[#0d1222]/35 blur-2xl"
        />
        <div
          className="absolute inset-0 transition-transform duration-[900ms] ease-[cubic-bezier(0.3,0.9,0.25,1)] [transform-style:preserve-3d]"
          style={{ transform: `rotateX(${props.tilt ?? -16}deg) rotateY(${props.turn}deg)` }}
        >
          <div
            aria-hidden="true"
            className={face}
            style={box(W, D, `rotateX(90deg) translateZ(${H / 2}px)`, CARD.top)}
          >
            <Tape className="inset-x-0 top-1/2 h-[26%] -translate-y-1/2" />
          </div>
          <div
            aria-hidden="true"
            className={face}
            style={box(D, H, `rotateY(-90deg) translateZ(${W / 2}px)`, CARD.left)}
          >
            <Tape className="left-1/2 top-0 h-[24%] w-[26%] -translate-x-1/2" />
          </div>
          <div
            aria-hidden="true"
            className={face}
            style={box(D, H, `rotateY(90deg) translateZ(${W / 2}px)`, CARD.right)}
          >
            <Tape className="left-1/2 top-0 h-[24%] w-[26%] -translate-x-1/2" />
            <ThisWayUp />
          </div>
          <div
            className={`${face} grid place-items-center`}
            style={box(W, H, `translateZ(${D / 2}px)`, CARD.front)}
          >
            {props.children}
          </div>
        </div>
      </div>
    </div>
  );
}

function Tape({ className }: { className: string }) {
  return <span className={`absolute bg-[#2b4acb]/85 ${className}`} />;
}

function ThisWayUp() {
  return (
    <svg
      viewBox="0 0 40 30"
      className="absolute bottom-[12%] left-1/2 w-[42%] -translate-x-1/2"
      fill="none"
      stroke="#5d3f1d"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M11 22V6M5 12l6-6 6 6M29 22V6M23 12l6-6 6 6M4 28h32" />
    </svg>
  );
}

const INK = {
  red: "text-[#b3261a] border-[#b3261a]",
  green: "text-[#0b6b5f] border-[#0b6b5f]",
  blue: "text-[#2440b3] border-[#2440b3]",
};

/** A rubber stamp. Mounting it plays the thump. */
export function Stamp(props: {
  tone: keyof typeof INK;
  children: ReactNode;
  className?: string;
  angle?: number;
}) {
  return (
    <span
      className={`stamp-in label-type pointer-events-none absolute z-10 whitespace-nowrap rounded-md border-[3px] bg-white/85 px-3 pb-0.5 pt-1.5 text-3xl font-bold uppercase leading-none ${INK[props.tone]} ${props.className ?? ""}`}
      style={{ rotate: `${props.angle ?? -8}deg` }}
    >
      {props.children}
    </span>
  );
}
