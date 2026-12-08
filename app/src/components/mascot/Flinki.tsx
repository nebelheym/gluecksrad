// Flinki, the fox: our own artwork (MIT, like the rest of this repository). Four poses, one 64x64 drawing.
// The colours are part of the illustration and do not follow the theme tokens.
export type FlinkiPose = 'greeting' | 'correct' | 'error' | 'waiting';
export const FLINKI_POSES: readonly FlinkiPose[] = ['greeting', 'correct', 'error', 'waiting'];

const ORANGE = '#E8590C';
const ORANGE_DARK = '#B8430A';

/** PRF-01: fur colours of the profile avatar, [fur, dark]. 0 = the classic orange Flinki. */
export const FLINKI_FURS: readonly (readonly [string, string])[] = [
  [ORANGE, ORANGE_DARK],
  ['#C0392B', '#8E2A1F'],
  ['#D4A017', '#9C7610'],
  ['#8D6E63', '#5D4037'],
  ['#90A4AE', '#607D8B'],
  ['#5C6BC0', '#3949AB'],
  ['#26A69A', '#00796B'],
  ['#AB47BC', '#7B1FA2'],
];
const CREAM = '#FFF4E8';
const INK = '#2B2118';

function Eyes({ pose }: { pose: FlinkiPose }) {
  if (pose === 'correct')
    return (
      <g fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round">
        <path d="M20.5 34.5Q24 29.5 27.5 34.5" />
        <path d="M36.5 34.5Q40 29.5 43.5 34.5" />
      </g>
    );
  const dy = pose === 'waiting' ? -1.4 : 0;
  const dx = pose === 'waiting' ? 1.2 : 0;
  return (
    <g data-fx="eyes">
      <circle cx="24" cy="33" r="3.2" fill={INK} />
      <circle cx="40" cy="33" r="3.2" fill={INK} />
      <circle cx={24.9 + dx} cy={32 + dy} r="1" fill="#fff" />
      <circle cx={40.9 + dx} cy={32 + dy} r="1" fill="#fff" />
      {pose === 'error' && (
        <g fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round">
          <path d="M19.5 29.5L27 26.5" />
          <path d="M44.5 29.5L37 26.5" />
        </g>
      )}
    </g>
  );
}

function Mouth({ pose }: { pose: FlinkiPose }) {
  const common = { fill: 'none', stroke: INK, strokeWidth: 1.9, strokeLinecap: 'round' as const };
  if (pose === 'correct')
    return (
      <path
        d="M26.5 47Q32 53 37.5 47Z"
        fill={INK}
        stroke={INK}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    );
  if (pose === 'error') return <path d="M27.5 50.5Q32 46 36.5 50.5" {...common} />;
  if (pose === 'waiting') return <path d="M29 48.5H35" {...common} />;
  return <path d="M27 47.5Q32 52 37 47.5" {...common} />;
}

/** Extra pieces around the head that carry the pose: waving paw, sparkles, tear, thinking dots. */
function Extras({ pose, fur, dark }: { pose: FlinkiPose; fur: string; dark: string }) {
  if (pose === 'greeting')
    return (
      <g>
        <g transform="rotate(-18 55 44)">
          <g data-fx="wave">
            <ellipse cx="55" cy="44" rx="5" ry="7" fill={fur} stroke={dark} strokeWidth="1" />
            <ellipse cx="55" cy="46" rx="2.6" ry="3" fill={CREAM} />
          </g>
        </g>
        <path
          d="M60 31Q63 34 62 38M58 28Q63 30 64 35"
          fill="none"
          stroke={dark}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>
    );
  if (pose === 'correct')
    return (
      <g fill="#F5B800">
        <path data-fx="twinkle" d="M54 8l1.8 4.2L60 14l-4.2 1.8L54 20l-1.8-4.2L48 14l4.2-1.8z" />
        <path data-fx="twinkle" d="M8 12l1.2 2.8L12 16l-2.8 1.2L8 20l-1.2-2.8L4 16l2.8-1.2z" />
      </g>
    );
  if (pose === 'error')
    return (
      <path
        data-fx="tear"
        d="M47 34c2 3 3.2 5 3.2 6.800a3.2 3.2 0 0 1-6.400 0C43.800 39 45 37 47 34z"
        fill="#6FB5F2"
        stroke="#2F7FC9"
        strokeWidth="1"
      />
    );
  return (
    <g fill={dark} data-fx="dots">
      <circle cx="49" cy="12" r="1.8" />
      <circle cx="54" cy="8.5" r="2.3" />
      <circle cx="60" cy="5" r="2.8" />
    </g>
  );
}

export function Flinki({
  pose = 'greeting',
  size = 64,
  title,
  fur: furIndex = 0,
  wave = false,
}: {
  pose?: FlinkiPose;
  size?: number;
  /** index into FLINKI_FURS (profile avatar) */
  fur?: number;
  /** greeting pose only: wave now and then, forever (home screen) */
  wave?: boolean;
  /** accessible name; without it the picture is decorative */
  title?: string;
}) {
  const [fur, dark] = FLINKI_FURS[furIndex] ?? [ORANGE, ORANGE_DARK];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="fx-svg flex-none"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-pose={pose}
      data-wave={wave && pose === 'greeting' ? '' : undefined}
    >
      <path d="M8 6L28 20L10 31Z" fill={fur} />
      <path d="M56 6L36 20L54 31Z" fill={fur} />
      <path d="M12 12L22 19L13 25Z" fill={INK} opacity={pose === 'error' ? 0.55 : 0.8} />
      <path d="M52 12L42 19L51 25Z" fill={INK} opacity={pose === 'error' ? 0.55 : 0.8} />
      <path
        d="M5 33C5 21 17 15 32 15C47 15 59 21 59 33C59 47 47 57 32 57C17 57 5 47 5 33Z"
        fill={fur}
      />
      <path
        d="M12 39C19 33 26 41 32 41C38 41 45 33 52 39C50 49 42 55 32 55C22 55 14 49 12 39Z"
        fill={CREAM}
      />
      <ellipse cx="32" cy="43" rx="3.4" ry="2.4" fill={INK} />
      <Eyes pose={pose} />
      <Mouth pose={pose} />
      <Extras pose={pose} fur={fur} dark={dark} />
    </svg>
  );
}
