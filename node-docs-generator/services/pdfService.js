const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs');

const FONT_REGULAR = path.join(__dirname, '..', 'fonts', 'regular.ttf');
const FONT_BOLD    = path.join(__dirname, '..', 'fonts', 'bold.ttf');

const STATUS_LABELS = {
  new: 'Новый',
  paid: 'Оплачен',
  cancelled: 'Отменён'
};

function formatMoney(v) {
  return Number(v).toLocaleString('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + ' ₽';
}

function ensureFonts() {
  if (!fs.existsSync(FONT_REGULAR) || !fs.existsSync(FONT_BOLD)) {
    throw new Error(
      'Не найдены файлы шрифтов. Скопируйте arial.ttf и arialbd.ttf ' +
      'из C:\\Windows\\Fonts в папку fonts/ как regular.ttf и bold.ttf'
    );
  }
}

function drawTableHeader(doc, cols, y) {
  const rowHeight = 24;
  doc.save();
  doc.rect(40, y, doc.page.width - 80, rowHeight).fill('#1F1F1F');
  doc.fillColor('#FFFFFF').font('Bold').fontSize(10);
  let x = 40;
  cols.forEach(c => {
    doc.text(c.title, x + 4, y + 7, {
      width: c.width - 8,
      align: c.align || 'left',
      lineBreak: false
    });
    x += c.width;
  });
  doc.restore();
  return y + rowHeight;
}

async function streamOrderPdf(order, verifyUrl, res) {
  ensureFonts();

  const qrBuffer = await QRCode.toBuffer(verifyUrl, { width: 140, margin: 1 });

  const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true });
  doc.pipe(res);

  doc.registerFont('Regular', FONT_REGULAR);
  doc.registerFont('Bold', FONT_BOLD);

  doc.font('Bold').fontSize(18).fillColor('#1F1F1F')
     .text(`Счёт ${order.number}`, 40, 40);

  doc.font('Regular').fontSize(10).fillColor('#333333');
  doc.text(`Дата: ${order.date}`, 40, 72);
  doc.text(`Клиент: ${order.customer.name}`, 40, 88);
  doc.text(`Email: ${order.customer.email}`, 40, 104);
  doc.text(`Статус: ${STATUS_LABELS[order.status] || order.status}`, 40, 120);

  const qrSize = 100;
  const qrX = doc.page.width - doc.page.margins.right - qrSize;
  doc.image(qrBuffer, qrX, 40, { width: qrSize, height: qrSize });
  doc.font('Regular').fontSize(8).fillColor('#666666')
     .text('Проверить заказ', qrX, 40 + qrSize + 2, {
       width: qrSize,
       align: 'center',
       lineBreak: false
     });

  const tableWidth = doc.page.width - 80;
  const cols = [
    { title: '№',           width: 30,                 align: 'center' },
    { title: 'Наименование', width: 250,                align: 'left'   },
    { title: 'Кол-во',      width: 60,                 align: 'right'  },
    { title: 'Цена',        width: 90,                 align: 'right'  },
    { title: 'Сумма',       width: tableWidth - 30 - 250 - 60 - 90, align: 'right' }
  ];

  let y = 170;
  y = drawTableHeader(doc, cols, y);

  const bottomLimit = doc.page.height - doc.page.margins.bottom - 40;
  let total = 0;

  for (let i = 0; i < order.items.length; i++) {
    const item = order.items[i];
    const sum = item.qty * item.price;
    total += sum;

    doc.font('Regular').fontSize(10);
    const titleHeight = doc.heightOfString(item.title, {
      width: cols[1].width - 8
    });
    const rowHeight = Math.max(titleHeight + 10, 24);

    if (y + rowHeight > bottomLimit) {
      doc.addPage();
      y = doc.page.margins.top;
      y = drawTableHeader(doc, cols, y);
      doc.font('Regular').fontSize(10);
    }

    if (i % 2 === 1) {
      doc.save();
      doc.rect(40, y, doc.page.width - 80, rowHeight).fill('#F4F4F4');
      doc.restore();
    }

    doc.fillColor('#000000').font('Regular').fontSize(10);
    let x = 40;
    const cells = [
      { text: String(i + 1),              col: cols[0] },
      { text: item.title,                 col: cols[1] },
      { text: String(item.qty),           col: cols[2] },
      { text: formatMoney(item.price),    col: cols[3] },
      { text: formatMoney(sum),           col: cols[4] }
    ];
    cells.forEach(cell => {
      doc.text(cell.text, x + 4, y + 6, {
        width: cell.col.width - 8,
        align: cell.col.align
      });
      x += cell.col.width;
    });

    doc.save();
    doc.moveTo(40, y + rowHeight)
       .lineTo(doc.page.width - 40, y + rowHeight)
       .strokeColor('#DDDDDD').lineWidth(0.5).stroke();
    doc.restore();

    y += rowHeight;
  }

  const totalBlockHeight = 40;
  if (y + totalBlockHeight + 20 > bottomLimit) {
    doc.addPage();
    y = doc.page.margins.top;
  }
  y += 10;

  doc.save();
  doc.rect(40, y, doc.page.width - 80, totalBlockHeight).fill('#F0F0F0');
  doc.restore();

  doc.font('Bold').fontSize(14).fillColor('#1F1F1F')
     .text(`Итого: ${formatMoney(total)}`, 40, y + 12, {
       width: doc.page.width - 80,
       align: 'right'
     });


const range = doc.bufferedPageRange();
const totalPages = range.count;

for (let i = 0; i < totalPages; i++) {
  doc.switchToPage(range.start + i);

  const savedBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;

  doc.font('Regular').fontSize(9).fillColor('#666666').text(
    `Страница ${i + 1} из ${totalPages}`,
    40,
    doc.page.height - 30,
    { align: 'center', width: doc.page.width - 80, lineBreak: false }
  );

  doc.page.margins.bottom = savedBottom;
}

doc.end();
}

module.exports = { streamOrderPdf };