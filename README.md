# Meal Planner KG

Next.js 15 + PostgreSQL 16 + Drizzle ORM. Подробности — в `docs/design.md`.

## Запуск

```bash
npm install
cp .env.example .env      # задайте ADMIN_PASSWORD и SESSION_SECRET
npm run db:up             # локальный PostgreSQL 16 в ./.pgdata, порт 5433, БД meal_planner и meal_planner_test
npm run db:migrate        # применить миграции (после Task 2)
npm run db:seed           # начальные данные (после Task 2)
npm run dev               # http://localhost:3000, админка: /admin
```

`npm run db:up` идемпотентен. Каталог данных: `./.pgdata`; при запуске от root (postgres не работает от root) скрипт использует пользователя `postgres` и каталог `/var/lib/meal-planner-pg`. Переопределить: `PGDATA_DIR=/path npm run db:up`. Права на родительские каталоги проекта скрипт не меняет.

## Тесты

```bash
npm run db:up
npm test
```

Vitest читает `.env.test` (тестовая БД `meal_planner_test`).

## Сборка

```bash
npm run build
```
