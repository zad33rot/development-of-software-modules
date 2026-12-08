const ExcelJS = require('exceljs');

const STATUS_LABELS = {
  new: 'Новый',
  paid: 'Оплачен',
  cancelled: 'Отменён'
};

function autoFitColumns(sheet, min = 8, max = 50) {
  sheet.columns.forEach(col => {
    let maxLen = col.header ? String(col.header).length : min;
    col.eachCell({ includeEmpty: false }, cell => {
      let v = cell.value;
      if (v && typeof v === 'object') {
        if (v.formula) v = '00000000.00 ₽';
        else if (v.result !== undefined) v = String(v.result);
        else v = '';
      }
      const len = String(v ?? '').length;
      if (len > maxLen) maxLen = len;
    });
    col.width = Math.min(Math.max(maxLen + 2, min), max);
  });
}

function styleHeader(sheet) {
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern', pattern: 'solid',
    fgColor: { argb: 'FF1F1F1F' }
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 24;
}

function applyBorders(sheet, rowCount, colCount) {
  for (let r = 1; r <= rowCount; r++) {
    for (let c = 1; c <= colCount; c++) {
      sheet.getCell(r, c).border = {
        top:    { style: 'thin', color: { argb: 'FFCCCCCC' } },
        left:   { style: 'thin', color: { argb: 'FFCCCCCC' } },
        bottom: { style: 'thin', color: { argb: 'FFCCCCCC' } },
        right:  { style: 'thin', color: { argb: 'FFCCCCCC' } }
      };
    }
  }
}

async function streamOrdersExcel(orders, res) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'RPM Docs Service';
  workbook.created = new Date();

  const summary = workbook.addWorksheet('Сводка по заказам', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  summary.columns = [
    { header: 'Номер заказа',   key: 'number',     width: 16 },
    { header: 'Дата',           key: 'date',       width: 14 },
    { header: 'Клиент',         key: 'customer',   width: 30 },
    { header: 'Статус',         key: 'status',     width: 14 },
    { header: 'Позиций',        key: 'itemsCount', width: 12 },
    { header: 'Итоговая сумма', key: 'total',      width: 18 }
  ];
  styleHeader(summary);

  orders.forEach(o => {
    const total = o.items.reduce((s, it) => s + it.qty * it.price, 0);
    summary.addRow({
      number: o.number,
      date: o.date,
      customer: o.customer.name,
      status: STATUS_LABELS[o.status] || o.status,
      itemsCount: o.items.length,
      total: Math.round(total * 100) / 100
    });
  });

  const firstDataRow   = 2;
  const lastDataRow    = orders.length + 1;
  const summaryTotalRow = lastDataRow + 1;

  const totalRow = summary.addRow({
    number: 'Итого',
    date: '',
    customer: '',
    status: '',
    itemsCount: { formula: `COUNTA(A${firstDataRow}:A${lastDataRow})` },
    total:      { formula: `SUM(F${firstDataRow}:F${lastDataRow})` }
  });
  totalRow.font = { bold: true };
  totalRow.fill = {
    type: 'pattern', pattern: 'solid',
    fgColor: { argb: 'FFE8E8E8' }
  };

  summary.getColumn('total').numFmt = '#,##0.00 "₽"';
  summary.autoFilter = 'A1:F1';
  applyBorders(summary, summaryTotalRow, 6);
  autoFitColumns(summary);

  const details = workbook.addWorksheet('Детализация позиций', {
    views: [{ state: 'frozen', ySplit: 1 }]
  });

  details.columns = [
    { header: 'Номер заказа', key: 'number', width: 16 },
    { header: 'Позиция',      key: 'title',  width: 40 },
    { header: 'Кол-во',       key: 'qty',    width: 10 },
    { header: 'Цена',         key: 'price',  width: 14 },
    { header: 'Сумма',        key: 'total',  width: 16 }
  ];
  styleHeader(details);

  let rowIdx = 2;
  orders.forEach(o => {
    o.items.forEach(it => {
      details.addRow({
        number: o.number,
        title: it.title,
        qty:   Number(it.qty),
        price: Number(it.price),
        total: { formula: `C${rowIdx}*D${rowIdx}` }
      });
      rowIdx++;
    });
  });

  const lastDetailRow  = rowIdx - 1;
  const detailTotalRow = details.addRow({
    number: 'Итого',
    title: '',
    qty: '',
    price: '',
    total: { formula: `SUM(E2:E${lastDetailRow})` }
  });
  detailTotalRow.font = { bold: true };
  detailTotalRow.fill = {
    type: 'pattern', pattern: 'solid',
    fgColor: { argb: 'FFE8E8E8' }
  };

  details.getColumn('price').numFmt = '#,##0.00 "₽"';
  details.getColumn('total').numFmt = '#,##0.00 "₽"';
  details.autoFilter = 'A1:E1';
  applyBorders(details, lastDetailRow + 1, 5);
  autoFitColumns(details);

  await workbook.xlsx.write(res);
  res.end();
}

module.exports = { streamOrdersExcel };