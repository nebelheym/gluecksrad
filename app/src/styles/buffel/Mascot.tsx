// Derived from Büffel (https://github.com/hatnerz/project-deutsch), Required Notice: Copyright (c) 2026 Vladyslav Tsvyk.
// Licensed under PolyForm Noncommercial 1.0.0 — https://polyformproject.org/licenses/noncommercial/1.0.0
// See THIRD_PARTY_NOTICES.md.
// The Büffel bison from the approved mockup (docs/design/mockup/More.dc.html). Illustration colours are part of the artwork.
export function Mascot({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="flex-none">
      <path d="M14 24C5 22 3 13 7 8c1 7 5 10 11 11z" fill="#EADFC8" />
      <path d="M50 24c9-2 11-11 7-16-1 7-5 10-11 11z" fill="#EADFC8" />
      <ellipse cx="32" cy="34" rx="18" ry="17" fill="#8B5E3C" />
      <ellipse cx="32" cy="22" rx="11" ry="6" fill="#6E4529" />
      <ellipse cx="32" cy="43" rx="11" ry="8" fill="#C99C74" />
      <circle cx="25" cy="32" r="2.6" fill="#1F1B2E" />
      <circle cx="39" cy="32" r="2.6" fill="#1F1B2E" />
      <circle cx="25.8" cy="31.2" r=".8" fill="#fff" />
      <circle cx="39.8" cy="31.2" r=".8" fill="#fff" />
      <circle cx="28.5" cy="43" r="1.7" fill="#6E4529" />
      <circle cx="35.5" cy="43" r="1.7" fill="#6E4529" />
    </svg>
  );
}
