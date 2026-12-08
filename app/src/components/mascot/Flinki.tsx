import { useProfile } from '../../data/profile';
import { useTeacherMode } from '../../lib/useTeacherMode';

// Flinki, the fox: our own artwork (MIT, like the rest of this repository). Four poses, one 64x64 drawing.
// The colours are part of the illustration and do not follow the theme tokens.
export type FlinkiPose = 'greeting' | 'calm' | 'correct' | 'cheer' | 'wink' | 'proud' | 'teacher';
/** Only kind, happy faces: there is no angry, sad, bored or neutral pose. */
export const FLINKI_POSES: readonly FlinkiPose[] = [
  'greeting',
  'calm',
  'correct',
  'cheer',
  'wink',
  'proud',
  'teacher',
];

/** The pose for the result of a round: always a good one, the words carry the difference. */
export function poseForScore(score: number, total: number): FlinkiPose {
  if (total <= 0) return 'greeting';
  const r = score / total;
  return r >= 0.9 ? 'cheer' : r >= 0.5 ? 'proud' : 'teacher';
}

/** The pose after one answer: a wrong answer gets a warm, encouraging fox. */
export function poseForAnswer(correct: boolean, combo = 0): FlinkiPose {
  return correct ? (combo >= 3 ? 'cheer' : 'correct') : 'teacher';
}

import { FLINKI_FURS, ORANGE, ORANGE_DARK } from './furs';

export { FLINKI_FURS };

const CREAM = '#FFF4E8';
const INK = '#2B2118';

const HAPPY_EYES = 'M20.5 34.5Q24 29.5 27.5 34.5';

function Eyes({ pose }: { pose: FlinkiPose }) {
  const arch = { fill: 'none', stroke: INK, strokeWidth: 2.4, strokeLinecap: 'round' as const };
  if (pose === 'correct' || pose === 'proud')
    return (
      <g {...arch}>
        <path d={HAPPY_EYES} />
        <path d="M36.5 34.5Q40 29.5 43.5 34.5" />
      </g>
    );
  if (pose === 'wink')
    return (
      <g>
        <circle cx="24" cy="33" r="3.3" fill={INK} />
        <circle cx="24.9" cy="32" r="1" fill="#fff" />
        <g {...arch}>
          <path d="M36.5 34.5Q40 29.5 43.5 34.5" />
        </g>
      </g>
    );
  const r = pose === 'cheer' || pose === 'teacher' ? 3.7 : 3.2;
  return (
    <g data-fx="eyes">
      <circle cx="24" cy="33" r={r} fill={INK} />
      <circle cx="40" cy="33" r={r} fill={INK} />
      <circle cx="25.1" cy="31.8" r="1.2" fill="#fff" />
      <circle cx="41.1" cy="31.8" r="1.2" fill="#fff" />
      {(pose === 'cheer' || pose === 'teacher') && (
        <g fill="#fff">
          <circle cx="22.8" cy="34.6" r="0.7" />
          <circle cx="38.8" cy="34.6" r="0.7" />
        </g>
      )}
    </g>
  );
}

function Mouth({ pose }: { pose: FlinkiPose }) {
  const common = { fill: 'none', stroke: INK, strokeWidth: 1.9, strokeLinecap: 'round' as const };
  if (pose === 'correct' || pose === 'wink')
    return <path d="M26.500 47Q32 53 37.500 47" {...common} />;
  if (pose === 'cheer')
    return (
      <g>
        <path
          d="M27 47Q32 54.500 37 47Z"
          fill={INK}
          stroke={INK}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </g>
    );
  if (pose === 'proud') return <path d="M25.500 47Q32 54 38.500 47" {...common} />;
  return <path d="M27 47.500Q32 52 37 47.500" {...common} />;
}

const HEART =
  'M0 -2.600C-1 -5 -5 -4 -5 -1C-5 1.500 -1.500 3.800 0 5C1.500 3.800 5 1.500 5 -1C5 -4 1 -5 0 -2.600Z';

/** Extra pieces around the head that carry the pose: waving paw, sparkles, hearts, star. */
function Extras({ pose, fur, dark }: { pose: FlinkiPose; fur: string; dark: string }) {
  if (pose === 'calm') return null;
  if (pose === 'greeting')
    return (
      <g>
        <g transform="rotate(-18 55 44)">
          <g data-fx="wave">
            <ellipse cx="55" cy="44" rx="5" ry="7" fill={fur} stroke={dark} strokeWidth="1" />
            <ellipse cx="55" cy="46" rx="2.6" ry="3" fill={CREAM} />
          </g>
        </g>
      </g>
    );
  if (pose === 'correct' || pose === 'cheer')
    return (
      <g fill="#F5B800">
        <path data-fx="twinkle" d="M54 8l1.8 4.2L60 14l-4.2 1.8L54 20l-1.8-4.2L48 14l4.2-1.8z" />
        {pose === 'cheer' && (
          <path data-fx="twinkle" d="M8 12l1.2 2.8L12 16l-2.8 1.2L8 20l-1.2-2.8L4 16l2.8-1.2z" />
        )}
      </g>
    );
  if (pose === 'wink')
    return (
      <path
        data-fx="twinkle"
        d="M52 22l1.6 3.800L57.500 27.400l-3.900 1.600L52 33l-1.600-4L46.500 27.400l3.900-1.600z"
        fill="#F5B800"
      />
    );
  if (pose === 'proud')
    return (
      <path
        data-fx="twinkle"
        d="M32 1l2.200 5 5.300.6-4 3.600 1.200 5.300L32 12.800 27.300 15.500l1.200-5.300-4-3.600 5.300-.6z"
        fill="#F5B800"
      />
    );
  // teacher: a kind fox with a pointer that taps down at the right answer below
  return (
    <g>
      <g fill="#F2788A" data-fx="heart">
        <path transform="translate(9 14) scale(0.7)" d={HEART} />
      </g>
      <g data-fx="point">
        <path d="M54 46L61 61" stroke="#8D5A2B" strokeWidth="2" strokeLinecap="round" />
        <circle cx="61.400" cy="61.800" r="1.700" fill="#D63B2F" />
        <ellipse cx="54" cy="45" rx="4.600" ry="5.600" fill={fur} stroke={dark} strokeWidth="1" />
        <ellipse cx="54" cy="46.500" rx="2.300" ry="2.600" fill={CREAM} />
      </g>
    </g>
  );
}

function Scarf() {
  return (
    <g>
      <path d="M13 52Q32 62 51 52L50 57Q32 66 14 57Z" fill="#2F9E44" />
      <path d="M44 56L48 64L42 63Z" fill="#2F9E44" />
      <path
        d="M20 55.500L22 59M28 58L29 61.500M36 58.500L35.500 62M44 56.500L45.500 60"
        stroke="#F5B800"
        strokeWidth="1.400"
        strokeLinecap="round"
      />
    </g>
  );
}

/** Level 6 outfit: a knitted blue beanie with a pom-pom (not the academic cap: that one is the teacher's). */
function Beanie() {
  return (
    <g>
      <path
        d="M18 21C18 9 26 8 32 8C38 8 46 9 46 21C40 18 24 18 18 21Z"
        fill="#3A7BD5"
        stroke="#2859A0"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path
        d="M18.500 19.500C25 16.500 39 16.500 45.500 19.500"
        stroke="#F5F0E6"
        strokeWidth="3"
        fill="none"
      />
      <circle cx="32" cy="7" r="3" fill="#F5F0E6" />
    </g>
  );
}

/** Teacher outfit: the classic black academic mortarboard with a gold tassel, plus glasses. */
function TeacherHat() {
  return (
    <g>
      <path d="M24 19V25Q32 29 40 25V19L32 22Z" fill="#2B2118" />
      <path
        d="M12 15L32 6L52 15L32 24Z"
        fill="#2B2118"
        stroke="#4A3B2E"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="15" r="1.600" fill="#F5B800" />
      <path
        d="M32 15L48 16.500V26"
        stroke="#F5B800"
        strokeWidth="1.400"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M48 25L46.500 31M48 25L48 31.500M48 25L49.500 31"
        stroke="#F5B800"
        strokeWidth="1.600"
        strokeLinecap="round"
      />
    </g>
  );
}

function Glasses() {
  const g = { fill: 'none', stroke: INK, strokeWidth: 1.5 };
  return (
    <g {...g}>
      <circle cx="24" cy="33" r="6" />
      <circle cx="40" cy="33" r="6" />
      <path d="M30 33Q32 31.500 34 33" strokeLinecap="round" />
    </g>
  );
}

function Crown() {
  return (
    <path
      d="M23 17L25 8L29 13L32 6L35 13L39 8L41 17Z"
      fill="#F5B800"
      stroke="#B8860B"
      strokeWidth="1"
      strokeLinejoin="round"
    />
  );
}

export function Flinki({
  pose = 'greeting',
  size = 64,
  title,
  fur: furProp,
  wave = false,
  rank = 0,
  teacher: teacherProp,
}: {
  pose?: FlinkiPose;
  size?: number;
  /** index into FLINKI_FURS (profile avatar) */
  fur?: number;
  /** greeting pose only: wave now and then, forever (home screen) */
  wave?: boolean;
  /** 0..3: scarf, graduation cap, crown as the level grows (see rankForLevel) */
  rank?: 0 | 1 | 2 | 3;
  /** accessible name; without it the picture is decorative */
  title?: string;
  /** teacher beret and glasses; default: on when this device is unlocked as the teacher's. Pass false for previews. */
  teacher?: boolean;
}) {
  const teacherMode = useTeacherMode();
  const teacher = teacherProp ?? teacherMode;
  // without an explicit fur the fox wears the colour chosen in the profile
  const profileFur = useProfile((s) => s.profile.avatar);
  const furIndex = furProp ?? profileFur ?? 0;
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
      <path d="M12 12L22 19L13 25Z" fill="#F2A3A0" />
      <path d="M52 12L42 19L51 25Z" fill="#F2A3A0" />
      <path
        d="M5 33C5 21 17 15 32 15C47 15 59 21 59 33C59 47 47 57 32 57C17 57 5 47 5 33Z"
        fill={fur}
      />
      <path
        d="M12 39C19 33 26 41 32 41C38 41 45 33 52 39C50 49 42 55 32 55C22 55 14 49 12 39Z"
        fill={CREAM}
      />
      <ellipse cx="32" cy="43" rx="3.4" ry="2.4" fill={INK} />
      <ellipse cx="16" cy="42" rx="3.600" ry="2.200" fill="#F2788A" opacity="0.45" />
      <ellipse cx="48" cy="42" rx="3.600" ry="2.200" fill="#F2788A" opacity="0.45" />
      <Eyes pose={pose} />
      <Mouth pose={pose} />
      <Extras pose={pose} fur={fur} dark={dark} />
      {teacher && <Glasses />}
      {rank >= 1 && <Scarf />}
      {teacher ? <TeacherHat /> : rank === 2 ? <Beanie /> : rank === 3 ? <Crown /> : null}
    </svg>
  );
}
