# Задача — плашка «Обновить» (PWA-02)

**Цель:** вместо тихого `autoUpdate` — плашка «Доступна новая версия» + часовая проверка.

Опора: `docs/spec/pwa.md` (PWA-01, PWA-02), `docs/bugs.md` (B2), `ARCHITECTURE.md` §7.

## Что сделать
1. `app/vite.config.ts`: `registerType: 'prompt'`.
2. `app/src/main.tsx`: убрать `registerSW({ immediate: true })`; компонент `UpdatePrompt` (в `app/src/app/`) на `useRegisterSW` из `virtual:pwa-register/react`: `onRegisteredSW` → `registration.update()` сразу, раз в час (`setInterval`) и по `visibilitychange`; в офлайне пропускать.
3. Плашка с `needRefresh`: кнопка «Обновить» → `updateServiceWorker(true)`, крестик → `setNeedRefresh(false)`. Скрывать в режиме проектора и во время таймера/Prüfung (найти существующие флаги состояния).
4. Ключи `update.*` во всех 6 `locales/*.json` (ar/es/tr/en — ИИ, отметка в `_status.json`); только CSS logical properties.
5. Тесты: Vitest на логику показа; Playwright — смоук без плашки, плашка при `needRefresh` (подменить хук), арабский.

## Готово, когда
`npm run typecheck && lint && test && e2e` зелёные; Сергей видит плашку после второго деплоя на телефоне; данные после «Обновить» целы.
