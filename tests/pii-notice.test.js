/*
 * © 2026 МедКарта Казань. Все права защищены.
 *
 * Предупреждение о персональных данных в реплике ассистенту (privacy/piiNotice.js):
 * явные данные — красное, возможные — жёлтое (вырезаются), обычные запросы — ничего. Главное —
 * без ложных срабатываний: лекарства, эпонимы, врачи из справочника, улицы для
 * поиска, даты записи и анализы не помечаются.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { checkUserMessage, PII_LEVEL, redactPii } from '../backend/privacy/piiNotice.js';
import { validateChatMessages } from '../shared/contract.js';
import { makeGateway, makeTestPipeline } from './helpers.js';

const { gateway } = makeGateway();
const check = (text) => checkUserMessage(text, { inspectTurn: gateway.inspectTurn, nowYear: 2026 });
const marked = (text) => check(text).items.map((item) => `${item.level}:${text.slice(item.start, item.end)}`);

describe('Предупреждение о ПДн: обычные запросы не помечаются', () => {
  const benign = [
    'болит горло третий день, температура 38.5',
    'нужен терапевт завтра после 18 до 2000 рублей',
    'запишите на 15 декабря 2026 в 18:00',
    'можно на 20.12 утром?',
    'болею с 10.12.2026, кашель',
    'пью Метформин 1000 мг и Ксарелто, нужен эндокринолог',
    'витамин D 1000 МЕ, хочу сдать анализы',
    'у отца болезнь Бехтерева, болит спина',
    'синдром Дауна у ребёнка, нужен педиатр',
    'сдать ОАК, ТТГ, Т4 свободный и ферритин',
    'нужно КТ и МРТ коленного сустава, ЭКГ уже делали',
    'давление 150/95, пульс 90, SpO2 95',
    'запиши к Петрову на четверг',
    'хочу к доктору Петровой Анне Олеговне',
    'у врача Сидорова есть время в субботу?',
    'живу в Казани, нужен ЛОР рядом',
    'нужна поликлиника на Баумана',
    'рядом с метро Козья слобода, болит зуб',
    'работаю на Баумана, хочу врача рядом с работой',
    'живу в Ново-Савиновском районе, болит ухо',
    'поликлиника № 7 далеко, есть ближе?',
    'у сына температура, ему 3 года',
    'мне 35 лет, беременность 8 недель',
    'Надежда есть, что вылечат? болит колено',
    'у меня аллергия на лилии и розы',
    'Вера в лечение есть, но спина болит',
    'работаю стоя, отекают ноги к вечеру',
    'работаю учителем, сел голос',
    'дочка учится в гимназии, у неё болит ухо',
    'у мужа ВИЧ, а у меня болит голова',
    'Машина сломалась, не доеду, есть врач рядом с домом?',
    'кабинет 205 на втором этаже?',
    'вечером после работы, в пятницу',
    'УЗИ щитовидки и анализ на гормоны',
  ];
  for (const text of benign) {
    it(text, () => {
      const result = check(text);
      assert.equal(result.level, PII_LEVEL.NONE, `помечено: ${marked(text).join(', ')}`);
    });
  }
});

describe('Предупреждение о ПДн: явные данные — красное', () => {
  const cases = [
    ['Меня зовут Иван Петров, болит горло', 'Иван Петров'],
    ['телефон 89171234567, перезвоните', '89171234567'],
    ['мой номер +7 917 123-45-67', '+7 917 123-45-67'],
    ['пишите на test.person@example.ru', 'test.person@example.ru'],
    ['паспорт 9204 123456, болит ухо', '9204 123456'],
    ['СНИЛС 112-233-445 95', '112-233-445 95'],
    ['полис ОМС 1234567890123456', '1234567890123456'],
    ['номер карты 2200 1234 5678 9012', '2200 1234 5678 9012'],
    ['живу на улице Баумана 15 кв 7, болит ухо', 'кв 7'],
    ['мой телеграм @ivan_petrov_1985', '@ivan_petrov_1985'],
    ['дата рождения 12.03.1985, болит голова', '12.03.1985'],
    ['машина А123ВС116, после ДТП болит шея', 'А123ВС116'],
  ];
  for (const [text, fragment] of cases) {
    it(text, () => {
      const result = check(text);
      assert.equal(result.level, PII_LEVEL.BLOCK, `уровень ${result.level}: ${marked(text).join(', ')}`);
      assert.ok(result.items.some((item) => item.level === PII_LEVEL.BLOCK && text.slice(item.start, item.end).includes(fragment)), `не выделено «${fragment}»: ${marked(text).join(', ')}`);
    });
  }
});

describe('Предупреждение о ПДн: возможные данные — жёлтое', () => {
  const cases = [
    ['меня зовут Гульнара, болит живот', 'Гульнара'],
    ['работаю в Газпроме, кашель не проходит', 'Газпроме'],
    ['учусь в КФУ, чешется кожа', 'КФУ'],
    ['я единственная женщина-пилот в Казани, болит спина', 'единственная'],
    ['постройте маршрут от Амирхана 91', 'Амирхана 91'],
    ['родилась в 1975, болят суставы — 03.04.1975', '03.04.1975'],
  ];
  for (const [text, fragment] of cases) {
    it(text, () => {
      const result = check(text);
      assert.equal(result.level, PII_LEVEL.WARN, `уровень ${result.level}: ${marked(text).join(', ')}`);
      assert.ok(result.items.some((item) => text.slice(item.start, item.end).includes(fragment)), `не выделено «${fragment}»: ${marked(text).join(', ')}`);
    });
  }
});

describe('Предупреждение о ПДн: границы и ответ', () => {
  it('«Это Сергей» — одно имя, жёлтое, без слова «Это»', () => {
    const text = 'Это Сергей, мне 40, кашель';
    assert.deepEqual(marked(text), ['warn:Сергей']);
  });

  it('границы — в исходной строке, текст в ответе не возвращается', () => {
    const text = 'Меня зовут Иван Петров, телефон 89171234567';
    const result = check(text);
    assert.equal(result.length, text.length);
    for (const item of result.items) {
      assert.deepEqual(Object.keys(item).sort(), ['end', 'label', 'level', 'start']);
      assert.ok(item.start >= 0 && item.end <= text.length && item.start < item.end);
    }
  });

  it('пустая и посторонняя строка — без пометок', () => {
    assert.equal(check('').level, PII_LEVEL.NONE);
    assert.equal(check('привет').level, PII_LEVEL.NONE);
  });
});

describe('Вырезание выделенного', () => {
  it('каждый фрагмент — «(скрыто)», остальное без изменений', () => {
    const text = 'меня зовут Гульнара, работаю в Газпроме, болит живот';
    assert.equal(redactPii(text, check(text).items), 'меня зовут (скрыто), работаю в (скрыто), болит живот');
  });
});

describe('Контракт: режима «только локально» нет', () => {
  it('признак local у реплики отбрасывается', () => {
    const messages = validateChatMessages([
      { role: 'user', content: 'болит горло', local: true },
      { role: 'assistant', content: 'К терапевту', local: true },
      { role: 'user', content: 'а завтра?', local: true },
    ]);
    assert.deepEqual(messages, [
      { role: 'user', content: 'болит горло' },
      { role: 'assistant', content: 'К терапевту' },
      { role: 'user', content: 'а завтра?' },
    ]);
  });
});

describe('Конвейер: предупреждение о ПДн до любой обработки', () => {
  // Триаж-заглушка: считает обращения к «внешней модели».
  const makeTriage = () => {
    const calls = [];
    return { calls, triage: { classify: async (params) => { calls.push(params); return { raw: JSON.stringify({ status: 'specialist', specialties: ['therapist'] }), provider: 'test' }; } } };
  };
  const setup = () => {
    const recorded = makeTriage();
    const test = makeTestPipeline({ piiNotice: true, triage: recorded.triage, respond: { action: 'FIND', steps: [{ type: 'specialty', value: 'therapist' }], constraints: {} } });
    return { ...test, triageCalls: recorded.calls };
  };
  const user = (content, extra = {}) => ({ role: 'user', content, ...extra });

  it('явные данные — красное: ответа по существу нет, наружу ничего не ушло', async () => {
    const { pipeline, sent, triageCalls } = setup();
    const text = 'Меня зовут Иван Петров, телефон 89171234567, болит горло';
    const { action } = await pipeline.handle({ messages: [user(text)] });
    assert.equal(action.privacy.level, 'block');
    assert.equal(action.privacy.length, text.length);
    assert.ok(action.privacy.items.some((item) => text.slice(item.start, item.end) === '89171234567'));
    assert.match(action.replyText, /персональные данные/u);
    assert.equal(sent.length, 0);
    assert.equal(triageCalls.length, 0);
    // В ответе нет самих данных: только границы.
    assert.ok(!JSON.stringify(action).includes('89171234567'));
    assert.ok(!JSON.stringify(action).includes('Петров'));
  });

  it('возможные данные — жёлтое: выделенное вырезано, остальное уходит внешней модели как обычно', async () => {
    const { pipeline, triageCalls } = setup();
    const text = 'меня зовут Гульнара, работаю в Газпроме, болит живот';
    const { action } = await pipeline.handle({ messages: [user(text)], takeExternalBudget: () => true });
    assert.equal(action.privacy.level, 'warn');
    assert.ok(action.privacy.items.some((item) => text.slice(item.start, item.end) === 'Гульнара'));
    assert.ok(action.replyText.length > 0 && !/персональные данные/u.test(action.replyText), action.replyText);
    assert.ok(triageCalls.length > 0, 'внешняя модель не вызвана');
    const outbound = JSON.stringify(triageCalls);
    assert.ok(outbound.includes('(скрыто)') && !outbound.includes('Гульнара') && !outbound.includes('Газпром'), outbound);
    assert.ok(!JSON.stringify(action.privacy).includes('Гульнара'));
  });

  it('следующая реплика: внешняя модель работает, выделенное вырезано и из истории', async () => {
    const { pipeline, sent, triageCalls } = setup();
    const { action } = await pipeline.handle({ messages: [user('меня зовут Гульнара, работаю в Газпроме, болит живот'), user('а завтра вечером можно?')], takeExternalBudget: () => true });
    assert.equal(action.privacy, null);
    assert.ok(triageCalls.length + sent.length > 0, 'внешняя модель не вызвана');
    const outbound = JSON.stringify([triageCalls, sent]);
    assert.ok(!outbound.includes('Гульнара') && !outbound.includes('Газпром'), outbound);
  });

  it('признак local ничего не выключает: внешняя модель вызывается', async () => {
    const { pipeline, triageCalls } = setup();
    await pipeline.handle({ messages: [user('болит живот', { local: true })], takeExternalBudget: () => true });
    assert.ok(triageCalls.length > 0);
  });

  it('красное в середине разговора останавливает запрос', async () => {
    const { pipeline } = setup();
    const { action } = await pipeline.handle({ messages: [user('болит живот'), user('телефон 89171234567')] });
    assert.equal(action.privacy.level, 'block');
  });

  it('обычный запрос — без предупреждения, как раньше', async () => {
    const { pipeline } = setup();
    const { action } = await pipeline.handle({ messages: [user('болит горло, нужен терапевт завтра после 18')] });
    assert.equal(action.privacy, null);
  });

  it('без piiNotice (тесты шлюза) — прежнее поведение: данные маскируются, предупреждения нет', async () => {
    const { pipeline } = makeTestPipeline();
    const { action } = await pipeline.handle({ messages: [user('Меня зовут Иван Петров, болит горло')] });
    assert.equal(action.privacy, null);
  });
});
