function makeItems(count, prefix, longEvery = 0) {
  const items = [];
  for (let i = 1; i <= count; i++) {
    let title = `${prefix} модель ${i}`;
    if (longEvery && i % longEvery === 0) {
      title = `${prefix} высокопроизводительная модель серии ${i} ` +
              `с расширенной комплектацией, гарантией и доставкой`;
    }
    items.push({
      title,
      qty: (i % 5) + 1,
      price: 500 + i * 750
    });
  }
  return items;
}

const orders = [
  {
    id: 1,
    number: 'INV-2026-001',
    date: '2026-01-15',
    customer: { name: 'Иванов Иван Иванович', email: 'ivanov@example.com' },
    status: 'new',
    items: makeItems(5, 'Товар')
  },
  {
    id: 2,
    number: 'INV-2026-002',
    date: '2026-01-20',
    customer: { name: 'Петрова Анна Сергеевна', email: 'petrova@example.com' },
    status: 'paid',
    items: makeItems(30, 'Позиция', 3)
  },
  {
    id: 3,
    number: 'INV-2026-003',
    date: '2026-01-25',
    customer: { name: 'Сидоров Пётр Алексеевич', email: 'sidorov@example.com' },
    status: 'cancelled',
    items: makeItems(8, 'Услуга')
  }
];

module.exports = orders;