# Стиль Büffel — токены (источник: hatnerz/project-deutsch, лицензия PolyForm Noncommercial 1.0.0, © 2026 Vladyslav Tsvyk)

Источники: `docs/design/README.md` (описание), `apps/web/src/styles.css` (код, Tailwind v4 `@theme`; полная копия — `styles.css` здесь). Маскот: `apps/web/src/ui/Mascot.tsx` (копия + `mascot.svg`), иконки PWA — `*.png` (генерятся `apps/web/scripts/make-icons.ts`, фон #F4F1FB).

## Цвета
| Токен | Значение |
|---|---|
| bg (фон) | #F4F1FB |
| surface | #FFFFFF |
| divider | #F0EDF7 |
| field-border | #E2DCF7 |
| accent / accent-2 (градиент) / accent-soft | #6C5CE7 / #8E7CF5 / #EFEBFA |
| ink / ink-2 / muted | #1F1B2E / #4B4566 / #8A85A0 |
| der / die / das / plural | #2F6FED / #D6333A / #15803D / #B86200 |
| highlight (слово в примере) | #FFE8A3 |
| prefix | #6C5CE7 |
| again (текст/фон) | #C9252C / #FDECEC |
| hard | #B85E0F / #FFF1DE |
| good | #1A7F46 / #E3F6EA |
| easy | #2459C7 / #E6F0FF |
| status new/learning/learned/difficult | #B9B1DC / #6C5CE7 / #15803D / #D6333A |
| label (текст/фон) | #5B5478 / #EFEBFA |
| plural-only (текст/фон) | #8F4C00 / #FBEBD5 |
| stripe-neutral | #D5CEEE |

Маскот (цвета иллюстрации): рога #EADFC8, голова #8B5E3C, чёлка #6E4529, морда #C99C74, глаза #1F1B2E.

## Шрифт
Nunito (пакет `@fontsource/nunito` 5.3.0, веса 400/600/700/800/900, latin + cyrillic), fallback `system-ui, -apple-system, "Segoe UI", sans-serif`. Для арабского Nunito не подойдёт — нужен отдельный шрифт (Noto Sans Arabic).

## Размеры текста (rem; 1rem = 14px при корне 87.5%)
overline 11.5px · nav 11 · caption 12 · body 14 · body-lg 15 · lead 16 · heading 19 · title 25 · card 30.

## Радиусы
chip 8px · button 10 · card 12 · review-card 14 · pill 9999.

## Тени
card: `0 2px 12px rgba(40,30,90,.06)` · accent (кнопка ➕): `0 6px 16px rgba(108,92,231,.3)`.

## Размеры/отступы
touch ≥44px · строка списка 52 · нижнее меню 78 · кнопка ➕ 54 (квадрат, заливка акцентом) · плитка иконки 36 · ширина «телефона» 480. Иконки — Lucide, контур 24×24, линия 2, без эмодзи.

## Приём: размер интерфейса
Всё в rem, корень 87.5% (=14px); настройка «Размер интерфейса» ×1 / ×1.125 / ×1.25 меняет корень. Tailwind-палитра отключена (`--color-*: initial`), чтобы чужие цвета ломались заметно.

## Лицензия — см. вывод в чате (кратко: некоммерческая, нужен Required Notice).
