#!/usr/bin/env node
/*
 * © 2026 МедКарта Казань. Все права защищены.
 *
 * Сквозная проверка мобильной версии МедКарты на настоящем сервере и в настоящем
 * браузере (Chromium, сенсорный экран): телефоны 320, 360 и 375 px. Ключей модели
 * нет: наружу ничего не уходит.
 *   — карта, панель поиска, карточка врача, запись, «Мой ДМС», «Мои записи»,
 *     ассистент с подбором, лаборатории, документы, вход — без горизонтальной прокрутки;
 *   — название «МедКарта» в шапке панели не обрезается;
 *   — шапка ассистента не растёт, когда появляется «Новый разговор»;
 *   — в карточке подбора «Записаться» во всю ширину, «На карте» и «Маршрут» — в один ряд;
 *   — время приёма — кнопки не ниже 30 px; часы работы переносятся между интервалами.
 *
 *   node scripts/e2e-mobile.mjs [--shots каталог]
 */

/* global window, document -- код внутри page.evaluate выполняется в браузере */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createServer, createSteps, expect, requireBrowser, shotsDir } from './e2e-lib.mjs';

const chromium = await requireBrowser();
const SHOTS = shotsDir();
const PORT = Number(process.env.E2E_PORT) || 4240;
const BASE = `http://localhost:${PORT}`;
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'medkarta-e2e-mobile-'));

const env = {
  ...process.env,
  PORT: String(PORT),
  HOST: '127.0.0.1',
  NODE_ENV: 'development',
  DEMO_DATA: 'on',
  ANALYTICS: 'off',
  COOKIE_SECURE: 'off',
  CHAT_REQUIRES_ACCOUNT: 'off',
  ACCOUNTS_DB_PATH: path.join(WORK, 'accounts.sqlite'),
  DEMO_BOOKING_DB_PATH: path.join(WORK, 'booking.sqlite'),
  LAB_DB_PATH: path.join(WORK, 'labs.sqlite'),
  ADMIN_BOOTSTRAP_PASSWORD: '',
  TRUST_PROXY: '1',
  TRUSTED_PROXIES: '',
  SMTP_URL: '',
  SMTP_HOST: '',
  // Без модели: ни одного внешнего вызова.
  OPENROUTER_API_KEY: '',
  AI_API_KEY: '',
  AI_UPSTREAM_URL: '',
  AI_PROXY_URL: '',
};

const server = createServer({ env, base: BASE });
const { step, summary } = createSteps();

const PHONES = [[320, 640], [360, 740], [375, 812]];
const sheet = (page) => page.locator('[aria-label="Поиск врачей и учреждений"]');
const assistant = (page) => page.locator('[aria-label="AI-помощник МедКарты"]:visible').first();

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const noOverflow = async (page, where) => {
  const extra = await overflow(page);
  expect(extra <= 0, `${where}: горизонтальная прокрутка ${extra} px`);
};
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
};
const openSheet = async (page) => {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Открыть поиск и фильтры' }).click();
  await sheet(page).waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
};

await server.start();
const browser = await chromium.launch();
try {
  for (const [width, height] of PHONES) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
    const page = await context.newPage();

    await step(`${width} px: карта, панель поиска и карточка врача — без прокрутки вбок, название не обрезано`, async () => {
      await page.goto(BASE, { waitUntil: 'networkidle' });
      await noOverflow(page, 'карта');
      await openSheet(page);
      await noOverflow(page, 'панель поиска');
      const title = await sheet(page).locator('.sidebar-title').evaluate((node) => ({ scroll: node.scrollWidth, client: node.clientWidth, text: node.textContent }));
      expect(title.scroll <= title.client, `название «${title.text}» обрезано: ${title.scroll} > ${title.client}`);
      await shot(page, `${width}-01-sheet`);
      await page.locator('[data-testid=place-card-details]:visible').first().click();
      await page.locator('[data-testid=place-details-body]').first().waitFor();
      await page.waitForTimeout(400);
      await noOverflow(page, 'карточка врача');
      // Время приёма — под палец.
      const slot = await page.locator('[data-testid=demo-doctor-schedule] button[aria-label^="Записаться на"]').first().boundingBox();
      expect(slot && slot.height >= 30, `кнопка времени ${slot?.height} px`);
      // Часы работы: каждый интервал в одну строку.
      const broken = await page.evaluate(() => [...document.querySelectorAll('[data-testid=place-details-body] td span.whitespace-nowrap')]
        .filter((node) => new Set([...node.getClientRects()].map((rect) => Math.round(rect.top))).size > 1).map((node) => node.textContent));
      expect(broken.length === 0, `интервал разорван: ${broken.join(', ')}`);
      await shot(page, `${width}-02-details`);
    });

    await step(`${width} px: запись, «Мой ДМС», «Мои записи»`, async () => {
      await openSheet(page);
      await page.locator('[data-testid=card-book-button]:visible').first().click();
      await page.getByRole('dialog').first().waitFor();
      await page.waitForTimeout(400);
      await noOverflow(page, 'запись');
      await shot(page, `${width}-03-booking`);
      await openSheet(page);
      await page.getByRole('button', { name: /Мой ДМС/u }).click();
      await noOverflow(page, '«Мой ДМС»');
      await openSheet(page);
      await page.locator('[data-testid=my-bookings-button]:visible').click();
      await noOverflow(page, '«Мои записи»');
    });

    await step(`${width} px: ассистент — шапка не растёт, кнопки карточки ровно, время крупное`, async () => {
      await page.goto(BASE, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Открыть AI-ассистента' }).first().click();
      const input = page.locator('input[placeholder="Опишите симптомы..."]:visible').first();
      await input.waitFor();
      const header = assistant(page).locator('> div').first();
      const before = (await header.boundingBox()).height;
      await input.fill('болит горло, нужен ЛОР завтра после 18');
      await input.press('Enter');
      await page.locator('[data-testid=demo-offer]').first().waitFor({ timeout: 20_000 });
      await page.waitForTimeout(800);
      await page.locator('[data-testid=ai-restart]').waitFor();
      const after = (await header.boundingBox()).height;
      expect(Math.abs(after - before) <= 1, `шапка ассистента ${before} → ${after} px`);
      await noOverflow(page, 'ассистент');
      const card = page.locator('[data-testid=demo-offer]').first();
      const book = await card.locator('[data-testid=demo-offer-book]').boundingBox();
      const map = await card.getByRole('button', { name: 'На карте' }).boundingBox();
      const route = await card.locator('[data-testid=demo-offer-route]').boundingBox();
      expect(Math.abs(map.y - route.y) <= 1, `«На карте» и «Маршрут» в разных рядах: ${map.y} и ${route.y}`);
      expect(book.width >= map.width + route.width, `«Записаться» не во всю ширину: ${book.width}`);
      expect(book.height >= 34 && map.height >= 34, `кнопки карточки ${book.height} / ${map.height} px`);
      const slot = await card.locator('button[aria-label^="Записаться на"]').first().boundingBox();
      expect(slot && slot.height >= 30, `кнопка времени ${slot?.height} px`);
      await shot(page, `${width}-04-assistant`);
    });

    await step(`${width} px: лаборатории, документы, вход`, async () => {
      for (const [url, name] of [['/labs', 'лаборатории'], ['/labs/test/TSH', 'исследование'], ['/labs/lab/lab-mediana', 'лаборатория'], ['/legal/privacy', 'политика'], ['/login', 'вход']]) {
        await page.goto(`${BASE}${url}`, { waitUntil: 'networkidle' });
        await noOverflow(page, name);
      }
      // Часы филиала: «08:00–18:00» не разрывается.
      await page.goto(`${BASE}/labs/lab/lab-mediana`, { waitUntil: 'networkidle' });
      const broken = await page.evaluate(() => [...document.querySelectorAll('span.whitespace-nowrap')]
        .filter((node) => /\d{2}:\d{2}/u.test(node.textContent) && new Set([...node.getClientRects()].map((rect) => Math.round(rect.top))).size > 1).map((node) => node.textContent));
      expect(broken.length === 0, `часы разорваны: ${broken.join(', ')}`);
      await shot(page, `${width}-05-lab`);
    });

    await context.close();
  }
} finally {
  await browser.close();
  await server.stop();
  fs.rmSync(WORK, { recursive: true, force: true });
  summary();
}
