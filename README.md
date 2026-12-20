# Calemday

Статическое приложение-календарь для `https://calem.supertable.day` (отдельный репозиторий, GitHub Pages). Код SuperTable не импортируется и не изменяется; общий только проект Supabase. Использованы пять оригинальных SVG из вложений и референс цветных тегов. Архитектура соответствует SuperTable: HTML, CSS, JavaScript ES modules без сборки.

## Запуск

Из этой папки: `npm run serve`, затем http://127.0.0.1:4173/ (локально сессия хранится в localStorage). Node нужен только для тестов; приложение запускается на обычном статическом хостинге. Не открывать через file://.

## Возможности и семантика

- Темы: «Выбрать тему» — четыре кружка: сине-сиреневая (по умолчанию, `calm-theme.css`), зелёная (исходная, без доп. файлов), светлая (`light-theme.css`) и тёмная (`dark-theme.css`). Выбор хранится в `calemday.theme`. Новая тема добавляется записью в `THEMES` в `prefs.js` и ссылкой `<link data-theme-sheet>` в index.html.
- Языки: русский и английский (`i18n.js`, словарь по русскому тексту). По умолчанию русский для стран СНГ (по часовому поясу и региону/языку браузера, без сторонних сервисов), английский для остальных. Кнопка EN/RU сохраняет выбор в `calemday.lang`, он важнее автоопределения.

- Главная для гостей (`landing.css`, блок `#landing-view`): первый экран с заголовком, кнопкой входа и картинкой `assets/landing-demo.jpg`, затем «Возможности» и «Тарифы». Кто вошёл (или чья сессия сохранена), сразу видит календарь. «Попробовать без входа» открывает локальный календарь до закрытия вкладки (`sessionStorage calemday.guest`).

- Три колонки месяцев на десктопе, общая закреплённая колонка чисел 1–31. Нативная горизонтальная прокрутка идёт от января за два года до выбранного до декабря через два года после выбранного. Текущий месяц центрируется при старте и по кнопке «Сегодня»; по краям виден контекст соседних месяцев. День недели отображается в окне события.
- Годы ±50 от текущего, «Сегодня», один месяц на мобильном и в минимализме.
- Независимые события, время начала и окончания в пределах дня, заметки, автоматические пастельные цвета без зелёного, ежедневные/еженедельные/ежемесячные/ежегодные повторы с необязательной конечной датой.
- Редактирование и удаление всей серии. Отдельные исключения из серии пока не поддерживаются. 29 февраля повторяется только в високосные годы; 31 число пропускает короткие месяцы.
- Дата и время — местные «плавающие», без пересчёта часового пояса. Отправки уведомлений нет.
- События локального режима сохраняются в `calemday.events.v1`; имя и минимализм также имеют собственные ключи. Локальные события не переносятся в аккаунт автоматически: в «Мой аккаунт» есть кнопка «Перенести в аккаунт события с этого устройства». Экспорт JSON доступен в аккаунте.
- Вход: отдельная страница `/calendar/#login` в стиле экрана входа SuperTable (почта, пароль с кнопкой «показать», «Назад», «Забыли пароль?», «Зарегистрироваться»), бренд Calemday. Тот же Supabase проект и те же email/password, что в SuperTable; на `*.supertable.day` сессия хранится в общем cookie `supertable-auth.N` (`shared-session.js`), локально в `calemday.auth.v1`. Вход через Google здесь не подключён: для него нужно добавить адрес `/calendar/` в Redirect URLs Supabase. Выход завершает общий вход в этом браузере (на всём `supertable.day`), но не отзывает сессии на других устройствах. Регистрация/восстановление ведут на существующий SuperTable.
- Тарифы: таблица `calemday.entitlements` и функция `calemday.has_bundle()`. Нет строки = бесплатный Calemday; `plan='bundle'` = «Calemday + SuperTable». Пользователь может только читать свой тариф; выдаёт его администратор (SQL Editor) или будущий платёжный вебхук с service_role ключом на сервере. Онлайн-оплата не подключена.

## Облако и развёртывание

Данные лежат в том же проекте Supabase, что и SuperTable, но в отдельной схеме `calemday`: таблицы `events` и `entitlements`, у обеих RLS (каждый видит только свои строки). Таблицы SuperTable не меняются. `config.js` содержит только публичный URL и publishable key, секретов нет. `cloudEnabled: true`: **до публикации сайта нужно выполнить SQL**, иначе после входа появится сообщение, что облако не подключено.

**Supabase (панель проекта SuperTable)**
1. SQL Editor → выполнить `supabase/migrations/20261211120000_calemday_schema.sql` один раз. Лучше сначала на тестовом проекте или ветке.
2. Project Settings → Data API → Exposed schemas → добавить `calemday` и сохранить.
3. Authentication → URL Configuration → Redirect URLs → добавить `https://calem.supertable.day/**` (нужно для будущих писем и Google-входа; вход паролем работает и без этого).
4. Выдать тариф вручную: `insert into calemday.entitlements(user_id,plan,valid_until) values ('<uuid>','bundle', now()+interval '30 days') on conflict (user_id) do update set plan=excluded.plan, valid_until=excluded.valid_until, updated_at=now();`

**GitHub и домен**
1. Создать репозиторий, загрузить содержимое этой папки (без `node_modules`, он в `.gitignore`) в ветку `main`.
2. Settings → Pages → Source: GitHub Actions. Workflow `.github/workflows/pages.yml` прогоняет тесты и публикует только runtime-файлы. Settings → Pages → Custom domain: `calem.supertable.day`, затем Enforce HTTPS.
3. У регистратора домена `supertable.day`: запись `CNAME`, имя `calem`, значение `<логин>.github.io`.

**Общий вход с SuperTable.** Calemday на `*.supertable.day` хранит сессию в cookie на домене `supertable.day`. SuperTable увидит этот вход только после того, как сам перейдёт на тот же `shared-session.js` и ключ `supertable-auth` (это изменение в коде SuperTable, вне этой папки). Пока этого не сделано, в каждом сайте вход отдельный, но с теми же почтой и паролем. Пускать ли в SuperTable по тарифу, решает SuperTable, вызывая `calemday.has_bundle()`.

Supabase SDK закреплён на 2.49.8, как в SuperTable. Доступ к CDN нужен только для входа/облака; локальный режим работает без него. Документация: https://supabase.com/docs/guides/api/using-custom-schemas и https://supabase.com/docs/guides/database/postgres/row-level-security .

## Проверки

`npm ci --ignore-scripts`, `npm run check`, `npm test`. Браузер: запустить локальный сервер и `node tests/browser.mjs`, `node tests/search.mjs`, `node tests/forward.mjs`, `node tests/fixed-layout.mjs`, `node tests/login.mjs`, `node tests/landing.mjs` (темы и языки тоже) (установленный Google Chrome). В `login.mjs` Supabase Auth и Data API подменяются в браузере (проверяется, что запросы идут в схему `calemday`), к реальному проекту ничего не уходит. Dev-зависимости закреплены в package-lock.json. CLI нужен лишь для создания миграций, не для runtime.

Локальная SQL-проверка в PGlite моделирует auth.uid(): изоляцию двух пользователей, запрет подмены user_id, запрет anon, insert/update/delete, чтение только своего тарифа, запрет выдать себе тариф, истёкший тариф. `shared-session.test.mjs` проверяет разбиение cookie на части до 4 КБ. Это не заменяет проверку реального Supabase Auth/Data API после согласованного развёртывания.

Исходная папка доступна, но не содержит .git. Отсутствие изменений вне calendar проверено SHA-256 по всем 142 исходным файлам.

Центральный поиск: месяцы пяти лет и события активного аккаунта/локального календаря по названию, заметке, дате и времени. Стрелки/Enter/Escape, ⌘K или Ctrl+K. Поиск повторяющейся серии открывает её исходное событие. Меню у нижней вкладки показывает текущий месяц первым, далее ближайшие по расстоянию месяцы.

## Тарифы и оплата через Finik

- Бесплатно: до 3 дел в один день (проверяет и база), 2 темы, годовой обзор под размытием с предложением, без вида «6 лет».
- Calemday, 1 194 сом за полгода: без лимита, 4 темы, годовой обзор; «6 лет» под предложением.
- Calemday + SuperTable, 2 300 сом за год (выгода 2 087 сом: 2 × 1 194 + 1 999 за год SuperTable − 2 300): 8 тем, все виды, заказы и регулярные платежи из SuperTable в календаре; продлевает доступ к SuperTable на год.
Каждая оплата добавляет свой срок к оставшемуся. Цены задаются в `calemday.finik_orders` и в `plan.js`.

Владелец (growfinansy@gmail.com) получает тариф Calemday + SuperTable без срока: выполнить `supabase/migrations/20261213130000_owner_lifetime.sql` (можно повторно).

Включение (один раз, после проверки):
1. Supabase → SQL Editor: выполнить `supabase/migrations/20261213120000_calemday_finik.sql`.
2. Развернуть функции из этой папки (секреты FINIK_* уже заданы в проекте для SuperTable):
   `supabase functions deploy calemday-checkout --no-verify-jwt --project-ref <ref>`
   `supabase functions deploy calemday-webhook --no-verify-jwt --project-ref <ref>`

## Управление через ИИ (MCP)

Пользователь подключает Calemday в своём Claude, ChatGPT, Cursor и т. п. и просит «добавь врача на вторник в 10:00». ИИ работает за счёт подписки пользователя; встроенного чата и расходов на токены у Calemday нет.

- Сервер: Edge Function `supabase/functions/calemday-mcp` (MCP Streamable HTTP без сессий). Адрес: `https://tdvlozjvrporsjuolqkf.supabase.co/functions/v1/calemday-mcp` (он же в `config.js → mcpUrl` и в карточке «Подключить к ИИ» в «Мой аккаунт»).
- Инструменты: `list_events` (период до 400 дней, повторы развёрнуты по дням, поиск по тексту), `create_event`, `update_event`, `delete_event` (изменение и удаление повторяющегося события относятся ко всей серии, как в приложении).
- Вход: OAuth 2.1 сервер Supabase Auth (те же почта и пароль, что в SuperTable). Функция сама проверяет токен и обращается к базе с токеном пользователя, поэтому RLS и лимит 3 дел в день действуют как в приложении. service_role ключ не используется.
- Страница согласия «Разрешить доступ?»: `oauth.html` + `oauth.js`. Логика сервера в `mcp.js` без зависимостей, тесты в `tests/mcp.test.mjs`.
- Стоимость: вызовы Edge Functions входят в лимиты Supabase (Free: 500 тыс. в месяц); OAuth-входы считаются в MAU того же пользователя.

Включение (один раз, после проверки):
1. Опубликовать сайт (workflow уже копирует `oauth.html` и `oauth.js`).
2. Supabase → Authentication → OAuth Server: включить OAuth 2.1 Server и **Allow Dynamic Client Registration** (Claude и ChatGPT регистрируются сами).
3. Там же Authorization Path. Supabase приклеивает его к Site URL (Authentication → URL Configuration):
   - Site URL `https://calem.supertable.day` → путь `/oauth.html`;
   - Site URL `https://supertable.day`, а папка calendar опубликована там же как `/calendar/` → путь `/calendar/oauth.html`;
   - иначе на supertable.day нужна страница-переадресация на `https://calem.supertable.day/oauth.html` с тем же `?authorization_id=…` (изменение в SuperTable).
4. `supabase functions deploy calemday-mcp --no-verify-jwt --project-ref tdvlozjvrporsjuolqkf`
5. Проверка: в Claude → Настройки → Коннекторы → «Добавить свой коннектор» → вставить адрес → войти → «Разрешить» → спросить «что у меня в календаре на этой неделе?».

Включение OAuth сервера затрагивает весь проект Supabase (и SuperTable), но само по себе ничего не меняет для существующих входов: оно лишь позволяет сторонним приложениям запрашивать доступ с согласия пользователя. Документация: https://supabase.com/docs/guides/auth/oauth-server/mcp-authentication .
