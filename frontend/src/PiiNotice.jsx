/*
 * © 2026 МедКарта Казань. Все права защищены.
 *
 * Предупреждение о персональных данных в ассистенте МедКарты:
 *   PiiFirstNotice — при первом открытии: что не отправлять и почему, кнопка «Понятно»;
 *   PiiMarkedText  — реплика, остановленная проверкой, с выделенными фрагментами;
 *   PiiNoticeCard  — плашка под ней: красная (не отправлено) или жёлтая (не отправлено
 *                    внешнему ИИ, можно исправить или получить ответ без него).
 * Границы фрагментов присылает сервер (backend/privacy/piiNotice.js) — текст остаётся
 * в браузере и в ответе сервера не повторяется.
 */
import { AlertTriangle, ShieldAlert, ShieldCheck } from 'lucide-react';
import { PRIVACY_LABELS } from '@shared/contract.js';
import { piiSegments } from './piiNoticeState';

const DONT_SEND = [
  'ФИО, имя ребёнка или родственника',
  'телефон, почту, ник или ссылку на соцсеть',
  'адрес с номером дома или квартиры',
  'дату рождения',
  'номера паспорта, СНИЛС, полиса, карт и счетов',
  'место работы или учёбы',
];

export function PiiFirstNotice({ onAccept, compact = false }) {
  return (
    <div className={`flex h-full flex-col justify-center ${compact ? 'px-1' : 'px-2'}`} role="dialog" aria-labelledby="ai-pii-notice-title" data-testid="ai-pii-notice">
      <div className="rounded-2xl border border-violet-100 bg-violet-50/70 p-4 dark:border-violet-500/30 dark:bg-violet-950/40">
        <div className="flex items-center gap-2 text-violet-700 dark:text-violet-300">
          <ShieldCheck size={compact ? 18 : 20} aria-hidden="true" />
          <h3 id="ai-pii-notice-title" className={`font-bold ${compact ? 'text-[14px]' : 'text-[15px]'}`}>Пожалуйста, не отправляйте персональные данные</h3>
        </div>
        <p className={`mt-2 text-slate-700 dark:text-slate-200 ${compact ? 'text-[12.5px]' : 'text-[13.5px]'}`}>Чтобы подобрать врача, достаточно описать жалобу и удобное время. Не пишите:</p>
        <ul className={`mt-1.5 list-disc space-y-0.5 pl-5 text-slate-700 dark:text-slate-200 ${compact ? 'text-[12.5px]' : 'text-[13.5px]'}`}>
          {DONT_SEND.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <p className={`mt-2.5 text-slate-500 dark:text-slate-400 ${compact ? 'text-[11.5px]' : 'text-[12.5px]'}`}>
          <strong className="font-semibold text-slate-600 dark:text-slate-300">Почему.</strong>{' '}
          Для подбора врача часть запроса обрабатывает внешний ИИ. Запросы не сохраняются и не связываются с аккаунтом, но надёжнее, когда персональных данных в них нет совсем. Если они попадутся, ассистент выделит их и попросит отправить запрос без них.
        </p>
        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={onAccept}
            className="rounded-xl bg-violet-600 px-4 py-2 text-[13.5px] font-semibold text-white shadow-sm transition-colors hover:bg-violet-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
            data-testid="ai-pii-accept"
          >
            Понятно
          </button>
          <a href="/legal/privacy" target="_blank" rel="noopener" className="text-[12.5px] text-violet-700 underline underline-offset-2 hover:text-violet-900 dark:text-violet-300">Подробнее</a>
        </div>
      </div>
    </div>
  );
}

const MARK_CLASS = {
  block: 'rounded bg-rose-200 px-0.5 text-rose-900 ring-1 ring-rose-400 dark:bg-rose-500/40 dark:text-rose-50 dark:ring-rose-400/70',
  warn: 'rounded bg-amber-200 px-0.5 text-amber-950 ring-1 ring-amber-400 dark:bg-amber-400/40 dark:text-amber-50 dark:ring-amber-300/70',
};

export function PiiMarkedText({ text, privacy }) {
  return piiSegments(text, privacy).map((segment, index) => (segment.level ? (
    <mark
      key={`m${index}`}
      className={MARK_CLASS[segment.level]}
      title={PRIVACY_LABELS[segment.label] || 'персональные данные'}
      data-testid="ai-pii-mark"
      data-level={segment.level}
    >
      {segment.text}
    </mark>
  ) : <span key={`t${index}`}>{segment.text}</span>));
}

const labelsOf = (privacy) => [...new Set((privacy?.items || []).map((item) => PRIVACY_LABELS[item.label]).filter(Boolean))];

export function PiiNoticeCard({ privacy, active, disabled, onEdit, onLocal, compact = false }) {
  const block = privacy.level === 'block';
  const labels = labelsOf(privacy);
  const size = compact ? 'text-[12.5px]' : 'text-[13px]';
  return (
    <div
      className={`rounded-2xl border px-3.5 py-3 ${size} ${block
        ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-100'
        : 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-50'}`}
      role="alert"
      data-testid="ai-privacy-card"
      data-level={privacy.level}
    >
      <div className="flex items-center gap-2 font-semibold">
        {block ? <ShieldAlert size={16} aria-hidden="true" /> : <AlertTriangle size={16} aria-hidden="true" />}
        {block ? 'Сообщение не отправлено' : 'Не отправлено внешнему ИИ'}
      </div>
      <p className="mt-1 leading-snug">
        {block
          ? <>В нём есть персональные данные — они выделены красным{labels.length ? `: ${labels.join(', ')}` : ''}. Уберите их и отправьте ещё раз — текст уже в поле ввода.</>
          : <>Похоже, здесь могут быть персональные данные — они выделены жёлтым{labels.length ? `: ${labels.join(', ')}` : ''}. Исправьте запрос или получите ответ без внешнего ИИ: он проще и без уточняющих вопросов.</>}
      </p>
      {!block && active && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onEdit}
            disabled={disabled}
            className="rounded-full border border-amber-300 bg-white px-3 py-1.5 font-medium text-amber-900 shadow-sm transition-colors hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-50 dark:border-amber-400/50 dark:bg-slate-800 dark:text-amber-100 dark:hover:bg-slate-700"
            data-testid="ai-pii-edit"
          >
            Исправить
          </button>
          <button
            type="button"
            onClick={onLocal}
            disabled={disabled}
            className="rounded-full bg-amber-500 px-3 py-1.5 font-semibold text-white shadow-sm transition-colors hover:bg-amber-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-50"
            data-testid="ai-pii-local"
          >
            Ответить без внешнего ИИ
          </button>
        </div>
      )}
    </div>
  );
}
