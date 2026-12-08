# SCH-03: сравнение моделей Workers AI

| Модель | Совпало | ±1 уровень | Ошибок JSON | Нейронов на проверку (сред.) | Проверок в день из 10 000 | Время, с (сред.) |
|---|---|---|---|---|---|---|
| @cf/google/gemma-4-26b-a4b-it | 0/10 | 0/10 | 10 | 0 | — | 43.9 |
| @cf/openai/gpt-oss-120b | 9/10 | 9/10 | 1 | 115 | 86 | 38.9 |
| @cf/mistralai/mistral-small-3.1-24b-instruct | 9/10 | 10/10 | 0 | 57 | 176 | 11.1 |
| @cf/zai-org/glm-4.7-flash | 0/10 | 0/10 | 10 | 0 | — | 48.6 |

## По письмам

| Письмо | Ожидание | gemma-4-26b-a4b-it | gpt-oss-120b | mistral-small-3.1-24b-instruct | glm-4.7-flash |
|---|---|---|---|---|---|
| L01 | B1 | ошибка | B1 | B1 | ошибка |
| L02 | A2 | ошибка | A2 | A2 | ошибка |
| L03 | A2 | ошибка | A2 | A2 | ошибка |
| L04 | unter A2 | ошибка | unter A2 | unter A2 | ошибка |
| L05 | B1 | ошибка | B1 | A2 | ошибка |
| L06 | A2 | ошибка | A2 | A2 | ошибка |
| L07 | A2 | ошибка | ошибка | A2 | ошибка |
| L08 | B1 | ошибка | B1 | B1 | ошибка |
| L09 | A2 | ошибка | A2 | A2 | ошибка |
| L10 | unter A2 | ошибка | unter A2 | unter A2 | ошибка |

Прогон 07.12.2026: 10 собственных пробных писем (`worker/compare/samples.json`, уровни — оценка Claude, `reviewed: false`), промпт `worker/src/prompt-check.ts`, workflow `ai-compare.yml`. Gemma 4 и GLM 4.7 расходуют весь `max_tokens` на «размышления» и не выдают JSON. Реальная стоимость из `usage.neurons`: Mistral ≈ 57, gpt-oss ≈ 115 нейронов на проверку.
