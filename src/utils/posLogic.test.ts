import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTargetLabel,
  calculateOrderFinancials,
  canTransitionStatus,
  computeProfitReport,
  exportOrdersToCsv,
  formatMoney,
  formatThermalTicketText,
  generateNextOrderNumber,
  validateProductInput,
} from './posLogic';
import { DEFAULT_STORE_SETTINGS } from '../data/seedCatalog';
import { Order } from '../types/pos';

test('formatMoney and calculateOrderFinancials use 3-decimal OMR precision', () => {
  assert.equal(formatMoney(0.25, 'OMR', 3), '0.250 OMR');
  const fin = calculateOrderFinancials(
    [
      { lineTotal: 0.5, lineCost: 0.16 },
      { lineTotal: 0.5, lineCost: 0.18 },
    ],
    3,
  );
  assert.equal(fin.total, 1.0);
  assert.equal(fin.costTotal, 0.34);
  assert.equal(fin.netProfit, 0.66);
  assert.equal(fin.profitMarginPercent, 66);
});

test('computeProfitReport aggregates cash, card, transfer, unpaid and net profit', () => {
  const now = new Date('2026-12-19T12:00:00.000Z');
  const base = {
    source: 'storefront' as const,
    orderType: 'dine_in' as const,
    targetLabel: 'طاولة 1',
    items: [],
    ownerId: 'u1',
    printCount: 1,
    status: 'completed' as const,
    createdAt: '2026-12-19T10:00:00.000Z',
    updatedAt: '2026-12-19T10:00:00.000Z',
  };

  const sample: Order[] = [
    { ...base, id: '1', orderNumber: 1, subtotal: 1.0, total: 1.0, costTotal: 0.3, paid: true, paymentMethod: 'cash' },
    { ...base, id: '2', orderNumber: 2, subtotal: 2.0, total: 2.0, costTotal: 0.8, paid: true, paymentMethod: 'card' },
    { ...base, id: '3', orderNumber: 3, subtotal: 1.5, total: 1.5, costTotal: 0.5, paid: true, paymentMethod: 'transfer' },
    { ...base, id: '4', orderNumber: 4, subtotal: 0.5, total: 0.5, costTotal: 0.2, paid: false, paymentMethod: 'cash', status: 'new' },
  ];

  const report = computeProfitReport(sample, 'daily', 'all', now, 3);
  assert.equal(report.orderCount, 4);
  assert.equal(report.revenue, 5.0);
  assert.equal(report.cost, 1.8);
  assert.equal(report.netProfit, 3.2);
  assert.equal(report.cashTotal, 1.0);
  assert.equal(report.cardTotal, 2.0);
  assert.equal(report.transferTotal, 1.5);
  assert.equal(report.unpaidTotal, 0.5);
  assert.equal(report.unpaidCount, 1);

  const unpaidOnly = computeProfitReport(sample, 'daily', 'unpaid', now, 3);
  assert.equal(unpaidOnly.orderCount, 1);
});

test('buildTargetLabel formats table and car plate orders cleanly in AR and EN', () => {
  assert.equal(buildTargetLabel('dine_in', '4', '', '', 'ar'), 'طاولة 4');
  assert.equal(buildTargetLabel('dine_in', '4', '', '', 'en'), 'Table 4');
  assert.equal(buildTargetLabel('car', '', 'b', '4521', 'ar'), 'سيارة B 4521');
  assert.equal(buildTargetLabel('car', '', 'b', '4521', 'en'), 'Car B 4521');
  assert.equal(buildTargetLabel('delivery', '', '', '', 'ar', 'المعبيلة'), 'توصيل: المعبيلة');
  assert.equal(buildTargetLabel('delivery', '', '', '', 'en', 'Al Maabilah'), 'Delivery: Al Maabilah');
  assert.equal(buildTargetLabel('delivery', '', '', '', 'ar'), 'توصيل');
});

test('generateNextOrderNumber, canTransitionStatus, and validateProductInput work reliably', () => {
  assert.equal(generateNextOrderNumber([]), 1);
  assert.equal(generateNextOrderNumber([{ orderNumber: 3 }, { orderNumber: 7 }]), 8);
  assert.equal(canTransitionStatus('new', 'preparing', false), true);
  assert.equal(canTransitionStatus('completed', 'new', false), false);
  assert.equal(validateProductInput({ name: 'شاي كرك', nameEn: 'Karak', cost: 0.1, price: 0.3 }).valid, true);
  assert.equal(validateProductInput({ name: 'ش', nameEn: 'Karak', cost: 0.1, price: 0.3 }).valid, false);
});

test('formatThermalTicketText and exportOrdersToCsv render bilingual OMR tickets and BOM CSV', () => {
  const order: Order = {
    id: 'o1',
    orderNumber: 9,
    source: 'storefront',
    orderType: 'car',
    carCode: 'A',
    carNumber: '9911',
    targetLabel: 'سيارة A 9911',
    customerPhone: '91112222',
    items: [
      {
        productId: 'cafe-1',
        name: 'شاي كرك أصلي',
        nameEn: 'Signature Karak',
        unitPrice: 0.25,
        unitCost: 0.08,
        quantity: 2,
        lineTotal: 0.5,
        lineCost: 0.16,
      },
    ],
    subtotal: 0.5,
    costTotal: 0.16,
    total: 0.5,
    paid: true,
    paymentMethod: 'card',
    status: 'new',
    ownerId: 'guest',
    printCount: 1,
    createdAt: '2026-12-19T10:00:00.000Z',
    updatedAt: '2026-12-19T10:00:00.000Z',
  };

  const text = formatThermalTicketText(order, DEFAULT_STORE_SETTINGS);
  assert.match(text, /KARAK & PARATHA CAFE/);
  assert.match(text, /ORDER #9/);
  assert.match(text, /PHONE: \+968 91112222/);
  assert.match(text, /0\.500 OMR/);
  assert.doesNotMatch(text, /PAID/);
  assert.doesNotMatch(text, /UNPAID/);
  assert.doesNotMatch(text, /METHOD:/);
  assert.doesNotMatch(text, /Tel:/);

  const textWithMethod = formatThermalTicketText(
    { ...order, customerName: 'سالم العامري' },
    {
      ...DEFAULT_STORE_SETTINGS,
      currency: 'SAR',
      decimals: 2,
      enablePaymentMethodSelection: true,
    },
  );
  assert.match(textWithMethod, /NAME: سالم العامري/);
  assert.match(textWithMethod, /PHONE: \+966 91112222/);
  assert.match(textWithMethod, /METHOD: CARD/);
  assert.doesNotMatch(textWithMethod, /PAID/);

  const csv = exportOrdersToCsv([order], DEFAULT_STORE_SETTINGS);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /#9/);
  assert.match(csv, /0\.340/); // net profit
});

test('detectSecretRouteMode isolates storefront, kiosk (?12), and admin (?admin)', async () => {
  const { detectSecretRouteMode, normalizeSlug } = await import('./posLogic');
  assert.equal(normalizeSlug('/Admin/'), 'admin');
  assert.equal(normalizeSlug('?12'), '12');

  // Public customer URLs always resolve to storefront
  assert.equal(detectSecretRouteMode({ pathname: '/', search: '', hash: '' }, 'admin', '12'), 'storefront');
  assert.equal(detectSecretRouteMode({ pathname: '/', search: '?table=4', hash: '' }, 'admin', '12'), 'storefront');

  // Secret iPad kiosk URLs (?12, #12, /12) resolve to kiosk
  assert.equal(detectSecretRouteMode({ pathname: '/', search: '?12', hash: '' }, 'admin', '12'), 'kiosk');
  assert.equal(detectSecretRouteMode({ pathname: '/', search: '', hash: '#12' }, 'admin', '12'), 'kiosk');
  assert.equal(detectSecretRouteMode({ pathname: '/12', search: '', hash: '' }, 'admin', '12'), 'kiosk');

  // Secret admin URLs (?admin, #admin, /admin) resolve to admin
  assert.equal(detectSecretRouteMode({ pathname: '/', search: '?admin', hash: '' }, 'admin', '12'), 'admin');
  assert.equal(detectSecretRouteMode({ pathname: '/', search: '', hash: '#admin' }, 'admin', '12'), 'admin');
  assert.equal(detectSecretRouteMode({ pathname: '/admin', search: '', hash: '' }, 'admin', '12'), 'admin');

  // Custom configured slugs work and old slugs stop matching
  assert.equal(detectSecretRouteMode({ pathname: '/', search: '?admin', hash: '' }, 'boss99', '77'), 'storefront');
  assert.equal(detectSecretRouteMode({ pathname: '/', search: '?boss99', hash: '' }, 'boss99', '77'), 'admin');
  assert.equal(detectSecretRouteMode({ pathname: '/', search: '?77', hash: '' }, 'boss99', '77'), 'kiosk');
});

test('mergeCatalogProducts heals partial cloud snapshots, keeps local photos, and respects deletions', async () => {
  const { mergeCatalogProducts } = await import('./posLogic');
  const { SEED_PRODUCTS } = await import('../data/seedCatalog');

  const cloudCustom = {
    id: 'cafe-1797676058017',
    name: 'العال',
    nameEn: 'Al Aal',
    description: '',
    category: 'chai',
    cost: 0.1,
    price: 0.3,
    imageUrl: '',
    available: true,
    prepMinutes: 5,
    sku: 'ITM-500',
    sortOrder: 7,
    featured: true,
  };

  // Scenario 1: Firestore only has 1 newly added product and localStorage was corrupted to just that 1 product
  const healed = mergeCatalogProducts({
    seedProducts: SEED_PRODUCTS,
    localProducts: [{ ...cloudCustom, imageUrl: 'data:image/jpeg;base64,abc' }],
    cloudProducts: [cloudCustom],
    deletedIds: new Set<string>(),
    knownCloudIds: new Set<string>(),
  });
  assert.equal(healed.length, SEED_PRODUCTS.length + 1);
  const customAfter = healed.find((p) => p.id === cloudCustom.id);
  assert.ok(customAfter);
  assert.equal(customAfter?.imageUrl, 'data:image/jpeg;base64,abc');

  // Scenario 2: Once Firestore has seed items, deleting a seed item does NOT resurrect it
  const cloudWithoutCafe2 = [...SEED_PRODUCTS.filter((p) => p.id !== 'cafe-2'), cloudCustom];
  const afterCloudDelete = mergeCatalogProducts({
    seedProducts: SEED_PRODUCTS,
    localProducts: [...SEED_PRODUCTS, cloudCustom],
    cloudProducts: cloudWithoutCafe2,
    deletedIds: new Set<string>(),
    knownCloudIds: new Set(SEED_PRODUCTS.map((p) => p.id)),
  });
  assert.equal(afterCloudDelete.some((p) => p.id === 'cafe-2'), false);
  assert.equal(afterCloudDelete.length, SEED_PRODUCTS.length);

  // Scenario 3: Offline/local-only item not yet in cloud is preserved when cloud snapshot fires
  const offlineItem = { ...cloudCustom, id: 'cafe-local-999', name: 'شاي عدني', sortOrder: 8 };
  const withOffline = mergeCatalogProducts({
    seedProducts: SEED_PRODUCTS,
    localProducts: [...cloudWithoutCafe2, offlineItem],
    cloudProducts: cloudWithoutCafe2,
    deletedIds: new Set<string>(),
    knownCloudIds: new Set(cloudWithoutCafe2.map((p) => p.id)),
  });
  assert.equal(withOffline.some((p) => p.id === offlineItem.id), true);

  // Scenario 4: Locally deleted item stays excluded
  const afterLocalDelete = mergeCatalogProducts({
    seedProducts: SEED_PRODUCTS,
    localProducts: SEED_PRODUCTS,
    cloudProducts: [cloudCustom],
    deletedIds: new Set(['cafe-3']),
    knownCloudIds: new Set<string>(),
  });
  assert.equal(afterLocalDelete.some((p) => p.id === 'cafe-3'), false);
});

test('formatBytes and computeDatabaseCapacityStats measure live usage and free-tier capacity', async () => {
  const { computeDatabaseCapacityStats, formatBytes } = await import('./posLogic');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');
  assert.equal(formatBytes(1024 * 1024 * 1024), '1.00 GB');

  const fakeDataUrl = `data:image/jpeg;base64,${'a'.repeat(10_000)}`;
  const stats = computeDatabaseCapacityStats({
    products: [
      { imageUrl: fakeDataUrl },
      { imageUrl: 'https://example.com/item.jpg' },
      { imageUrl: '' },
    ],
    orders: [],
    categories: [{ id: 'c1' }, { id: 'c2' }],
    settings: { ...DEFAULT_STORE_SETTINGS, logoDataUrl: '' },
    localStorageBytes: 50_000,
  });

  assert.equal(stats.productCount, 3);
  assert.equal(stats.categoryCount, 2);
  assert.equal(stats.imagesCount, 2);
  assert.equal(stats.uploadedImagesCount, 1);
  assert.ok(stats.imagesBytes > 10_000);
  assert.ok(stats.totalDbBytes >= stats.imagesBytes);
  assert.ok(stats.estimatedMaxOrders > 100_000);
  assert.ok(stats.estimatedMaxImagesInDb > 1_000);
  assert.ok(stats.localUsedPercent > 0 && stats.localUsedPercent < 2);
});

test('normalizeSocialUrl handles handles, phone numbers, domains, and blocks unsafe schemes', async () => {
  const { normalizeSocialUrl, mergeSocialLinks } = await import('./posLogic');
  const { DEFAULT_SOCIAL_LINKS } = await import('../data/seedCatalog');

  assert.equal(normalizeSocialUrl('whatsapp', '+968 9123 4567'), 'https://wa.me/96891234567');
  assert.equal(normalizeSocialUrl('whatsapp', '96890000000'), 'https://wa.me/96890000000');
  assert.equal(normalizeSocialUrl('telegram', '@karakcafe'), 'https://t.me/karakcafe');
  assert.equal(normalizeSocialUrl('snapchat', 'karak.om'), 'https://www.snapchat.com/add/karak.om');
  assert.equal(normalizeSocialUrl('instagram', '@karak_om'), 'https://www.instagram.com/karak_om');
  assert.equal(normalizeSocialUrl('tiktok', '@karak_om'), 'https://www.tiktok.com/@karak_om');
  assert.equal(normalizeSocialUrl('youtube', '@karakchannel'), 'https://www.youtube.com/@karakchannel');
  assert.equal(normalizeSocialUrl('email', 'cafe@example.com'), 'mailto:cafe@example.com');
  assert.equal(normalizeSocialUrl('email', 'mailto:info@karak.om'), 'mailto:info@karak.om');
  assert.equal(normalizeSocialUrl('email', 'not-an-email'), '');
  assert.equal(normalizeSocialUrl('instagram', 'https://instagram.com/mycafe'), 'https://instagram.com/mycafe');
  assert.equal(normalizeSocialUrl('instagram', 'instagram.com/mycafe'), 'https://instagram.com/mycafe');
  assert.equal(normalizeSocialUrl('whatsapp', 'javascript:alert(1)'), '');
  assert.equal(normalizeSocialUrl('youtube', 'data:text/html,hi'), '');
  assert.equal(normalizeSocialUrl('whatsapp', '123'), '');

  const merged = mergeSocialLinks(DEFAULT_SOCIAL_LINKS, {
    whatsapp: { enabled: true, url: '96891234567' },
    email: { enabled: true, url: 'info@karak.om' },
  });
  assert.equal(merged.whatsapp.enabled, true);
  assert.equal(merged.whatsapp.url, '96891234567');
  assert.equal(merged.email.enabled, true);
  assert.equal(merged.email.url, 'info@karak.om');
  assert.equal(merged.instagram.enabled, false);
});

test('WORLD_CURRENCIES includes unique codes with accurate decimal precision', async () => {
  const { WORLD_CURRENCIES, findCurrencyByCode } = await import('../data/currencies');
  assert.ok(WORLD_CURRENCIES.length >= 140);
  const codes = WORLD_CURRENCIES.map((c) => c.code);
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(findCurrencyByCode('OMR')?.decimals, 3);
  assert.equal(findCurrencyByCode('SAR')?.decimals, 2);
  assert.equal(findCurrencyByCode('AED')?.decimals, 2);
  assert.equal(findCurrencyByCode('KWD')?.decimals, 3);
  assert.equal(findCurrencyByCode('USD')?.decimals, 2);
  assert.equal(findCurrencyByCode('EUR')?.decimals, 2);
  assert.equal(findCurrencyByCode('JPY')?.decimals, 0);
});

test('CURRENCY_DIAL_CODES covers every currency and formatPhoneWithCountryCode avoids doubling codes', async () => {
  const {
    CURRENCY_DIAL_CODES,
    WORLD_CURRENCIES,
    formatPhoneWithCountryCode,
    getDialCodeForCurrency,
  } = await import('../data/currencies');

  for (const c of WORLD_CURRENCIES) {
    assert.ok(CURRENCY_DIAL_CODES[c.code]?.startsWith('+'), `Missing dial code for ${c.code}`);
  }
  assert.equal(getDialCodeForCurrency('OMR'), '+968');
  assert.equal(getDialCodeForCurrency('SAR'), '+966');
  assert.equal(getDialCodeForCurrency('AED'), '+971');
  assert.equal(getDialCodeForCurrency('USD'), '+1');

  assert.equal(formatPhoneWithCountryCode('91234567', 'OMR'), '+968 91234567');
  assert.equal(formatPhoneWithCountryCode('50 123 4567', 'SAR'), '+966 501234567');
  assert.equal(formatPhoneWithCountryCode('96891234567', 'OMR'), '+968 91234567');
  assert.equal(formatPhoneWithCountryCode('+971501234567', 'OMR'), '+971501234567');
  assert.equal(formatPhoneWithCountryCode('00966501234567', 'OMR'), '+966501234567');
  assert.equal(formatPhoneWithCountryCode('   ', 'OMR'), '');
});

test('normalizeWifiPrinterEndpoint validates empty, raw TCP IP/port, HTTP bridge URLs, and invalid inputs', async () => {
  const { normalizeWifiPrinterEndpoint } = await import('../lib/printer');

  assert.deepEqual(normalizeWifiPrinterEndpoint(''), { kind: 'empty', endpoint: '' });
  assert.deepEqual(normalizeWifiPrinterEndpoint('   '), { kind: 'empty', endpoint: '' });
  assert.deepEqual(normalizeWifiPrinterEndpoint('192.168.1.50'), {
    kind: 'tcp',
    endpoint: '192.168.1.50:9100',
  });
  assert.deepEqual(normalizeWifiPrinterEndpoint('192.168.1.50', 9101), {
    kind: 'tcp',
    endpoint: '192.168.1.50:9101',
  });
  assert.deepEqual(normalizeWifiPrinterEndpoint('192.168.1.50', 99999), {
    kind: 'tcp',
    endpoint: '192.168.1.50:9100',
  });
  assert.deepEqual(normalizeWifiPrinterEndpoint('192.168.1.50', 0), {
    kind: 'tcp',
    endpoint: '192.168.1.50:9100',
  });
  assert.deepEqual(normalizeWifiPrinterEndpoint('http://192.168.1.50:8080/print/'), {
    kind: 'http',
    endpoint: 'http://192.168.1.50:8080/print',
  });
  assert.deepEqual(normalizeWifiPrinterEndpoint('https://bridge.local/escpos'), {
    kind: 'http',
    endpoint: 'https://bridge.local/escpos',
  });
  assert.deepEqual(normalizeWifiPrinterEndpoint('http://[invalid'), {
    kind: 'empty',
    endpoint: '',
  });
});

test('filterOrdersByQuery matches order number, phone digits, and target label', async () => {
  const { filterOrdersByQuery } = await import('./posLogic');
  const base: Order = {
    id: 'o1',
    orderNumber: 12,
    source: 'storefront',
    orderType: 'dine_in',
    targetLabel: 'طاولة 4',
    customerPhone: '+968 9123 4567',
    items: [],
    subtotal: 1,
    costTotal: 0.3,
    total: 1,
    paid: true,
    paymentMethod: 'cash',
    status: 'new',
    ownerId: 'guest',
    printCount: 1,
    createdAt: '2026-12-19T10:00:00.000Z',
    updatedAt: '2026-12-19T10:00:00.000Z',
  };
  const second: Order = {
    ...base,
    id: 'o2',
    orderNumber: 25,
    orderType: 'car',
    targetLabel: 'سيارة B 8821',
    customerPhone: '99887766',
    status: 'completed',
  };
  const list = [base, second];

  assert.equal(filterOrdersByQuery(list, '').length, 2);
  assert.equal(filterOrdersByQuery(list, '#').length, 2);
  assert.deepEqual(
    filterOrdersByQuery(list, '#12').map((o) => o.id),
    ['o1'],
  );
  assert.deepEqual(
    filterOrdersByQuery(list, '25').map((o) => o.id),
    ['o2'],
  );
  assert.deepEqual(
    filterOrdersByQuery(list, '91234567').map((o) => o.id),
    ['o1'],
  );
  assert.deepEqual(
    filterOrdersByQuery(list, '9988 7766').map((o) => o.id),
    ['o2'],
  );
  assert.deepEqual(
    filterOrdersByQuery(list, '8821').map((o) => o.id),
    ['o2'],
  );
  assert.deepEqual(
    filterOrdersByQuery(list, '#2').map((o) => o.id),
    ['o1', 'o2'],
  );
  assert.deepEqual(
    filterOrdersByQuery(list, '#3'),
    [],
  );
  const withName: Order = { ...base, customerName: 'أحمد البلوشي' };
  assert.deepEqual(
    filterOrdersByQuery([withName, second], 'أحمد').map((o) => o.id),
    ['o1'],
  );
  assert.equal(filterOrdersByQuery(list, '000000').length, 0);
});
