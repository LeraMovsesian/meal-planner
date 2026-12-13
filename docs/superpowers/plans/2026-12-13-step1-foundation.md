# Шаг 1 «Фундамент» — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Рабочий проект Next.js + PostgreSQL со схемой каталога (магазины, продукты, упаковки, цены, рецепты, настройки), доменной логикой цен и вывода свойств рецепта и админкой под паролем, где всё это можно завести и править.

**Architecture:** Один Next.js (App Router) проект. Доступ к БД через Drizzle ORM (драйвер `postgres`), миграции drizzle-kit. Чистая доменная логика (цены, КБЖУ рецепта, совместимость с типами питания, автопроверка) — в `src/domain/`, без БД и UI, покрыта unit-тестами. Запросы к БД — в `src/db/queries/`, покрыты интеграционными тестами на отдельной тестовой БД. Админка — серверные компоненты + server actions в `src/app/admin/`, защита одним паролем через подписанную cookie и middleware.

**Tech Stack:** Node 22, Next.js 15, React 19, TypeScript (strict), Drizzle ORM + drizzle-kit, `postgres` (postgres-js), PostgreSQL 16 (локально, `/usr/lib/postgresql/16`), Vitest, Zod (валидация форм), Playwright (дымовая проверка админки, уже установлен в среде).

**Spec:** `/home/user/meal planner/docs/design.md` (§4, §6, §7 «Админка», §10 «Проверка», §11). Таблицы пользователей и рационов (`user_profile`, `plan`) в этот шаг **не входят** — появятся в шаге 3 вместе с генератором.

## Global Constraints

- Корень проекта: `/home/user/meal planner` (в пути пробел — всегда в кавычках). Имя npm-пакета: `meal-planner-kg`.
- Валюта — сом, цены хранятся целыми числами (`integer`), округление `Math.round`.
- Интерфейс админки — на русском.
- Админка: один пароль из `ADMIN_PASSWORD`, cookie подписывается `SESSION_SECRET` (HMAC-SHA256), cookie `admin_session`, httpOnly, sameSite=lax, срок 30 дней.
- Граммы в рецепте — **сырой вес съедобной части на 1 стандартную порцию**. Вес покупки = граммы / `edibleShare`. КБЖУ считается от граммов рецепта.
- Перечни (точные значения, используются везде):
  - Магазины (seed): `globus` Глобус, `alma` Алма, `narodny` Народный, `spar` SPAR, `azia` Азия, `azbuka` Азбука — коэффициент 1.0 у всех до калибровки в шаге 2.
  - Аллергены: `nuts` орехи, `gluten` глютен, `lactose` лактоза, `peanut` арахис, `seafood` морепродукты, `eggs` яйца, `honey` мёд, `soy` соя, `fish` рыба, `citrus` цитрусовые, `sesame` кунжут.
  - «Не люблю»: `mushrooms` грибы, `onion` лук, `garlic` чеснок, `olives` оливки, `eggplant` баклажаны, `cilantro` кинза, `spicy` острое, `sugar` сахар, `pork` свинина, `red_meat` красное мясо, `caffeine` кофеин, `tofu` тофу.
  - Техника: `stove` плита, `oven` духовка, `micro` микроволновка, `multicooker` мультиварка, `airfryer` аэрогриль, `blender` блендер, `steamer` пароварка, `grillpan` сковорода-гриль, `kazan` казан.
  - Тип питания: `omni` всеядный, `halal` халяль, `pescatarian` пескетарианец, `vegetarian` вегетарианец, `vegan` веган.
  - Приёмы пищи: `breakfast`, `lunch`, `dinner`, `snack`.
  - Отделы: `meat` мясо и птица, `fish` рыба и морепродукты, `dairy` молочное и яйца, `vegetables` овощи и зелень, `fruits` фрукты и ягоды, `grocery` бакалея, `bakery` хлеб, `frozen` заморозка, `spices` специи и соусы, `other` прочее.
  - Происхождение продукта (`origin`): `meat`, `poultry`, `fish`, `seafood`, `dairy`, `egg`, `honey`, `plant`.
  - Единица: `g`, `ml`, `pcs`.

## Review Focus

1. Продукт без КБЖУ или с `edibleShare` = 0 в рецепте → вывод КБЖУ не даёт `NaN`/`Infinity`, автопроверка возвращает понятную ошибку. (Тест в Task 4.)
2. Нет ни цены магазина, ни базовой цены → `resolvePrice` возвращает `null`, а не 0 (иначе «самый дешёвый» магазин окажется бесплатным). (Тест в Task 3.)
3. Удаление продукта, который используется в рецептах → отказ с сообщением «Используется в рецептах: …», без каскадного удаления. (Тест в Task 7.)
4. Ввод чисел в формах через запятую («1,5», «1 250») → читается как 1.5 и 1250. (Тест в Task 6.)
5. Неверный пароль или подделанная cookie → доступ к `/admin` закрыт, сравнение подписи — постоянное по времени. (Тест в Task 5.)

---

### Task 1: Каркас проекта и тестовый контур

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.env.example`, `.gitignore`, `src/app/layout.tsx`, `src/app/page.tsx`, `scripts/db-local.sh`, `tests/smoke.test.ts`, `README.md`

**Interfaces:**
- Produces: npm-скрипты `dev`, `build`, `test` (vitest run), `db:up`, `db:generate`, `db:migrate`, `db:seed`; переменные окружения `DATABASE_URL`, `TEST_DATABASE_URL`, `ADMIN_PASSWORD`, `SESSION_SECRET`.

- [ ] **Step 1:** `git init` в корне проекта, ветка `main`. Создать Next.js проект через `npx create-next-app@15 meal-planner-kg --ts --app --src-dir --eslint --no-tailwind --import-alias "@/*"` во временной папке scratchpad и перенести файлы в корень (из-за пробела в имени папки create-next-app напрямую не работает). `docs/` не трогать.
- [ ] **Step 2:** Установить `drizzle-orm postgres zod` и dev: `drizzle-kit vitest @vitest/coverage-v8 tsx dotenv`.
- [ ] **Step 3:** `scripts/db-local.sh` — поднимает локальный PostgreSQL 16 в `./.pgdata` (initdb при первом запуске, `pg_ctl start` на порту 5433), создаёт БД `meal_planner` и `meal_planner_test`. Идемпотентен. `.pgdata` в `.gitignore`.
- [ ] **Step 4:** Написать `tests/smoke.test.ts`: `expect(1 + 1).toBe(2)` и проверка, что `process.env.TEST_DATABASE_URL` задан (vitest грузит `.env.test`).
- [ ] **Step 5:** Run: `npm run db:up && npm test` — Expected: 2 passed. Run: `npm run build` — Expected: успешная сборка.
- [ ] **Step 6:** `src/app/page.tsx` — временная заглушка «Meal Planner KG — в разработке» со ссылкой на `/admin`. README: как поднять БД, запустить, прогнать тесты.
- [ ] **Step 7:** Commit `chore: scaffold Next.js project with Postgres and Vitest`.

### Task 2: Схема БД и миграции

**Files:**
- Create: `src/db/schema.ts`, `src/db/client.ts`, `src/db/enums.ts`, `drizzle.config.ts`, `drizzle/` (сгенерированные миграции), `tests/db/helpers.ts`, `tests/db/schema.test.ts`

**Interfaces:**
- Produces:
  - `src/db/enums.ts`: `ALLERGENS`, `DISLIKES`, `EQUIPMENT`, `DIETS`, `MEAL_TYPES`, `DEPARTMENTS`, `ORIGINS`, `UNITS` — `as const` массивы кодов из Global Constraints + `LABELS: Record<код, русское название>`; типы `Allergen`, `Dislike`, `Equipment`, `Diet`, `MealType`, `Department`, `Origin`, `Unit`.
  - `src/db/client.ts`: `getDb(url?: string)` → Drizzle-инстанс; `db` по умолчанию из `DATABASE_URL`.
  - `tests/db/helpers.ts`: `setupTestDb(): Promise<Db>` (накатывает миграции на `TEST_DATABASE_URL`), `resetTestDb(db)` (TRUNCATE всех таблиц RESTART IDENTITY CASCADE).
  - Таблицы (`src/db/schema.ts`):
    - `stores`: `id` serial, `code` text unique, `name` text, `priceMultiplier` numeric(4,2) default 1.00, `sortOrder` int, `active` bool default true.
    - `products`: `id` serial, `name` text unique, `department` enum, `unit` enum, `kcal`/`protein`/`fat`/`carbs`/`fiber` numeric(6,2) на 100 г/мл (nullable — пустое = «нет данных»), `gramsPerPiece` numeric(7,2) nullable, `edibleShare` numeric(3,2) default 1.00, `origin` enum, `allergens` text[] , `dislikeTags` text[], `containsPork` bool, `containsAlcohol` bool, `pregnancyUnsafe` bool, `isStaple` bool, `nutritionSource` text, `updatedAt` timestamptz.
    - `packages`: `id` serial, `productId` fk→products (restrict), `label` text («пачка 900 г»), `amount` numeric(8,2) (в единицах продукта), `isLoose` bool (на развес), `step` numeric(6,2) nullable (шаг развеса, напр. 100 г).
    - `prices`: `id` serial, `packageId` fk→packages (cascade), `storeId` fk→stores nullable (null = базовая цена), `priceSom` integer, `updatedAt` timestamptz; unique (`packageId`, `storeId`) с NULLS NOT DISTINCT.
    - `recipes`: `id` serial, `name` text, `cuisine` text, `mealTypes` text[], `servings` int (стандартных порций в рецепте), `cookedYieldGrams` int, `activeMinutes` int, `totalMinutes` int, `equipmentAll` text[], `equipmentAny` text[], `kidFriendly` bool, `kidMinAge` int nullable, `fridgeDays` int, `freezable` bool, `reheat` text, `photoUrl` text nullable, `sourceUrl` text, `enabled` bool default true, `checkStatus` text (`ok`|`errors`), `checkErrors` text[], `updatedAt` timestamptz.
    - `recipeIngredients`: `id` serial, `recipeId` fk (cascade), `productId` fk (restrict), `gramsPerServing` numeric(7,2), `optional` bool, `note` text, `sortOrder` int.
    - `recipeSteps`: `id` serial, `recipeId` fk (cascade), `position` int, `text` text.
    - `settings`: `key` text pk, `value` jsonb. Ключи: `promoBanner` `{enabled:boolean,title:string,text:string,badge:string}`, `childCoefficients` `{ "1-3":0.4,"4-6":0.55,"7-10":0.7,"11-14":0.85,"15+":1 }`.

- [ ] **Step 1: Написать падающий тест** `tests/db/schema.test.ts`:
  - `inserts store, product, package and base+store prices` — вставка и чтение, `priceSom` возвращается числом.
  - `rejects second base price for same package` — вторая цена с `storeId=null` для того же пакета → ошибка уникальности.
  - `blocks deleting product used in recipe` — удаление продукта с ингредиентом рецепта → ошибка FK.
- [ ] **Step 2:** Run: `npx vitest run tests/db/schema.test.ts` — Expected: FAIL (нет схемы).
- [ ] **Step 3:** Реализовать `enums.ts`, `schema.ts`, `client.ts`, `drizzle.config.ts`; `npm run db:generate` создаёт миграцию; numeric-поля читаются как `number` (mode `number`).
- [ ] **Step 4:** Run: `npm run db:migrate && npx vitest run tests/db/schema.test.ts` — Expected: 3 passed.
- [ ] **Step 5:** Commit `feat(db): catalog schema and migrations`.

### Task 3: Цены — `resolvePrice` и `cheapestOffer`

**Files:**
- Create: `src/domain/pricing.ts`, `tests/domain/pricing.test.ts`

**Interfaces:**
- Produces:
  - `type PriceRow = { packageId: number; storeId: number | null; priceSom: number; updatedAt: Date }`
  - `type StoreRef = { id: number; code: string; priceMultiplier: number }`
  - `resolvePrice(packageId: number, store: StoreRef, rows: PriceRow[]): { priceSom: number; source: 'store' | 'base' } | null` — своя цена магазина, иначе `Math.round(base × multiplier)`, иначе `null`.
  - `cheapestOffer(packageId: number, stores: StoreRef[], rows: PriceRow[]): { store: StoreRef; priceSom: number; source: 'store' | 'base' } | null` — минимум по магазинам; при равной цене — первый по порядку массива.
  - `isStale(updatedAt: Date, now: Date): boolean` — старше 30 дней.

- [ ] **Step 1: Написать падающие тесты:**
  - `uses store price when present` — base 100, Глобус своя 120 → 120, source `store`.
  - `falls back to base times multiplier` — base 100, multiplier 1.08 → 108, source `base`.
  - `returns null when no store and no base price` → `null` (Review Focus 2).
  - `cheapestOffer picks min and ignores stores without price` — 3 магазина, у одного нет цены → выбран самый дешёвый из двух.
  - `isStale true at 31 days, false at 30`.
- [ ] **Step 2:** Run: `npx vitest run tests/domain/pricing.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Реализовать функции в `src/domain/pricing.ts`.
- [ ] **Step 4:** Run тот же — Expected: 5 passed.
- [ ] **Step 5:** Commit `feat(domain): price resolution`.

### Task 4: Свойства рецепта — КБЖУ, совместимость, автопроверка

**Files:**
- Create: `src/domain/recipe.ts`, `tests/domain/recipe.test.ts`

**Interfaces:**
- Consumes: типы из `src/db/enums.ts`.
- Produces:
  - `type ProductFacts = { id: number; name: string; unit: Unit; kcal: number|null; protein: number|null; fat: number|null; carbs: number|null; fiber: number|null; gramsPerPiece: number|null; edibleShare: number; origin: Origin; allergens: Allergen[]; dislikeTags: Dislike[]; containsPork: boolean; containsAlcohol: boolean; pregnancyUnsafe: boolean; isStaple: boolean; hasAnyPrice: boolean }`
  - `type IngredientInput = { product: ProductFacts; gramsPerServing: number; optional: boolean }`
  - `type RecipeInput = { name: string; mealTypes: MealType[]; servings: number; cookedYieldGrams: number; equipmentAll: Equipment[]; equipmentAny: Equipment[]; steps: string[]; ingredients: IngredientInput[] }`
  - `nutritionPerServing(ings: IngredientInput[]): { kcal: number; protein: number; fat: number; carbs: number; fiber: number }` — сумма `grams × value / 100` по обязательным ингредиентам, округление до 1 знака; продукт без данных даёт 0 (ошибку ловит проверка).
  - `deriveTags(ings: IngredientInput[]): { diets: Diet[]; allergens: Allergen[]; dislikes: Dislike[]; pregnancySafe: boolean }`. Правила по `origin` всех ингредиентов (включая необязательные):
    - `vegan`: все `plant`;
    - `vegetarian`: нет `meat|poultry|fish|seafood`;
    - `pescatarian`: нет `meat|poultry`;
    - `halal`: ни у одного нет `containsPork`/`containsAlcohol`;
    - `omni`: всегда.
    - `allergens`/`dislikes`: объединение; `origin=meat` добавляет `red_meat`, `containsPork` добавляет `pork`.
  - `checkRecipe(r: RecipeInput): string[]` — пустой массив = ок. Ошибки (тексты на русском):
    - «Нет ингредиентов»;
    - «Нет шагов»;
    - «Не указан приём пищи»;
    - «Нет КБЖУ у продукта: X»;
    - «Нет цены у продукта: X»;
    - «Доля съедобной части 0 у продукта: X»;
    - «Калорийность порции N ккал вне диапазона» (диапазоны: breakfast 150–700, lunch/dinner 250–1000, snack 50–400; если несколько типов — подходит хотя бы один);
    - «Ингредиент X: N г на порцию — нереалистично» (>600 г или <0.5 г, кроме `isStaple`);
    - «Техника не указана»;
    - «Выход готового блюда не указан».

- [ ] **Step 1: Написать падающие тесты** (фикстуры-продукты: говядина `meat`, рис `plant`, лук `plant` с `dislikeTags:['onion']`, свиная колбаса `meat`+`containsPork`, творог `dairy`+`lactose`, мёд `honey`+`honey`, лосось `fish`+`fish`+`pregnancyUnsafe:false`):
  - `nutrition sums ingredients per serving` — говядина 150 г (kcal 187) + рис 70 г (kcal 344) → kcal 521.3.
  - `optional ingredients excluded from nutrition`.
  - `plov with beef is omni+halal, not vegetarian, has red_meat`.
  - `pork sausage breaks halal and adds pork dislike`.
  - `honey dish is vegetarian but not vegan`.
  - `salmon dish is pescatarian, not vegetarian`.
  - `check flags missing nutrition and zero edible share without NaN` (Review Focus 1) — `nutritionPerServing` возвращает конечные числа, `checkRecipe` содержит обе ошибки.
  - `check flags kcal out of range for breakfast` — 900 ккал завтрак → ошибка с «вне диапазона».
  - `valid recipe passes check` → `[]`.
- [ ] **Step 2:** Run: `npx vitest run tests/domain/recipe.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Реализовать `src/domain/recipe.ts`.
- [ ] **Step 4:** Run — Expected: 9 passed.
- [ ] **Step 5:** Commit `feat(domain): recipe nutrition, diet tags and auto-check`.

### Task 5: Вход в админку

**Files:**
- Create: `src/lib/admin-session.ts`, `src/middleware.ts`, `src/app/admin/login/page.tsx`, `src/app/admin/login/actions.ts`, `src/app/admin/layout.tsx`, `tests/lib/admin-session.test.ts`

**Interfaces:**
- Produces:
  - `signSession(issuedAt: number, secret: string): string` → `"<issuedAt>.<hmacHex>"`.
  - `verifySession(token: string | undefined, secret: string, now: number): boolean` — подпись верна (`crypto.timingSafeEqual`) и не старше 30 дней.
  - `checkPassword(input: string, expected: string): boolean` — сравнение постоянным временем (через HMAC-хеши обеих строк).
  - Middleware: всё под `/admin` кроме `/admin/login` без валидной cookie → redirect на `/admin/login`. Middleware работает в Edge runtime → подпись через Web Crypto (`crypto.subtle`), поэтому `signSession`/`verifySession` асинхронные: `Promise<string>` / `Promise<boolean>`.
  - `src/app/admin/layout.tsx`: шапка с навигацией «Магазины · Продукты · Цены · Рецепты · Настройки · Выйти».

- [ ] **Step 1: Написать падающие тесты:**
  - `valid token verifies`.
  - `tampered token rejected` — изменён один символ подписи → `false` (Review Focus 5).
  - `expired token rejected` — issuedAt 31 день назад → `false`.
  - `missing token rejected`.
  - `checkPassword true only for exact match`.
- [ ] **Step 2:** Run: `npx vitest run tests/lib/admin-session.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Реализовать сессию, middleware, страницу входа (поле пароля, кнопка «Войти», ошибка «Неверный пароль»), action выхода.
- [ ] **Step 4:** Run — Expected: 5 passed.
- [ ] **Step 5:** Commit `feat(admin): password login`.

### Task 6: Магазины и настройки в админке

**Files:**
- Create: `src/lib/parse-number.ts`, `src/db/queries/stores.ts`, `src/db/queries/settings.ts`, `src/app/admin/stores/page.tsx`, `src/app/admin/stores/actions.ts`, `src/app/admin/settings/page.tsx`, `src/app/admin/settings/actions.ts`, `tests/lib/parse-number.test.ts`, `tests/db/stores-settings.test.ts`

**Interfaces:**
- Produces:
  - `parseNumber(input: string): number | null` — убирает пробелы (включая неразрывные), заменяет `,` на `.`; невалидное → `null`.
  - `listStores(db): Promise<Store[]>` (по `sortOrder`), `upsertStore(db, input: {id?: number; code: string; name: string; priceMultiplier: number; sortOrder: number; active: boolean}): Promise<Store>`.
  - `getSetting<K extends keyof Settings>(db, key: K): Promise<Settings[K]>` (возвращает значение по умолчанию из `src/db/queries/settings.ts`, если ключа нет), `setSetting(db, key, value): Promise<void>`. Тип `Settings` — по ключам из Task 2.

- [ ] **Step 1: Написать падающие тесты:**
  - `parseNumber("1,5") === 1.5`, `parseNumber("1 250") === 1250`, `parseNumber("1 250") === 1250`, `parseNumber("abc") === null`, `parseNumber("") === null` (Review Focus 4).
  - `upsertStore creates then updates multiplier`.
  - `getSetting returns defaults when missing; setSetting persists promoBanner`.
- [ ] **Step 2:** Run: `npx vitest run tests/lib/parse-number.test.ts tests/db/stores-settings.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Реализовать функции; страница «Магазины» — таблица с правкой названия, коэффициента, порядка, активности; страница «Настройки» — промо-баннер (вкл/выкл, бейдж, заголовок, текст) и коэффициенты детских порций. Формы валидируются Zod, числа — через `parseNumber`; ошибки показываются под полем.
- [ ] **Step 4:** Run — Expected: все passed.
- [ ] **Step 5:** Commit `feat(admin): stores and settings`.

### Task 7: Продукты, упаковки и цены в админке

**Files:**
- Create: `src/db/queries/products.ts`, `src/db/queries/prices.ts`, `src/app/admin/products/page.tsx`, `src/app/admin/products/[id]/page.tsx`, `src/app/admin/products/actions.ts`, `src/app/admin/prices/page.tsx`, `src/app/admin/prices/actions.ts`, `tests/db/products-prices.test.ts`

**Interfaces:**
- Consumes: `resolvePrice`, `isStale` (Task 3), `parseNumber` (Task 6), `LABELS` (Task 2).
- Produces:
  - `listProducts(db, filter?: { q?: string; department?: Department }): Promise<ProductListItem[]>` — с числом упаковок и флагом «есть цена».
  - `getProduct(db, id): Promise<ProductWithPackages | null>`; `saveProduct(db, input: ProductInput): Promise<number>`; `deleteProduct(db, id): Promise<{ ok: true } | { ok: false; usedIn: string[] }>` — если продукт в рецептах, не удаляет и возвращает названия рецептов.
  - `savePackage(db, input: PackageInput): Promise<number>`, `deletePackage(db, id)`.
  - `priceGrid(db): Promise<PriceGridRow[]>` — строка = упаковка; колонки = базовая цена + каждый активный магазин: `{ priceSom: number|null; source: 'store'|'base'|null; stale: boolean }`.
  - `setPrice(db, { packageId, storeId: number|null, priceSom: number|null }): Promise<void>` — `null` удаляет цену; обновляет `updatedAt`.
  - `getProductFacts(db, ids: number[]): Promise<ProductFacts[]>` — для Task 8 (с `hasAnyPrice`).

- [ ] **Step 1: Написать падающие тесты:**
  - `deleteProduct refuses when used in recipe and lists recipe names` (Review Focus 3).
  - `deleteProduct removes unused product with its packages`.
  - `priceGrid shows base-derived price and marks stale` — базовая 100, коэффициент 1.1, цена 40 дней назад → 110, source `base`, `stale: true`.
  - `setPrice with null removes store price`.
- [ ] **Step 2:** Run: `npx vitest run tests/db/products-prices.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Реализовать запросы и страницы:
  - список продуктов с поиском и фильтром по отделу;
  - карточка продукта — все поля из схемы, аллергены/«не люблю» чекбоксами, упаковки списком с добавлением/удалением;
  - страница «Цены» — таблица упаковка × магазин, ячейка редактируется на месте, цена от базы показывается серым, устаревшая подсвечена, фильтр «только устаревшие».
- [ ] **Step 4:** Run — Expected: 4 passed.
- [ ] **Step 5:** Commit `feat(admin): products, packages and price grid`.

### Task 8: Рецепты в админке

**Files:**
- Create: `src/db/queries/recipes.ts`, `src/app/admin/recipes/page.tsx`, `src/app/admin/recipes/[id]/page.tsx`, `src/app/admin/recipes/actions.ts`, `tests/db/recipes.test.ts`

**Interfaces:**
- Consumes: `nutritionPerServing`, `deriveTags`, `checkRecipe` (Task 4), `getProductFacts` (Task 7).
- Produces:
  - `saveRecipe(db, input: RecipeFormInput): Promise<number>` — сохраняет рецепт, ингредиенты и шаги в одной транзакции, затем пересчитывает проверку и пишет `checkStatus`/`checkErrors`.
  - `recheckRecipes(db, productId?: number): Promise<void>` — пересчёт проверки всех рецептов (или рецептов с этим продуктом); вызывается после сохранения продукта и цены.
  - `listRecipes(db, filter?: { q?: string; mealType?: MealType; status?: 'ok'|'errors'; enabled?: boolean }): Promise<RecipeListItem[]>` — с ккал на порцию и выведенными типами питания.
  - `getRecipeView(db, id): Promise<RecipeView | null>` — рецепт + ингредиенты + шаги + `nutrition` + `tags` + `errors`.
  - `setRecipeEnabled(db, id, enabled: boolean)`.

- [ ] **Step 1: Написать падающие тесты:**
  - `saveRecipe stores ingredients and steps and marks ok` — валидный плов → `checkStatus 'ok'`.
  - `saveRecipe marks errors when product lacks price`.
  - `recheckRecipes flips status after price added`.
  - `listRecipes filters by status and returns kcal`.
- [ ] **Step 2:** Run: `npx vitest run tests/db/recipes.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Реализовать запросы и страницы:
  - список: название, приёмы пищи, ккал/порция, типы питания значками, статус (✓ / ⚠ N ошибок), вкл/выкл, фильтры;
  - карточка: все поля схемы, ингредиенты — строки «продукт (поиск по названию) · г на порцию · необязательный · примечание» с сортировкой, шаги — нумерованный список;
  - справа живой итог: КБЖУ порции, выведенные типы питания, аллергены, ошибки проверки.
  - `saveProduct` и `setPrice` из Task 7 вызывают `recheckRecipes`.
- [ ] **Step 4:** Run — Expected: 4 passed.
- [ ] **Step 5:** Commit `feat(admin): recipes with live nutrition and checks`.

### Task 9: Стартовые данные и дымовая проверка

**Files:**
- Create: `scripts/seed.ts`, `tests/e2e/admin-smoke.mjs`

**Interfaces:**
- Consumes: все запросы Task 6–8.
- Produces: `npm run db:seed` — идемпотентно (по `code`/`name`) заводит 6 магазинов из Global Constraints, настройки по умолчанию, 12 демо-продуктов с КБЖУ, упаковками и базовыми ценами (говядина, курица, рис девзира, морковь жёлтая, лук, масло подсолнечное, соль, гречка, яйца 10 шт, молоко 1 л, творог, картофель) и 2 рецепта (плов с говядиной, гречка с курицей). Цены помечены в README как демонстрационные — реальные собираются в шаге 2.

- [ ] **Step 1:** Реализовать `scripts/seed.ts`.
- [ ] **Step 2:** Run: `npm run db:migrate && npm run db:seed && npm run db:seed` — Expected: без ошибок, повторный запуск не плодит дубли (проверить `SELECT count(*) FROM stores` = 6).
- [ ] **Step 3:** `tests/e2e/admin-smoke.mjs` (Playwright, `chromium.launch()`): `/admin` без cookie → редирект на логин; неверный пароль → «Неверный пароль»; верный → список рецептов содержит «Плов с говядиной» со статусом ✓; страница цен показывает 6 магазинов.
- [ ] **Step 4:** Run: `npm run build && (npm start &) && node tests/e2e/admin-smoke.mjs` — Expected: «admin smoke: OK». Остановить сервер по PID.
- [ ] **Step 5:** Run: `npm test` — Expected: все тесты проходят.
- [ ] **Step 6:** Commit `feat: seed data and admin smoke test`.
