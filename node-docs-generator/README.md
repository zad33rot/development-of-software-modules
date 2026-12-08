# node-docs-generator

Практическая работа №4.3 — генерация PDF, QR-кодов и Excel в Node.js.

## Запуск
1. Скопируйте arial.ttf → fonts/regular.ttf и arialbd.ttf → fonts/bold.ttf
2. npm install
3. npm run dev
4. Откройте http://localhost:3000

## Маршруты
- GET /api/orders?status=paid
- GET /api/orders/:id
- GET /api/orders/:id/pdf?download=1
- GET /api/orders/export/xlsx?status=paid