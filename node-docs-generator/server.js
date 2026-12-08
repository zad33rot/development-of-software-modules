const express = require('express');
const path = require('path');
const orders = require('./data/orders');
const { streamOrderPdf }   = require('./services/pdfService');
const { streamOrdersExcel } = require('./services/excelService');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/orders/export/xlsx', async (req, res) => {
  const status = req.query.status;
  const list = (!status || status === 'all')
    ? orders
    : orders.filter(o => o.status === status);

  if (list.length === 0) {
    return res.status(404).json({ error: 'Заказы по фильтру не найдены' });
  }

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="orders-report.xlsx"'
  );

  try {
    await streamOrdersExcel(list, res);
  } catch (err) {
    console.error('[xlsx]', err);
    if (!res.headersSent) res.status(500).json({ error: 'Ошибка генерации Excel' });
    else res.end();
  }
});

app.get('/api/orders', (req, res) => {
  const status = req.query.status;
  const list = (!status || status === 'all')
    ? orders
    : orders.filter(o => o.status === status);
  res.json(list);
});

app.get('/api/orders/:id', (req, res) => {
  const order = orders.find(o => String(o.id) === req.params.id);
  if (!order) return res.status(404).json({ error: 'Заказ не найден' });
  res.json(order);
});

app.get('/api/orders/:id/pdf', async (req, res) => {
  const order = orders.find(o => String(o.id) === req.params.id);
  if (!order) return res.status(404).json({ error: 'Заказ не найден' });

  const download = req.query.download === '1';
  const filename = `order-${order.number}.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${download ? 'attachment' : 'inline'}; filename="${filename}"`
  );

  const verifyUrl = `${req.protocol}://${req.get('host')}/api/orders/${order.id}`;

  try {
    await streamOrderPdf(order, verifyUrl, res);
  } catch (err) {
    console.error('[pdf]', err);
    if (!res.headersSent) res.status(500).json({ error: 'Ошибка генерации PDF' });
    else res.end();
  }
});

app.listen(PORT, () => {
  console.log(`Server started: http://localhost:${PORT}`);
});