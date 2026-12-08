#!/usr/bin/env node
/*
 * © 2026 МедКарта Казань. Все права защищены.
 *
 * Сквозная проверка предупреждения о персональных данных в ассистенте МедКарты на
 * настоящем сервере и в настоящем браузере (Chromium). Ключей модели нет: наружу ничего
 * не уходит. Все данные в репликах вымышлены.
 *   — API: явные данные — красное (в ответе только границы, без текста); возможные —
 *     жёлтое вместе с ответом по жалобе; обычные запросы не помечаются;
 *   — браузер: предупреждение при первом открытии (поле закрыто до «Понятно», после
 *     перезагрузки не повторяется), красная плашка с подсветкой и текстом в поле,
 *     жёлтая плашка и сразу ответ (выделенное вырезано, разговор дальше обычный), плашки
 *     узкие и на всю ширину окна, телефон 375 px, тёмная тема;
 *   — персональные данные не попадают в журнал сервера.
 *
 *   node scripts/e2e-assistant-privacy.mjs [--shots каталог]
 */

/* global document, window -- код внутри page.evaluate и addInitScript выполняется в браузере */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { acceptAssistantNotice, createServer, createSteps, expect, requireBrowser, shotsDir } from './e2e-lib.mjs';

const chromium = await requireBrowser();
const SHOTS = shotsDir();
const PORT = Number(process.env.E2E_PORT) || 4240;
const BASE = `http://localhost:${PORT}`;
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'medkarta-e2e-privacy-'));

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
  ASSISTANT_PII_NOTICE: '',
  // Без модели: ни одного внешнего вызова.
  OPENROUTER_API_KEY: '',
  AI_API_KEY: '',
  AI_UPSTREAM_URL: '',
  AI_PROXY_URL: '',
};

// Вымышленные данные.
const RED_TEXT = 'Меня зовут Иван Петров, телефон 89171234567, болит горло третий день';
const YELLOW_TEXT = 'меня зовут Гульнара, работаю в Газпроме, болит живот справа';
const SECRETS = ['89171234567', 'Иван Петров', 'Гульнара', 'Газпроме'];

const server = createServer({ env, base: BASE });
const { step, summary } = createSteps();

const chat = async (messages) => {
  const response = await fetch(`${BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ messages }),
  });
  expect(response.ok, `HTTP ${response.status}`);
  return response.json();
};

const shot = async (target, name) => {
  if (SHOTS) await target.screenshot({ path: path.join(SHOTS, `${name}.png`) });
};
const assistantWindow = (page) => page.locator('[aria-label="AI-помощник МедКарты"]:visible').first();
const openAssistant = async (page) => {
  await page.getByRole('button', { name: 'Открыть AI-ассистента' }).first().click();
  await assistantWindow(page).waitFor({ state: 'visible', timeout: 15_000 });
};
const send = async (page, text) => {
  const input = page.locator('[aria-label="AI-помощник МедКарты"] input:visible').first();
  await input.fill(text);
  await input.press('Enter');
};
const marks = (page, level) => page.locator(`[aria-label="AI-помощник МедКарты"] [data-testid=ai-pii-mark][data-level=${level}]`).allTextContents();

await server.start();
const browser = await chromium.launch();
try {
  await step('1. API: явные данные — красное, в ответе только границы, а не текст', async () => {
    const action = await chat([{ role: 'user', content: RED_TEXT }]);
    expect(action.privacy?.level === 'block', `уровень: ${action.privacy?.level}`);
    const fragments = action.privacy.items.map((item) => RED_TEXT.slice(item.start, item.end));
    expect(fragments.includes('Иван Петров') && fragments.includes('89171234567'), `выделено: ${fragments}`);
    expect(!JSON.stringify(action).includes('89171234567') && !JSON.stringify(action).includes('Петров'), 'в ответе повторён текст');
  });

  await step('2. API: возможные данные — жёлтое и сразу ответ по жалобе', async () => {
    const warn = await chat([{ role: 'user', content: YELLOW_TEXT }]);
    expect(warn.privacy?.level === 'warn', `уровень: ${warn.privacy?.level}`);
    expect(/гастроэнтеролог|терапевт/iu.test(warn.replyText), `ответ: ${warn.replyText}`);
    expect(!JSON.stringify(warn.privacy).includes('Гульнара'), 'в предупреждении повторён текст');
  });

  await step('3. API: обычные запросы не помечаются', async () => {
    const benign = [
      'болит горло, нужен ЛОР на Баумана завтра после 18',
      'пью Метформин 1000 мг, нужен эндокринолог',
      'запишите на 15 декабря 2026 в 18:00 к терапевту',
      'сдать ОАК и ферритин, живу в Ново-Савиновском районе',
      'у мужа ВИЧ, а у меня болит голова',
      'работаю учителем, сел голос',
    ];
    for (const text of benign) {
      const action = await chat([{ role: 'user', content: text }]);
      expect(action.privacy === null, `помечено «${text}»: ${JSON.stringify(action.privacy)}`);
    }
  });

  await step('4. Компьютер 1440 px: предупреждение при первом открытии, после «Понятно» не повторяется', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await openAssistant(page);
    await page.locator('[data-testid=ai-pii-notice]:visible').waitFor({ timeout: 10_000 });
    const input = page.locator('[aria-label="AI-помощник МедКарты"] input:visible').first();
    expect(await input.isDisabled(), 'поле ввода открыто до «Понятно»');
    await shot(assistantWindow(page), '01-first-open');
    expect(await acceptAssistantNotice(page), 'нет кнопки «Понятно»');
    expect(!(await input.isDisabled()), 'поле не открылось после «Понятно»');
    const note = await page.locator('[aria-label="AI-помощник МедКарты"] [data-testid=ai-privacy-note]').innerText();
    expect(/Не отправляйте персональные данные/u.test(note), `строка под полем: ${note}`);
    await page.reload({ waitUntil: 'networkidle' });
    await openAssistant(page);
    expect(await page.locator('[data-testid=ai-pii-notice]:visible').count() === 0, 'предупреждение показано повторно');
    await page.close();
  });

  await step('5. Компьютер 1440 px: красное — сообщение не отправлено, данные выделены, текст в поле', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await openAssistant(page);
    await acceptAssistantNotice(page);
    await send(page, RED_TEXT);
    await page.locator('[data-testid=ai-privacy-card][data-level=block]:visible').waitFor({ timeout: 15_000 });
    const red = await marks(page, 'block');
    expect(red.includes('Иван Петров') && red.includes('89171234567'), `выделено красным: ${red}`);
    const value = await page.locator('[aria-label="AI-помощник МедКарты"] input:visible').first().inputValue();
    expect(value === RED_TEXT, `в поле: ${value}`);
    const box = await page.locator('[data-testid=ai-privacy-card][data-level=block]:visible').boundingBox();
    expect(box.height <= 72, `высота плашки ${box.height}`);
    await page.waitForTimeout(400);
    await shot(assistantWindow(page), '02-red');
    await page.close();
  });

  await step('6. Компьютер 1440 px: жёлтое — узкая плашка на всю ширину, ответ сразу, разговор дальше обычный', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const bodies = [];
    page.on('request', (request) => { if (request.url().endsWith('/api/chat')) bodies.push(request.postData() || ''); });
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await openAssistant(page);
    await acceptAssistantNotice(page);
    await send(page, YELLOW_TEXT);
    const card = page.locator('[data-testid=ai-privacy-card][data-level=warn]:visible');
    await card.waitFor({ timeout: 15_000 });
    await page.waitForFunction(() => !document.querySelector('[data-testid="ai-typing"]'), null, { timeout: 20_000 });
    const yellow = await marks(page, 'warn');
    expect(yellow.includes('Гульнара') && yellow.includes('Газпроме'), `выделено жёлтым: ${yellow}`);
    expect(await page.locator('[data-testid=ai-pii-local], [data-testid=ai-pii-edit]').count() === 0, 'остались кнопки выбора');
    // Плашка узкая и на всю ширину ленты сообщений.
    const box = await card.boundingBox();
    const lane = await card.evaluate((node) => node.parentElement.getBoundingClientRect().width);
    expect(box.width >= lane - 1, `ширина плашки ${box.width} из ${lane}`);
    // Жёлтая — с просьбой не отправлять данные: до четырёх строк при двух видах данных.
    expect(box.height <= 92, `высота плашки ${box.height}`);
    const text = await assistantWindow(page).innerText();
    expect(/гастроэнтеролог|терапевт/iu.test(text.split('Выделенное не отправлено внешнему ИИ').pop()), 'нет ответа по жалобе после плашки');
    expect(!/без внешнего ИИ\.|новый разговор/iu.test(text), 'остался режим «без внешнего ИИ»');
    // Подбор загрузился, а окно осталось на реплике с подсветкой: плашка видна.
    await page.locator('[aria-label="AI-помощник МедКарты"] section:visible').first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(1200);
    const inView = await card.evaluate((node) => {
      let scroller = node.parentElement;
      while (scroller && !/(auto|scroll)/u.test(window.getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
      const rect = node.getBoundingClientRect();
      const frame = (scroller || document.documentElement).getBoundingClientRect();
      return rect.top >= frame.top - 1 && rect.bottom <= frame.bottom + 1;
    });
    expect(inView, 'жёлтая плашка ушла за край окна');
    await shot(assistantWindow(page), '03-yellow');
    // Следующая реплика — обычный запрос: без пометок «только локально», прежняя реплика в истории.
    await send(page, 'а завтра вечером можно?');
    await page.waitForFunction(() => !document.querySelector('[data-testid="ai-typing"]'), null, { timeout: 20_000 });
    const last = JSON.parse(bodies.at(-1) || '{}');
    expect(last.messages?.length === 2 && last.messages.every((message) => !('local' in message)), `тело запроса: ${JSON.stringify(last.messages)}`);
    expect(await page.locator('[data-testid=ai-privacy-card]:visible').count() === 1, 'плашка повторилась на обычной реплике');
    await page.waitForTimeout(400);
    await shot(assistantWindow(page), '04-yellow-followup');
    await page.close();
  });

  await step('7. Телефон 375 px: предупреждение и красная плашка', async () => {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await openAssistant(page);
    await page.locator('[data-testid=ai-pii-notice]:visible').waitFor({ timeout: 10_000 });
    await shot(page, '05-mobile-first-open');
    await acceptAssistantNotice(page);
    await send(page, 'пишите на test.person@example.ru, третий день кашель');
    await page.locator('[data-testid=ai-privacy-card][data-level=block]:visible').waitFor({ timeout: 15_000 });
    expect((await marks(page, 'block')).includes('test.person@example.ru'), 'почта не выделена');
    await page.waitForTimeout(400);
    await shot(page, '06-mobile-red');
    await page.close();
  });

  await step('8. Тёмная тема: плашки читаются', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(() => { try { window.localStorage.setItem('med-navigator-dark-mode', 'true'); } catch { /* без хранилища — светлая */ } });
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await openAssistant(page);
    await acceptAssistantNotice(page);
    await send(page, RED_TEXT);
    await page.locator('[data-testid=ai-privacy-card][data-level=block]:visible').waitFor({ timeout: 15_000 });
    await send(page, YELLOW_TEXT);
    await page.locator('[data-testid=ai-privacy-card][data-level=warn]:visible').waitFor({ timeout: 15_000 });
    expect(await page.evaluate(() => document.documentElement.classList.contains('dark')), 'тёмная тема не включилась');
    await page.waitForTimeout(400);
    await shot(assistantWindow(page), '07-dark');
    await page.close();
  });

  await step('9. Персональные данные не попали в журнал сервера', async () => {
    const leaked = SECRETS.filter((secret) => server.state.output.includes(secret));
    expect(leaked.length === 0, `в журнале: ${leaked.join(', ')}`);
    expect(/privacy\.notice/u.test(server.state.output), 'нет записи privacy.notice в журнале');
  });
} finally {
  await browser.close();
  await server.stop();
  fs.rmSync(WORK, { recursive: true, force: true });
  summary();
}
