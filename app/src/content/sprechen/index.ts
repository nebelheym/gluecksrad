import redemittel from './redemittel.json';
import teil1 from './teil1.json';
import teil2 from './teil2.json';
import teil3 from './teil3.json';
import textThemen from './textthemen.json';
import type { SprechenContent } from './types';

/** All Sprechen tasks, bundled with the app (and so cached by the service worker at install). */
export const sprechen: SprechenContent = { teil1, teil2, teil3, redemittel, textThemen };
export type * from './types';
