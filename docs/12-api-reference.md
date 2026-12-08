# 12. Справочник API

Все эндпоинты обслуживает [backend/server.js](../backend/server.js) по
**точному пути**. Тела запросов и ответов — JSON (`application/json;
charset=utf-8`); ответы API не кешируются (`Cache-Control: no-store`) и
помечены `X-Robots-Tag: noindex`.

## Как получены примеры

Примеры ниже — **реальные ответы** сервера на коммите `d9c0de6`, снятые при
аудите вспомогательным скриптом; примеры раздела о лабораториях сняты позже,
на `ed74709` (условия — в самом разделе), а пример `/api/health/ready` —
вид ответа по коду, а не снятый ответ. Конфигурация: `DEMO_DATA=on`,
`DEMO_NOW=2026-10-12T12:00:00+03:00`, `ANALYTICS=off`, ключ модели не задан
(ответы ассистента — локальный планировщик), граф дорог загружен. Длинные
массивы сокращены (`…`), одноразовые токены заменены на `<holdToken>`,
`<cancelToken>`, `<token>`. Врачи в примерах — **вымышленные демо-врачи**,
в том числе в реальной клинике «Будь здоров» (`internal-docs/demo.md`).

OpenAPI-спецификация не приводится: запросы `/api/chat` и `/api/booking/search`
определяются функциями нормализации с десятками условных полей
([shared/contract.js](../shared/contract.js), [shared/demoSearch.js](../shared/demoSearch.js)),
и вручную написанная схема быстро разошлась бы с кодом. Источник истины —
эти функции; ниже — их описание.

## Сводная таблица

| Метод | Путь | Назначение | Обработчик |
|---|---|---|---|
| POST | `/api/chat` | запрос к ассистенту (только с пропуском `mk_ai`, который выдаётся вошедшему; сессию не читает) | [chat.js](../backend/api/chat.js), [chatAccess.js](../backend/api/chatAccess.js) |
| POST | `/api/route` | маршрут по дорогам через 2–6 точек | [route.js](../backend/api/route.js) |
| POST | `/api/travel-times` | время в пути от точки до многих | [travelTimes.js](../backend/api/travelTimes.js) |
| POST | `/api/events` | события аналитики | [events.js](../backend/api/events.js) |
| GET, HEAD | `/api/config` | флаги демо-режима и публичные настройки | [config.js](../backend/api/config.js) |
| GET, PATCH, DELETE | `/api/account` | кабинет: профиль, программа ДМС, удаление | [account.js](../backend/api/account.js) |
| POST | `/api/account/favorites` | избранное | [account.js](../backend/api/account.js) |
| POST | `/api/account/assistant-pass` | пропуск к ассистенту на час (cookie `mk_ai`, `Path=/api/chat`, без id аккаунта) | [account.js](../backend/api/account.js), [assistantPass.js](../backend/api/assistantPass.js) |
| GET | `/api/legal`, `/api/legal/:document` | документы (политика, соглашение) и их редакции; `?version=` — прежняя | [privacy.js](../backend/api/privacy.js) |
| GET, POST | `/api/privacy`, `/accept`, `/consents/:purpose`, `/export`, `/requests` | «Мои данные»: принятые редакции, согласия, выгрузка, обращения | [privacy.js](../backend/api/privacy.js) |
| POST | `/api/auth/login`, `/api/auth/mfa/options`, `/api/auth/mfa/verify`, `/api/auth/logout` | вход: пароль, затем (если включён) второй фактор; выход | [account.js](../backend/api/account.js) |
| GET, POST | `/api/auth/register`, `/register/peek`, `/start`, `/complete` | регистрация по email (если `REGISTRATION_MODE=open` и настроена почта) | [activation.js](../backend/api/activation.js) |
| POST | `/api/auth/email-change/peek`, `/confirm` | подтверждение нового или текущего email по ссылке | [activation.js](../backend/api/activation.js) |
| POST | `/api/auth/access-link` | «нет пароля или забыли его?» — ссылка на почту; ответ одинаков для любого адреса | [activation.js](../backend/api/activation.js) |
| GET, POST | `/api/auth/activation`, `/api/auth/activation/peek`, `/start`, `/complete` | приглашение и ссылка для смены пароля: проверить, принять, задать пароль | [activation.js](../backend/api/activation.js) |
| GET, PATCH, POST, PUT, DELETE | `/api/me/*` | свой профиль, пароль, безопасность (факторы входа, резервные коды, email, подтверждение личности), сессии, события, аватар | [me.js](../backend/api/me.js) |
| GET, POST, PATCH, PUT, DELETE | `/api/admin/*` | админ-панель (по разрешениям роли, только со вторым фактором) | [admin.js](../backend/api/admin.js) |
| POST | `/api/booking/search` | строгий подбор | [demoBooking.js](../backend/api/demoBooking.js) |
| GET | `/api/booking/slots` | расписание демо-врача | [demoBooking.js](../backend/api/demoBooking.js) |
| POST | `/api/booking/hold`, `/api/booking/release` | удержание слота | [demoBooking.js](../backend/api/demoBooking.js) |
| POST | `/api/booking/bookings`, `/api/booking/bookings/cancel`, `/api/booking/bookings/lookup` | запись, отмена, статус | [demoBooking.js](../backend/api/demoBooking.js) |
| GET | `/api/booking/bookings/mine` | записи вошедшего пользователя | [demoBooking.js](../backend/api/demoBooking.js) |
| GET | `/api/labs/catalog`, `/api/labs/tests/:code`, `/api/labs/labs`, `/api/labs/labs/:id`, `/api/labs/branches/:id` | лаборатории: каталог, исследование, лаборатории, филиал | [labs.js](../backend/api/labs.js) |
| POST | `/api/labs/quote` | подбор лаборатории для корзины исследований | [labs.js](../backend/api/labs.js) |
| GET | `/api/labs/slots` | расписание филиала | [labs.js](../backend/api/labs.js) |
| POST | `/api/labs/bookings`, `/api/labs/bookings/cancel`, `/api/labs/bookings/lookup` | демо-запись в лабораторию, отмена, статус | [labs.js](../backend/api/labs.js) |
| GET | `/api/labs/bookings/mine` | записи в лаборатории вошедшего пользователя | [labs.js](../backend/api/labs.js) |
| POST | `/api/integrations/:id/webhook` | события от МИС клиники (только при `MIS_INTEGRATIONS=on`) | [integrations.js](../backend/api/integrations.js) |
| GET, HEAD | `/api/health` | жив ли сервер и его база | [health.js](../backend/api/health.js) |
| GET, HEAD | `/api/health/ready` | готовность компонентов для мониторинга (только с токеном `MONITOR_TOKEN`) | [health.js](../backend/api/health.js) |

Неизвестный путь под `/api/` — `404 {"error":"Not found"}`. Маршруты с
параметрами в пути — `/api/me/*`, `/api/admin/*`, `/api/labs/*` и
`/api/integrations/*`; параметр — только `[A-Za-z0-9_-]{1,64}`, их
сопоставляет [router.js](../backend/http/router.js) (webhook — собственным
выражением в [integrations.js](../backend/api/integrations.js)). Остальные
пути сопоставляются точно.

## Общие правила

- **Origin.** POST-эндпоинты проверяют `Origin` (`verifyOrigin` в
  [request.js](../backend/http/request.js)): чужой — `403 {"error":"Запрос отклонён."}`.
  Запрос без `Origin` пропускается. При заданном `ALLOWED_HOSTS` неизвестный
  `Host` отклоняется.
- **Изменяющие запросы кабинета и демо-записи** дополнительно требуют
  `Content-Type: application/json` и `Sec-Fetch-Site` равный `same-origin`
  или `none`, если заголовок есть.
- **Ограничение частоты** — `429` с заголовком `Retry-After` (секунды);
  перегрузка — `503` с `Retry-After` и `code: "busy"`. Значения лимитов —
  [05-backend.md](05-backend.md).
- **Тело больше лимита** — `413` и `Connection: close`; битый JSON — `400`.
- **Внутренняя ошибка** — `500 {"error":"Внутренняя ошибка сервера."}` без
  подробностей.

---

## POST /api/chat

Запрос к ассистенту. Подробно о конвейере — [06-ai-assistant.md](06-ai-assistant.md).

Нужен действующий пропуск — cookie `mk_ai` (`Path=/api/chat`, час), который
выдаёт `POST /api/account/assistant-pass` вошедшему пользователю без
временного пароля; сессию `/api/chat` не читает, и в пропуске нет id
аккаунта (`internal-docs/privacy/04-health-data.md`). Если в
настройках админ-панели выключено «Ассистент только после входа» (по
умолчанию — из `CHAT_REQUIRES_ACCOUNT`), пропуск не нужен. Выключенный в
настройках ассистент отвечает `503 assistant_disabled`, без пропуска —
`401 assistant_pass_required` (интерфейс берёт пропуск и повторяет запрос;
гостю пропуск не выдаётся — `401`, временный пароль — `403
password_change_required`). Из аккаунта в конвейер ничего не передаётся.

**Тело** (до 32 КБ):

| Поле | Тип | Обязательно | Правила |
|---|---|---|---|
| `messages` | массив `{role, content}` | да | 1–40 элементов; `role` — `user`, иначе считается `assistant`; `content` очищается от управляющих символов и обрезается до 1000 символов; последнее непустое — от пользователя. Сервер использует только реплики пользователя |
| `sessionId` | строка | нет | `^[A-Za-z0-9_-]{12,64}$`, иначе генерируется новый; связывает метки Token Vault |
| `origin` | `{lat, lng}` | нет | учитывается только при `ALLOW_COARSE_ORIGIN=on`, огрубляется до 2 знаков; интерфейс его не отправляет |

**Ответ 200** — объект действия интерфейса (`sanitizeAiAction`), заголовок
`X-RateLimit-Remaining`.

Пример: запрос, который превращается в строгий подбор.

```http
POST /api/chat
Content-Type: application/json

{"messages":[{"role":"user","content":"Нужен лор завтра после 18:00 не дороже 3000 рублей"}],
 "sessionId":"docsExampleSession01"}
```

```json
{
  "searchQuery": null,
  "specialty": "ЛОР",
  "service": null,
  "clinic": null,
  "facilityType": null,
  "doctorProfile": null,
  "district": null,
  "services": null,
  "targetStops": [],
  "ownership": null,
  "travelMode": null,
  "cardDisplayMode": "doctor",
  "sortMode": null,
  "isChild": false,
  "buildRoute": false,
  "clearRoute": false,
  "clearFilters": false,
  "openOnly": null,
  "favoritesOnly": null,
  "weekendOnly": null,
  "eveningOnly": null,
  "onlineOnly": null,
  "wheelchairOnly": null,
  "darkMode": null,
  "minRating": null,
  "minExperience": null,
  "maxDistance": null,
  "maxTravelMinutes": null,
  "dmsOnly": false,
  "booking": {
    "request": {
      "specialty": "lor",
      "date": { "kind": "tomorrow" },
      "timeFrom": "18:00",
      "maxPrice": 3000,
      "patient": "adult",
      "dms": { "required": false, "planId": null, "prefer": false },
      "travel": { "maxMinutes": null, "mode": "driving", "nearest": false },
      "origin": null,
      "limit": 5,
      "…": "остальные поля запроса подбора со значениями по умолчанию"
    },
    "summary": ["ЛОР", "завтра", "после 18:00", "до 3 000 ₽"]
  },
  "replyText": "Ищу свободное время: ЛОР, завтра, после 18:00, до 3 000 ₽. Показываю только варианты, которые подходят под все условия, — подбор ниже. Условия без вашего согласия не ослабляю. Запись демонстрационная: врачи и расписание вымышлены."
}
```

Пример уточняющего вопроса — запрос «терапевт после 7»:

```json
{
  "specialty": "Терапевт",
  "booking": {
    "request": { "specialty": "therapist", "timeChoice": [ "…два прочтения часа…" ], "…": "…" },
    "summary": ["Терапевт", "время: после 07:00 или после 19:00 (уточните)"]
  },
  "replyText": "Понял запрос: Терапевт, время: после 07:00 или после 19:00 (уточните). Уточните, пожалуйста: после 07:00 (утра) или после 19:00 (вечера)? Ответьте «утра» или «вечера» — или нажмите кнопку ниже. Выбирать за вас не буду. Запись демонстрационная: врачи и расписание вымышлены."
}
```

Экстренный случай — «сильная боль в груди, отдаёт в руку» (8 мс, без модели
и без поиска):

```json
{
  "specialty": null,
  "replyText": "Описанное похоже на состояние, при котором нужна неотложная помощь. Пожалуйста, немедленно позвоните 103 или 112 — не ждите и не ищите врача через приложение. Я не ставлю диагнозов, но в такой ситуации лучше перестраховаться."
}
```

### Ошибки /api/chat

| Код | Тело | Когда |
|---|---|---|
| 204 | — | `OPTIONS` |
| 401 | `{"error":"Ассистент доступен после входа в личный кабинет.","code":"assistant_pass_required"}` | нет пропуска `mk_ai`, он истёк или подделан |
| 400 | `{"error":"Ожидается непустой массив messages."}` | пустой или не массив |
| 400 | `{"error":"Слишком длинная история диалога."}` | больше 40 сообщений |
| 400 | `{"error":"Последнее сообщение должно быть от пользователя."}` | |
| 403 | `{"error":"Запрос отклонён."}` | чужой `Origin` или `Host` |
| 405 | `{"error":"Метод не поддерживается."}`, `Allow: POST, OPTIONS` | не POST |
| 413 | `{"error":"Тело запроса слишком большое."}` | больше 32 КБ |
| 429 | `{"error":"Слишком много запросов. Попробуйте через минуту.","retryAfter":N}` | лимит запросов или процессорного времени |
| 502 | `{"error":"Не удалось обработать запрос. Попробуйте ещё раз."}` | сбой конвейера |
| 503 | `{"error":"Ассистент сейчас перегружен. Попробуйте через минуту.","code":"busy"}` | предохранитель или очередь |
| 503 | `{"error":"Личный кабинет сейчас недоступен, поэтому ассистент тоже.","code":"accounts_unavailable"}` | кабинет выключен или нет `node:sqlite` |

---

## POST /api/route

Маршрут по дорогам собственным движком ([09-routing-engine.md](09-routing-engine.md)).

**Тело:**

| Поле | Тип | Правила |
|---|---|---|
| `waypoints` | массив `{lat, lng}` (или `lon`) | 2–6 точек; координаты — числа (строки отклоняются); каждая точка в рамке широта 54,0–57,5, долгота 47,0–51,5 |
| `profile` | строка | `driving` (по умолчанию), `foot`, `bike`; иное — `400` |

**Ответ 200:**

| Поле | Смысл |
|---|---|
| `geometry` | массив `[lat, lng]` по дорогам |
| `distance` | метры |
| `time` | секунды, свободный поток |
| `profile` | профиль |
| `snaps` | точки выхода на дорогу `{lat, lng, distanceM}` — для пунктирной подводки от здания |

```http
POST /api/route
Content-Type: application/json

{"waypoints":[{"lat":55.7963,"lng":49.1088},{"lat":55.8304,"lng":49.0661}],"profile":"driving"}
```

```json
{
  "geometry": [[55.796347568953536, 49.10885657075076], [55.795988, 49.109328], "…", [55.830442247279684, 49.06609597204944]],
  "distance": 5823,
  "time": 399,
  "profile": "driving",
  "snaps": [
    { "lat": 55.796347568953536, "lng": 49.10885657075076, "distanceM": 6 },
    { "lat": 55.830442247279684, "lng": 49.06609597204944, "distanceM": 5 }
  ]
}
```

### Ошибки /api/route

| Код | `code` | Когда |
|---|---|---|
| 400 | `outside_region` | точка вне рамки региона |
| 400 | — | неверный список точек или профиль |
| 422 | `point_far_from_road_network` (+ `point` — номер точки), `no_route_between_points`, `route_too_complex` | маршрут не построен |
| 429 | `rate_limited` | лимит запросов или процессорного времени |
| 503 | `routing_graph_unavailable` | граф дорог не загружен |
| 503 | `busy` | общий предохранитель |

---

## POST /api/travel-times

Время в пути от одной точки до многих — для фильтра «не дольше N минут».

**Тело:**

| Поле | Тип | Правила |
|---|---|---|
| `origin` | `{lat, lng}` | числа, в рамке региона |
| `mode` | строка | `driving` (по умолчанию), `foot`, `bike` |
| `maxMinutes` | целое | 5–120 |
| `points` | массив `[lat, lng]` | 1–600; точка вне рамки не ломает запрос — для неё `null` |

**Ответ 200:** `{mode, maxMinutes, durations}`, где `durations[i]` — секунды
или `null` (вне сети, вне рамки, дальше потолка).

```json
{"origin":{"lat":55.7963,"lng":49.1088},"mode":"driving","maxMinutes":20,
 "points":[[55.8304,49.0661],[55.7448,49.2113],[56.5,50.9]]}
```

```json
{ "mode": "driving", "maxMinutes": 20, "durations": [399, 717, null] }
```

**Ошибки:** `400` с `code` из `bad_origin`, `outside_region`, `bad_mode`,
`bad_limit`, `bad_points`; `429 rate_limited`; `503 routing_graph_unavailable`;
`503 busy`.

---

## POST /api/events

Пачка событий продуктовой аналитики из закрытого словаря
([shared/analytics.js](../shared/analytics.js), `internal-docs/analytics.md`).

**Тело** (до 8 КБ): `{"events":[…]}` (1–20 событий) или одно событие.
Событие с любым лишним полем отбрасывается целиком. Сверх 1500 событий в
сутки с адреса — отбрасываются.

```json
{"events":[{"type":"route_build","mode":"driving","points":2,"outcome":"ok"}]}
```

**Ответ:** всегда `204` без тела, если запрос в целом корректен — даже если
часть событий отброшена. `400` — тело не JSON, пусто или больше 20 событий.

---

## GET /api/config

Публичные флаги для интерфейса.

```json
{
  "demo": true,
  "booking": true,
  "publicClinics": false,
  "settings": {
    "appName": "МедКарта",
    "supportEmail": null,
    "supportPhone": null,
    "maintenance": null,
    "assistant": true
  }
}
```

| Поле | Смысл |
|---|---|
| `demo` | `DEMO_DATA=on` |
| `booking` | демо-запись включена и доступен `node:sqlite` |
| `publicClinics` | показывать государственные учреждения (в демо по умолчанию `false`) |
| `settings` | настройки из админ-панели с пометкой «публичная»: название, контакты поддержки, текст о технических работах (`null` — выключено), ассистент включён; `null`, если база аккаунтов недоступна |

---

## Состояние сервера: /api/health

[health.js](../backend/api/health.js). Только `GET` и `HEAD`, иначе `405`.

**`GET /api/health`** — для внешней проверки работоспособности, без
авторизации. Наружу — только статус, без версий, путей и счётчиков:
`200 {"status":"ok"}` или `503 {"status":"degraded"}`, если база аккаунтов
недоступна или проверка не уложилась в 3 с. Результат кэшируется на 5 с.

**`GET /api/health/ready`** — готовность компонентов для мониторинга. Только с
заголовком `Authorization: Bearer <MONITOR_TOKEN>`: если `MONITOR_TOKEN` не
задан — `404`, неверный токен — `401`. Ответ кэшируется на 30 с; вид ответа
(по коду [health.js](../backend/api/health.js) и
[systemInfo.js](../backend/api/systemInfo.js), не снятый с сервера):

```json
{ "status": "ok", "components": { "backend": "ok", "accounts": "ok", "mail": "off", "booking": "ok", "routing": "ok", "ai": "off", "backups": "off", "…": "…" } }
```

Статус компонента — `ok`, `error` или `off`. `503 degraded` — если `error` у
базы аккаунтов, демо-записи, графа дорог, внешней модели (когда она
настроена) или резервных копий (когда задан `BACKUP_DIR`: последняя копия
старше 26 часов или её нет).

---

## Кабинет: /api/account и /api/auth/*

Сессия — cookie `__Host-mk_sid` по HTTPS (`HttpOnly; Secure; SameSite=Lax;
Path=/`, без `Domain`) или `mk_sid` по HTTP (разработка). Подробности —
`internal-docs/accounts.md`.

| Метод и путь | Тело | Ответ | Лимит на адрес |
|---|---|---|---|
| `GET /api/account` | — | `{user, favorites, security, features}`; гость — `user: null` | 300 за 5 мин |
| `PATCH /api/account` | `{firstName, lastName}` или `{dmsPlanId}` (только из справочника) | `{user, favorites, features}` | 300 за 5 мин |
| `DELETE /api/account` | `{"confirm": true}`; только роль `user`; нужно свежее подтверждение личности | `{user: null, …}`, cookie стирается | 300 за 5 мин |
| `POST /api/account/favorites` | `{action: "add" \| "remove" \| "merge", ids: [...]}` | `{favorites}` | 300 за 5 мин |
| `POST /api/auth/login` | `{email, password}` | без второго фактора — `{user, favorites, security, features}` + cookie сессии; со вторым фактором — `{mfaRequired: true, methods, expiresAt}` + cookie `mk_mfa` (`HttpOnly; SameSite=Strict`, 5 минут) | 20 за 15 мин + счётчики в базе |
| `POST /api/auth/mfa/options` | `{}` (cookie `mk_mfa`) | `{methods: ["webauthn", "totp", "recovery"], passkey, expiresAt}`; `passkey` — параметры для `navigator.credentials.get` (base64url) | 300 за 5 мин |
| `POST /api/auth/mfa/verify` | `{method: "totp", code}`, `{method: "recovery", code}` или `{method: "webauthn", credential}` | `{user, favorites, security, recoveryCodesLeft, features}` + cookie сессии (уровень 2), `mk_mfa` стирается | 20 за 15 мин; 5 попыток на вход, 10 неверных кодов на аккаунт за 15 мин |
| `POST /api/auth/logout` | `{}` | `{user: null, …}`, cookie сессии и `mk_ai` стираются | 300 за 5 мин |
| `POST /api/account/assistant-pass` | `{}` | `{ok, expiresIn: 3600}` + cookie `mk_ai` (`HttpOnly; SameSite=Strict; Path=/api/chat`); гость — `401`; временный пароль — `403 password_change_required` | 300 за 5 мин |

`GET /api/account` для вошедшего добавляет `legalPending` — документы,
которые аккаунт «Пользователь» ещё не принял в действующей редакции
(`[{purpose, document, version, title, draft}]`); вход и работу это не
блокирует.

`features` — `{available, registration, registrationMode, registrationClosed,
passkeys, assistant, chatRequiresAccount, emailLinks}`: `registration` —
открыта ли регистрация сейчас (режим `open`, настроенная почта и документы
без меток `[ТРЕБУЕТСЯ ЗАПОЛНИТЬ ОПЕРАТОРОМ]`), `registrationClosed` — почему
закрыта (`invite_only`, `mail_disabled`, `legal_documents_incomplete`,
`legal_unavailable`), `passkeys` — включены ли ключи доступа на сервере,
`emailLinks` — настроена ли почта.

### Документы и «Мои данные»: /api/legal, /api/privacy

| Метод и путь | Тело | Ответ |
|---|---|---|
| `GET /api/legal` | — | `{documents: [{key, title, slug, version, publishedAt, sha256, draft, status, history}], readiness}` (без входа) |
| `GET /api/legal/:document[?version=]` | — | `{document: {…, text}, history}`; `:document` — `privacy`, `terms`, `health-consent` или ключ; нет такой редакции — `404` |
| `GET /api/privacy` | — | `{pending, state, history, consents, requests, requestTypes, processing, canDeleteAccount}` |
| `POST /api/privacy/accept` | `{documents: {terms, privacy_policy}}` — редакции, которые видел человек | `{recorded, pending, history}`; не та редакция — `409 documents_changed` |
| `POST /api/privacy/consents/:purpose` | `{action: "grant" \| "withdraw", version}` | `{state, history}`; согласие на сведения о здоровье — `403`; принятие соглашения не отзывается — `400 not_consent` |
| `GET /api/privacy/export` | — | JSON всех своих данных (`Content-Disposition: attachment`); нужно свежее подтверждение личности (`403 reauth_required`); переход с чужого сайта — `403` |
| `GET /api/privacy/requests` | — | `{items}` — свои обращения |
| `POST /api/privacy/requests` | `{type, message?}` | `201 {request}` со сроком `dueAt`; больше 5 открытых — `429` |

Регистрация и первая установка пароля пользователем принимают
`acceptTerms: true` и `documents: {terms, privacy_policy}` (редакции из
контекста страницы): без отметки — `400 terms_required`, устаревшая
редакция — `409 documents_changed`.

Вход заблокированного аккаунта (пароль верный) — `403 account_blocked` с
`blockedUntil` и причиной, архивного — `403 account_inactive`; при неверном
пароле, несуществующем email и **неактивированном** аккаунте — одинаково
`401 bad_credentials`. Ограничение по счётчикам подбора — `429
too_many_attempts` с `retryAfterSeconds`. Второй шаг: неверный код —
`400 bad_mfa_code` с `attemptsLeft`; истёк вызов — `401 mfa_expired`.

Пример входа со вторым фактором:

```http
POST /api/auth/login
Content-Type: application/json

{"email":"user@example.ru","password":"…"}
```

```http
HTTP/1.1 200 OK
Set-Cookie: __Host-mk_mfa=<вызов>; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=300

{"mfaRequired":true,"methods":["webauthn","totp","recovery"],"expiresAt":"…"}
```

```http
POST /api/auth/mfa/verify
Content-Type: application/json

{"method":"totp","code":"123456"}
```

```http
HTTP/1.1 200 OK
Set-Cookie: __Host-mk_sid=<token>; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=…
```

**Ошибки кабинета:** `401 unauthenticated` — изменение без сессии; `403` —
нарушена защита от CSRF (`csrf`), функция выключена или нужно подтверждение
личности (`reauth_required`); `429` — лимит; `503` — кабинет недоступен (нет
`node:sqlite` или `ACCOUNTS=off`), при этом `GET /api/account` отвечает гостю
`200`. Ошибки сервиса — `{error, code}` со статусом из
[service.js](../backend/accounts/service.js).

### Регистрация

Логика — [registration.js](../backend/accounts/registration.js). Токен
ссылки (`/register/confirm#token=…`, 43 символа base64url) — только в теле
`POST`.

| Метод и путь | Тело | Ответ | Лимит на адрес |
|---|---|---|---|
| `POST /api/auth/register` | `{email}` — другие поля (`role`, `password` …): `400 unexpected_field` | `202 {ok, message}` — **одинаково** для свободного и занятого адреса; письмо уходит после ответа. Регистрация закрыта — `403 registration_closed` | 5 за 15 мин; 10 писем в час с адреса; 3 в час на email |
| `POST /api/auth/register/peek` | `{token}` | `{link: {email (маской), expiresAt}}` — ничего не меняет | 30 за 15 мин |
| `POST /api/auth/register/start` | `{token}` | `{context: {email, expiresAt}}` + cookie `mk_register` (`HttpOnly; SameSite=Strict; Path=/api/auth/register`, 30 мин; по HTTPS — `__Secure-mk_register`); токен больше не действует | 30 за 15 мин |
| `GET /api/auth/register` | — | `{context}` по cookie или `404 no_context` | 30 за 15 мин |
| `POST /api/auth/register/complete` | `{password, firstName?}` | `{user, favorites, security}` + cookie сессии; роль — `user`, email подтверждён | 30 за 15 мин |

Ошибки — как у ссылок ниже, плюс `409 email_taken` (адрес заняли, пока
ссылка была открыта) и `400 bad_name`.

### Подтверждение email

| Метод и путь | Тело | Ответ |
|---|---|---|
| `POST /api/auth/email-change/peek` | `{token}` | `{change: {newEmail, currentEmail (маской), verifyOnly, expiresAt}}` — ничего не меняет |
| `POST /api/auth/email-change/confirm` | `{token}` | `{email, signedIn, verifiedOnly}`; при смене адреса остальные сессии завершены (текущая — если это тот же человек — остаётся); занятый адрес — `409 email_taken` |

### Приглашения и ссылки для входа

Логика — [invitations.js](../backend/accounts/invitations.js), устройство и
гарантии — `internal-docs/accounts.md`. Токен
ссылки (`/activate#token=…`, 43 символа base64url) передаётся только в теле
`POST`. Все `POST` — с той же защитой от CSRF, что и вход (`application/json`,
свой `Origin`).

| Метод и путь | Тело | Ответ | Лимит на адрес |
|---|---|---|---|
| `POST /api/auth/access-link` | `{email}` | `202 {ok, message}` — **одинаково** для любого адреса; письмо (приглашение или смена пароля) уходит после ответа и только владельцу действующего аккаунта (сотруднику без второго фактора — не уходит). Почта не настроена — `409 mail_disabled` для всех | 5 за 15 мин; 10 писем в час с адреса; 3 в час на email |
| `POST /api/auth/activation/peek` | `{token}` | `{link: {purpose: "invite"\|"reset", firstName, email (маской), expiresAt, invitedBy}}` — ничего не меняет | 30 за 15 мин |
| `POST /api/auth/activation/start` | `{token}` | `{context: {purpose, email, firstName, lastName, expiresAt, mfa}}` (`mfa` — `{required: true, methods}`, если у аккаунта включена двухфакторная защита, иначе `null`) + cookie `mk_activation` (`HttpOnly; SameSite=Strict; Path=/api/auth/activation`, 30 мин; по HTTPS — `__Secure-mk_activation`). Токен больше не действует; тот же браузер с действующей cookie получает контекст снова | 30 за 15 мин |
| `GET /api/auth/activation` | — | `{context}` по cookie или `404 no_context` | 30 за 15 мин |
| `POST /api/auth/activation/mfa-options` | `{}` | `{methods, passkey}` — второй фактор для смены пароля по этой ссылке (вызов для ключа доступа привязан к ссылке); MFA не включена — `{methods: [], passkey: null}` | 30 за 15 мин |
| `POST /api/auth/activation/complete` | `{password}`; если включена MFA — ещё `{method: "totp"\|"recovery", code}` или `{method: "webauthn", credential}` | `{user, favorites, purpose}` + cookie сессии (уровень 2, если был второй фактор); cookie контекста стирается, прежняя сессия этого браузера завершается. С MFA без второго фактора — `403 mfa_required` с `methods`: пароль не меняется, сессии нет, ссылка не тратится | 30 за 15 мин |

Ошибки: `404 invalid_link` — токена нет или он искажён; `410 link_expired`,
`410 link_revoked`, `410 link_used`; `410 activation_expired` — 30 минут на
пароль истекли, пароль уже задан в другой вкладке или cookie контекста
подменена; `403 account_blocked` / `account_inactive` — аккаунт заблокирован
или в архиве (ошибку видит только тот, у кого есть сама ссылка);
`400 weak_password` — пароль не прошёл правила
([passwordPolicy.js](../shared/passwordPolicy.js)); `403 mfa_required` — у
аккаунта включена MFA, нужен второй фактор; `400 bad_mfa_code` — неверный
второй фактор (`attemptsLeft`), пароль не изменён; `410 link_revoked` —
5 неверных попыток по этой ссылке, она погашена; `429 too_many_attempts` —
лимит неверных кодов аккаунта (общий со входом); `429 rate_limited`.

---

## Профиль: /api/me/*

Только с сессией (иначе `401 unauthenticated`). Лимит — 300 запросов за 5
минут с адреса; запросы, проверяющие пароль или код (смена пароля,
подтверждение личности, подтверждение TOTP, смена email), — 10 за 15 минут.
Маршруты с пометкой **свежесть** требуют явного подтверждения личности
(`POST /api/me/reauth`) не старше `auth.reauthMinutes` (10 минут); вход — ни
по паролю, ни со вторым фактором — его не заменяет. Иначе
`403 reauth_required` с `mfa: true|false` — интерфейс вызывает
`POST /api/me/reauth` и повторяет запрос.

| Метод и путь | Тело | Ответ |
|---|---|---|
| `GET /api/me` | — | `{user, favorites, session: {id}}`; `user` с ролью, статусом, `permissions`, `avatarUrl` |
| `PATCH /api/me` | `{firstName, lastName}` — другие поля: `400 unexpected_field` | `{user, favorites}` |
| `POST /api/me/password` | `{currentPassword, newPassword}` | `{user}`; все прежние сессии завершены, выдаётся новая cookie; письмо «Пароль изменён». С включённой MFA — **свежесть**. Доступен и с временным паролем |
| `GET /api/me/sessions` | — | `{items: [{id, createdAt, lastSeenAt, expiresAt, client, network, current}]}` |
| `DELETE /api/me/sessions/:id` | `{}` | `{revoked, current}`; своя текущая — выход |
| `POST /api/me/sessions/revoke-others` | `{}` | `{revoked}` |
| `POST /api/me/sessions/revoke-all` | `{}` | `{revoked}`; все сессии, включая текущую («Выйти везде»), cookie стирается |
| `GET /api/me/security` | — | `{enabled, factors: [{id, type, typeLabel, label, createdAt, lastUsedAt, synced, userVerified}], recoveryCodes: {total, unused}, methods, passkeysAvailable, mfaRequired, sessionLevel, fresh, canAddFactor, email, emailVerified, emailChange}` — без секретов |
| `POST /api/me/reauth/options` | `{}` | `{methods, passkey}` — вызов для ключа доступа |
| `POST /api/me/reauth` | `{password}` и, если MFA включена, `{method, code}` или `{method: "webauthn", credential}` | `{ok, security, sessionLevel}` + новая cookie сессии с отметкой подтверждения; неверно — `400 bad_password` / `bad_mfa_code` |
| `POST /api/me/mfa/totp` | `{}` | `{factorId, secret, uri, expiresAt}` — секрет показывается один раз, живёт 10 минут до подтверждения. **Свежесть** (и для первого фактора) |
| `POST /api/me/mfa/totp/confirm` | `{factorId, code, label?}` | `{factor, recoveryCodes, security}`; `recoveryCodes` — при первом факторе, один раз; сессия повышается до уровня 2, остальные сессии аккаунта завершаются. **Свежесть** |
| `POST /api/me/mfa/passkey` | `{}` | `{publicKey}` — параметры для `navigator.credentials.create` (base64url); сотруднику — `authenticatorSelection.userVerification: "required"`, пользователю — `"preferred"`. **Свежесть** |
| `POST /api/me/mfa/passkey/finish` | `{credential, label?}` | `{factor, recoveryCodes, security}`; сотруднику ключ без проверки человека (флаг UV) — `400 uv_required`. **Свежесть** |
| `PATCH /api/me/mfa/factors/:id` | `{label}` | `{factor}` |
| `DELETE /api/me/mfa/factors/:id` | `{}` | `{removed, remaining}`; сотруднику последний фактор не удалить — `400 last_factor`. **Свежесть** |
| `POST /api/me/mfa/recovery-codes` | `{}` | `{recoveryCodes}` — новые 10 кодов, старые гаснут. **Свежесть** |
| `POST /api/me/email` | `{newEmail}` | `202 {ok, sentTo (маской), message}` — письмо на новый адрес, уведомление на прежний; ответ одинаков, занят адрес или нет. **Свежесть**. Без почты — `503`/`409` |
| `POST /api/me/email/verify` | `{}` | `202 {ok, sentTo, message}` — письмо для подтверждения текущего адреса; уже подтверждён — `409 already_verified` |
| `GET /api/me/logins?limit=20` | — (не больше 50) | `{items: [{at, type, label, client, network, reason}]}` |
| `GET /api/me/avatar` | — | изображение; `404`, если фото нет |
| `PUT /api/me/avatar` | `{image: "data:image/webp;base64,…"}` до 256 КБ | `{user, favorites}` |
| `DELETE /api/me/avatar` | `{}` | `{user, favorites}` |

Пример сессии:

```json
{
  "items": [
    {
      "id": "184999a2c16c5a3591ca92d6",
      "createdAt": "2026-10-18T15:40:43.422Z",
      "lastSeenAt": "2026-10-18T15:40:43.422Z",
      "expiresAt": "2026-11-01T15:40:43.422Z",
      "client": "Chrome 129 · macOS",
      "network": "127.0.0.0/24",
      "current": true
    }
  ]
}
```

---

## Админ-панель: /api/admin/*

Каждый маршрут проверяет разрешение роли на сервере (список и умолчания —
`internal-docs/accounts.md`). Без сессии — `401`, без
`admin.access` или нужного разрешения — `403 forbidden`. **Второй фактор
обязателен:** у сотрудника нет ни одного — `403 mfa_setup_required`, сессия
без второго фактора — `403 mfa_required`. Критичные маршруты — ссылка для
смены пароля (`POST …/invitations`), смена email (`PATCH` с другим
`email`), сброс второго фактора, снятие ограничений входа, создание
сотрудника (`POST /api/admin/users` с ролью выше `user`), смена роли, правка
ролей и настроек, удаление, архив и восстановление, разблокировка, массовые
действия, экспорт — только со свежим явным подтверждением личности (вход его
не заменяет), иначе `403 reauth_required`; без нужного разрешения — сразу
`403 forbidden`.
Лимит — 600 запросов за 5 минут с адреса. Тела — только перечисленные поля:
лишнее поле — `400 unexpected_field` (например, `role` в `PATCH`).

| Метод и путь | Разрешение | Тело или параметры | Ответ |
|---|---|---|---|
| `GET /api/admin/me` | `admin.access` | — | `{user, permissions, roles, mail: {enabled}}` |
| `GET /api/admin/dashboard` | `dashboard.view` | `?period=24h\|7d\|30d\|90d` | счётчики, ряды для графиков, последние пользователи и действия, состояние компонентов |
| `GET /api/admin/stats` | `stats.view` (только суперадминистратор) | `?preset=today\|yesterday\|24h\|7d\|30d\|90d\|month\|prev_month\|year` или `?from=ГГГГ-ММ-ДД[ТЧЧ:ММ]&to=…`, `&bucket=hour\|day\|week\|month`; неверный период — `400 bad_period` | запросы, ассистент, поиск и карта, пользователи, письма, запись за период — [stats.md](stats.md) |
| `GET /api/admin/users` | `users.view` | `?q&role&status=active\|pending\|blocked\|archived&kind=real\|demo\|all&sort&dir&page&pageSize=10\|25\|50\|100` | `{items, total, page, pageSize, sort, dir}`; у каждого `pending` — ждёт ли активации |
| `POST /api/admin/users` | `users.create` (роль выше `user` — и `roles.assign`) | `{email, firstName, lastName, role, delivery: "auto"\|"manual"}` | `201 {user, invitation, link}` — аккаунт без пароля («ожидает активации»); `link` — только при ручной передаче или если письмо не ушло, **один раз** |
| `GET /api/admin/users/export` | `users.export` | те же фильтры или `?ids=a,b` | CSV (UTF-8 с BOM, `;`), до 10 000 строк |
| `POST /api/admin/users/bulk` | `users.block` | `{action: "block"\|"unblock", ids, reason, until}` до 100 id | `{succeeded, failed, results: [{id, ok, error}]}` |
| `GET /api/admin/users/:id` | `users.view` | — | `{user, can, permissions}`: что текущий сотрудник может сделать с этим аккаунтом; в `user` — `emailVerified`, `signupSource`, `mfa: {enabled, factors, required}`, `loginLimits: {accountLockedUntil, mfaLockedUntil, lockedPlaces, recentFailures, active}` |
| `POST /api/admin/users/:id/unlock-login` | `users.block` | `{}` | `{user, can, …}`; счётчики неудачных попыток аккаунта сброшены, запись в журнал |
| `POST /api/admin/users/:id/mfa-reset` | `users.password` | `{confirmEmail, reason}` (`reason` — 5–300 символов: как подтверждена личность) | `{user, can, …, removed}`; факторы и резервные коды удалены, сессии и доверенные устройства завершены, владельцу — письмо, в журнал — с причиной. Только «Пользователь» ниже по роли: сотруднику — `403 staff_mfa_reset` (только `npm run accounts -- mfa-reset`); email не совпал — `400 confirm_mismatch`; MFA не включена — `409 mfa_not_enabled` |
| `PATCH /api/admin/users/:id` | `users.edit`; смена email — ещё и `users.password` | `{firstName, lastName, email, version}` | `{user, can, …}`; устаревшая `version` — `409 conflict`; смена email отзывает ссылки |
| `DELETE /api/admin/users/:id` | `users.delete` | `{confirmEmail}` | `{deleted: true}` |
| `POST /api/admin/users/:id/role` | `roles.assign` | `{role, version}` | `{user, can, …}`; ссылки пользователя отзываются; `superadmin` не назначается никому — `403` |
| `POST /api/admin/users/:id/block` | `users.block` | `{reason, until}` (`until` — ISO-дата или `null` — бессрочно) | `{user, can, …}`; все сессии завершены |
| `POST /api/admin/users/:id/unblock` | `users.block` | `{}` | `{user, can, …}` |
| `POST /api/admin/users/:id/archive`, `/restore` | `users.archive` | `{}` | `{user, can, …}` |
| `GET /api/admin/users/:id/invitations` | `users.view` | — | `{items: [{id, purpose, state, stateLabel, delivery, deliveryStatus, createdAt, expiresAt, openedAt, usedAt, revokedAt, revokedReason, createdBy}], delivery}` — без токенов и хэшей |
| `POST /api/admin/users/:id/invitations` | `users.password` | `{delivery: "auto"\|"manual"}` | `{user, can, …, invitation, link}` — приглашение (не активирован) или ссылка для смены пароля; прежняя того же вида отозвана; заблокированному или архивному — `409`. Ссылка вручную — владельцу письмо «Администратор выдал ссылку»; при включённой у владельца MFA пароль по ней меняется только с его вторым фактором |
| `DELETE /api/admin/users/:id/invitations/:invitation` | `users.password` | `{}` | `{invitation}`; уже использованная или отозванная — `409 bad_state` |
| `GET /api/admin/notifications` | `users.view` | `?since=ISO` | `{now, items: [{id, at, userId, user}]}` — активации после `since` (не раньше суток) |
| `POST /api/admin/users/:id/password-require` | `users.password` | `{}` | `{user, can, …}` |
| `POST /api/admin/users/:id/sessions/revoke` | `users.sessions` | `{}` | `{revoked}`; ссылки для смены пароля отозваны |
| `GET /api/admin/users/:id/sessions` | `users.sessions` | — | `{items}` |
| `GET /api/admin/users/:id/logins` | `users.view` | `?page&type=failed` | `{items, total, page, pageSize}` |
| `GET /api/admin/users/:id/blocks` | `users.view` | — | `{items}` |
| `GET /api/admin/users/:id/audit` | `audit.view` | `?page` | `{items, total, …}` |
| `GET /api/admin/users/:id/consents` | `privacy.requests` | — | `{history, pending}` — журнал принятия документов (только чтение) |
| `GET /api/admin/privacy-requests` | `privacy.requests` | `?status&page` | `{items, total, open, page, pageSize}`; заявитель — маской email |
| `GET /api/admin/privacy-requests/:id` | `privacy.requests` | — | `{request, subject, consents, deadline}` |
| `POST /api/admin/privacy-requests/:id/take` \| `extend` \| `complete` \| `reject` | `privacy.requests` | `{}`, `{reason}` (продление, ≥ 10 символов, один раз) или `{response}` (≥ 10 символов) | `{request}`; закрытое — `409 bad_state`; заявителю — письмо без текста ответа |
| `GET /api/admin/users/:id/avatar` | `users.view` | — | изображение |
| `GET /api/admin/sessions` | `users.sessions` | `?userId&kind&page&pageSize` | `{items, total, …}` |
| `DELETE /api/admin/sessions/:id` | `users.sessions` | `{}` | `{revoked: 1}` |
| `GET /api/admin/roles` | `roles.assign` или `roles.manage` | — | роли, разрешения, матрица, число пользователей по ролям, история изменений |
| `PUT /api/admin/roles/:role` | `roles.manage` | `{permissions: [...]}` — только `admin`, `moderator` | то же, что `GET`, и `warnings`; нарушенные зависимости — `400` |
| `POST /api/admin/roles/:role/reset` | `roles.manage` | `{}` | набор по умолчанию |
| `GET /api/admin/audit` | `audit.view` | `?q&action&result=ok\|denied&from&to&page&pageSize` | `{items, total, page, pageSize, actions}` |
| `GET /api/admin/system` | `system.view` | — | компоненты, процесс, запросы и ошибки, каталог, файлы данных |
| `GET /api/admin/settings` | `settings.view` | — | `{items: [{key, group, label, type, value, default, …}], canEdit}` |
| `PATCH /api/admin/settings` | `settings.edit` | `{values: {"sessions.idleDays": 7, …}}` | `{items, canEdit, changed}`; неизвестный ключ или значение вне границ — `400` |

Отказы по иерархии: `403 self_action` (над собой), `403 forbidden` (роль не
ниже своей или нет разрешения), `403 last_superadmin` (последний активный
суперадминистратор) — каждый записывается в журнал с результатом `denied`.
Демо-копии не управляются: `409 demo_account`.

Пример — блокировка самого себя:

```json
{ "error": "Это действие нельзя выполнить над своим аккаунтом.", "code": "self_action" }
```

Пример записи журнала:

```json
{
  "id": 3,
  "at": "2026-10-18T15:40:43.833Z",
  "action": "user.block",
  "actionLabel": "Блокировка",
  "actor": "Максим · m***@bk.ru",
  "actorId": "5b99eb3ba0be65c123f57c936ecb78b6",
  "target": "Ольга Петрова · o***@medkarta.test",
  "targetId": "5d060dd2c4d01cd2a8af62274b7645bc",
  "result": "ok",
  "details": { "reason": "Проверка", "until": null, "from": "active" }
}
```

---

## Запись: /api/booking/*

API записи работает только при `DEMO_DATA=on`, иначе
`404 {"error":"Демо-запись выключена.","code":"demo_disabled"}`. Слоты и
записи демо-клиник обслуживает демо-коннектор; при `MIS_INTEGRATIONS=on`
клиники с подключённой МИС идут через её коннектор — сейчас это только
симулятор ([20-mis-integrations.md](20-mis-integrations.md)). Тело — до 16 КБ.
Логика — [11-demo-booking.md](11-demo-booking.md).

Прежние пути `/api/demo/*` (`/api/demo/search`, `/api/demo/bookings` и т. д.)
отвечают так же, с теми же лимитами: ими пользуются вкладки, открытые со
старой сборкой. Интерфейс ходит в `/api/booking/*`.

### POST /api/booking/search

**Тело:** `{"request": {…}}` или сам запрос. Поля запроса — таблица
«Запрос подбора» в [11-demo-booking.md](11-demo-booking.md); точка
отправления (`origin`) и программа ДМС (`dms.planId`) передаются только
здесь.

**Ответ 200** всегда содержит `status`:

| `status` | Дополнительные поля |
|---|---|
| `ok` | `total`, `options[]` (до 5), `funnel[]`, `notices[]` |
| `needs` | `needs[]`, `message`; для `dms_plan` — `plans[]`; для вопросов — `relax[]` с вариантами ответа |
| `empty` | `funnel[]`, `blocking {key, label, text}`, `relax[] {key, label, count, patch}`, `message` |
| `out_of_coverage` | `city`, `message`, `relax[]` |
| `unavailable` | `reason` (`routing_unavailable`, `origin_off_network`), `funnel[]`, `message`, `relax[]` |

Всегда есть `request` (нормализованный), `applied[]` (условия словами),
`today`, `timezone: "Europe/Moscow"`, `demo: true`.

Пример — запрос из примера `/api/chat` с точкой отправления:

```json
{
  "applied": ["ЛОР", "завтра", "после 18:00", "до 3 000 ₽"],
  "today": "2026-10-12",
  "timezone": "Europe/Moscow",
  "demo": true,
  "status": "ok",
  "notices": [],
  "total": 4,
  "options": [
    {
      "id": "demo-doc-gimadiev-lenar--demo-real-budzdorov-narimanova",
      "demo": true,
      "doctor": {
        "id": "demo-doc-gimadiev-lenar",
        "name": "Гимадиев Ленар Николаевич",
        "specialty": "ЛОР",
        "specialtyKey": "lor",
        "experienceYears": 21,
        "gender": "male",
        "ageGroups": ["adult"]
      },
      "clinic": {
        "id": "demo-real-budzdorov",
        "name": "Будь здоров",
        "branchId": "demo-real-budzdorov-narimanova",
        "branchName": "ул. Нариманова",
        "address": "улица Нариманова, Казань",
        "district": "Вахитовский",
        "lat": 55.780437,
        "lng": 49.1097644,
        "phone": null,
        "real": true
      },
      "service": { "id": "consult.lor.first", "name": "Приём оториноларинголога (ЛОР) первичный", "durationMinutes": 30 },
      "price": 2950,
      "coverage": null,
      "travel": { "minutes": 2, "distanceKm": 2.275, "mode": "driving" },
      "nextSlot": {
        "id": "demo-doc-gimadiev-lenar--demo-real-budzdorov-narimanova--20261013-1800",
        "day": "2026-10-13",
        "start": "18:00",
        "end": "18:30",
        "startAt": "2026-10-13T15:00:00.000Z",
        "endAt": "2026-10-13T15:30:00.000Z",
        "status": "FREE",
        "bookable": true,
        "past": false,
        "…": "clinicId, branchId, doctorId, serviceId, updatedAt"
      },
      "slots": ["…до 6 ближайших слотов…"],
      "today": "2026-10-12"
    },
    "…ещё 3 варианта…"
  ],
  "funnel": [
    { "key": "specialty", "label": "врачи нужного профиля", "count": 14 },
    { "key": "age", "label": "ведут приём для этого возраста", "count": 11 },
    { "key": "service", "label": "оказывают нужную услугу", "count": 11 },
    { "key": "price", "label": "укладываются в цену", "count": 11 },
    { "key": "dms", "label": "входят в программу ДМС", "count": 11 },
    { "key": "travel", "label": "укладываются во время в пути", "count": 11 },
    { "key": "slots", "label": "есть свободное время в нужные дни и часы", "count": 4 }
  ]
}
```

Без профиля (`{"request":{"date":{"kind":"tomorrow"}}}`):

```json
{ "applied": ["завтра"], "status": "needs", "needs": ["specialty"],
  "message": "Уточните, к какому специалисту нужно записаться.", "…": "…" }
```

### GET /api/booking/slots

Параметры строки запроса: `doctorId` (обязательно), `branchId`, `from`
(`ГГГГ-ММ-ДД`, не раньше сегодня), `days` (1–14, по умолчанию 7), `planId`,
`patient` (`child`). Ответ: `demo`, `timezone`, `now {day, time}`, `doctor`
(`id`, `name`, `specialty`, `ageGroups`, `branchIds`, `hoursByBranch`),
`services[]`, `prices{}`, `coverage{}` (при `planId`), `slots[]`,
`absences[]`. Ошибки: `404 doctor_not_found`, `404 branch_not_found`.

### POST /api/booking/hold

```json
{"slotId":"demo-doc-gimadiev-lenar--demo-real-budzdorov-narimanova--20261013-1800"}
```

```json
{
  "holdToken": "<holdToken>",
  "expiresAt": "2026-10-12T09:05:00.000Z",
  "ttlSeconds": 300,
  "slot": { "id": "…", "status": "HELD", "bookable": false, "…": "…" }
}
```

### POST /api/booking/release

`{slotId, holdToken}` → `{"released": true | false}`.

### POST /api/booking/bookings

**Тело:** `slotId`, `idempotencyKey` (16–80 символов `[A-Za-z0-9_-]`),
`holdToken` (если слот удержан), `planId` (необязательно, только из
справочника).

**Ответ:** `201` — новая запись; `200` — повтор с тем же ключом.

```json
{
  "booking": {
    "number": "DEMO-121026-W8U84",
    "status": "CONFIRMED",
    "createdAt": "2026-10-12T09:00:00.000Z",
    "cancelledAt": null,
    "planId": null,
    "slot": { "id": "…", "status": "BOOKED", "…": "…" },
    "cancelToken": "<cancelToken>",
    "repeated": false,
    "demo": true,
    "doctor": { "id": "demo-doc-gimadiev-lenar", "name": "Гимадиев Ленар Николаевич", "specialty": "ЛОР" },
    "clinic": { "id": "demo-real-budzdorov", "name": "Будь здоров", "branchName": "ул. Нариманова", "phone": null, "real": true, "…": "…" },
    "service": { "id": "consult.lor.first", "name": "Приём оториноларинголога (ЛОР) первичный", "durationMinutes": 30 },
    "price": 2950,
    "coverage": null,
    "owned": false
  }
}
```

`owned: true` — запись сделана после входа и привязана к аккаунту; иначе
номер и `cancelToken` хранит браузер.

### POST /api/booking/bookings/cancel

`{number, cancelToken}` → `{booking, slotReleased, alreadyCancelled}`;
неверный номер или токен — `404 booking_not_found`.

### POST /api/booking/bookings/lookup

`{items: [{number, cancelToken}, …]}` (до 20) → `{bookings: [...]}`; для
неизвестной пары — `{number, found: false}`.

### GET /api/booking/bookings/mine

Записи вошедшего пользователя, новые сверху, до 50: `{bookings: [...]}` в том
же виде, что ответ записи, с `cancelToken`. Без входа — `401`.

**Коды ошибок записи** (`{error, code}`): `bad_request` 400;
`slot_not_found`, `booking_not_found` 404; `slot_taken`, `slot_held`,
`slot_unavailable`, `slot_past`, `slot_conflict`, `idempotency_conflict` 409;
`not_supported` 409 — коннектор клиники этого не умеет (у демо не бывает);
`integration_error` 502 и `integration_unavailable` 503 — отказ или
недоступность МИС клиники. У записей через МИС кроме `CONFIRMED` и
`CANCELLED` бывают статусы `PENDING` («статус уточняется») и `FAILED`
(«не удалось подтвердить запись»); подтверждённой интерфейс считает только
`CONFIRMED`.

---

## Лаборатории: /api/labs/*

[labs.js](../backend/api/labs.js). Работает только при `DEMO_DATA=on` и
`LABS≠off`, иначе `404 {"error":"Раздел лабораторий выключен.","code":"labs_disabled"}`.
Все данные — вымышленные, в каждом ответе `demo: true` и `disclaimer`. Логика —
[19-laboratories.md](19-laboratories.md).

Изменяющие запросы (`POST`) — только JSON с того же `Origin`
(`Sec-Fetch-Site`), иначе `403 csrf`; тело — до 16 КБ. Лимиты на адрес:
чтение — 600 за 5 минут, подбор — 120, отмена и просмотр по коду — 60,
запись — 10 за 15 минут; сверх — `429 rate_limited` с `Retry-After`.

Примеры ниже сняты на коммите `ed74709` вызовом сервиса с временной базой и
временем `2026-12-09T09:00:00+03:00`; токен отмены заменён на `<cancelToken>`.

| Метод и путь | Параметры или тело | Ответ |
|---|---|---|
| `GET /api/labs/catalog` | — | `{categories, biomaterials, tests, labs, branches, preparationNote}`; у исследования — синонимы, биоматериал, «натощак», минимальная цена, самый короткий срок, число лабораторий и филиалов |
| `GET /api/labs/tests/:code` | — | `{test, preparationNote, labs: [{id, name, minPrice, maxPrice, turnaroundText, branches}], demoResults}`; нет такого — `404 test_not_found` |
| `GET /api/labs/labs` | — | `{labs: [{…, branchesCount, testsCount, branches: [{id, name, address, lat, lng, hours, osmId}]}]}` |
| `GET /api/labs/labs/:id` | — | `{lab, branches (с процедурами), tests (с ценами от и до)}`; `404 lab_not_found` |
| `GET /api/labs/branches/:id` | — | `{branch, lab, fees, offerings}`; `404 branch_not_found` |
| `POST /api/labs/quote` | `{"request": {…}}` или сам запрос | подбор — ниже; неверный запрос — `400` с `status: "invalid"` и `errors` |
| `GET /api/labs/slots` | `?branchId&from=ГГГГ-ММ-ДД&days=1–30&tests=КОД,КОД` | `{timezone, now, window, branch, slots, quote}`; `quote` — стоимость корзины `tests` в этом филиале или `null` |
| `POST /api/labs/bookings` | `{branchId, slotId, tests, idempotencyKey, expectedTotal}` | `201 {booking}`; повтор с тем же ключом — `200`, `repeated: true` |
| `POST /api/labs/bookings/cancel` | `{number, cancelToken}` | `{booking, slotReleased, alreadyCancelled}`; неверная пара — `404 booking_not_found` |
| `POST /api/labs/bookings/lookup` | `{items: [{number, cancelToken}]}` до 20 | `{bookings}`; неизвестная пара — `{number, found: false}` |
| `GET /api/labs/bookings/mine` | — | записи вошедшего пользователя, до 50, с `cancelToken`; без входа — `401` |

### POST /api/labs/quote

Поля запроса — таблица в [19-laboratories.md](19-laboratories.md#подбор-корзины).

```json
{ "tests": ["CBC_DIFF", "FERRITIN"], "date": { "kind": "tomorrow" }, "timeOfDay": "morning", "maxTotalPrice": 2000 }
```

Ответ (сокращён: один вариант из 24, один слот из 25):

```json
{
  "status": "ok",
  "total": 24,
  "funnel": { "branches": 24, "complete": 24, "price": 24, "turnaround": 24, "travel": 24, "slots": 24 },
  "options": [
    {
      "branch": { "id": "lab-eritro-urmanche", "name": "Эритро · Баки Урманче", "…": "…" },
      "lab": { "id": "lab-eritro", "name": "Эритро" },
      "lines": [
        { "kind": "test", "code": "CBC_DIFF", "name": "Общий анализ крови с лейкоцитарной формулой", "price": 470, "turnaroundHours": 30, "priceDate": "2026-11-01", "conditions": null },
        { "kind": "test", "code": "FERRITIN", "name": "Ферритин", "price": 530, "turnaroundHours": 30, "priceDate": "2026-11-01", "conditions": null }
      ],
      "fees": [{ "kind": "fee", "feeKind": "venous_blood", "name": "Взятие крови из вены", "price": 180 }],
      "testsTotal": 1000,
      "feesTotal": 180,
      "total": 1180,
      "currency": "RUB",
      "turnaroundText": "через 1 день",
      "readyAt": "2026-12-11T10:10:00.000Z",
      "travel": null,
      "slots": [
        { "id": "lab-eritro-urmanche-20261210-0710", "day": "2026-12-10", "start": "07:10", "end": "07:20", "capacity": 2, "free": 1, "bookable": true, "past": false, "…": "…" }
      ],
      "slotsCount": 25,
      "badges": ["cheapest"]
    }
  ],
  "partial": [],
  "cheapestComplete": 1180,
  "blockedBy": null,
  "notes": ["В корзине есть анализы натощак — показываю время до 12:00."],
  "overlaps": [],
  "comparisonScope": "Сравнение среди 24 демо-филиалов МедКарты — не по всему городу.",
  "…": "…"
}
```

`status: "empty"` — вариантов нет, `blockedBy` называет условие, которое
отсекло всё: `missing`, `price`, `turnaround`, `travel`, `slots`, `no_slots`.

### POST /api/labs/bookings

```json
{ "branchId": "lab-eritro-urmanche", "slotId": "lab-eritro-urmanche-20261210-0710", "tests": ["CBC_DIFF", "FERRITIN"], "idempotencyKey": "<16–80 символов [A-Za-z0-9_-]>", "expectedTotal": 1180 }
```

```json
{
  "booking": {
    "number": "LAB-091226-GT49M",
    "status": "CONFIRMED",
    "demo": true,
    "total": 1180,
    "currency": "RUB",
    "createdAt": "2026-12-09T06:00:00.000Z",
    "cancelledAt": null,
    "cancelledBy": null,
    "slot": { "id": "lab-eritro-urmanche-20261210-0710", "day": "2026-12-10", "start": "07:10", "free": 0, "bookable": false, "…": "…" },
    "branch": { "id": "lab-eritro-urmanche", "name": "Эритро · Баки Урманче", "address": "улица Баки Урманче, 7, Казань", "…": "…" },
    "lab": { "id": "lab-eritro", "name": "Эритро" },
    "tests": [{ "code": "CBC_DIFF", "name": "Общий анализ крови с лейкоцитарной формулой", "price": 470, "turnaroundHours": 30 }, { "code": "FERRITIN", "…": "…" }],
    "fees": [{ "kind": "venous_blood", "name": "Взятие крови из вены", "price": 180 }],
    "readyInHours": 30,
    "cancelToken": "<cancelToken>",
    "repeated": false,
    "owned": false
  }
}
```

**Коды ошибок** (`{error, code}`): `bad_request`, `validation` 400;
`branch_not_found`, `slot_not_found`, `booking_not_found`, `test_not_found`,
`lab_not_found` 404; `slot_past`, `slot_full`, `test_unavailable`,
`price_changed` (сумма изменилась — в тексте новая), `idempotency_conflict`
409.

### Лаборатории в админ-панели

Общие правила админ-панели (сессия, второй фактор, лимит, лишние поля) — как
в разделе [«Админ-панель»](#админ-панель-apiadmin). Изменения пишутся в журнал
действий; устаревшая `version` — `409 version_conflict`. Раздел выключен —
`404 labs_disabled`.

| Метод и путь | Разрешение | Тело или параметры | Ответ |
|---|---|---|---|
| `GET /api/admin/labs` | `labs.view` | — | `{labs, stats, demo}` — и выключенные |
| `POST /api/admin/labs` | `labs.manage` | поля лаборатории | лаборатория; занятое название или id — `409 conflict` |
| `PATCH /api/admin/labs/:id` | `labs.manage` | изменяемые поля и `version` | лаборатория |
| `GET /api/admin/labs/branches` | `labs.view` | `?labId` | `{branches}` с процедурами |
| `POST /api/admin/labs/branches` | `labs.manage` | поля филиала, `labId`; координаты — в пределах Казани | филиал |
| `PATCH /api/admin/labs/branches/:id` | `labs.manage` | изменяемые поля и `version`; новое расписание пересоздаёт будущие пустые слоты | филиал |
| `GET /api/admin/labs/branches/:id/offerings` | `labs.view` | — | `{branch, offerings, fees}` |
| `PUT /api/admin/labs/branches/:id/offerings/:code` | `labs.manage` | `{price, available, turnaroundHours, conditions, priceDate}` | предложение; в журнал — прежняя и новая цена |
| `DELETE /api/admin/labs/branches/:id/offerings/:code` | `labs.manage` | `{}` | `{removed}` |
| `PUT /api/admin/labs/branches/:id/fees/:kind` | `labs.manage` | `{price}`; `null` — филиал не принимает этот биоматериал | `{fee}` |
| `GET /api/admin/labs/tests` | `labs.view` | — | `{tests}` с синонимами |
| `POST /api/admin/labs/tests` | `labs.manage` | поля исследования; `code` — `[A-Z0-9_]{2,40}` | исследование; занятый код — `409 conflict` |
| `PATCH /api/admin/labs/tests/:code` | `labs.manage` | изменяемые поля и `version` | исследование |
| `GET /api/admin/labs/bookings` | `labs.bookings` | `?status=CONFIRMED\|CANCELLED&labId&from&to&page&pageSize` (до 200) | `{items, total, page, pageSize}` — без аккаунтов и токенов |
| `POST /api/admin/labs/bookings/:number/cancel` | `labs.bookings` | `{}` | запись, `slotReleased`; отмена с пометкой `admin` |

---

## Интеграции с МИС: /api/integrations/*

Слой записи через МИС клиники — [20-mis-integrations.md](20-mis-integrations.md).
Сейчас работает только с симулятором; без `MIS_INTEGRATIONS=on` адресов нет
(`404`).

### POST /api/integrations/:id/webhook

[integrations.js](../backend/api/integrations.js). Запрос приходит от
сервера МИС, а не из браузера: вместо проверки `Origin` — подпись, её
проверяет адаптер этой МИС. `:id` — `[a-z][a-z0-9-]{1,39}`. Сырое тело — до
64 КБ, 120 запросов за 5 минут с адреса.

| Ответ | Когда |
|---|---|
| `200 {"ok": true, "duplicate": false}` | событие принято и применено |
| `200 {"ok": true, "duplicate": true}` | событие с этим id уже было — не применяется повторно |
| `400` | тело не прочитано или не разобрано |
| `401` | подпись не прошла |
| `404` | слой выключен, интеграции нет или она не принимает webhook |
| `405` | метод не `POST` |
| `413` | тело больше 64 КБ |
| `429` | лимит |

### Интеграции в админ-панели

| Метод и путь | Разрешение | Тело | Ответ |
|---|---|---|---|
| `GET /api/admin/integrations` | `integrations.view` | — | `{enabled, flags, integrations: [{id, clinicId, misType, title, enabled, status, running, secretSet, lastSyncAt, stats}]}`; слой выключен — `enabled: false` и пустой список |
| `GET /api/admin/integrations/:id` | `integrations.view` | — | то же и `config` (только origin адреса и возможности), `catalog` (сколько филиалов, врачей, услуг), последние 10 синхронизаций и 50 событий |
| `POST /api/admin/integrations/:id/test` | `integrations.manage` | `{}` | `{ok, ms, errorCode}` — лёгкий запрос к МИС |
| `POST /api/admin/integrations/:id/sync` | `integrations.manage` | `{}` | `{ok, counts, errorCode}`; интеграция не запущена — `409 not_running` |

Секрет не возвращается никогда: `secretSet` — задана ли переменная
окружения. Проверка, синхронизация и попытка без права пишутся в журнал
действий; слой выключен — подробности `404 disabled`.
