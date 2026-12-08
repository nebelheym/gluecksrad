# Фоновые шумы для Hören (LH-04)

Файлы `<имя>.mp3` (моно, 45–90 с) — их подмешивает `scripts/audio-generate.ts` под речь. Имена по умолчанию: `shop` (магазин), `station` (вокзал). Файл `<имя>.mp3` главнее синтетического `synthetic-<имя>.mp3`, который делает `node scripts/ambience-generate.ts` (наша работа, шум из ffmpeg, без чужих прав, лицензия репозитория).

Правила для настоящих записей: только CC0, Public Domain или CC-BY (CC-BY — с указанием автора), без SA, NC и ND; BBC Sound Effects не подходят. Источник и лицензия каждого файла — в таблице ниже **и** в `THIRD_PARTY_NOTICES.md`. Официальные записи экзаменов не используем.

| файл                                      | источник (URL)                                                     | автор        | лицензия          |
| ----------------------------------------- | ------------------------------------------------------------------ | ------------ | ----------------- |
| synthetic-shop.mp3, synthetic-station.mp3 | сгенерировано `scripts/ambience-generate.ts`                       | проект       | MIT (репозиторий) |
| shop.mp3                                  | https://freesound.org/people/chimerical/sounds/107362/             | chimerical   | CC0 1.0           |
| station.mp3                               | https://freesound.org/people/giddster/sounds/383401/               | giddster     | CC0 1.0           |
| street.mp3                                | https://freesound.org/people/chimerical/sounds/106839/             | chimerical   | CC0 1.0           |
| office.mp3                                | https://freesound.org/people/Dean-Raul_DiArchangeli/sounds/108695/ | DiArchangeli | CC0 1.0           |
| cafe.mp3                                  | https://commons.wikimedia.org/wiki/File:Restaurant_ambience.ogg    | stephan      | Public Domain     |

Записи обрезаны до 60 с (office — 56 с), сведены в моно 22050 Гц, 48 кбит/с и выровнены по громкости с синтетическими фонами. С Freesound взяты публичные HQ-превью (mp3).
