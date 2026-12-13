# Meal Planner KG

Next.js 15 + PostgreSQL 16 + Drizzle ORM. Подробности — в `docs/design.md`.

## Запуск

```bash
npm install
cp .env.example .env      # задайте ADMIN_PASSWORD и SESSION_SECRET
npm run db:up             # локальный PostgreSQL 16 в ./.pgdata, порт 5433, БД meal_planner и meal_planner_test
npm run db:migrate        # применить миграции
npm run db:seed           # начальные данные (идемпотентно)
npm run dev               # http://localhost:3000, админка: /admin
```

`npm run db:up` идемпотентен. Каталог данных: `./.pgdata`; при запуске от root (postgres не работает от root) скрипт использует пользователя `postgres` и каталог `/var/lib/meal-planner-pg`. Переопределить: `PGDATA_DIR=/path npm run db:up`. Права на родительские каталоги проекта скрипт не меняет.

## Тесты

```bash
npm run db:up
npm test
```

Vitest читает `.env.test` (тестовая БД `meal_planner_test`).

## Стартовые данные

`npm run db:seed` идемпотентно (поиск по `code` / названию / паре «продукт + упаковка») заводит 6 магазинов (коэффициент 1.0), настройки по умолчанию (только если их нет), 12 демо-продуктов с КБЖУ, упаковками и базовыми ценами и 2 рецепта («Плов с говядиной», «Гречка с курицей»). После заливки скрипт проверяет, что оба рецепта имеют статус «ok», иначе завершается с ошибкой.

**Цены в seed — демонстрационные заглушки**, не реальные. Реальные цены собираются в шаге 2.

## Дымовая проверка админки (e2e)

Не входит в `npm test`. Нужны собранный проект и данные из seed:

```bash
npm run build && npx next start -p 3100 &
ADMIN_PASSWORD=... BASE_URL=http://localhost:3100 npm run test:e2e   # «admin smoke: OK»
```

## Сборка

```bash
npm run build
```
