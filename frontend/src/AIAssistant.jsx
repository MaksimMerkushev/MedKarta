/*
 * © 2026 МедКарта Казань. Все права защищены.
 * Этот код является интеллектуальной собственностью автора.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion as Motion, useReducedMotion } from 'motion/react';
import { Bot, X, Send, RotateCcw } from 'lucide-react';
import { analyzeSymptoms } from './services/ai';
import { cleanText, LIMITS } from '@shared/contract.js';
import { PiiFirstNotice, PiiMarkedText, PiiNoticeCard } from './PiiNotice';
import { readPiiNoticeSeen, rememberPiiNoticeSeen } from './piiNoticeState';
import TopPicks from './TopPicks';
import DemoOffers from './DemoOffers';
import LabOffers from './labs/LabOffers';

/*
 * Движение отвечает на действия: окно вырастает из кнопки ассистента (снизу
 * справа; на телефоне — выезжает снизу), своя реплика «вылетает» справа от
 * поля ввода, ответ проявляется слева, пока ассистент думает — три точки.
 * При prefers-reduced-motion — без перемещений (MotionConfig ниже).
 */
const WINDOW_SPRING = { type: 'spring', stiffness: 380, damping: 32, mass: 0.9 };
const SHEET_EASE = [0.32, 0.72, 0, 1];
const USER_BUBBLE = {
  initial: { opacity: 0, x: 18, y: 8, scale: 0.94 },
  animate: { opacity: 1, x: 0, y: 0, scale: 1 },
  transition: { type: 'spring', stiffness: 520, damping: 34 },
};
const ASSISTANT_BUBBLE = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
};

function TypingDots({ isMobile }) {
  return (
    <Motion.div
      className="flex justify-start"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      data-testid="ai-typing"
    >
      <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-600 dark:bg-slate-700">
        <span className="flex items-center gap-1" aria-hidden="true">
          {[0, 1, 2].map((dot) => (
            <Motion.span
              key={dot}
              className={`block rounded-full bg-violet-500 ${isMobile ? 'h-2 w-2' : 'h-1.5 w-1.5'}`}
              animate={{ y: [0, -4, 0], opacity: [0.45, 1, 0.45] }}
              transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut', delay: dot * 0.15 }}
            />
          ))}
        </span>
        <span className="text-sm text-slate-500 dark:text-slate-400">Думаю...</span>
      </div>
    </Motion.div>
  );
}

const bumpId = (ref) => {
  ref.current += 1;
  return ref.current;
};

const GREETING = {
  id: 0,
  role: 'assistant',
  content:
    'Привет! 👋 Я ваш навигатор по МедКарте. Расскажите, какой специалист вам нужен или на что вы жалуетесь, и я помогу найти врача и построить маршрут.',
};

// Пользователю — понятный текст; технические детали остаются в журнале сервера.
const friendlyError = (error) => {
  switch (error?.code) {
    case 'timeout':
      return 'Ответ занял слишком много времени. Попробуйте ещё раз через пару секунд 🔄';
    case 'network':
      return 'Нет связи с сервером. Проверьте интернет-соединение и попробуйте снова.';
    case 'rate_limit':
      return 'Слишком много запросов подряд. Давайте сделаем небольшую паузу и продолжим 🙏';
    case 'unavailable':
      return 'Сервис временно недоступен. Мы уже работаем над этим!';
    case 'login_required':
      return 'Сессия личного кабинета закончилась — войдите снова, чтобы продолжить разговор.';
    case 'accounts_unavailable':
      return 'Личный кабинет сейчас недоступен, поэтому ассистент тоже. Попробуйте позже.';
    case 'password_change_required':
      return 'Сначала смените временный пароль в профиле — после этого ассистент станет доступен.';
    default:
      return 'Что-то пошло не так. Попробуйте ещё раз через пару секунд 🔄';
  }
};

/**
 * Что происходит с запросом (152-ФЗ): не сохраняется и не связывается с
 * аккаунтом; для подбора врача часть запроса уходит внешней модели — поэтому
 * персональные данные в нём не нужны (internal-docs/privacy/04-health-data.md).
 */
function PrivacyNote({ className = '' }) {
  return (
    <p className={`leading-snug text-slate-400 dark:text-slate-500 ${className}`} data-testid="ai-privacy-note">
      <strong className="font-semibold text-slate-500 dark:text-slate-400">Не отправляйте персональные данные:</strong> ФИО, телефон, адрес, номера документов. Запросы не сохраняются и не связываются с аккаунтом; для подбора врача часть запроса обрабатывает внешний ИИ.{' '}
      <a href="/legal/privacy" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-slate-600 dark:hover:text-slate-300">Подробнее</a>
    </p>
  );
}

export default function AIAssistant({
  demoNotice = false,
  isOpen,
  onClose,
  onApplyTriage,
  isMobile,
  topInset = 24,
  picks = null,
  onFocusPick,
  onRoutePick,
  onShowAllPicks,
  bookings = null,
  labs = null,
  bookingOrigin = null,
  bookingPlanId = null,
  bookingsRefresh = 0,
  onBookOption,
  onRouteOption = null,
  onSelectPlan,
  onRequestOrigin,
  onLoginRequired,
}) {
  const [messages, setMessages] = useState([GREETING]);
  // Приветствие в демо сразу говорит, что врачи ненастоящие: панель с пометкой на телефоне скрыта.
  const shownMessages = demoNotice
    ? messages.map((message) => (message.id === GREETING.id ? { ...message, content: `${message.content} Сейчас это демо-версия: врачи и клиники вымышлены.` } : message))
    : messages;
  // У каждой реплики свой id: к ответу ассистента привязывается подборка «топ-3».
  const nextIdRef = useRef(1);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  // Предупреждение о персональных данных при первом открытии: пока не «Понятно», поле закрыто.
  const [noticeSeen, setNoticeSeen] = useState(readPiiNoticeSeen);
  // После жёлтого предупреждения: до нового разговора запросы идут только локально.
  const [localMode, setLocalMode] = useState(false);
  // Счётчик отправок: на каждую значок «самолётика» улетает и возвращается.
  const [sent, setSent] = useState(0);
  const reduceMotion = useReducedMotion();
  const messagesEndRef = useRef(null);
  // Последняя реплика с жёлтым предупреждением: после ответа окно стоит на ней, а не на подборе.
  const warnAnchorRef = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    if (!messagesEndRef.current) return undefined;
    const last = messages[messages.length - 1];
    /*
     * Ответ после жёлтого предупреждения — окно встаёт на реплику с подсветкой: видны она,
     * плашка, ответ и начало подбора (подбор сам к себе не прокручивает, holdScroll).
     * Красная плашка — целиком, после появления. Остальное — к концу переписки.
     */
    if (last?.afterWarn) {
      const timer = setTimeout(() => warnAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 320);
      return () => clearTimeout(timer);
    }
    messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (last?.kind !== 'privacy') return undefined;
    const timer = setTimeout(() => messagesEndRef.current?.scrollIntoView({ block: 'nearest' }), 320);
    return () => clearTimeout(timer);
  }, [messages, isLoading]);

  useEffect(() => {
    if (isOpen && !isMobile && noticeSeen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen, isMobile, noticeSeen]);

  const acceptNotice = useCallback(() => {
    rememberPiiNoticeSeen();
    setNoticeSeen(true);
  }, []);

  // На время запроса поле отключено и фокус уходит на <body>; после ответа возвращаем его.
  const wasLoadingRef = useRef(false);
  useEffect(() => {
    if (wasLoadingRef.current && !isLoading && isOpen && !isMobile) {
      inputRef.current?.focus();
    }
    wasLoadingRef.current = isLoading;
  }, [isLoading, isOpen, isMobile]);

  // Закрытие окна не должно оставлять висящий запрос и обновлять состояние
  // размонтированного диалога.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Ассистент держит контекст всей переписки («а завтра?» дополняет прошлый
  // запрос); перезапуск, как и «давай заново», сбрасывает прежние условия.
  const handleRestart = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
    setInputValue('');
    setLocalMode(false);
    setMessages([GREETING]);
    inputRef.current?.focus();
  }, []);

  const handleClose = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
    onClose?.();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      // Esc в чужом поле ввода относится к нему (в строке поиска закрывает
      // подсказки), а закрытие чата стирает переписку.
      const target = event.target instanceof Element ? event.target : null;
      const insideAssistant = Boolean(target?.closest('[aria-label="AI-помощник МедКарты"]'));
      const editableElsewhere = Boolean(target?.closest('input, textarea, select, [contenteditable="true"]')) && !insideAssistant;
      if (editableElsewhere) return;
      handleClose();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  /*
   * Ответ кнопкой под подбором («вечера», «в любой день») тоже пишется в
   * историю: иначе следующая реплика («а в пятницу?») снова спрашивает
   * «утра или вечера?» или возвращает снятое условие.
   */
  const sendText = useCallback(async (text, { fromInput = false } = {}) => {
    const userText = String(text || '').trim().slice(0, LIMITS.MAX_MESSAGE_CHARS);
    if (!userText || isLoading || !noticeSeen) {
      return;
    }

    if (fromInput) setInputValue('');
    setSent((count) => count + 1);
    const userId = bumpId(nextIdRef);
    const nextMessages = [...messages, { id: userId, role: 'user', content: userText, ...(localMode ? { local: true } : {}) }];
    setMessages(nextMessages);
    setIsLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await analyzeSymptoms(nextMessages, { signal: controller.signal });
      if (controller.signal.aborted) {
        return;
      }

      const messageId = bumpId(nextIdRef);
      /*
       * Персональные данные: фрагменты подсвечиваются по границам от сервера — в той же
       * строке, что видел сервер (пробелы схлопнуты так же).
       *   красное — реплика «не отправлена» (в историю не идёт), текст возвращается в поле;
       *   жёлтое  — ответ уже получен без внешнего ИИ; реплика помечается local, и разговор
       *             дальше тоже идёт без него.
       */
      const shown = result.privacy ? cleanText(userText, LIMITS.MAX_MESSAGE_CHARS) || userText : userText;
      const card = result.privacy ? { id: bumpId(nextIdRef), role: 'assistant', kind: 'privacy', privacy: result.privacy } : null;
      if (result.privacy?.level === 'block') {
        setMessages((prev) => [
          ...prev.map((message) => (message.id === userId ? { ...message, content: shown, withheld: true, privacy: result.privacy } : message)),
          card,
        ]);
        setInputValue(userText);
        return;
      }
      if (result.privacy) setLocalMode(true);
      setMessages((prev) => [
        ...(card ? prev.map((message) => (message.id === userId ? { ...message, content: shown, local: true, privacy: result.privacy } : message)) : prev),
        ...(card ? [card] : []),
        { id: messageId, role: 'assistant', content: result.replyText, quickReplies: result.quickReplies || null, ...(card ? { afterWarn: true } : {}) },
      ]);
      onApplyTriage?.(result, { messageId });
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      setMessages((prev) => [...prev, { id: bumpId(nextIdRef), role: 'assistant', content: friendlyError(error) }]);
      // Сервер не узнал вход (сессия истекла или стёрта) — интерфейс выходит из кабинета.
      if (error?.code === 'login_required') onLoginRequired?.();
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsLoading(false);
      }
    }
  }, [isLoading, messages, onApplyTriage, onLoginRequired, noticeSeen, localMode]);

  const handleSend = useCallback(() => sendText(inputValue, { fromInput: true }), [sendText, inputValue]);

  const charCount = inputValue.length;
  const isNearLimit = charCount > LIMITS.MAX_MESSAGE_CHARS - 100;

  const renderMessages = (bubbleClass) => (!noticeSeen ? (
    <PiiFirstNotice onAccept={acceptNotice} compact={!isMobile} />
  ) : (
    <div className="space-y-4">
      <AnimatePresence initial={false}>
      {shownMessages.map((msg) => (
        <Motion.div key={msg.id} {...(msg.role === 'user' ? USER_BUBBLE : ASSISTANT_BUBBLE)} style={{ transformOrigin: msg.role === 'user' ? 'bottom right' : 'top left' }}>
          {msg.kind === 'privacy' ? (
            <PiiNoticeCard privacy={msg.privacy} compact={!isMobile} />
          ) : (
          <div className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`} ref={msg.privacy?.level === 'warn' ? warnAnchorRef : undefined}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 ${bubbleClass} leading-relaxed shadow-sm ${
                msg.privacy
                  ? `rounded-tr-sm border border-dashed bg-white text-slate-800 dark:bg-slate-800 dark:text-slate-100 ${msg.privacy?.level === 'block' ? 'border-rose-300 dark:border-rose-500/60' : 'border-amber-300 dark:border-amber-400/60'}`
                  : msg.role === 'user'
                    ? 'bg-violet-600 text-white rounded-tr-sm'
                    : 'bg-slate-50 text-slate-700 border border-slate-100 rounded-tl-sm dark:bg-slate-700 dark:border-slate-600 dark:text-slate-200'
              }`}
              data-testid={msg.withheld ? 'ai-withheld-message' : undefined}
            >
              {msg.privacy ? <PiiMarkedText text={msg.content} privacy={msg.privacy} /> : msg.content}
            </div>
          </div>
          )}
          {/* Ответы на уточняющий вопрос — кнопками, только под последней репликой. */}
          {msg.role === 'assistant' && msg.quickReplies?.length > 0 && msg.id === messages[messages.length - 1]?.id && (
            <div className="mt-2 flex flex-wrap gap-2 pl-1" role="group" aria-label="Варианты ответа">
              {msg.quickReplies.map((label) => (
                <button
                  key={label}
                  type="button"
                  disabled={isLoading}
                  onClick={() => sendText(label)}
                  className="rounded-full border border-violet-200 bg-white px-3 py-1.5 text-[13px] font-medium text-violet-700 shadow-sm transition-colors hover:bg-violet-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-50 dark:border-violet-500/40 dark:bg-slate-800 dark:text-violet-200 dark:hover:bg-slate-700"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {msg.role === 'assistant' && bookings?.[msg.id] && (
            <DemoOffers
              booking={bookings[msg.id]}
              origin={bookingOrigin}
              planId={bookingPlanId}
              refreshKey={bookingsRefresh}
              compact={!isMobile}
              autoScroll={msg.id === messages[messages.length - 1]?.id}
              holdScroll={Boolean(msg.afterWarn)}
              onSelectPlan={onSelectPlan}
              onBook={onBookOption}
              onFocus={(option) => onFocusPick?.({ lat: option.clinic.lat, lng: option.clinic.lng })}
              onRoute={onRouteOption}
              onRequestOrigin={onRequestOrigin}
              onAnswer={isLoading ? null : sendText}
            />
          )}
          {msg.role === 'assistant' && labs?.[msg.id] && (
            <LabOffers
              labs={labs[msg.id]}
              origin={bookingOrigin}
              compact={!isMobile}
              autoScroll={msg.id === messages[messages.length - 1]?.id}
              holdScroll={Boolean(msg.afterWarn)}
            />
          )}
          {msg.role === 'assistant' && !bookings?.[msg.id] && picks?.[msg.id] && (
            <TopPicks
              state={picks[msg.id]}
              compact={!isMobile}
              autoScroll={msg.id === messages[messages.length - 1]?.id}
              holdScroll={Boolean(msg.afterWarn)}
              onFocus={onFocusPick}
              onRoute={onRoutePick}
              onShowAll={() => onShowAllPicks?.(msg.id)}
            />
          )}
        </Motion.div>
      ))}
      {isLoading && <TypingDots key="typing" isMobile={isMobile} />}
      </AnimatePresence>
      <div ref={messagesEndRef} />
    </div>
  ));

  /* Разговор без внешнего ИИ — заметная строка над полем ввода, сброс — «Новый разговор». */
  const localModeNote = (className) => (localMode ? (
    <p className={`mb-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100 ${className}`} data-testid="ai-local-mode">
      Этот разговор — без внешнего ИИ. Чтобы вернуть его, начните новый разговор (↺).
    </p>
  ) : null);

  /* Кнопка отправки: нажатие сжимает её, «самолётик» улетает вверх-вправо и возвращается. */
  const sendIcon = (size) => (
    <Motion.span
      key={sent}
      className="flex"
      animate={sent === 0 || reduceMotion ? { x: 0, y: 0, opacity: 1 } : { x: [0, 16, -12, 0], y: [0, -16, 12, 0], opacity: [1, 0, 0, 1] }}
      transition={{ duration: 0.45, times: [0, 0.45, 0.46, 1], ease: 'easeOut' }}
    >
      <Send size={size} aria-hidden="true" />
    </Motion.span>
  );

  const mobileWindow = () => (
      <Motion.div
        key="ai-mobile"
        className="ai-assistant-mobile fixed inset-0 z-[1100] flex flex-col bg-white dark:bg-slate-800"
        role="dialog"
        aria-modal="true"
        aria-label="AI-помощник МедКарты"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.36, ease: SHEET_EASE }}
      >
        <div
          className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-violet-50 to-white px-4 py-3 dark:border-slate-700 dark:from-slate-700 dark:to-slate-800"
          style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-violet-100 text-violet-600 dark:bg-violet-900 dark:text-violet-300">
              <Bot size={22} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[15px] font-bold text-slate-800 dark:text-white">AI-Помощник</div>
              <div className="text-[11px] uppercase tracking-wider text-violet-600 dark:text-violet-400">
                Подбор специалиста и маршрута
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 1 && (
              <button
                type="button"
                onClick={handleRestart}
                aria-label="Начать новый разговор"
                title="Новый разговор: прежние условия не учитываются"
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 transition-colors active:bg-slate-100 dark:active:bg-slate-700"
                data-testid="ai-restart"
              >
                <RotateCcw size={19} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Закрыть помощника"
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 transition-colors active:bg-slate-100 dark:active:bg-slate-700"
            >
              <X size={22} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          className="ai-messages-area flex-1 overflow-y-auto p-4"
          style={{ WebkitOverflowScrolling: 'touch' }}
          aria-live="polite"
        >
          {renderMessages('py-3 text-[14px]')}
        </div>

        <div className="border-t border-slate-100 p-3 dark:border-slate-700" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
          {localModeNote('text-[12px]')}
          <div className="relative flex items-center gap-2">
            <label className="sr-only" htmlFor="ai-input-mobile">
              Опишите, какой специалист нужен
            </label>
            <input
              id="ai-input-mobile"
              ref={inputRef}
              type="text"
              value={inputValue}
              maxLength={LIMITS.MAX_MESSAGE_CHARS}
              onChange={(event) => setInputValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleSend();
                }
              }}
              placeholder={noticeSeen ? 'Опишите симптомы...' : 'Сначала прочитайте предупреждение'}
              disabled={isLoading || !noticeSeen}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 pl-4 pr-14 py-3.5 text-[15px] text-slate-800 caret-violet-600 outline-none transition-all placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-300 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:caret-violet-300 dark:placeholder:text-slate-500"
            />
            <Motion.button
              type="button"
              onClick={handleSend}
              disabled={!inputValue.trim() || isLoading || !noticeSeen}
              aria-label="Отправить сообщение"
              whileTap={{ scale: 0.88 }}
              className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center overflow-hidden rounded-xl bg-violet-600 text-white disabled:opacity-50"
            >
              {sendIcon(18)}
            </Motion.button>
          </div>
          {isNearLimit && (
            <div className="mt-1 text-right text-[11px] text-slate-400">
              {charCount} / {LIMITS.MAX_MESSAGE_CHARS}
            </div>
          )}
          <PrivacyNote className="mt-2 text-[11.5px]" />
        </div>
      </Motion.div>
  );

  const desktopWindow = () => (
    <Motion.div
      key="ai-desktop"
      className={`absolute bottom-20 right-6 z-[1050] flex max-w-[calc(100%-48px)] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800 ${bookings ? 'w-[380px]' : 'w-[350px]'}`}
      /*
       * Правый край карты общий с маршрутом: окно не выше, чем от низа
       * карточки маршрута (topInset) до своего нижнего отступа; переписка
       * ужимается, шапка и поле ввода — нет.
       */
      style={{ maxHeight: `calc(100% - ${topInset + 80}px)`, transformOrigin: 'bottom right' }}
      role="dialog"
      aria-label="AI-помощник МедКарты"
      initial={{ opacity: 0, y: 24, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 18, scale: 0.95, transition: { duration: 0.16, ease: 'easeIn' } }}
      transition={WINDOW_SPRING}
    >
      <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-gradient-to-r from-violet-50 to-white px-4 py-3 dark:border-slate-700 dark:from-slate-700 dark:to-slate-800">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-100 text-violet-600 dark:bg-violet-900 dark:text-violet-300">
            <Bot size={18} aria-hidden="true" />
          </div>
          <div>
            <div className="text-[13px] font-bold text-slate-800 dark:text-white">AI-Помощник</div>
            <div className="text-[10px] uppercase tracking-wider text-violet-600 dark:text-violet-400">
              Подбор специалиста и маршрута
            </div>
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          {messages.length > 1 && (
            <button
              type="button"
              onClick={handleRestart}
              aria-label="Начать новый разговор"
              title="Новый разговор: прежние условия не учитываются"
              className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-violet-600 dark:hover:bg-slate-700"
              data-testid="ai-restart"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={handleClose}
            aria-label="Закрыть помощника"
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* В режиме записи под ответом — карточки со временем приёма: окно выше. */}
      <div className={`${bookings ? 'h-[480px]' : 'h-[400px]'} min-h-0 shrink overflow-y-auto p-4 scrollbar-thin`} aria-live="polite">
        {renderMessages('py-2.5 text-[13px]')}
      </div>

      <div className="shrink-0 border-t border-slate-100 p-3 dark:border-slate-700">
        {localModeNote('text-[11px]')}
        <div className="relative flex items-center gap-2">
          <label className="sr-only" htmlFor="ai-input-desktop">
            Опишите, какой специалист нужен
          </label>
          <input
            id="ai-input-desktop"
            ref={inputRef}
            type="text"
            value={inputValue}
            maxLength={LIMITS.MAX_MESSAGE_CHARS}
            onChange={(event) => setInputValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                handleSend();
              }
            }}
            placeholder={noticeSeen ? 'Опишите симптомы...' : 'Сначала прочитайте предупреждение'}
            disabled={isLoading || !noticeSeen}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-4 pr-10 py-2.5 text-[13px] text-slate-800 caret-violet-600 outline-none transition-all placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-300 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:caret-violet-300 dark:placeholder:text-slate-500"
          />
          <Motion.button
            type="button"
            onClick={handleSend}
            disabled={!inputValue.trim() || isLoading || !noticeSeen}
            aria-label="Отправить сообщение"
            whileHover={inputValue.trim() && !isLoading ? { scale: 1.06 } : undefined}
            whileTap={{ scale: 0.88 }}
            className="absolute right-2 top-1.5 flex h-[30px] w-[30px] items-center justify-center overflow-hidden rounded-lg bg-violet-600 text-white disabled:opacity-50"
          >
            {sendIcon(14)}
          </Motion.button>
        </div>
        {isNearLimit && (
          <div className="mt-1 text-right text-[11px] text-slate-400">
            {charCount} / {LIMITS.MAX_MESSAGE_CHARS}
          </div>
        )}
        <PrivacyNote className="mt-1.5 text-[10.5px]" />
      </div>
    </Motion.div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>{isOpen && (isMobile ? mobileWindow() : desktopWindow())}</AnimatePresence>
    </MotionConfig>
  );
}
