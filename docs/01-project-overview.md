# 01. Обзор проекта

## Назначение

МедКарта помогает жителю Казани найти, **куда обратиться**: врача нужного
профиля или медицинское учреждение — с учётом расписания, района, детского
приёма, программы ДМС, цены и реального времени в пути, — и построить до него
маршрут.

Способы задать запрос:

1. **Карта и фильтры** — классический поиск по справочнику с картой Leaflet.
2. **Ассистент** — запрос обычными словами («у ребёнка болит ухо, нужен лор
   по ДМС, не дальше 20 минут»). Ассистент превращает его в фильтры, маршрут
   или — в демо-режиме — в строгий подбор свободного времени для записи.
   Работает только после входа в личный кабинет.
3. **Лаборатории** (демо-режим) — корзина анализов и сравнение, где сдать её
   дешевле, быстрее или ближе, по полной стоимости визита
   ([19-laboratories.md](19-laboratories.md)). Анализы можно назвать и
   ассистенту.

Чего продукт **не делает** (это зафиксировано в коде и интерфейсе):

- не ставит диагнозы и не назначает лечение — классификатор жалоб выбирает
  только профиль врача ([symptoms.js](../backend/privacy/symptoms.js));
  при «красных флагах» ассистент советует звонить 103 или 112;
- не записывает в реальные клиники и лаборатории: запись в демо-режиме —
  симуляция внутри МедКарты ([bookingStore.js](../backend/demo/bookingStore.js),
  [labs/store.js](../backend/labs/store.js)), для реальных учреждений
  интерфейс ведёт на сайт клиники или Госуслуги
  ([booking.js](../frontend/src/booking.js)). Слой записи через МИС клиники
  написан, но проверен только на симуляторе
  ([20-mis-integrations.md](20-mis-integrations.md));
- не хранит текст запросов и описания жалоб. Планировщику внешней модели
  слова пользователя в режиме по умолчанию не уходят — только
  структурированное описание запроса, включая профиль врача. Исключение —
  триаж: текст жалобы после обезличивания (имена, контакты, места заменены
  метками) уходит модели, чтобы выбрать врача; `AI_SYMPTOM_TRIAGE=off`
  оставляет жалобы на сервере (подробно — [07-privacy.md](07-privacy.md)).

## Возможности и их статус

Статусы — см. [README](README.md). Ссылка «Код» указывает на главный модуль;
полная трассировка — в [traceability.md](traceability.md).

### Поиск и карта

| Возможность | Статус | Код | Примечание |
|---|---|---|---|
| Карта врачей и учреждений, кластеры, тёмная тема, мобильная вёрстка | Implemented | [App.jsx](../frontend/src/App.jsx) | Leaflet + `react-leaflet-cluster` |
| Фильтры: специальность, район, клиника, тип учреждения, форма собственности, «открыто сейчас», вечер, выходные, онлайн-запись, доступная среда, детский приём, «Мой ДМС», избранное, рейтинг, стаж, расстояние | Implemented | [App.jsx](../frontend/src/App.jsx), [SearchFilters.jsx](../frontend/src/SearchFilters.jsx) | состояние фильтров отражается в адресе страницы |
| Сортировки: по рекомендации, расстоянию, «сначала открытые», имени, клинике, цене | Implemented | [shared/contract.js](../shared/contract.js) (`SORT_MODES`), [App.jsx](../frontend/src/App.jsx) | «сначала дешевле» — когда в выдаче есть цены; «по рейтингу» и «по стажу» в списке появляются, только если их выбрал ассистент или ссылка |
| Фильтр «не дольше N минут в пути» по дорогам | Implemented | [travelTimes.js](../backend/api/travelTimes.js) | нужен граф дорог; пока сервер считает — оценка «≈» в браузере |
| Маршрут до 5 точек (машина, пешком, велосипед) | Implemented | [backend/routing/](../backend/routing/engine.js) | собственный движок; без графа — честный отказ, не прямая линия |
| Ссылки «Открыть в Яндекс Картах / 2ГИС» | Implemented | [externalMaps.js](../frontend/src/externalMaps.js) | координаты уходят в эти сервисы только по нажатию |
| «Мой ДМС»: программа и отметки покрытия | Implemented (данные — Demo) | [DmsPanel.jsx](../frontend/src/DmsPanel.jsx), [shared/dms.js](../shared/dms.js) | в репозитории только вымышленные программы «Демо-Страхования» |
| Обратная связь «Нашли, куда обратиться?» и «Данные неверны» | Implemented | [FeedbackWidgets.jsx](../frontend/src/FeedbackWidgets.jsx) | только готовые варианты, без свободного текста |

### Ассистент

| Возможность | Статус | Код | Примечание |
|---|---|---|---|
| Privacy Gateway: детекторы ПДн, entity linking, токенизация, классификатор жалоб | Implemented | [gateway.js](../backend/privacy/gateway.js) | правила и словари, не ML-модель |
| Внешняя модель как планировщик (JSON-план по схеме) | Implemented, включается конфигурацией | [planner/client.js](../backend/planner/client.js) | без ключа работает локальный планировщик |
| Локальный детерминированный планировщик | Implemented | [localPlanner.js](../backend/planner/localPlanner.js) | обязательный путь fail-closed |
| Контекст диалога (до 20 реплик пользователя), сброс словами и кнопкой | Implemented | [gateway.js](../backend/privacy/gateway.js), [services/ai.js](../frontend/src/services/ai.js) | |
| Уточняющие вопросы (утро/вечер, «следующая пятница», профиль, программа ДМС, точка отправления) | Implemented | [bookingConstraints.js](../backend/privacy/bookingConstraints.js), [chatBridge.js](../backend/demo/chatBridge.js) | в основном для демо-записи |
| «Три лучших варианта» под ответом | Implemented | [bestPicks.js](../frontend/src/bestPicks.js) | отбор в браузере |
| Экстренные «красные флаги» → 103/112 | Implemented | [symptoms.js](../backend/privacy/symptoms.js) | список правил, не медицинская экспертиза |
| Предупреждение о персональных данных в реплике (красное блокирует, жёлтое вырезает) | Implemented | [piiNotice.js](../backend/privacy/piiNotice.js), [PiiNotice.jsx](../frontend/src/PiiNotice.jsx) | [06-ai-assistant.md](06-ai-assistant.md) |
| Анализы в чате: корзина и условия, подбор лаборатории | Implemented (на демо-данных) | [labs/assistant.js](../backend/labs/assistant.js) | модель — только для названий вне каталога |
| Ассистент только после входа | Implemented | [chatAccess.js](../backend/api/chatAccess.js) | настройка админ-панели, `CHAT_REQUIRES_ACCOUNT` |
| Цепочка резервных провайдеров модели | Partially Implemented | [planner/client.js](../backend/planner/client.js) (`createFallbackPlanner`) | функция есть, в сборке конвейера не используется |
| Локальная LLM вместо внешней | Planned | `internal-docs/privacy-architecture.md`, раздел 11 | |

### Демо-режим (`DEMO_DATA=on`)

| Возможность | Статус | Код |
|---|---|---|
| Вымышленные и реальные частные клиники с вымышленными врачами, ценами, расписанием | Demo | [generator.js](../backend/demo/generator.js), [data/demo/](../data/demo/index.js) |
| Строгий подбор свободного времени по всем условиям запроса | Demo | [search.js](../backend/demo/search.js) |
| Удержание слота, запись, отмена, «Мои демо-записи» | Demo | [bookingStore.js](../backend/demo/bookingStore.js), [BookingDialog.jsx](../frontend/src/BookingDialog.jsx) |
| Демо-аккаунты без пароля | Demo | [accounts/service.js](../backend/accounts/service.js) |
| Скрытие государственных клиник в демо | Implemented | [flags.js](../backend/demo/flags.js) |
| Раздел «Лаборатории»: 6 вымышленных лабораторий, 24 филиала в точках настоящих пунктов OSM, 76 исследований, подбор корзины, запись и отмена | Demo | [labs/](../backend/labs/service.js), [LabsPage.jsx](../frontend/src/labs/LabsPage.jsx) |
| Запись через МИС клиники | Partially Implemented / Mock — только симулятор | [booking/mis/](../backend/booking/mis/core.js) |

### Аккаунты, данные, эксплуатация

| Возможность | Статус | Код | Примечание |
|---|---|---|---|
| Личный кабинет: вход, программа ДМС, избранное, удаление аккаунта | Implemented | [api/account.js](../backend/api/account.js) | SQLite через `node:sqlite` (Node 22.13+) |
| Профиль `/profile`: фото, имя, смена пароля, свои сессии и история входов | Implemented | [api/me.js](../backend/api/me.js), [ProfilePage.jsx](../frontend/src/profile/ProfilePage.jsx) | |
| Роли (пользователь, модератор, администратор, суперадминистратор) и разрешения | Implemented | [rbac.js](../backend/accounts/rbac.js) | проверяются на сервере |
| Админ-панель `/admin`: дашборд, пользователи, блокировки, роли, сессии, журнал действий, мониторинг, настройки, статистика, обращения по ПДн, лаборатории, интеграции | Implemented | [api/admin.js](../backend/api/admin.js), [admin/](../frontend/src/admin/AdminApp.jsx) | `internal-docs/accounts.md` |
| Второй фактор (приложение-аутентификатор, ключи доступа, резервные коды); для сотрудников обязателен | Implemented | [mfa.js](../backend/accounts/mfa.js) | |
| Регистрация по email | Implemented, закрыта по умолчанию | [registration.js](../backend/accounts/registration.js) | `REGISTRATION_MODE=invite_only`: аккаунты — по приглашению; открыть можно только с настроенной почтой и `OPERATOR_NOTIFIED=on` |
| Документы для пользователей, журнал согласий, «Мои данные», обращения субъекта ПДн | Implemented | [api/privacy.js](../backend/api/privacy.js), [legal/](../legal/manifest.json) | юридическая оценка — вне кода |
| Продуктовая аналитика без ПДн и отчёт по поискам | Implemented | [api/events.js](../backend/api/events.js), [report.js](../backend/analytics/report.js) | |
| Сборщик данных частных клиник с ручной проверкой | Partially Implemented | [tools/data/](../tools/data/collector.js) | конвейер работает, но в `data/sources.json` только два демо-источника, `data/private/catalog.json` пуст |
| Проверка госврачей на сайтах учреждений | Partially Implemented | [data-verify.mjs](../scripts/data-verify.mjs) | скрипт есть; в коммите `data/verification.json` без результатов |
| Метрики конвейера | Partially Implemented | [metrics.js](../backend/observability/metrics.js) | собираются в памяти процесса; видны в разделе «Система» админ-панели, наружу не отдаются |
| Проверка здоровья и готовности для мониторинга | Implemented | [health.js](../backend/api/health.js) | `/api/health`; `/api/health/ready` — с `MONITOR_TOKEN` |
| Зашифрованные резервные копии всех баз | Implemented | [ops/backup.js](../backend/ops/backup.js) | `npm run backup`, ключ `BACKUP_ENCRYPTION_KEY` |
| Локальный поиск имён нейросетью (NER) поверх правил | Implemented, выключен | [nerClient.js](../backend/privacy/nerClient.js), [services/pii-ner/](../services/pii-ner/README.md) | `PII_NER=on` и отдельный процесс |
| Хранилище токенов в Upstash Redis | Implemented, не проверено в аудите | [tokenVault.js](../backend/storage/tokenVault.js) | по умолчанию — память процесса |
| Провайдер маршрутизации OSRM | Implemented, выключен | [executor/routing.js](../backend/executor/routing.js) | передаёт координаты третьей стороне; только явным флагом |
| PostgreSQL для аккаунтов | Planned | `internal-docs/accounts.md` | |
| Лимиты частоты во внешнем хранилище | Planned | [SECURITY.md](../SECURITY.md), раздел 7 | сейчас — память процесса |

## Технологический стек

| Слой | Технологии | Источник |
|---|---|---|
| Сервер | Node.js, ES-модули, `node:http`; **без npm-зависимостей в рантайме** | [package.json](../package.json), [backend/server.js](../backend/server.js) |
| Хранилища | `node:sqlite` (кабинет, статистика, демо-запись, лаборатории, журнал интеграций), файлы JSON Lines (аналитика), память процесса (токены, лимиты, кеши) | [sqliteStore.js](../backend/accounts/sqliteStore.js), [eventStore.js](../backend/analytics/eventStore.js) |
| Маршрутизация | собственный движок на типизированных массивах, граф из OpenStreetMap | [backend/routing/](../backend/routing/astar.js) |
| Интерфейс | React 19, Vite 8, Tailwind CSS 4, Leaflet 1.9, React-Leaflet 5, lucide-react | [package.json](../package.json) |
| Внешняя модель | OpenAI-совместимый `chat/completions` с `response_format: json_schema` | [planner/client.js](../backend/planner/client.js) |
| Тесты и качество | `node:test`, ESLint 9 (flat config), Playwright (Chromium) для сквозных проверок | [package.json](../package.json), [eslint.config.js](../eslint.config.js) |

Версии Node: `engines` — `>=22.13.0`; `.nvmrc` — `22`. Кабинет и демо-запись
требуют `node:sqlite` без флага, то есть Node **22.13+**. На более старом Node
они выключаются сами, а вместе с кабинетом недоступен и ассистент (он только
для вошедших), поэтому такие версии в `engines` не заявлены
(`internal-docs/accounts.md`, `internal-docs/demo.md`).

Значения по умолчанию для внешней модели заданы в коде
([pipeline.js](../backend/pipeline.js)): адрес
`https://modelhub.my/v1/chat/completions`, модель `gpt-5.4-mini`. Без ключа
(`OPENROUTER_API_KEY` или `AI_API_KEY`) запросы к модели не выполняются.

## Режимы работы и деградация

Приложение спроектировано так, чтобы отсутствие внешних ресурсов не ломало
основной сценарий, а честно сужало его.

| Условие | Что происходит | Где в коде |
|---|---|---|
| Нет ключа модели или исчерпан бюджет вызовов | ассистент отвечает по локальному плану | [pipeline.js](../backend/pipeline.js) |
| Ответ модели не прошёл валидацию или Policy Engine | один раз заменяется локальным планом | [pipeline.js](../backend/pipeline.js) |
| Нет файла графа дорог | `/api/route` и `/api/travel-times` отвечают `503 routing_graph_unavailable`; выбор «ближайшего» в ассистенте — по прямой; строгий подбор с ограничением времени в пути — статус `unavailable` | [api/route.js](../backend/api/route.js), [executor/routing.js](../backend/executor/routing.js), [demo/search.js](../backend/demo/search.js) |
| Node без `node:sqlite` | кабинет, демо-запись и лаборатории выключены, остальное работает | [api/account.js](../backend/api/account.js), [api/demoBooking.js](../backend/api/demoBooking.js), [labs/service.js](../backend/labs/service.js) |
| `DEMO_DATA` не задан | демо-набор, демо-запись и лаборатории выключены | [demo/flags.js](../backend/demo/flags.js) |
| МИС клиники не отвечает | её слоты не показываются, подбор работает на остальных; запись с неизвестным исходом — «статус уточняется» до сверки | [mis/router.js](../backend/booking/mis/router.js), [mis/connector.js](../backend/booking/mis/connector.js) |

## Данные

- Учреждения — снимок OpenStreetMap (лицензия ODbL), 487 записей в
  [data/facilities.js](../data/facilities.js) (131 с признаком
  «Государственная», 356 — «Частная»; признак выставлен эвристикой и
  скриптом [reclassify-facility-ownership.mjs](../scripts/reclassify-facility-ownership.mjs)).
- Врачи — публичный срез [data/doctors.js](../data/doctors.js) (6 записей).
  Полная база `data/doctors.full.js` в git не хранится; при сборке она
  подменяет публичный срез ([vite.config.js](../vite.config.js)). На машине
  разработчика в ней 681 запись (подсчитано при аудите), её содержимое в
  документации не описывается.
- Демо-набор — 19 клиник (12 вымышленных и 7 реальных частных), 27 филиалов,
  118 вымышленных врачей, 16 специальностей, 38 услуг, 314 цен, 3 программы
  ДМС ([data/demo/generated.js](../data/demo/generated.js), подсчитано скриптом
  на `ed74709`).
- Демо-лаборатории — 6 лабораторий, 24 филиала, 76 исследований, 1600
  предложений «филиал × исследование»
  ([labs/catalog.js](../backend/labs/catalog.js)).

Подробно — [10-medical-search-and-data.md](10-medical-search-and-data.md) и
[13-data-model.md](13-data-model.md).

## Авторы и права

- Правообладатель — «МедКарта», все права защищены: код распространяется
  **без открытой лицензии**, использование требует разрешения правообладателя
  ([LICENSE](../LICENSE), `"license": "UNLICENSED"` в `package.json`).
- Команда — тот же состав, что в разделе «Команда МедКарта» в README
  репозитория:
  - **Варвара Демахина** — Co-founder, Business & Medical Development:
    инициатор проекта, медицинское направление, взаимодействие с клиниками и
    партнёрами;
  - **Максим Меркушев** — Co-founder, Tech Lead: архитектура, разработка
    frontend и backend, ИИ-ассистент, маршрутизация, техническая
    инфраструктура и документация.
