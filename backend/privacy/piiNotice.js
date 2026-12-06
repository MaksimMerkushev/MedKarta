/*
 * © 2026 МедКарта Казань. Все права защищены.
 *
 * Предупреждение о персональных данных в реплике ассистенту — до любой обработки.
 *
 *   block (красное) — явные данные, по которым узнают человека: телефон, почта,
 *     ФИО из двух и более слов, номера документов, карт и счетов, адрес с
 *     квартирой, ник или профиль в соцсети, госномер, дата рождения со словами
 *     «рождения», «г. р.». Запрос не обрабатывается: человек убирает данные и
 *     отправляет снова.
 *   warn (жёлтое) — возможно персональные данные: одно имя, место работы или
 *     учёбы, адрес с номером дома, ссылка, приметная подробность о человеке,
 *     старая дата, похожая на дату рождения, необычная запись. Во внешнюю
 *     модель такой запрос не уходит; человек исправляет его или просит ответ
 *     без внешнего ИИ.
 *
 * Что не помечается: врачи и клиники из справочника, улицы без номера дома
 * (место для поиска), лекарства, анализы, эпонимы, родство, даты и время записи.
 *
 * Наружу отдаются только виды и границы фрагментов — сам текст в ответ не
 * возвращается и в журнал не пишется: границы относятся к строке, которую
 * прислал браузер, и подсвечиваются там же.
 */

import { ENTITY_KIND } from './detectors.js';
import { rareCircumstanceSpans } from './deidentify.js';
import { recognizePii } from './ruRecognizers.js';
import { isFirstName } from './firstNames.js';
import { findKnownPlaces, isKnownPlace, isKnownStreet } from './vocabulary.js';
import { isMedicalPhrase } from './medicalLexicon.js';

export const PII_LEVEL = Object.freeze({ NONE: 'none', WARN: 'warn', BLOCK: 'block' });

/** Подписи для человека: что именно выделено. */
export const PII_LABELS = Object.freeze({
  name: 'имя',
  fullName: 'ФИО',
  phone: 'телефон',
  email: 'электронная почта',
  document: 'номер документа',
  account: 'номер карты или счёта',
  address: 'адрес',
  addressFlat: 'адрес с квартирой',
  handle: 'ник или профиль в соцсети',
  link: 'ссылка',
  plate: 'госномер автомобиля',
  birthDate: 'дата рождения',
  maybeBirthDate: 'дата, похожая на дату рождения',
  workplace: 'место работы или учёбы',
  coordinates: 'координаты',
  detail: 'приметная подробность о человеке',
  encoded: 'закодированный текст',
});

const BLOCK_KINDS = new Map([
  [ENTITY_KIND.PHONE, 'phone'],
  [ENTITY_KIND.EMAIL, 'email'],
  [ENTITY_KIND.SNILS, 'document'],
  [ENTITY_KIND.OMS, 'document'],
  [ENTITY_KIND.PASSPORT, 'document'],
  [ENTITY_KIND.ACCOUNT, 'account'],
  [ENTITY_KIND.PLATE, 'plate'],
  [ENTITY_KIND.HANDLE, 'handle'],
]);

const BIRTH_CUE = /(?:рожд\p{L}*|родил\p{L}*|д\.\s?р\.?|г\.\s?р\.?|\bдр\b|год\p{L}*\s+рождения)\s*[:—-]?\s*$/iu;
const YEAR = /(?:19|20)\d{2}|(?<=[./])\d{2}(?!\d)/u;
// Профессия в творительном падеже после «работаю» — не место работы: «учителем», «водителем».
const PROFESSION_FORM = /^\p{Ll}[\p{Ll}-]*(?:ем|ом|ой|ей|ью|ами|ями)$/u;
const DISTRICT_WORD = /район|микрорайон|посёлк|поселк|слобод|област|республик|город|казан/iu;
// Фамилия после «доктор», «к врачу» — врач, к которому хотят записаться, а не персональные данные пользователя.
const DOCTOR_BEFORE = /(?:доктор\p{L}*|врач\p{L}*|терапевт\p{L}*|педиатр\p{L}*|хирург\p{L}*|специалист\p{L}*|невролог\p{L}*|кардиолог\p{L}*|гинеколог\p{L}*|стоматолог\p{L}*|окулист\p{L}*|офтальмолог\p{L}*|лор\p{L}*|уролог\p{L}*|эндокринолог\p{L}*|дерматолог\p{L}*)\s+$/iu;
// Аббревиатура заглавными («ВИЧ», «ОРВИ», «КТ») — не имя.
const ABBREVIATION = /^[\p{Lu}\d-]{2,}$/u;
// Название организации: слово с заглавной не в начале фразы, аббревиатура или номер («школа № 12»).
const NAMED_ORG = (slice, absoluteStart, text) => /\p{Lu}{2,}/u.test(slice) || /\d/u.test(slice)
  || [...slice.matchAll(/(?<![\p{L}])\p{Lu}\p{Ll}+/gu)].some((m) => {
    const at = absoluteStart + m.index;
    return at > 0 && !/[.!?]\s*$/u.test(text.slice(0, at));
  });

const wordsIn = (text) => (String(text).match(/[\p{L}][\p{L}'-]*\.?/gu) || []).length;
// Слова перед именем, которые детектор иногда захватывает вместе с ним: «Это Сергей», «Сосед Ильдар».
const LEAD_WORD = /^(?:это|я|меня|мой|моя|мою|моего|сосед\p{L}*|муж\p{L}*|жена|жены|сын\p{L}*|доч\p{L}*|брат\p{L}*|сестр\p{L}*|мам\p{L}*|пап\p{L}*|друг\p{L}*|подруг\p{L}*|коллег\p{L}*|начальни\p{L}*)\s+/iu;
const sentenceStart = (text, at) => at === 0 || /[.!?]\s*$/u.test(text.slice(0, at));

const overlaps = (a, b) => a.start < b.end && b.start < a.end;

/** Дата: явная дата рождения — красное, старая дата — жёлтое, дата записи — ничего. */
const classifyDate = (content, span, nowYear) => {
  const before = content.slice(Math.max(0, span.start - 24), span.start);
  if (BIRTH_CUE.test(before)) return { level: PII_LEVEL.BLOCK, label: 'birthDate' };
  const text = content.slice(span.start, span.end);
  const yearMatch = text.match(/(?:19|20)\d{2}/u) || text.match(YEAR);
  if (!yearMatch) return null;
  let year = Number(yearMatch[0]);
  if (year < 100) year += year > nowYear % 100 ? 1900 : 2000;
  return nowYear - year >= 10 ? { level: PII_LEVEL.WARN, label: 'maybeBirthDate' } : null;
};

/**
 * @param {string} content реплика пользователя — та же строка, что придёт в подсветку
 * @param {object} deps
 * @param {(content: string) => Array<{kind, start, end, confidence, matcher}>} deps.inspectTurn разбор шлюза
 * @param {number} [deps.nowYear]
 * @returns {{level: string, items: Array<{start: number, end: number, level: string, label: string}>, length: number}}
 */
export const checkUserMessage = (content, { inspectTurn, nowYear = new Date().getUTCFullYear() } = {}) => {
  const text = String(content ?? '');
  const items = [];
  const add = (start, end, level, label) => {
    if (end > start) items.push({ start, end, level, label });
  };

  const entities = typeof inspectTurn === 'function' ? inspectTurn(text) : [];
  // Справочник и места: что шлюз признал врачом, клиникой или улицей, не помечается.
  const catalogSpans = entities.filter((entity) => entity.kind === ENTITY_KIND.DOCTOR || entity.kind === ENTITY_KIND.CLINIC);

  for (const entity of entities) {
    const slice = text.slice(entity.start, entity.end);
    // «@ivan_petrov_1985» шлюз может связать с врачом по транслиту — это ник, а не врач.
    if ((entity.kind === ENTITY_KIND.DOCTOR || entity.kind === ENTITY_KIND.CLINIC) && /^@|[_\d@]|\.(?:ru|com|me)\b/iu.test(slice)) {
      add(entity.start, entity.end, PII_LEVEL.BLOCK, 'handle');
      continue;
    }
    if (BLOCK_KINDS.has(entity.kind)) {
      add(entity.start, entity.end, PII_LEVEL.BLOCK, BLOCK_KINDS.get(entity.kind));
    } else if (entity.kind === ENTITY_KIND.PERSON) {
      let start = entity.start;
      for (let lead = text.slice(start, entity.end).match(LEAD_WORD); lead; lead = text.slice(start, entity.end).match(LEAD_WORD)) start += lead[0].length;
      const name = text.slice(start, entity.end);
      if (!name.trim() || isMedicalPhrase(name) || ABBREVIATION.test(name.trim())) continue;
      if (DOCTOR_BEFORE.test(text.slice(Math.max(0, start - 24), start))) continue;
      const full = wordsIn(name) >= 2;
      // Одно слово с заглавной в начале фразы («Машина…», «Надежда есть?») — имя, только если это известное имя.
      if (!full && sentenceStart(text, start) && !isFirstName(name.trim())) continue;
      add(start, entity.end, full ? PII_LEVEL.BLOCK : PII_LEVEL.WARN, full ? 'fullName' : 'name');
    } else if (entity.kind === ENTITY_KIND.ADDRESS) {
      // Город, район или улица без номера дома («живу в Казани», «на Азино») — место для поиска.
      if (!/\d/u.test(slice)) continue;
      const flat = /(?:кв\.?|квартир\p{L}*|подъезд|под\.|этаж|эт\.)\s*\d/iu.test(slice);
      add(entity.start, entity.end, flat ? PII_LEVEL.BLOCK : PII_LEVEL.WARN, flat ? 'addressFlat' : 'address');
    } else if (entity.kind === ENTITY_KIND.URL) {
      add(entity.start, entity.end, PII_LEVEL.WARN, 'link');
    } else if (entity.kind === ENTITY_KIND.COORDS) {
      add(entity.start, entity.end, PII_LEVEL.WARN, 'coordinates');
    } else if (entity.kind === ENTITY_KIND.DOB) {
      const verdict = classifyDate(text, entity, nowYear);
      if (verdict) add(entity.start, entity.end, verdict.level, verdict.label);
    }
  }

  for (const span of recognizePii(text)) {
    const slice = text.slice(span.start, span.end);
    switch (span.type) {
      case 'PHONE': add(span.start, span.end, PII_LEVEL.BLOCK, 'phone'); break;
      case 'EMAIL': add(span.start, span.end, PII_LEVEL.BLOCK, 'email'); break;
      case 'URL': add(span.start, span.end, /(?:^@|t\.me|vk\.com|instagram|ok\.ru|tiktok|wa\.me)/iu.test(slice) ? PII_LEVEL.BLOCK : PII_LEVEL.WARN, /(?:^@|t\.me|vk\.com|instagram|ok\.ru|tiktok|wa\.me)/iu.test(slice) ? 'handle' : 'link'); break;
      case 'SECRET': add(span.start, span.end, PII_LEVEL.WARN, 'encoded'); break;
      case 'LOC': add(span.start, span.end, PII_LEVEL.WARN, 'coordinates'); break;
      case 'ADDRESS': {
        const flat = /(?:кв\.?|квартир\p{L}*|подъезд|под\.|этаж|эт\.)\s*\d/iu.test(slice);
        if (flat) add(span.start, span.end, PII_LEVEL.BLOCK, 'addressFlat');
        else if (/\d/u.test(slice)) add(span.start, span.end, PII_LEVEL.WARN, 'address');
        break;
      }
      case 'ORG': {
        // Клиника или врач из справочника — не место работы пользователя.
        if (catalogSpans.some((entity) => overlaps(entity, span))) break;
        const first = slice.split(/\s+/u)[0] || '';
        if (PROFESSION_FORM.test(first) || DISTRICT_WORD.test(slice) || isKnownPlace(slice) || isMedicalPhrase(slice)) break;
        if ((findKnownPlaces(slice) || []).length > 0 || isKnownStreet(slice) || isKnownStreet(first)) break;
        // «работаю в центре», «работаю стоя», «учится в гимназии» — не название организации.
        if (!NAMED_ORG(slice, span.start, text)) break;
        add(span.start, span.end, PII_LEVEL.WARN, 'workplace');
        break;
      }
      default: break;
    }
  }

  for (const span of rareCircumstanceSpans(text)) add(span.start, span.end, PII_LEVEL.WARN, 'detail');

  // Перекрытия: остаётся более строгий и более длинный фрагмент.
  const merged = [];
  const rank = (item) => (item.level === PII_LEVEL.BLOCK ? 2 : 1);
  for (const item of items.sort((a, b) => a.start - b.start || rank(b) - rank(a) || b.end - a.end)) {
    const previous = merged[merged.length - 1];
    if (previous && item.start < previous.end) {
      if (rank(item) > rank(previous)) merged[merged.length - 1] = { ...item, start: Math.min(item.start, previous.start), end: Math.max(item.end, previous.end) };
      else previous.end = Math.max(previous.end, item.end);
      continue;
    }
    merged.push({ ...item });
  }
  const level = merged.some((item) => item.level === PII_LEVEL.BLOCK)
    ? PII_LEVEL.BLOCK
    : merged.length > 0 ? PII_LEVEL.WARN : PII_LEVEL.NONE;
  return { level, items: merged, length: text.length };
};
