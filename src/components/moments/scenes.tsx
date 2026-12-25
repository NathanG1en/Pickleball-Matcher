import { PickleballIcon, TrophyIcon } from "@/components/ui/icons";
import { MomentArt } from "./moment-art";

/** The app's ball, centred on (cx, cy). */
function Ball({ cx, cy, size = 16 }: { cx: number; cy: number; size?: number }) {
  return <PickleballIcon x={cx - size / 2} y={cy - size / 2} width={size} height={size} className="" />;
}

/** Upright paddle standing on (x, y), the end of its handle. */
function Paddle({ x, y, fill = "var(--neo-sky)" }: { x: number; y: number; fill?: string }) {
  return (
    <g stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <rect x={x - 3} y={y - 13} width="6" height="13" rx="1.5" fill="var(--neo-yellow)" />
      <rect x={x - 9} y={y - 34} width="18" height="22" rx="7" fill={fill} />
    </g>
  );
}

function SideNet({ x, ground }: { x: number; ground: number }) {
  return (
    <g stroke="currentColor" strokeLinecap="round">
      <path d={`M${x} ${ground}v-24`} strokeWidth="2.5" />
      <path d={`M${x - 3} ${ground - 24}h6`} strokeWidth="4" />
    </g>
  );
}

/** Who serves first, shown as the serve itself: from the right-hand box, crosscourt, past the kitchen. */
export function ServeScene({ viewerServes, onceKey }: { viewerServes: boolean; onceKey?: string }) {
  return (
    <MomentArt scene="serve" label="Replay first serve" width={152} height={64} onceKey={onceKey}>
      <g stroke="currentColor" strokeWidth="2">
        <rect x="16" y="6" width="120" height="52" rx="2" fill="white" />
        <path d="M57 6v52M95 6v52M16 32h41m38 0h41" fill="none" strokeWidth="1.5" />
        <path d="M76 2v60" strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <g transform={viewerServes ? undefined : "rotate(180 76 32)"}>
        <path d="M22 44 106 20" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 4" />
        <rect x="3" y="38" width="10" height="14" rx="4.5" fill="var(--neo-sky)" stroke="currentColor" strokeWidth="2" />
        <g className="moment-serve-ball">
          <g className="moment-serve-lift">
            <Ball cx={118} cy={17} size={14} />
          </g>
        </g>
      </g>
      <rect x="23" y="13" width="27" height="13" rx="3" fill="currentColor" />
      <text x="36.5" y="22.8" textAnchor="middle" fontSize="9" fontWeight="800" fill="var(--neo-lime)">YOU</text>
    </MomentArt>
  );
}

/** Sitting out: a ball drops onto the bench beside the bottle and settles. */
export function BenchScene({ onceKey }: { onceKey?: string }) {
  return (
    <MomentArt scene="bench" label="Replay bench animation" width={136} height={64} onceKey={onceKey}>
      <g stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M28 41v19M108 41v19" strokeWidth="3" strokeLinecap="round" />
        <rect x="14" y="34" width="108" height="7" rx="2" fill="var(--neo-yellow)" />
        <path d="M92 32h16v17H92z" fill="white" />
        <path d="M92 44h16" strokeWidth="1.5" />
        <rect x="70" y="13" width="12" height="20" rx="3" fill="var(--neo-sky)" />
        <path d="M73 9h6v4h-6z" fill="currentColor" />
      </g>
      <g className="moment-bench-ball">
        <g className="moment-bench-hop">
          <Ball cx={44} cy={25.7} />
        </g>
      </g>
    </MomentArt>
  );
}

/** Between rounds: a six-shot dink rally that ends, rather than looping for as long as you wait. */
export function RallyScene() {
  return (
    <MomentArt scene="rally" label="Replay dink rally" width={168} height={68}>
      <path d="M8 60h152" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <SideNet x={84} ground={60} />
      <g className="moment-rally-left"><Paddle x={26} y={59} /></g>
      <g className="moment-rally-right"><Paddle x={142} y={59} fill="var(--neo-coral)" /></g>
      <g className="moment-rally-ball">
        <g className="moment-rally-hop">
          <g className="moment-rally-drop">
            <Ball cx={45} cy={51.6} />
          </g>
        </g>
      </g>
    </MomentArt>
  );
}

/** Page not found: the ball lands just past the baseline. */
export function OutScene() {
  return (
    <MomentArt scene="out" label="Replay out ball" width={176} height={72}>
      <g stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
        <path d="M6 60h98v8H6z" fill="var(--color-organizer-row)" />
        <path d="M94 60h10v8H94z" fill="white" />
        <path d="M104 68h66" strokeLinecap="round" />
      </g>
      <g className="moment-out-ball">
        <g className="moment-out-hop">
          <Ball cx={146} cy={59.6} />
        </g>
      </g>
      <g className="moment-out-call">
        <text x="136" y="36" textAnchor="middle" className="font-display" fontSize="30" fontWeight="900" fill="currentColor">OUT!</text>
      </g>
    </MomentArt>
  );
}

/** Something went wrong: the ball goes into the net and drops. */
export function NetScene() {
  return (
    <MomentArt scene="net" label="Replay net ball" width={152} height={76}>
      <path d="M6 70h140" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <g className="moment-net-mesh" stroke="currentColor">
        <path d="M18 34h116M18 44h116M18 54h116M30 24v38M42 24v38M54 24v38M66 24v38M78 24v38M90 24v38M102 24v38M114 24v38M126 24v38" strokeWidth="1" opacity="0.45" />
        <path d="M18 62h116" strokeWidth="1.5" />
        <path d="M16 19h120v6H16z" fill="white" strokeWidth="2" strokeLinejoin="round" />
      </g>
      <path d="M16 16v54M136 16v54" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <g className="moment-net-ball">
        <g className="moment-net-fall">
          <Ball cx={78} cy={61.6} />
        </g>
      </g>
    </MomentArt>
  );
}

/** No groups yet: three paddles in the rack and an open slot. */
export function PaddleRackScene() {
  return (
    <MomentArt scene="rack" label="Replay paddle rack" width={168} height={72}>
      {["var(--neo-sky)", "var(--neo-coral)", "var(--color-team-2)"].map((fill, index) => (
        <g key={fill} className="moment-rack-paddle" style={{ animationDelay: `${index * 140}ms` }}>
          <Paddle x={30 + index * 36} y={56} fill={fill} />
        </g>
      ))}
      <rect className="moment-rack-slot" x="129" y="22" width="18" height="22" rx="7" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3" />
      <path d="M20 54v13M148 54v13" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <rect x="8" y="46" width="152" height="10" rx="2" fill="white" stroke="currentColor" strokeWidth="2" />
    </MomentArt>
  );
}

/** After a game: both sides tap paddles over the net, win or lose. */
export function PaddleTapScene({ onceKey }: { onceKey?: string }) {
  return (
    <MomentArt scene="tap" label="Replay paddle tap" width={132} height={70} onceKey={onceKey}>
      <path d="M14 66h104" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <SideNet x={66} ground={66} />
      <g className="moment-tap-left"><g transform="rotate(40 39 52)"><Paddle x={39} y={52} /></g></g>
      <g className="moment-tap-right"><g transform="rotate(-40 93 52)"><Paddle x={93} y={52} fill="var(--neo-coral)" /></g></g>
      <path className="moment-tap-spark" d="M66 16V8M57 18l-5-6M75 18l5-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </MomentArt>
  );
}

/** Tournament won: the champion's line runs through the bracket to the trophy. */
export function ChampionScene({ onceKey }: { onceKey?: string }) {
  return (
    <MomentArt scene="champion" label="Replay champion's path" width={172} height={64} onceKey={onceKey}>
      <path d="M8 8h32v14H8M8 42h32v14H8M40 15h32v34H40M72 32h36" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.45" />
      <path className="moment-champion-path" d="M8 42H40V49H72V32H112" pathLength={1} fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
      <g className="moment-champion-trophy">
        <circle cx="140" cy="32" r="25" fill="white" stroke="currentColor" strokeWidth="2" />
        <TrophyIcon x="124" y="16" width="32" height="32" className="" />
      </g>
    </MomentArt>
  );
}
