import { directionOf, type Language } from './languages';

/** The only place that sets <html lang/dir> (docs/ARCHITECTURE.md §4). */
export function applyDirection(lang: Language, root: HTMLElement = document.documentElement) {
  root.lang = lang;
  root.dir = directionOf(lang);
}
