# 03. Структура репозитория

Состояние на коммите `ed74709` (08.12.2026): в git 492 файла. Число строк
ниже посчитано по файлам `.js`, `.jsx`, `.mjs` и приведено для порядка
величин.

## Корень

```text
.
├── backend/            серверный код; в браузерный бандл не попадает
├── frontend/           SPA: index.html, public/, src/
├── shared/             общий код браузера и сервера (контракт, ДМС, расписания, анализы)
├── data/               справочники и демо-набор (данные, а не логика)
├── legal/              редакции документов для пользователей и manifest.json с их SHA-256
├── services/pii-ner/   необязательный локальный сервис поиска имён нейросетью (по умолчанию выключен)
├── deploy/nginx/       шаблоны nginx для сервера
├── tools/              сборщик данных клиник, набор для проверки обезличивания
├── scripts/            CLI-скрипты npm run …
├── tests/              тесты node:test и фикстуры
├── docs/               эта документация
├── .github/workflows/  CI (тесты, линтер, сборка, e2e) и внешняя проверка доступности
├── internal-docs/      внутренние документы: 152-ФЗ, эксплуатация, модель угроз; не в git, на сайт не публикуются
├── package.json        скрипты npm, зависимости, engines
├── vite.config.js      сборка, dev-сервер с обработчиками API
├── eslint.config.js    правила линтера, включая границу доверия
├── .env.example        шаблон переменных окружения (без значений секретов)
├── README.md, SECURITY.md, TECHNICAL_PASSPORT.md, FINANCIAL_ESTIMATE.md/.pdf, LICENSE
└── scratch/          рабочий файл; в .gitignore, но закоммичен ранее
```

`TECHNICAL_PASSPORT.md` — краткая сводка по проекту со ссылками на эту
документацию; при расхождении верна документация.

## backend/ — сервер

| Каталог | Файлов | Строк | Назначение |
|---|---:|---:|---|
| [api/](../backend/api/chat.js) | 19 | 3 942 | HTTP-обработчики: `chat` (+ `chatAccess`, `assistantPass`), `route`, `travelTimes`, `events`, `config`, `health`, `account`, `activation` (приглашения, «нет пароля»), `me`, `admin`, `privacy` (документы и «Мои данные»), `demoBooking`, `labs`, `integrations`; общее для аккаунтов — `accountContext`, `accountHttp`, `systemInfo` |
| [http/](../backend/http/request.js) | 4 | 600 | чтение тела и Origin, лимиты частоты и бюджеты CPU, заголовки безопасности, таблица маршрутов с параметрами |
| [privacy/](../backend/privacy/gateway.js) | 25 | 9 309 | Privacy Gateway: нормализация, детекторы, морфология, entity linking, классификатор жалоб, закрытый словарь, условия записи, обезличивание жалоб, предупреждение о ПДн, клиент локального NER |
| [understanding/](../backend/understanding/frame.js) | 2 | 262 | понятый запрос одной структурой и роли частей реплики |
| [planner/](../backend/planner/client.js) | 10 | 2 286 | схема плана, системный промпт, клиент модели, триаж жалоб, сопоставление анализов, каналы и проверка исходящего, прокси-транспорт, валидатор, локальный планировщик |
| [executor/](../backend/executor/actions.js) | 5 | 1 026 | Policy Engine, исполнение плана, доступ к справочнику, выбор по времени в пути, шаблоны ответа |
| [routing/](../backend/routing/engine.js) | 6 | 1 961 | формат графа, загрузка и привязка, A* и «один ко многим», разбор OSM, покрытие |
| [demo/](../backend/demo/search.js) | 8 | 2 660 | генератор демо-набора, строгий подбор, хранилище записи, мост из чата, флаги, время |
| [booking/](../backend/booking/connectors/contract.js) | 16 | 2 214 | контракт коннектора записи, демо-коннектор, кэш слотов; слой интеграций с МИС и симулятор — [20-mis-integrations.md](20-mis-integrations.md) |
| [labs/](../backend/labs/service.js) | 7 | 2 443 | лаборатории: каталог и демо-набор, хранилище, подбор корзины, ассистент, админ-панель — [19-laboratories.md](19-laboratories.md) |
| [accounts/](../backend/accounts/service.js) | 23 | 7 335 | аккаунты: пароли, роли и разрешения, вход и второй фактор (TOTP, ключи доступа), регистрация, приглашения и ссылки, смена email, согласия и обращения по ПДн, доставка писем, настройки, аватары, шифрование копий, хранилище SQLite |
| [legal/](../backend/legal/documents.js) | 2 | 229 | редакции документов для пользователей и реестр целей обработки |
| [mail/](../backend/mail/smtp.js) | 3 | 1 057 | SMTP-клиент без зависимостей, очередь писем, шаблоны |
| [stats/](../backend/stats/index.js) | 8 | 1 228 | раздел «Статистика»: сбор, хранение, периоды, отчёты ([stats.md](stats.md)) |
| [analytics/](../backend/analytics/eventStore.js) | 2 | 414 | журнал событий, отчёт по поискам |
| [observability/](../backend/observability/safeLogger.js) | 5 | 399 | журнал по белому списку, метрики, счётчики запросов, состояние и трассировка внешней модели |
| [ops/](../backend/ops/backup.js) | 1 | 243 | резервные копии всех данных |
| [storage/](../backend/storage/tokenVault.js) | 1 | 281 | Token Vault |
| [pipeline.js](../backend/pipeline.js), [server.js](../backend/server.js) | 2 | | сборка конвейера ассистента; HTTP-сервер |

## frontend/ — интерфейс

87 файлов в `src/`, около 20,8 тыс. строк; из них
[App.jsx](../frontend/src/App.jsx) — 4 914 строк (главный компонент: карта,
список, фильтры, маршрут, состояние в URL). Профиль — `profile/`,
админ-панель — `admin/`, вход и приглашения — `auth/`, документы — `legal/`,
лаборатории — `labs/`, общие компоненты — `ui/`. Подробно —
[04-frontend.md](04-frontend.md).

## shared/ — общий код

| Модуль | Назначение |
|---|---|
| [contract.js](../shared/contract.js) | лимиты запроса, перечисления, `sanitizeAiAction`, `validateChatMessages` |
| [demoSearch.js](../shared/demoSearch.js) | формат запроса строгого подбора и его нормализация, описание условий словами |
| [dms.js](../shared/dms.js) | модель покрытия ДМС: программа × филиал × специальность/услуга |
| [specialties.js](../shared/specialties.js) | 16 канонических специальностей, признак детского приёма |
| [services.js](../shared/services.js) | закрытый справочник услуг и нормализация цен |
| [openingHours.js](../shared/openingHours.js) | разбор часов работы |
| [privateCatalog.js](../shared/privateCatalog.js) | проверка и разворачивание справочника частных клиник |
| [analytics.js](../shared/analytics.js) | закрытый словарь событий аналитики |
| [translit.js](../shared/translit.js) | транслитерация |
| [passwordPolicy.js](../shared/passwordPolicy.js) | правила пароля — для сервера и подсказок в интерфейсе |
| [labSearch.js](../shared/labSearch.js) | запрос подбора лаборатории и его нормализация, поиск по каталогу исследований |
| [kazanPlaces.js](../shared/kazanPlaces.js) | известные места Казани как точка отправления, без внешнего геокодера |
| [legal.js](../shared/legal.js) | документы и цели обработки для журнала согласий |
| [qr.js](../shared/qr.js) | QR-код без зависимостей — для настройки приложения-аутентификатора |

## data/ — данные

| Файл | Содержимое | В git |
|---|---|---|
| [facilities.js](../data/facilities.js) | 487 учреждений из OpenStreetMap | да |
| [doctors.js](../data/doctors.js) | публичный срез врачей (6 записей) | да |
| `doctors.full.js` | полная база врачей | **нет** (`.gitignore`) |
| [doctors.legacy.js](../data/doctors.legacy.js) | пустой массив прежнего формата | да |
| [clinics.js](../data/clinics.js) | 3 клиники с расписаниями (`ClinicsData.clinics`) | да |
| [private/catalog.json](../data/private/catalog.json) | справочник частных клиник от сборщика — сейчас пуст | да |
| [sources.json](../data/sources.json) | источники сборщика — два демо-источника | да |
| [verification.json](../data/verification.json) | результаты `data:verify` — пусто | да |
| [demo/](../data/demo/index.js) | демо-набор (сгенерирован), программы ДМС, реальные частные клиники | да |
| `graph/kazan.graph` | граф дорог | **нет** |
| `collected/`, `review/` | снимки и очередь сборщика | **нет** |

## tests/, tools/, scripts/

- [tests/](../tests/helpers.js) — 75 файлов `*.test.js`, фикстуры
  (`fixtures/catalog.js`, `fixtures/roadGraph.js`, `legacy-demo/`, `sites/`).
  Подробно — [16-testing.md](16-testing.md).
- [tools/data/](../tools/data/collector.js) — сборщик: загрузка с потолками,
  разбор HTML и JSON-LD, сравнение снимков, очередь ручной проверки.
- [tools/privacy-eval/](../tools/privacy-eval/evaluate.js) — генератор
  размеченного набора и подсчёт утечек.
- [scripts/](../scripts/build-road-graph.mjs) — точки входа `npm run …`
  (таблица — [14-configuration.md](14-configuration.md)), в том числе
  [accounts.mjs](../scripts/accounts.mjs) — управление аккаунтами с сервера,
  [backup.mjs](../scripts/backup.mjs) — резервные копии,
  [mis-simulator.mjs](../scripts/mis-simulator.mjs) — симулятор МИС и
  `e2e-*.mjs` — сквозные проверки в браузере.
- [services/pii-ner/](../services/pii-ner/README.md) — отдельный процесс с
  моделями ONNX для поиска имён и организаций; со своими зависимостями,
  слушает только Unix-сокет или `127.0.0.1`.

## Файлы вне git

| Путь | Что | Откуда берётся |
|---|---|---|
| `.env` | секреты и настройки | вручную по `.env.example` |
| `data/graph/kazan.graph` | граф дорог | `npm run build:graph` |
| `data/doctors.full.js` | полная база врачей | вне репозитория |
| `var/accounts/`, `var/demo/`, `var/integrations/`, `var/analytics/` | базы и журнал | создаются сервером |
| `internal-docs/` | внутренние документы | отдельный приватный репозиторий |
| `dist/` | сборка фронтенда | `npm run build` |

## Направление зависимостей

```mermaid
flowchart LR
    frontend["frontend/src"] --> shared["shared/"]
    backend["backend/"] --> shared
    backend --> data["data/"]
    frontend --> data
    scripts["scripts/"] --> backend
    scripts --> tools["tools/"]
    tests["tests/"] --> backend
    tests --> shared
    tests --> frontend
    tests --> tools
```

- `frontend/` и `backend/` друг друга не импортируют; общее — только в
  `shared/`. При аудите это проверено поиском по импортам; отдельного теста
  на это правило нет.
- Фронтенд получает `data/` через алиас `@data/` в
  [vite.config.js](../vite.config.js); `@data/doctors` подменяется полной базой,
  если `data/doctors.full.js` существует.
- Внутри `backend/` граница доверия закреплена правилом ESLint
  `no-restricted-imports`: `mintSanitizedPlannerRequest` можно импортировать
  только в [privacy/gateway.js](../backend/privacy/gateway.js)
  ([eslint.config.js](../eslint.config.js), дублируется тестом
  [boundary.test.js](../tests/boundary.test.js)).
- В `backend/` запрещён `console` (`no-console: error`): журнал — только через
  [safeLogger.js](../backend/observability/safeLogger.js).
