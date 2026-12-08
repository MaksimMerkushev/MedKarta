/*
 * © 2026 МедКарта Казань. Все права защищены.
 *
 * Состояние предупреждения о персональных данных в ассистенте МедКарты: видел ли
 * человек предупреждение (localStorage) и разбиение реплики на выделенные куски.
 */

const NOTICE_KEY = 'medkarta-ai-pii-notice-v1';

/** Видел ли человек предупреждение в этом браузере. Без хранилища — покажем ещё раз, это не страшно. */
export const readPiiNoticeSeen = () => {
  try {
    return window.localStorage.getItem(NOTICE_KEY) === '1';
  } catch {
    return false;
  }
};

export const rememberPiiNoticeSeen = () => {
  try {
    window.localStorage.setItem(NOTICE_KEY, '1');
  } catch {
    // Хранилище недоступно (приватный режим): предупреждение появится при следующем открытии.
  }
};

/** Разбивает строку на куски по границам от сервера. Длина не совпала — выделяем реплику целиком. */
export const piiSegments = (text, privacy) => {
  const value = String(text || '');
  const items = Array.isArray(privacy?.items) ? privacy.items : [];
  if (items.length === 0) return [{ text: value, level: null }];
  if (privacy.length && privacy.length !== value.length) return [{ text: value, level: privacy.level, label: null }];
  const segments = [];
  let position = 0;
  for (const item of [...items].sort((a, b) => a.start - b.start)) {
    const start = Math.max(position, item.start);
    const end = Math.min(value.length, item.end);
    if (start >= end) continue;
    if (start > position) segments.push({ text: value.slice(position, start), level: null });
    segments.push({ text: value.slice(start, end), level: item.level, label: item.label });
    position = end;
  }
  if (position < value.length) segments.push({ text: value.slice(position), level: null });
  return segments;
};
