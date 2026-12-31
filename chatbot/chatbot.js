/*
 * POSX in-app assistant (chatbot) – front end only.
 *
 * Plain JavaScript, no libraries. Mount it once in the app shell; it keeps the
 * conversation while the user moves between screens.
 *
 *   PosxChatbot.mount({
 *     adapter,                       // the app's services (see README.md)
 *     launcher: 'header' | 'floating',
 *     launcherSlot: Element,         // where the header launcher goes
 *     panelSide: 'start' | 'end',    // POS: 'start' keeps cart and Checkout clear
 *     iconBase: 'assets/pos/'
 *   });
 *
 * Security: every string from the backend is inserted with textContent, never
 * innerHTML. Permissions are decided by the backend; hiding a button here is
 * not a security control.
 */
(function (global) {
  'use strict';

  var STORE_PREFIX = 'posx.chatbot.v1.';

  // Exact SVG exports from the Beta 3 Copilot Figma (node 2343:4319) and the Sales App file.
  // ICONS are recoloured with a mask; PICTURES are shown as-is (<img>), keeping Figma colours.
  var ICONS = {
    stop: 'xcircle.svg',
    warning: 'alert-circle.svg',
    error: 'alert-circle.svg',
    lock: 'alert-circle.svg',
    success: 'check-circle.svg',
    talkPause: 'talk-pause.svg',      // Talk mode controls (recoloured)
    talkStop: 'talk-stop.svg',
    talkSkip: 'talk-skip.svg',
    talkMic: 'microphone-02.svg',
    talkEnd: 'x-close.svg',
    screen_home: 'screen-home.svg',   // "Opening …" card: the backend picks one with content.screen.icon
    screen_receipt: 'box.svg',
    screen_pos: 'shopping-cart01.svg',
    screen: 'file02.svg'              // any other screen
  };
  var PICTURES = {
    mic: 'microphone-02.svg',       // Voice input
    talk: 'voice-talk.svg',         // Talk mode (hands-free voice conversation)
    tuck: 'chevron-down.svg',       // Hide the orb to the screen edge (rotated in CSS)
    orbSm: 'star-orb-sm.svg',       // Copilot/Orb sm (header)
    orbLg: 'star-orb-lg.svg',       // Copilot/Orb lg (welcome, launcher)
    avatar: 'star-avatar.svg',      // Copilot/AI Avatar
    chip: 'star-chip.svg',          // Copilot/Prompt Chip
    newChat: 'edit-05.svg',
    expand: 'expand-06.svg',
    close: 'x-close.svg',
    send: 'cp-send-01.svg',
    info: 'info-circle.svg',        // Copilot/Tip Note
    thumbsUp: 'thumbs-up.svg',
    thumbsDown: 'thumbs-down.svg',
    restore: 'expand-02.svg',             // Minimized Bar › Restore
    closeLight: 'x-close-light.svg',      // Minimized Bar › Close
    alertError: 'alert-circle-error.svg', // Alert (error) featured icon
    alertInfo: 'info-circle-gray.svg',    // Alert (gray) featured icon
    stepDone: 'check-circle-step.svg',    // Thinking – Step Progress
    fieldDone: 'check-circle-field.svg',  // Product details card › field done
    fieldPending: 'alert-circle-field.svg', // Product details card › field still needed
    record: 'box.svg',                    // Preview card › featured icon
    created: 'check-circle-created.svg',  // Created card › featured icon
    alertSuccess: 'check-circle-alert-success.svg', // Alert (success)
    tagClose: 'x-close-tag.svg',          // Input Bar › field Tag › remove
    pattern: 'pattern.svg',         // Welcome: Background pattern decorative
    patternMask: 'pattern-mask.svg'
  };

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function el(tag, props, children) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else node.setAttribute(k, v === true ? '' : String(v));
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function mount(options) {
    var opts = options || {};
    var adapter = opts.adapter;
    if (!adapter || !adapter.api) throw new Error('PosxChatbot.mount: adapter with api is required');
    var iconBase = opts.iconBase || 'assets/pos/';
    var launcherMode = opts.launcher || 'floating';
    var panelSide = opts.panelSide || (launcherMode === 'header' ? 'start' : 'end');
    var storage = adapter.storage || global.sessionStorage;
    var user = (adapter.user && adapter.user()) || { userId: 'anonymous' };
    var storeKey = STORE_PREFIX + user.userId;
    // Assistant persona (optional): { name } gives Copilot a name in the header,
    // greeting, message avatar and typing line. Without it the panel shows "Posibolt Copilot".
    var persona = opts.assistant && opts.assistant.name ? opts.assistant : null;
    function botName() { return persona ? persona.name : t('chat.title'); }

    // ---------- state ----------
    var state = load() || { conversationId: uid('conv'), messages: [], open: false };
    // minimized: the panel is folded into the Minimized Bar; wide: last panel size, restored with it;
    // seen: how many messages the user had seen when the panel was minimized.
    var pending = null; // { controller, retry }

    function load() {
      try { return JSON.parse(storage.getItem(storeKey)); } catch (e) { return null; }
    }
    function save() {
      try { storage.setItem(storeKey, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
    }

    // ---------- i18n + formatting through the adapter ----------
    function locale() { return (adapter.locale && adapter.locale()) || { lang: 'en', dir: 'ltr' }; }
    function t(key, params) {
      if (adapter.t) { var v = adapter.t(key, params); if (v && v !== key) return v; }
      var lang = locale().lang;
      var table = (global.PosxChatbotStrings || {})[lang] || (global.PosxChatbotStrings || {}).en || {};
      var s = table[key] || ((global.PosxChatbotStrings || {}).en || {})[key] || key;
      return s.replace(/\{(\w+)\}/g, function (_, p) { return params && params[p] !== undefined ? params[p] : ''; });
    }
    function formatValue(v) {
      if (!v || typeof v !== 'object') return v === undefined || v === null ? '' : String(v);
      var f = adapter.format || {};
      switch (v.kind) {
        case 'money': {
          var cur = v.currency === 'TENANT_DEFAULT' && adapter.tenantCurrency ? adapter.tenantCurrency() : v.currency;
          return f.money ? f.money(v.amount, cur) : String(v.amount);
        }
        case 'quantity': {
          var q = f.quantity ? f.quantity(v.value) : String(v.value);
          return v.uom ? q + ' ' + v.uom : q;
        }
        case 'date': return f.date ? f.date(v.value) : v.value;
        case 'dateTime': return f.dateTime ? f.dateTime(v.value) : v.value;
        case 'reference': return v.display || v.id || '';
        case 'percent': {  // value is a fraction: 0.282 -> 28.2 %, in the user's locale
          if (f.percent) return f.percent(v.value);
          var tag = (adapter.locale && adapter.locale().tag) || undefined;
          try { return new Intl.NumberFormat(tag, { style: 'percent', maximumFractionDigits: 1 }).format(v.value); } catch (e) { return String(v.value); }
        }
        default: return v.value === undefined ? '' : String(v.value);
      }
    }
    function context() { return (adapter.getContext && adapter.getContext()) || {}; }

    // ---------- icons ----------
    function asset(file) {
      if (opts.assetUrl) return opts.assetUrl(file); // PosX Pilot: icons embedded, so they also load without a web server
      // Absolute URL: a relative url() inside a custom property resolves against the stylesheet.
      return new URL(iconBase + file, document.baseURI).href;
    }
    function icon(name, extra) {
      var file = ICONS[name];
      if (!file) return null;
      var i = el('span', { class: 'pxc-icon' + (extra ? ' ' + extra : ''), 'aria-hidden': 'true' });
      i.style.setProperty('--pxc-icon', 'url("' + asset(file) + '")');
      return i;
    }
    function picture(name, size, extra) {
      return el('img', { src: asset(PICTURES[name]), width: size, height: size, alt: '', class: extra || null });
    }
    function orb(size) {
      return el('span', { class: 'pxc-orb pxc-orb--' + size, 'aria-hidden': 'true' }, [size === 'lg' ? picture('orbLg', 28) : picture('orbSm', 14)]);
    }
    function avatar() {
      return el('span', { class: 'pxc-avatar', 'aria-hidden': 'true' }, [picture('avatar', 14)]);
    }
    // A support person's avatar: their initials (or first letter of the name).
    function agentAvatar(a) {
      return el('span', { class: 'pxc-avatar pxc-avatar--agent', 'aria-hidden': 'true', text: (a && (a.initials || (a.name || '?').charAt(0))) || '?' });
    }
    function iconBtn(name, onClick, extra) {
      return el('button', { type: 'button', class: 'pxc-icon-btn pxc-hit' + (extra ? ' ' + extra : ''), onClick: onClick }, [picture(name, 20)]);
    }
    function chip(text, onClick) {
      return el('button', { type: 'button', class: 'pxc-chip pxc-hit', onClick: onClick }, [picture('chip', 16), el('span', { text: text })]);
    }
    function num(n) {
      var f = adapter.format || {};
      return f.quantity ? f.quantity(n) : String(n);
    }

    // ---------- DOM ----------
    var root = el('div', { class: 'pxc' });
    var launcherBtn = el('button', {
      type: 'button',
      // a floating launcher sits on the same side as the panel (start = beside the POS nav, clear of the cart)
      class: launcherMode === 'header' ? 'pxc-launcher-header' : 'pxc-launcher-float' + (panelSide === 'start' ? ' pxc-launcher-float--start' : ''),
      'aria-expanded': 'false',
      'aria-controls': 'pxc-panel',
      onClick: function () { toggle(); }
    });
    // Tuck to edge (floating launcher only): a small button on the orb slides it into a tab at the
    // screen edge; the tab brings it back. Remembered per user (state.tucked).
    var floating = launcherMode !== 'header';
    var sideCls = panelSide === 'start' ? ' pxc-tuck--start' : '';
    var tuckBtn = floating ? el('button', { type: 'button', class: 'pxc-tuck pxc-hit' + sideCls, hidden: true, onClick: function (e) { tuck(true, e.detail === 0); } }, [picture('tuck', 12)]) : null;
    var edgeTab = floating ? el('button', { type: 'button', class: 'pxc-edgetab' + (panelSide === 'start' ? ' pxc-edgetab--start' : ''), hidden: true, onClick: function () { untuckAndOpen(); } }, [picture('orbLg', 14)]) : null;
    var panelTitleId = 'pxc-title';
    var log = el('div', { class: 'pxc-log', role: 'log', 'aria-live': 'polite', 'aria-relevant': 'additions', tabindex: '-1' });
    var announcer = el('div', { class: 'pxc-sr-only', role: 'status', 'aria-live': 'polite' });
    var input = el('textarea', { id: 'pxc-input', class: 'pxc-input', rows: '1' });
    // Field Tag: shown in the Input Bar after Add / Edit on a details card ("Category ×").
    var fieldTagText = el('span', { class: 'pxc-tag__text' });
    var fieldTagClose = el('button', { type: 'button', class: 'pxc-tag__close pxc-hit', onClick: function () { clearField(true); } }, [picture('tagClose', 10)]);
    var fieldTag = el('span', { class: 'pxc-tag', hidden: true }, [fieldTagText, fieldTagClose]);
    var activeField = null; // { key, label, flowId }
    var inputLabel = el('label', { for: 'pxc-input', class: 'pxc-sr-only' });
    var sendBtn = el('button', { type: 'submit', class: 'pxc-send pxc-hit' });
    // Voice input: the browser's own speech recognition (Web Speech API). No library.
    // Hidden where the browser has none. The words go into the message box; the user checks them and sends.
    var Speech = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    var voiceBtn = Speech ? el('button', { type: 'button', class: 'pxc-voice pxc-hit', 'aria-pressed': 'false', onClick: toggleVoice }, [picture('mic', 20)]) : null;
    var recog = null, voiceBase = '', voiceMsg = '';
    // Recording strip shown in the message box while listening: red dot, timer, live waveform.
    var VIZ_BARS = 28;
    var vizTime = el('span', { class: 'pxc-voiceviz__time', 'aria-hidden': 'true' });
    var vizLabel = el('span', { class: 'pxc-voiceviz__label' });
    var vizBars = el('span', { class: 'pxc-voiceviz__bars', 'aria-hidden': 'true' },
      Array.apply(null, Array(VIZ_BARS)).map(function (_, i) { return el('span', { class: 'pxc-voiceviz__bar', style: '--i:' + i }); }));
    var voiceViz = el('div', { class: 'pxc-voiceviz', hidden: true }, [
      el('span', { class: 'pxc-voiceviz__dot', 'aria-hidden': 'true' }), vizLabel, vizTime, vizBars
    ]);
    var viz = null; // { timer, raf, stream, ctx, started }
    // Talk mode: a hands-free conversation. Copilot listens, answers aloud, then listens again.
    // Browser speech recognition + speech synthesis (Web Speech API). No library. Hidden where either is missing.
    var Synth = global.speechSynthesis && global.SpeechSynthesisUtterance ? global.speechSynthesis : null;
    var talkBtn = Speech && Synth ? el('button', { type: 'button', class: 'pxc-voice pxc-talkbtn pxc-hit', onClick: function () { startTalk(); } }, [picture('talk', 20)]) : null;
    var talk = null; // { phase: 'listening' | 'thinking' | 'speaking' | 'paused', misses, recog, said, resumeAfter }
    // Talk bar (Beta 3 draft): status pill + timer, orb with a live mic ring / orbit / halo, sound wave,
    // live captions (words as heard; the answer highlighted word by word as it is read), round controls.
    var TALK_RING = 28, TALK_WAVE = 24;
    var talkPillText = el('span', { class: 'pxc-talk__pill-text' });
    var talkTimer = el('span', { class: 'pxc-talk__timer', 'aria-hidden': 'true' });
    var talkStatus = el('span', { class: 'pxc-talk__pill', role: 'status', 'aria-live': 'polite' }, [el('i', { 'aria-hidden': 'true' }), talkPillText, talkTimer]);
    var talkWho = el('span', { class: 'pxc-talk__who' });
    var talkRing = el('div', { class: 'pxc-talk__ring' }, Array.apply(null, Array(TALK_RING)).map(function (_, i) {
      return el('b', { style: 'transform: rotate(' + (i * 360 / TALK_RING).toFixed(2) + 'deg)' });
    }));
    var talkOrb = orb('lg');
    var talkVisual = el('div', { class: 'pxc-talk__stage', 'aria-hidden': 'true' }, [
      talkRing,
      el('div', { class: 'pxc-talk__orbit' }, [el('s')]),
      el('div', { class: 'pxc-talk__halo' }), el('div', { class: 'pxc-talk__halo pxc-talk__halo--2' }),
      talkOrb
    ]);
    var talkWave = el('div', { class: 'pxc-talk__wave', 'aria-hidden': 'true' }, Array.apply(null, Array(TALK_WAVE)).map(function () { return el('span'); }));
    var talkCaption = el('p', { class: 'pxc-talk__caption', dir: 'auto' });
    function talkCtl(cls, onClick) {
      var b = el('button', { type: 'button', class: 'pxc-talk__btn ' + cls + ' pxc-hit', onClick: onClick });
      var lbl = el('span', { class: 'pxc-talk__btn-label', 'aria-hidden': 'true' });
      var wrap = el('div', { class: 'pxc-talk__ctl' }, [b, lbl]);
      return { btn: b, label: lbl, wrap: wrap };
    }
    var talkSkipCtl = talkCtl('pxc-talk__btn--skip', function () { talkSkip(); });
    var talkMainCtl = talkCtl('pxc-talk__btn--main', function () { talkMain(); });
    var talkEndCtl = talkCtl('pxc-talk__btn--end', function () { endTalk(true); });
    var talkMainBtn = talkMainCtl.btn;
    var talkBar = el('div', { class: 'pxc-talk', hidden: true, role: 'group' }, [
      el('div', { class: 'pxc-talk__top' }, [talkStatus, talkWho]),
      talkVisual,
      talkWave,
      talkCaption,
      el('div', { class: 'pxc-talk__ctrls' }, [talkSkipCtl.wrap, talkMainCtl.wrap, talkEndCtl.wrap])
    ]);
    var disclaimer = el('p', { class: 'pxc-disclaimer' });
    var titleEl = el('h2', { id: panelTitleId, class: 'pxc-head__title' });
    var subEl = el('p', { class: 'pxc-head__sub' });
    var headIcon = el('span', { class: 'pxc-head__icon' });
    // Shown while a support person is in the chat: ends the live chat and hands back to the assistant.
    var endAgentBtn = el('button', { type: 'button', class: 'pxc-btn pxc-btn--sm pxc-hit', hidden: true, onClick: endAgent });
    var suggestLabel = null;
    var wide = !!state.wide;
    var newBtn = iconBtn('newChat', newConversation);
    var expandBtn = iconBtn('expand', toggleWide);
    expandBtn.setAttribute('aria-pressed', 'false');
    var closeBtn = iconBtn('close', function () { close(true); });
    var inputBar = el('div', { class: 'pxc-inputbar' }, [el('div', { class: 'pxc-inputbar__main' }, [voiceViz, fieldTag, input]), voiceBtn, talkBtn, sendBtn]);
    var form = el('form', { class: 'pxc-composer', onSubmit: onSubmit }, [
      inputLabel,
      talkBar,
      inputBar,
      disclaimer
    ]);
    var panel = el('aside', {
      id: 'pxc-panel',
      class: 'pxc-panel pxc-panel--' + panelSide,
      'aria-labelledby': panelTitleId,
      hidden: true
    }, [
      el('div', { class: 'pxc-head' }, [
        el('div', { class: 'pxc-head__title-wrap' }, [headIcon, el('div', { class: 'pxc-head__titles' }, [titleEl, subEl])]),
        el('div', { class: 'pxc-head__actions' }, [endAgentBtn, newBtn, expandBtn, closeBtn])
      ]),
      log,
      form,
      announcer
    ]);

    // Minimized Bar (Beta 3, node 2347:26722): the conversation is kept; click the bar to restore the last size.
    var miniTitle = el('span', { class: 'pxc-minibar__title', dir: 'auto' });
    var miniStatus = el('span', { class: 'pxc-minibar__status', role: 'status', 'aria-live': 'polite' });
    var inHeader = launcherMode === 'header' && !!opts.launcherSlot;
    var miniMain = el('button', { type: 'button', class: 'pxc-minibar__main pxc-hit', 'aria-controls': 'pxc-panel', 'aria-expanded': 'false', onClick: function () { open(); } }, [
      orb(inHeader ? 'sm' : 'lg'),
      el('span', { class: 'pxc-minibar__text' }, [miniTitle, miniStatus])
    ]);
    var miniRestore = el('button', { type: 'button', class: 'pxc-icon-btn pxc-icon-btn--sm pxc-hit', onClick: function () { open(); } }, [picture('restore', 20)]);
    var miniClose = el('button', { type: 'button', class: 'pxc-icon-btn pxc-icon-btn--sm pxc-hit', onClick: function () { close(true); } }, [picture('closeLight', 20)]);
    var miniBar = el('div', { class: 'pxc-minibar ' + (inHeader ? 'pxc-minibar--header' : 'pxc-minibar--' + panelSide), role: 'group', hidden: true }, [miniMain, miniRestore, miniClose]);
    miniBar.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(true); }
    });

    // Wide view: the panel is a centred pop-up over a blurred backdrop. Clicking the backdrop
    // counts as an outside click (minimizes).
    var backdrop = el('div', { class: 'pxc-backdrop', 'aria-hidden': 'true' });
    root.appendChild(backdrop);
    root.appendChild(panel);
    if (inHeader) { opts.launcherSlot.appendChild(launcherBtn); opts.launcherSlot.appendChild(miniBar); }
    else { root.appendChild(miniBar); root.appendChild(launcherBtn); if (floating) { root.appendChild(tuckBtn); root.appendChild(edgeTab); } }
    // Show the hide button while the pointer or focus is on the orb (always shown on touch screens, see CSS).
    if (floating) {
      var tuckTimer = 0;
      var showTuck = function () { clearTimeout(tuckTimer); tuckBtn.classList.add('pxc-tuck--show'); armAutoTuck(); };
      var hideTuck = function () { clearTimeout(tuckTimer); tuckTimer = setTimeout(function () { tuckBtn.classList.remove('pxc-tuck--show'); }, 400); };
      [launcherBtn, tuckBtn].forEach(function (n) {
        n.addEventListener('mouseenter', showTuck); n.addEventListener('mouseleave', hideTuck);
        n.addEventListener('focus', showTuck); n.addEventListener('blur', hideTuck);
      });
    }
    (opts.container || document.body).appendChild(root);

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); onSubmit(e); }
      else if (e.key === 'Escape' && activeField) { e.preventDefault(); e.stopPropagation(); clearField(true); }
      else if (e.key === 'Backspace' && activeField && !input.value) { clearField(true); }
    });
    input.addEventListener('input', autoGrow);
    input.addEventListener('input', function () { if (voiceMsg && !recog) { voiceMsg = ''; updateVoiceButton(); } });
    // Clicking anywhere outside the open panel minimizes it (the conversation is kept).
    // The host can keep it open for parts of the page by marking them data-pxc-keep-open.
    var minimizeOnOutside = opts.minimizeOnOutsideClick !== false;
    function onOutsidePointer(e) {
      if (!minimizeOnOutside || !state.open || panel.hidden) return;
      var tgt = e.target;
      if (!tgt || !tgt.closest) return;
      if (panel.contains(tgt) || launcherBtn.contains(tgt) || miniBar.contains(tgt)) return;
      if (tgt.closest('[data-pxc-keep-open]')) return;
      if (!document.documentElement.contains(tgt)) return; // removed by the click that opened the panel
      if (!state.messages.length && !pending) close(false); // nothing to keep yet: back to the launcher
      else minimize(false);
    }
    document.addEventListener('pointerdown', onOutsidePointer, true);

    panel.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(true); }
    });

    function setBackdrop() {
      backdrop.classList.toggle('pxc-backdrop--on', wide && state.open && !panel.hidden);
    }
    // Moves smoothly between the docked panel and the centred pop-up: measure, switch, then
    // play the change of position and size back from the old box (FLIP).
    function toggleWide() {
      var first = panel.getBoundingClientRect();
      wide = !wide;
      panel.classList.toggle('pxc-panel--wide', wide);
      panel.setAttribute('aria-modal', wide ? 'true' : 'false');
      expandBtn.setAttribute('aria-pressed', wide ? 'true' : 'false');
      state.wide = wide; save();
      setExpandLabel();
      setBackdrop();
      if (ready && motionOK && panel.animate && first.width) {
        var last = panel.getBoundingClientRect();
        panel.animate([
          { transformOrigin: '0 0', transform: 'translate(' + (first.left - last.left) + 'px,' + (first.top - last.top) + 'px) scale(' + (first.width / last.width) + ',' + (first.height / last.height) + ')' },
          { transformOrigin: '0 0', transform: 'none' }
        ], { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
        // keep the content readable while the box stretches
        log.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
      }
      scrollToEnd();
    }
    function setExpandLabel() {
      var l = wide ? t('chat.narrower') : t('chat.wider');
      expandBtn.setAttribute('aria-label', l); expandBtn.title = l;
    }
    function label(button, key) {
      button.setAttribute('aria-label', t(key)); button.title = t(key);
    }

    function autoGrow() {
      input.style.height = 'auto';
      input.style.height = Math.min(Math.max(input.scrollHeight, 36), 144) + 'px';
    }

    // Static labels; re-run when the language changes.
    function applyLocale() {
      var loc = locale();
      root.setAttribute('dir', loc.dir);
      root.setAttribute('lang', loc.lang);
      launcherBtn.setAttribute('dir', loc.dir);
      miniBar.setAttribute('dir', loc.dir);
      miniBar.setAttribute('lang', loc.lang);
      launcherBtn.textContent = '';
      if (launcherMode === 'header') {
        launcherBtn.appendChild(orb('sm'));
        launcherBtn.appendChild(el('span', { class: 'pxc-launcher-header__label', text: t('chat.launcher') }));
      } else {
        // Copilot/Orb launcher; on hover or keyboard focus it opens into the Launcher Pill (Beta 3, node 2345:26495).
        launcherBtn.appendChild(orb('lg'));
        launcherBtn.appendChild(el('span', { class: 'pxc-launcher-float__label', 'aria-hidden': 'true', text: t('chat.launcher') }));
      }
      launcherBtn.setAttribute('aria-label', state.open ? t('chat.close') : t('chat.open'));
      if (floating) {
        tuckBtn.setAttribute('aria-label', t('chat.tuck')); tuckBtn.title = t('chat.tuck');
        edgeTab.setAttribute('aria-label', t('chat.open')); edgeTab.title = t('chat.open');
      }
      updateHeader();
      label(newBtn, 'chat.newConversation');
      setExpandLabel();
      label(closeBtn, 'chat.close');
      label(miniRestore, 'chat.restore');
      label(miniClose, 'chat.close');
      miniBar.setAttribute('aria-label', t('chat.minimized'));
      updateMiniBar();
      input.placeholder = t('chat.placeholder');
      updateVoiceButton();
      if (talkBtn) label(talkBtn, 'chat.talk');
      updateTalk();
      inputLabel.textContent = t('chat.inputLabel');
      updateHeader();
      updateSendButton();
      renderAll();
    }

    function updateSendButton() {
      sendBtn.textContent = '';
      if (pending) {
        sendBtn.className = 'pxc-send pxc-send--stop pxc-hit';
        sendBtn.type = 'button';
        sendBtn.onclick = stop;
        sendBtn.appendChild(icon('stop'));
        sendBtn.setAttribute('aria-label', t('chat.stop'));
      } else {
        sendBtn.className = 'pxc-send pxc-hit';
        sendBtn.type = 'submit';
        sendBtn.onclick = null;
        sendBtn.appendChild(picture('send', 20, 'pxc-flip'));
        sendBtn.setAttribute('aria-label', t('chat.send'));
      }
      sendBtn.title = sendBtn.getAttribute('aria-label');
    }

    function updateContext() {
      if (!suggestLabel) return;
      var c = context();
      var screen = c.screenTitle || c.screenId || '';
      suggestLabel.textContent = screen ? t('chat.suggestedFor', { screen: screen }) : t('chat.empty.try');
    }

    function setWelcome(on) {
      log.classList.toggle('pxc-log--welcome', on);
      form.classList.toggle('pxc-composer--welcome', on);
      disclaimer.hidden = !on;
      if (!on) suggestLabel = null;
    }

    // ---------- open / close ----------
    // Motion: the panel grows out of / shrinks into the launcher. Skipped when the user asks for reduced motion.
    var motionOK = !(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var ready = false;     // no animation for the state restored on page load
    var closeTimer = null;
    function playOnce(node, cls) {
      node.classList.remove(cls);
      void node.offsetWidth; // restart the animation
      node.classList.add(cls);
      function done(e) {
        if (e && e.target !== node) return;
        node.classList.remove(cls); node.removeEventListener('animationend', done);
      }
      node.addEventListener('animationend', done);
      setTimeout(done, 700); // fallback when animationend never fires (background tab)
    }

    function open() {
      var fromBar = state.minimized && !miniBar.hidden;
      state.open = true; state.minimized = false; save();
      clearTimeout(closeTimer);
      panel.classList.remove('pxc-is-closing');
      panel.classList.toggle('pxc-panel--wide', wide);
      panel.setAttribute('aria-modal', wide ? 'true' : 'false');
      expandBtn.setAttribute('aria-pressed', wide ? 'true' : 'false');
      panel.hidden = false;
      miniBar.hidden = true;
      setBackdrop();
      if (ready && motionOK) playOnce(panel, fromBar ? 'pxc-is-restoring' : 'pxc-is-opening');
      if (ready && opts.onOpen) opts.onOpen(); // PosX Pilot: the app shows its Copilot screen
      launcherBtn.setAttribute('aria-expanded', 'true');
      launcherBtn.setAttribute('aria-label', t('chat.close'));
      launcherBtn.hidden = launcherMode === 'floating';
      if (floating) { tuckBtn.hidden = true; edgeTab.hidden = true; clearTimeout(autoTuckTimer); }
      updateContext();
      scrollToEnd();
      if (!opts.noFocusOnOpen) input.focus(); // PosX Pilot: keeps the phone keyboard down until the user taps the box
    }
    var HIDE_MS = 260; // matches the closing / minimizing animations in chatbot.css
    function hidePanel(cls) {
      backdrop.classList.remove('pxc-backdrop--on');
      if (ready && motionOK && !panel.hidden) {
        panel.classList.remove('pxc-is-opening', 'pxc-is-restoring');
        panel.classList.add(cls);
        clearTimeout(closeTimer);
        closeTimer = setTimeout(function () { panel.hidden = true; panel.classList.remove(cls); }, HIDE_MS);
      } else {
        panel.hidden = true;
      }
    }
    // Minimize: fold the panel into the bar. The conversation and any answer being made carry on.
    function minimize(moveFocus) {
      endTalk(false);
      state.open = false; state.minimized = true; state.seen = state.messages.length; save();
      hidePanel('pxc-is-minimizing');
      launcherBtn.hidden = true; // the bar takes the launcher's place
      if (floating) { tuckBtn.hidden = true; edgeTab.hidden = true; clearTimeout(autoTuckTimer); }
      launcherBtn.setAttribute('aria-expanded', 'false');
      updateMiniBar();
      miniBar.hidden = false;
      fitMiniBar();
      if (ready && motionOK) playOnce(miniBar, 'pxc-is-appearing');
      // From an outside click the user is busy elsewhere, so focus stays where they clicked.
      if (ready && moveFocus !== false) miniMain.focus();
    }
    // ---------- voice input ----------
    function updateVoiceButton() {
      if (!voiceBtn) return;
      var on = !!recog;
      voiceBtn.className = 'pxc-voice pxc-hit' + (on ? ' pxc-voice--on' : '');
      voiceBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      voiceBtn.setAttribute('aria-label', t(on ? 'chat.voiceStop' : 'chat.voice'));
      voiceBtn.title = voiceBtn.getAttribute('aria-label');
      if (!activeField) input.placeholder = on ? t('chat.listening') : (voiceMsg || t('chat.placeholder'));
    }
    // ---------- recording effects ----------
    function fmtTime(sec) { var m = Math.floor(sec / 60), s2 = sec % 60; return m + ':' + (s2 < 10 ? '0' : '') + s2; }
    function startViz() {
      viz = { started: Date.now(), timer: 0, raf: 0, stream: null, ctx: null };
      vizLabel.textContent = t('chat.listening');
      vizTime.textContent = fmtTime(0);
      voiceViz.hidden = false;
      voiceViz.classList.remove('pxc-voiceviz--live', 'pxc-voiceviz--speaking');
      inputBar.classList.add('pxc-inputbar--rec');
      var v = viz;
      v.timer = setInterval(function () { vizTime.textContent = fmtTime(Math.floor((Date.now() - v.started) / 1000)); }, 250);
      // Live levels from the microphone (Web Audio). If that is not allowed, the bars play a gentle CSS wave instead.
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !motionOK) return;
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        if (viz !== v) { stream.getTracks().forEach(function (tr) { tr.stop(); }); return; }
        var ctx = new AC();
        var an = ctx.createAnalyser(); an.fftSize = 64; an.smoothingTimeConstant = 0.7;
        ctx.createMediaStreamSource(stream).connect(an);
        v.stream = stream; v.ctx = ctx;
        voiceViz.classList.add('pxc-voiceviz--live');
        var data = new Uint8Array(an.frequencyBinCount), bars = vizBars.children;
        (function frame() {
          if (viz !== v) return;
          an.getByteFrequencyData(data);
          for (var i = 0; i < bars.length; i++) {
            // mirror the spectrum so the wave peaks in the middle
            var k = Math.abs(i - (bars.length - 1) / 2) / (bars.length / 2);
            var val = data[Math.min(data.length - 1, Math.floor(k * data.length * 0.6))] / 255;
            bars[i].style.transform = 'scaleY(' + Math.max(0.12, val).toFixed(3) + ')';
          }
          v.raf = requestAnimationFrame(frame);
        })();
      }).catch(function () { /* keep the CSS wave */ });
    }
    function stopViz() {
      if (!viz) return;
      clearInterval(viz.timer); cancelAnimationFrame(viz.raf);
      if (viz.stream) viz.stream.getTracks().forEach(function (tr) { tr.stop(); });
      if (viz.ctx) viz.ctx.close();
      viz = null;
      voiceViz.hidden = true;
      inputBar.classList.remove('pxc-inputbar--rec');
      Array.prototype.forEach.call(vizBars.children, function (b) { b.style.transform = ''; });
    }
    function stopVoice() { if (recog) { try { recog.stop(); } catch (e) {} } }
    function toggleVoice() {
      if (recog) { stopVoice(); return; }
      voiceMsg = '';
      var r = new Speech();
      var loc = locale();
      r.lang = loc.tag || loc.lang || 'en';
      r.interimResults = true;
      r.continuous = false;
      voiceBase = input.value ? input.value.replace(/\s*$/, ' ') : '';
      r.onresult = function (e) {
        var said = '';
        for (var i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
        input.value = voiceBase + said; autoGrow();
      };
      r.onerror = function (e) {
        if (e.error === 'aborted') return;
        // Shown in the message box (placeholder) and read out; cleared on the next try or keystroke
        voiceMsg = t(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'chat.voiceBlocked'
          : e.error === 'no-speech' ? 'chat.voiceNoSpeech' : 'chat.voiceError');
        announce(voiceMsg);
      };
      r.onspeechstart = function () { voiceViz.classList.add('pxc-voiceviz--speaking'); };
      r.onspeechend = function () { voiceViz.classList.remove('pxc-voiceviz--speaking'); };
      r.onend = function () { recog = null; stopViz(); updateVoiceButton(); input.focus(); };
      try { r.start(); } catch (err) { announce(t('chat.voiceError')); return; }
      recog = r;
      startViz();
      updateVoiceButton();
      announce(t('chat.listening'));
    }

    // ---------- talk mode ----------
    // Loop: listen → send what was said → read the answer aloud → listen again.
    // Answers that need a tap (preview/confirm, details card, retry) are read out, then talk mode pauses:
    // nothing is confirmed or changed by voice alone. Two silent turns in a row also pause it.
    function startTalk() {
      if (!talkBtn || talk) return;
      stopVoice(); clearField(false);
      talk = { phase: 'listening', misses: 0, recog: null, said: '' };
      inputBar.hidden = true; talkBar.hidden = false;
      if (motionOK) playOnce(talkBar, 'pxc-is-appearing');
      Synth.cancel();
      startTalkMeter();
      if (pending) { talk.phase = 'thinking'; updateTalk(); } else talkListen();
      talkMainBtn.focus();
    }
    function endTalk(refocus) {
      if (!talk) return;
      if (talk.goNext) setOpen(talk.goMsg, 'stopped');
      var r = talk.recog; clearInterval(talk.watch); talk = null;
      if (r) { try { r.abort(); } catch (e) {} }
      if (Synth) Synth.cancel();
      stopTalkMeter();
      try { sessionStorage.removeItem(RESUME_KEY); } catch (e) {}
      talkBar.hidden = true; inputBar.hidden = false;
      talkCaption.textContent = '';
      announce(t('chat.talkEnded'));
      if (refocus) input.focus();
    }
    function talkMain() {
      if (!talk) return;
      if (talk.phase === 'speaking') { clearInterval(talk.watch); talk.phase = 'paused'; Synth.cancel(); talkPause(t('chat.talkPaused')); }
      else if (talk.phase === 'listening') { talkPause(t('chat.talkPaused')); }
      else if (talk.phase === 'thinking') { stop(true); talkListen(); }
      else { talk.misses = 0; talk.resumed = false; if (meter && meter.ctx && meter.ctx.state === 'suspended') meter.ctx.resume(); talkListen(); } // resume
    }
    function talkSkip() { // stop reading this answer and listen
      if (!talk || talk.phase !== 'speaking') return;
      if (talk.goNext) { clearInterval(talk.watch); talkGo(); return; }
      clearInterval(talk.watch); talk.phase = 'listening'; Synth.cancel(); talkListen();
    }
    function talkPause(msg) {
      if (!talk) return;
      var r = talk.recog; talk.recog = null;
      if (r) { try { r.abort(); } catch (e) {} }
      talk.phase = 'paused'; talk.note = msg || '';
      if (talk.goNext) setOpen(talk.goMsg, 'stopped');
      talk.opening = false; talk.goNext = null; // pausing cancels a screen change; say it again to go
      updateTalk();
    }
    // Voice navigation: open the screen, then keep talking. If the app loads a new page, the note in
    // sessionStorage lets the next page carry Talk mode on (see the end of mount).
    var RESUME_KEY = STORE_PREFIX + 'talkResume';
    function talkGo() {
      if (!talk || !talk.goNext) return;
      var me = talk, route = talk.goNext, c = context();
      talk.goNext = null; talk.phase = 'thinking'; Synth.cancel(); updateTalk();
      if (c.route) { state.prevScreen = { route: c.route, title: c.screenTitle || '' }; save(); }
      try { sessionStorage.setItem(RESUME_KEY, String(Date.now())); } catch (e) {}
      go(route);
      arriving(me.goMsg);
      setTimeout(function () { if (talk === me && me.phase === 'thinking' && !pending) talkListen(); }, 900);
    }
    // "Opening …" card (light sweep). content._open: opening -> arrived (asked the app to go) -> done, or stopped.
    // Done is shown only once the app really is on another screen, here or on the page it loaded.
    function openText(c) {
      var name = c.screen.title, st = c._open;
      return st === 'done' ? { title: t('chat.openDone', { screen: name }), sub: c.note || (c._from && c._from.title ? t('chat.openBack', { screen: c._from.title }) : '') }
        : st === 'stopped' ? { title: t('chat.openStopped', { screen: name }), sub: t('chat.openAgain') }
        : { title: t('chat.opening', { screen: name }), sub: c._from && c._from.title ? t('chat.openFrom', { screen: c._from.title }) : '' };
    }
    function openCard(msg) {
      var c = msg.content, x = openText(c);
      return el('div', { class: 'pxc-open', 'data-open': c._open }, [
        el('span', { class: 'pxc-open__wash', 'aria-hidden': 'true' }),
        el('span', { class: 'pxc-open__icon', 'aria-hidden': 'true' }, [icon('screen_' + c.screen.icon) || icon('screen'), el('span', { class: 'pxc-open__tick' }, [picture('stepDone', 18)])]),
        el('div', { class: 'pxc-open__text' }, [el('p', { class: 'pxc-open__title', text: x.title }), el('p', { class: 'pxc-open__sub', text: x.sub })])
      ]);
    }
    function setOpen(msg, st) {
      if (!msg || !msg.content || !msg.content._open || msg.content._open === st) return;
      msg.content._open = st; save();
      var node = log.querySelector('[data-msg-id="' + CSS.escape(msg.id) + '"] .pxc-open');
      if (!node) return;
      var x = openText(msg.content);
      node.setAttribute('data-open', st);
      node.querySelector('.pxc-open__title').textContent = x.title;
      node.querySelector('.pxc-open__sub').textContent = x.sub;
      scrollToEnd(false);
    }
    // Typed "open …": the card shows first, then the screen opens. A new message before that cancels it.
    var typedNav = null;
    function typedGo(msg) {
      typedNav = { msg: msg, timer: setTimeout(function () {
        typedNav = null;
        var c = context();
        if (c.route) { state.prevScreen = { route: c.route, title: c.screenTitle || '' }; save(); }
        go(msg.content.link.route); arriving(msg);
      }, motionOK && msg.content._open ? 1200 : 0) };
    }
    function cancelTypedGo() { if (typedNav) { clearTimeout(typedNav.timer); setOpen(typedNav.msg, 'stopped'); typedNav = null; } }
    function arriving(msg) {
      if (!msg || !msg.content || !msg.content._open) return;
      setOpen(msg, 'arrived');
      var since = Date.now(), from = msg.content._from.route;
      setTimeout(function check() { // an app that changes screens without loading a page
        if (!root.isConnected || msg.content._open !== 'arrived') return;
        if ((context().route || '') !== from) setOpen(msg, 'done');
        else if (Date.now() - since > 10000) setOpen(msg, 'stopped');
        else setTimeout(check, 250);
      }, motionOK ? 350 : 0);
    }
    function settleOpen() { // after a page load
      state.messages.forEach(function (m) {
        var c = m.content;
        if (!c || !c.screen || (c._open !== 'arrived' && c._open !== 'opening')) return;
        var ok = c._open === 'arrived' && (context().route || '') !== c._from.route;
        if (ok && motionOK) setTimeout(function () { setOpen(m, 'done'); }, 450); else setOpen(m, ok ? 'done' : 'stopped');
      });
    }
    function takeTalkResume() {
      var at = 0;
      try { at = Number(sessionStorage.getItem(RESUME_KEY)) || 0; sessionStorage.removeItem(RESUME_KEY); } catch (e) {}
      return Date.now() - at < 15000;
    }
    function talkListen() {
      if (!talk) return;
      var r = new Speech();
      var loc = locale();
      r.lang = loc.tag || loc.lang || 'en';
      r.interimResults = true; r.continuous = false;
      talk.opening = false; talk.phase = 'listening'; talk.said = ''; hintAt++; talk.recog = r; talk.since = Date.now();
      updateTalk();
      r.onresult = function (e) {
        if (!talk || talk.recog !== r) return;
        var fin = '', interim = '';
        for (var i = 0; i < e.results.length; i++) {
          if (e.results[i].isFinal) fin += e.results[i][0].transcript; else interim += e.results[i][0].transcript;
        }
        talk.said = fin + interim;
        showHeard(fin, interim);
      };
      r.onspeechstart = function () { talkBar.classList.add('pxc-talk--heard'); };
      r.onspeechend = function () { talkBar.classList.remove('pxc-talk--heard'); };
      r.onerror = function (e) {
        if (!talk || talk.recog !== r || e.error === 'aborted' || e.error === 'no-speech') return;
        talk.recog = null;
        if (talk.resumed && e.error === 'not-allowed') { talk.resumed = false; talkPause(t('chat.talkResumeTap')); }
        else if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { endTalk(false); voiceMsg = t('chat.voiceBlocked'); updateVoiceButton(); announce(voiceMsg); }
        else talkPause(t('chat.voiceError'));
      };
      r.onend = function () {
        talkBar.classList.remove('pxc-talk--heard');
        if (!talk || talk.recog !== r) return;
        talk.recog = null;
        var text = (talk.said || '').trim();
        if (!text) {
          talk.misses++;
          if (talk.misses >= 2) talkPause(t('chat.talkIdle')); else talkListen();
          return;
        }
        talk.misses = 0;
        if (talkCommand(text)) return;
        talk.phase = 'thinking'; updateTalk();
        if (pending) return;
        sendText(text);
      };
      try { r.start(); } catch (err) { talk.recog = null; talkPause(t('chat.voiceError')); }
    }
    // Voice commands in Talk mode: handled here, not sent as questions.
    // Words are English for the demo; the patterns would come from the locale strings in the app.
    var TALK_CMDS = [
      { re: /^(stop|pause|wait|hold on|one (sec|second|moment)|just a (sec|second|moment))$/, run: function () { talkPause(t('chat.talkPaused')); } },
      { re: /^(repeat( that| it)?|say (that|it) again|again|pardon( me)?|come again|what did you say|sorry what|can you repeat( that)?)$/, run: function () {
          if (talk.last) talkSpeak(talk.last.text, talk.last.pauseNote); else talkSpeak(t('chat.talkNothingYet')); } },
      { re: /^(slower|speak slower|slow down|(too|bit) fast|talk slower|more slowly)$/, run: function () {
          state.talkRate = Math.max(0.7, Math.round(((state.talkRate || 1) - 0.15) * 100) / 100); save(); talkSpeak(t('chat.talkSlower')); } },
      { re: /^(faster|speak faster|speed up|(too|bit) slow|talk faster|quicker)$/, run: function () {
          state.talkRate = Math.min(1.45, Math.round(((state.talkRate || 1) + 0.15) * 100) / 100); save(); talkSpeak(t('chat.talkFaster')); } },
      { re: /^(normal speed|reset speed|speak normally)$/, run: function () { state.talkRate = 1; save(); talkSpeak(t('chat.talkNormal')); } },
      { re: /^(end talk|end talk mode|stop talk mode|stop talking|exit( talk mode)?|turn off voice|stop voice|voice off|close talk mode)$/, run: function () {
          talkSpeak(t('chat.talkBye'), null, function () { endTalk(true); }); } },
      { re: /^(what can i say|voice commands|commands|help with voice|what are the commands)$/, run: function () { talkSpeak(t('chat.talkHelp') + (adapter.voiceHelp ? ' ' + adapter.voiceHelp() : '')); } },
      // Nothing is confirmed by voice: a spoken "yes / confirm" while a tap is waiting gets a polite no.
      { re: /^(yes|yeah|yep|confirm|confirmed|go ahead|do it|ok(ay)? confirm|yes please|connect me|create it|save it|post it|approve( it)?)$/, when: function () { return talk.awaitTap; },
        run: function () { talkSpeak(t('chat.talkNoVoiceConfirm'), t('chat.talkTapNote')); } }
    ];
    function talkCommand(said) {
      var x = said.toLowerCase().replace(/[.!?,]+$/g, '').replace(/^(please|okay|ok|hey posi|posi),?\s+/, '').trim();
      for (var i = 0; i < TALK_CMDS.length; i++) {
        var c = TALK_CMDS[i];
        if (c.re.test(x) && (!c.when || c.when())) { showHeard(said, ''); c.run(); return true; }
      }
      return false;
    }

    // What to read out for one reply. Cards are summarised; lists read up to five rows.
    function spoken(m) {
      var c = m.content || {}, parts = [];
      function say(x) { if (x) { x = String(x).replace(/\s+·\s+/g, ', ').replace(/[:,;\s]+$/, ''); parts.push(/[.!?]$/.test(x) ? x : x + '.'); } }
      switch (m.type) {
        case 'steps':
          say(c.intro);
          (c.steps || []).forEach(function (st, i) { say(t('chat.talkStep', { n: num(i + 1) }) + ' ' + st.text); });
          say(c.outro); break;
        case 'lookup':
          say((c.record && c.record.display) || c.text); say(c.subtitle);
          (c.rows || []).slice(0, 6).forEach(function (r) { say(r.label + ', ' + valueText(r.value)); });
          if ((c.rows || []).length > 6) say(t('chat.talkMore', { n: num(c.rows.length - 6) }));
          break;
        case 'option_disabled': say(t('chat.optionOff')); say(c.reason); break;
        case 'no_permission': say(c.title || t('chat.noPermission')); say(c.text); break;
        case 'error': say(c.title || t('chat.errorTitle')); say(c.text || t('chat.errorBody')); break;
        case 'preview_confirm': case 'ask_details': say(c.text); break;
        case 'notice': say(c.text); break;
        default: say(c.text);
      }
      return parts.join(' ');
    }
    function needsTap(m) {
      return m.type === 'preview_confirm' || m.type === 'ask_details' || m.type === 'error' ||
        (m.actions || []).some(function (a) { return a.action === 'confirm' || a.action === 'retry' || a.action === 'handover'; });
    }
    function talkReply(list, goNext) {
      if (!talk) return;
      talk.goNext = goNext || null;
      talk.goMsg = goNext ? list.filter(function (m) { return m && m.type === 'navigate' && m.content.autoNavigate; }).pop() : null;
      talk.opening = !!(talk.goMsg && talk.goMsg.content._open);
      var replies = list.filter(function (m) { return m && m.role !== 'user' && m.type !== 'status'; });
      var tap = replies.some(needsTap);
      var text = replies.map(spoken).filter(Boolean).join(' ');
      if (tap) text += (text ? ' ' : '') + t('chat.talkTap');
      talk.awaitTap = tap;
      talk.last = { text: text, pauseNote: tap ? t('chat.talkTapNote') : null }; // for "repeat that"
      talkSpeak(text, tap ? t('chat.talkTapNote') : null, goNext ? talkGo : null);
    }
    // Female voice: browsers do not report a voice's gender, so pick by the names of common female
    // system voices, in order of preference (Indian English first, then clear natural voices).
    // The user's exact language tag (e.g. en-IN) wins over the same language elsewhere (en-US).
    // Female voices, warmest first. Neural voices ("Natural", "Premium", "Enhanced", "Neural") sound
    // far more human than standard ones, so any of those wins over a standard voice (see voiceScore).
    var FEMALE_VOICES = ['neerja', 'ava', 'aria', 'jenny', 'emma', 'michelle', 'sonia', 'libby', 'zoe', 'veena', 'heera', 'aditi',
      'raveena', 'kajal', 'swara', 'samantha', 'google uk english female', 'google us english', 'allison', 'susan', 'serena',
      'moira', 'karen', 'tessa', 'fiona', 'victoria', 'zira', 'kathy', 'flo', 'sandy', 'shelley', 'hazel', 'catherine', 'female',
      'zariyah', 'salma', 'amina', 'laila', 'mariam', 'hoda', 'lekha', 'kalpana'];
    // Novelty and robotic voices (macOS effects voices, eSpeak, compact voices): never used.
    var ODD_VOICES = /bells|bubbles|whisper|bad news|good news|jester|organ|superstar|trinoids|zarvox|bahh|boing|cellos|wobble|albert|fred|junior|ralph|grandma|grandpa|espeak|compact/i;
    var NEURAL_VOICE = /natural|neural|premium|enhanced|online|wavenet/i;
    function femaleRank(v) {
      var n = (v.name || '').toLowerCase();
      if (ODD_VOICES.test(n)) return -1;
      for (var i = 0; i < FEMALE_VOICES.length; i++) if (n.indexOf(FEMALE_VOICES[i]) !== -1) return i;
      return -1;
    }
    function voiceScore(v) { // lower is better
      var r = femaleRank(v);
      return r < 0 ? -1 : (NEURAL_VOICE.test(v.name || '') ? 0 : 1000) + r;
    }
    function pickVoice(tag) {
      var voices = Synth.getVoices ? Synth.getVoices() : [];
      var lang = tag.split('-')[0].toLowerCase();
      function best(list) {
        var f = list.filter(function (v) { return voiceScore(v) >= 0; })
          .sort(function (a, b) { return voiceScore(a) - voiceScore(b); })[0];
        if (f) f._female = true;
        return f;
      }
      function ok(v) { return !ODD_VOICES.test(v.name || ''); }
      var exact = voices.filter(function (v) { return ok(v) && v.lang && v.lang.replace('_', '-').toLowerCase() === tag.toLowerCase(); });
      var same = voices.filter(function (v) { return ok(v) && v.lang && v.lang.split(/[-_]/)[0].toLowerCase() === lang; });
      // A neural female voice for the same language beats a standard one for the exact region.
      var bx = best(exact), bs = best(same);
      if (bx && bs && voiceScore(bs) < 1000 && voiceScore(bx) >= 1000) return bs;
      return bx || bs || exact[0] || same[0] || null;
    }
    // Some browsers load their voices late: ask once now so the list is ready by the first answer.
    if (Synth && Synth.getVoices) Synth.getVoices();

    function talkSpeak(text, pauseNote, after) {
      if (!talk) return;
      if (!text) { if (pauseNote) talkPause(pauseNote); else talkListen(); return; }
      talk.phase = 'speaking'; updateTalk();
      Synth.cancel();
      var loc = locale(), tag = loc.tag || loc.lang || 'en';
      var voice = pickVoice(tag);
      // One utterance per sentence (very short ones joined, never over ~200 characters): the gap between
      // utterances gives a natural breath between sentences, and some browsers stop long utterances part-way.
      var chunks = [], cur = '';
      (text.replace(/([.!?])\s+/g, '$1\n').split('\n')).forEach(function (sentence) {
        if (cur && (cur.length >= 40 || (cur + ' ' + sentence).length > 200)) { chunks.push(cur); cur = sentence; }
        else cur = cur ? cur + ' ' + sentence : sentence;
      });
      if (cur) chunks.push(cur);
      var me = talk, done = false, started = Date.now();
      // Caption: the whole answer, each word lit as it is read (boundary events where the browser sends
      // them, otherwise an estimate from the speaking rate).
      var offsets = [], pos = 0;
      chunks.forEach(function (c) { offsets.push(pos); pos += c.trim().length + 1; });
      showSpeaking(chunks.map(function (c) { return c.trim(); }).join(' '));
      me.speech = { started: started, char: 0, boundary: false, rate: state.talkRate || 1 };
      function finished() {
        if (done) return; done = true; clearInterval(me.watch);
        if (talk !== me || talk.phase !== 'speaking') return;
        if (after) after(); else if (pauseNote) talkPause(pauseNote); else talkListen();
      }
      // Watchdog: some browsers (or a machine with no sound output) never report the end of speech.
      // Move on once the browser says nothing is queued, or after a generous time for the words.
      var limit = 4000 + text.split(/\s+/).length * 600;
      clearInterval(me.watch);
      me.watch = setInterval(function () {
        if (talk !== me || me.phase !== 'speaking') { clearInterval(me.watch); return; }
        var idle = !Synth.speaking && !Synth.pending && Date.now() - started > 1500;
        if (idle || Date.now() - started > limit) { Synth.cancel(); finished(); }
      }, 500);
      chunks.forEach(function (chunk, i) {
        var u = new global.SpeechSynthesisUtterance(chunk.trim());
        u.lang = tag; if (voice) u.voice = voice;
        // A soft, warm delivery: slightly higher pitch, a touch slower than default. Neural voices already
        // sound natural, so they get less change. No female voice found: a higher pitch.
        var neural = voice && NEURAL_VOICE.test(voice.name || '');
        u.pitch = !voice || !voice._female ? 1.2 : neural ? 1.04 : 1.1;
        u.rate = (state.talkRate || 1) * (neural ? 0.97 : 0.93); // "slower" / "faster" still apply
        u.onstart = function () { if (talk === me && me.speech) { me.speech.char = Math.max(me.speech.char, offsets[i]); if (!me.speech.boundary) me.speech.started = Date.now() - offsets[i] / (14 * me.speech.rate) * 1000; } };
        u.onboundary = function (e) { if (talk === me && me.speech && e.charIndex != null) { me.speech.boundary = true; me.speech.char = offsets[i] + e.charIndex; } };
        if (i === chunks.length - 1) u.onend = finished;
        u.onerror = function (e) {
          if (talk !== me || talk.phase !== 'speaking' || e.error === 'interrupted' || e.error === 'canceled') return;
          done = true; clearInterval(me.watch);
          if (me.goNext) { talkGo(); return; } // no sound: still open the screen that was asked for
          talkPause(t(e.error === 'not-allowed' && me.resumed ? 'chat.talkResumeTap' : 'chat.talkNoAudio'));
        };
        Synth.speak(u);
      });
    }
    function updateTalk() {
      if (!talkBtn) return;
      talkWho.textContent = (persona ? persona.name + ' · ' : '') + t('chat.talkTitle');
      setTalkCtl(talkEndCtl, 'talkEnd', 'chat.talkEnd', 'chat.talkEndShort');
      setTalkCtl(talkSkipCtl, 'talkSkip', 'chat.talkSkip', 'chat.talkSkip');
      talkBar.setAttribute('aria-label', t('chat.talk'));
      if (!talk) return;
      var ph = talk.phase;
      talkBar.setAttribute('data-phase', ph);
      talkBar.toggleAttribute('data-opening', !!talk.opening);
      talkPillText.textContent = t(talk.opening ? 'chat.talkPillOpening' : ph === 'listening' ? 'chat.talkPillListening' : ph === 'thinking' ? 'chat.talkPillThinking'
        : ph === 'speaking' ? 'chat.talkPillSpeaking' : 'chat.talkPillPaused');
      talkTimer.textContent = '';
      talkSkipCtl.wrap.hidden = ph !== 'speaking';
      var m = ph === 'thinking' ? ['talkStop', 'chat.stop'] : ph === 'paused' ? ['talkMic', 'chat.talkResume'] : ['talkPause', 'chat.talkPause'];
      setTalkCtl(talkMainCtl, m[0], m[1], m[1]);
      talkMainBtn.classList.toggle('pxc-talk__btn--resume', ph === 'paused');
      if (ph === 'listening') showHeard('', '');
      else if (ph === 'thinking') showThinking(talk.opening ? t('chat.opening', { screen: talk.goMsg.content.screen.title }) : runningStep() || t('chat.thinking'));
      else if (ph === 'paused') { talkCaption.textContent = ''; talkCaption.appendChild(el('span', { class: 'pxc-talk__dim', text: talk.note || t('chat.talkPaused') })); }
    }
    function setTalkCtl(ctl, iconName, ariaKey, labelKey) {
      if (ctl.icon !== iconName) { ctl.btn.textContent = ''; ctl.btn.appendChild(icon(iconName)); ctl.icon = iconName; }
      ctl.btn.setAttribute('aria-label', t(ariaKey)); ctl.btn.title = t(ariaKey);
      ctl.label.textContent = t(labelKey);
    }
    function runningStep() {
      var r = pending && (pending.steps || []).filter(function (x) { return x.state === 'running'; })[0];
      return r ? r.text : '';
    }
    // Captions
    // While listening and nothing is heard yet: one thing to say on this screen, a different one each time.
    var hintAt = -1;
    function talkHint() {
      var c = context(), list = (adapter.talkExamples && adapter.talkExamples(c)) || [];
      return list.length ? t('chat.talkTry', { example: list[Math.max(0, hintAt) % list.length] }) : t('chat.talkSpeakNow');
    }
    function showHeard(fin, interim) {
      talkCaption.textContent = '';
      talkCaption.classList.remove('pxc-talk__caption--speaking');
      if (!fin && !interim) { talkCaption.appendChild(el('span', { class: 'pxc-talk__dim', text: talkHint() })); return; }
      talkCaption.appendChild(el('span', { text: fin }));
      talkCaption.appendChild(el('span', { class: 'pxc-talk__dim', text: interim }));
      talkCaption.appendChild(el('span', { class: 'pxc-talk__caret', 'aria-hidden': 'true' }));
    }
    function showThinking(text) {
      talkCaption.textContent = '';
      talkCaption.classList.remove('pxc-talk__caption--speaking');
      talkCaption.appendChild(el('span', { class: 'pxc-talk__shimmer', text: text }));
    }
    function showSpeaking(text) {
      talkCaption.textContent = '';
      talkCaption.classList.add('pxc-talk__caption--speaking');
      var start = 0;
      text.split(/(\s+)/).forEach(function (part) {
        if (/^\s+$/.test(part) || !part) { if (part) talkCaption.appendChild(document.createTextNode(part)); start += part.length; return; }
        var w = el('span', { class: 'pxc-talk__word', text: part });
        w._at = start; start += part.length;
        talkCaption.appendChild(w);
      });
      talkCaption.scrollTop = 0;
    }
    // One animation loop while Talk mode is on: mic ring (real level when the browser allows it,
    // otherwise a gentle simulated one), the listening timer, the sound wave and the word highlight.
    var meter = null; // { raf, stream, ctx, an, data }
    function startTalkMeter() {
      stopTalkMeter();
      var m = meter = { raf: 0, stream: null, ctx: null, an: null, data: null, tick: 0 };
      var AC = global.AudioContext || global.webkitAudioContext;
      if (AC && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && motionOK) {
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
          if (meter !== m) { stream.getTracks().forEach(function (tr) { tr.stop(); }); return; }
          var ctx = new AC(), an = ctx.createAnalyser(); an.fftSize = 64; an.smoothingTimeConstant = 0.75;
          ctx.createMediaStreamSource(stream).connect(an);
          m.stream = stream; m.ctx = ctx; m.an = an; m.data = new Uint8Array(an.frequencyBinCount);
        }).catch(function () { /* simulated ring */ });
      }
      var bars = talkRing.children, wave = talkWave.children, last = 0;
      (function frame(ts) {
        if (meter !== m) return;
        m.raf = requestAnimationFrame(frame);
        if (ts - last < 60) return; // ~16 fps is plenty, and cheap on POS hardware
        last = ts; m.tick++;
        var ph = talk && talk.phase, i, lv;
        if (ph === 'listening') {
          talkTimer.textContent = fmtTime(Math.floor((Date.now() - (talk.since || Date.now())) / 1000));
          var level = 0;
          if (m.an) { m.an.getByteFrequencyData(m.data); for (i = 0; i < m.data.length; i++) level += m.data[i]; level = level / m.data.length / 140; }
          else level = (talkBar.classList.contains('pxc-talk--heard') ? 0.55 : 0.18) * (0.6 + 0.4 * Math.abs(Math.sin(m.tick * 0.35)));
          level = Math.min(1, level);
          for (i = 0; i < bars.length; i++) {
            lv = m.an ? m.data[Math.floor((Math.abs(i - bars.length / 2) / (bars.length / 2)) * (m.data.length * 0.7))] / 255 : level * (0.55 + 0.45 * Math.sin(i * 0.9 + m.tick * 0.5));
            bars[i].style.blockSize = (5 + Math.max(0, lv) * 13).toFixed(1) + 'px';
          }
          talkOrb.style.transform = motionOK ? 'scale(' + (1 + level * 0.1).toFixed(3) + ')' : '';
        } else if (bars[0].style.blockSize !== '5px') {
          for (i = 0; i < bars.length; i++) bars[i].style.blockSize = '5px';
          talkOrb.style.transform = '';
        }
        if (ph === 'speaking') {
          for (i = 0; i < wave.length; i++) wave[i].style.transform = 'scaleY(' + (0.2 + 0.8 * Math.abs(Math.sin(m.tick * 0.42 + i * 0.6)) * (0.55 + Math.random() * 0.45)).toFixed(2) + ')';
          var sp = talk.speech;
          if (sp) {
            var ch = sp.boundary ? sp.char : (Date.now() - sp.started) / 1000 * 14 * sp.rate;
            var words = talkCaption.querySelectorAll('.pxc-talk__word'), cur = null;
            for (i = 0; i < words.length; i++) { var on = words[i]._at <= ch; words[i].classList.toggle('pxc-talk__word--on', on); if (on) cur = words[i]; }
            if (cur && cur.offsetTop - talkCaption.scrollTop > talkCaption.clientHeight - 24) talkCaption.scrollTop = cur.offsetTop - 22;
          }
        } else if (wave[0].style.transform !== 'scaleY(0.15)') {
          for (i = 0; i < wave.length; i++) wave[i].style.transform = 'scaleY(0.15)';
        }
      })(0);
    }
    function stopTalkMeter() {
      if (!meter) return;
      cancelAnimationFrame(meter.raf);
      if (meter.stream) meter.stream.getTracks().forEach(function (tr) { tr.stop(); });
      if (meter.ctx) meter.ctx.close();
      meter = null;
    }

    function close(returnFocus) {
      endTalk(false);
      stopVoice();
      state.open = false; state.minimized = false; save();
      miniBar.hidden = true;
      hidePanel('pxc-is-closing');
      launcherBtn.hidden = false;
      if (ready && motionOK && launcherMode === 'floating') playOnce(launcherBtn, 'pxc-is-appearing');
      launcherBtn.setAttribute('aria-expanded', 'false');
      launcherBtn.setAttribute('aria-label', t('chat.open'));
      applyTuck(false);
      if (ready && opts.onClose) opts.onClose(); // PosX Pilot: the app goes back to the screen before
      if (returnFocus) (state.tucked && floating ? edgeTab : launcherBtn).focus();
    }

    // ---------- tuck to edge ----------
    function applyTuck(animate) {
      if (!floating) return;
      var closedView = !state.open && !state.minimized;
      var tucked = !!state.tucked && closedView;
      tuckBtn.hidden = !closedView || tucked;
      edgeTab.hidden = !tucked;
      if (closedView) launcherBtn.hidden = tucked;
      if (animate && ready && motionOK) playOnce(tucked ? edgeTab : launcherBtn, tucked ? 'pxc-is-appearing' : 'pxc-is-returning');
      armAutoTuck();
    }
    // Auto-tuck: when the orb has sat unused for AUTO_TUCK_MS, it tucks itself into the edge tab.
    // The clock restarts when the orb is shown again and whenever the pointer or focus is on it;
    // it does not run while the panel is open or minimized. autoTuckMs: 0 turns it off.
    var AUTO_TUCK_MS = opts.autoTuckMs == null ? 20000 : opts.autoTuckMs;
    var autoTuckTimer = 0;
    function armAutoTuck() {
      clearTimeout(autoTuckTimer);
      if (!floating || !AUTO_TUCK_MS || state.open || state.minimized || state.tucked) return;
      autoTuckTimer = setTimeout(function () {
        if (launcherBtn.matches(':hover') || tuckBtn.matches(':hover') || root.contains(document.activeElement)) { armAutoTuck(); return; }
        if (!state.open && !state.minimized && !state.tucked) tuck(true, false);
      }, AUTO_TUCK_MS);
    }
    // One click on the edge tab brings Copilot straight back open (not just the orb).
    // Closing it later shows the orb again, not the tab.
    function untuckAndOpen() {
      state.tucked = false; save();
      edgeTab.hidden = true;
      open();
    }
    // byKeyboard: move focus to the tab / orb so keyboard users keep their place; a mouse or touch user keeps none.
    function tuck(on, byKeyboard) {
      state.tucked = on; save();
      tuckBtn.classList.remove('pxc-tuck--show');
      function done() {
        applyTuck(true);
        if (byKeyboard) (on ? edgeTab : launcherBtn).focus({ preventScroll: true });
        announce(t(on ? 'chat.tucked' : 'chat.untucked'));
      }
      if (on && ready && motionOK) {
        tuckBtn.hidden = true;
        launcherBtn.classList.add('pxc-is-tucking');
        setTimeout(function () { launcherBtn.classList.remove('pxc-is-tucking'); done(); }, 220);
      } else done();
    }
    function toggle() { if (state.open) close(true); else open(); }

    // Bar text: the conversation's topic, and what Copilot is doing or has done since the panel was minimized.
    function conversationTitle() {
      if (state.title) return state.title;
      for (var i = 0; i < state.messages.length; i++) {
        var m = state.messages[i];
        if (m.role === 'user' && m.content && m.content.text) return m.content.text;
      }
      return t('chat.title');
    }
    // The full bar must not sit over the screen's own controls (on POS it would cover Checkout,
    // Park and Retrieve). If any button, link or field is under it, it shrinks to the orb alone,
    // with a dot for its status; the title and status stay in its accessible name.
    var CONTROLS = 'button, a[href], input, select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])';
    function coversControls(r) {
      var xs = [0.08, 0.3, 0.5, 0.7, 0.92], ys = [0.2, 0.5, 0.8];
      for (var i = 0; i < xs.length; i++) for (var k = 0; k < ys.length; k++) {
        var stack = document.elementsFromPoint(r.left + r.width * xs[i], r.top + r.height * ys[k]);
        for (var n = 0; n < stack.length; n++) {
          if (root.contains(stack[n])) continue;
          var c = stack[n].closest(CONTROLS);
          if (c && !root.contains(c)) return true;
          break; // only the topmost element of the page counts
        }
      }
      return false;
    }
    // opts.minibar: 'auto' (default: compact only when the full bar would cover controls),
    // 'compact' (always the orb with a status dot) or 'full' (always the full bar).
    var minibarMode = opts.minibar || 'auto';
    function fitMiniBar() {
      if (inHeader || miniBar.hidden) return;
      miniBar.classList.remove('pxc-minibar--compact');
      var compact = minibarMode === 'compact' || (minibarMode === 'auto' && coversControls(miniBar.getBoundingClientRect()));
      miniBar.classList.toggle('pxc-minibar--compact', compact);
      miniMain.title = compact ? miniTitle.textContent + ' · ' + miniStatus.textContent : '';
    }
    window.addEventListener('resize', function () { if (state.minimized) fitMiniBar(); });
    function updateMiniBar() {
      miniTitle.textContent = conversationTitle();
      var status;
      if (pending) {
        var running = (pending.steps || []).filter(function (x) { return x.state === 'running'; })[0];
        status = running ? running.text : t('chat.thinking');
      } else {
        var fresh = state.messages.slice(state.seen || 0).filter(function (m) { return m.role !== 'user'; });
        var last = fresh[fresh.length - 1];
        if (!last) status = t('chat.minIdle');
        else if (last.type === 'error') status = t('chat.errorTitle');
        else status = t('chat.answerReady');
      }
      if (miniStatus.textContent !== status) miniStatus.textContent = status;
      miniMain.setAttribute('aria-label', miniTitle.textContent + ', ' + status + '. ' + t('chat.restore'));
      miniBar.setAttribute('data-state', pending ? 'working' : (status === t('chat.answerReady') ? 'ready' : status === t('chat.errorTitle') ? 'error' : 'idle'));
      if (miniBar.classList.contains('pxc-minibar--compact')) miniMain.title = miniTitle.textContent + ' · ' + status;
    }

    // ---------- persona + live support person ----------
    function updateHeader() {
      var a = state.agent;
      headIcon.textContent = '';
      headIcon.appendChild(a ? agentAvatar(a) : orb('sm'));
      titleEl.textContent = a ? a.name : botName();
      subEl.textContent = a ? (a.team || '') + ' · ' + t('chat.liveChat') : persona ? t('chat.title') + ' · ' + t('chat.online') : '';
      subEl.hidden = !subEl.textContent;
      panel.classList.toggle('pxc-panel--agent', !!a);
      endAgentBtn.hidden = !a;
      endAgentBtn.textContent = t('chat.endAgent');
      newBtn.hidden = !!a; // end the live chat first
      disclaimer.textContent = a ? t('chat.agentDisclaimer', { team: a.team || '' }) : t('chat.disclaimer');
    }
    function endAgent() {
      if (!state.agent || pending) return;
      request('sendAction', { conversationId: state.conversationId, action: 'end_handover', context: context() });
    }

    function newConversation() {
      endTalk(false);
      stop(true);
      state = { conversationId: uid('conv'), messages: [], open: true, wide: wide };
      save(); renderAll();
      announce(t('chat.newStarted'));
      input.focus();
    }

    function announce(text) { announcer.textContent = ''; setTimeout(function () { announcer.textContent = text; }, 30); }
    function scrollToEnd(smooth) {
      if (smooth && motionOK && log.scrollTo) log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' });
      else log.scrollTop = log.scrollHeight;
    }

    // ---------- sending ----------
    function onSubmit(e) {
      if (e) e.preventDefault();
      var text = input.value.trim();
      if (!text || pending) return;
      stopVoice();
      input.value = ''; autoGrow();
      var field = activeField;
      clearField(false);
      sendText(text, field);
    }

    // ---------- field answers (details card Add / Edit) ----------
    function setField(f, flowId, current) {
      activeField = { key: f.key, label: f.label, flowId: flowId };
      fieldTagText.textContent = f.label;
      fieldTagClose.setAttribute('aria-label', t('chat.removeField', { label: f.label }));
      fieldTag.hidden = false;
      input.value = current || '';
      input.placeholder = f.example ? t('chat.example', { value: typeof f.example === 'string' ? f.example : formatValue(f.example) }) : t('chat.placeholder');
      input.setAttribute('aria-label', t('chat.answerField', { label: f.label }));
      autoGrow();
      input.focus();
      if (current) input.select();
    }
    function clearField(refocus) {
      if (!activeField) return;
      activeField = null;
      fieldTag.hidden = true;
      input.placeholder = t('chat.placeholder');
      input.removeAttribute('aria-label');
      if (refocus) input.focus();
    }

    function sendText(text, field) {
      cancelTypedGo();
      flushReveal();
      var c = context();
      var msg = {
        id: uid('c'), role: 'user', type: 'text', createdAt: new Date().toISOString(),
        locale: locale().lang, direction: 'auto',
        content: { text: text }, context: c
      };
      // A field answer updates the card in place, so it is kept in history but not shown as a bubble.
      if (field) { msg._field = field.key; msg.content.field = field.key; msg.content.flowId = field.flowId; }
      push(msg);
      var req = {
        conversationId: state.conversationId, clientMessageId: msg.id, text: text,
        locale: locale().lang, direction: locale().dir, context: c, user: user,
        mode: state.agent ? 'agent' : 'assistant', // proposed: 'agent' while a support person is in the chat
        input: talk ? 'voice' : 'text',            // proposed: spoken "open …" opens the screen; typed does the same
        previousScreen: state.prevScreen || null   // proposed: for "go back"
      };
      if (field) { req.field = field.key; req.flowId = field.flowId; } // proposed: answer for one field of a flow
      request('sendMessage', req);
    }

    function request(method, req) {
      // Talk mode paused for a tap (Connect me, Confirm, a chip…): the tap carries the conversation on, hands-free.
      if (talk) talk.awaitTap = false; // the tap (or a new question) answers what was waiting
      if (talk && talk.phase === 'paused') { talk.misses = 0; talk.phase = 'thinking'; updateTalk(); }
      var controller = typeof AbortController === 'function' ? new AbortController() : null;
      pending = { controller: controller, method: method, req: req, steps: null };
      updateSendButton();
      showTyping(true);
      // Progress from the backend ("Thinking – Step Progress"): { steps: [{ text, state: 'done' | 'running' }] }
      function onStatus(st) {
        if (!pending || pending.req !== req || !st || !st.steps) return;
        pending.steps = st.steps;
        showSteps(st.steps);
        updateMiniBar();
      }
      Promise.resolve()
        .then(function () { return adapter.api[method](req, { signal: controller && controller.signal, onStatus: onStatus }); })
        .then(function (messages) {
          if (!pending || pending.req !== req) return; // stopped
          var list = Array.isArray(messages) ? messages : [messages];
          list.forEach(function (m) { if (m && m.type === 'status' && m.content) onStatus(m.content); });
          var steps = pending.steps;
          finish();
          var first = true, goNext = null;
          list.forEach(function (m) {
            if (!m || m.type === 'status') return;
            if (m.screenAction) runScreenAction(m);
            if (m.type === 'navigate' && m.content && m.content.autoNavigate && m.content.link && m.content.screen) {
              m.content._open = 'opening'; m.content._from = { route: context().route || '', title: context().screenTitle || '' };
            }
            if (first && steps && steps.length && m.role !== 'user') {
              // keep what Copilot did, folded, on the answer
              m._steps = steps.map(function (x) { return { text: x.text, state: 'done' }; });
              first = false;
            }
            push(m);
            if (m.type === 'navigate' && m.content && m.content.autoNavigate && m.content.link) {
              if (talk && talk.phase === 'thinking') goNext = m.content.link.route; // Talk mode: say it first, then go
              else typedGo(m);
            }
          });
          if (talk && talk.phase === 'thinking') talkReply(list, goNext);
        })
        .catch(function (err) {
          if (!pending || pending.req !== req) return;
          finish();
          if (err && err.name === 'AbortError') return;
          var offline = global.navigator && global.navigator.onLine === false;
          push({
            id: uid('err'), role: 'system', type: 'error', createdAt: new Date().toISOString(),
            content: { code: offline ? 'OFFLINE' : ((err && err.code) || 'REQUEST_FAILED'), text: (err && err.userText) || null, retryable: true },
            actions: [{ id: uid('act'), action: 'retry', style: 'secondary' }],
            _retry: { method: method, req: req }
          });
          if (talk && talk.phase === 'thinking') talkReply([state.messages[state.messages.length - 1]]);
        });
    }

    function finish() { pending = null; showTyping(false); updateSendButton(); updateMiniBar(); }

    function stop(silent) {
      if (!pending) return;
      if (pending.controller) pending.controller.abort();
      finish();
      if (silent !== true) announce(t('chat.stopped'));
    }

    var typingNode = null;
    function showTyping(on) {
      if (typingNode) { typingNode.remove(); typingNode = null; }
      if (!on) return;
      typingNode = el('div', { class: 'pxc-msg pxc-msg--bot pxc-msg--new' }, [
        avatar(),
        el('div', { class: 'pxc-reply', role: 'status' }, [
          el('span', { class: 'pxc-dots', 'aria-hidden': 'true' }, [el('span'), el('span'), el('span')]),
          el('span', { class: 'pxc-sr-only', text: t('chat.thinking') }),
          el('span', { class: 'pxc-typing-name', 'aria-hidden': 'true', text: t('chat.typing', { name: state.agent ? state.agent.name : botName() }) })
        ])
      ]);
      if (state.agent) typingNode.replaceChild(agentAvatar(state.agent), typingNode.firstChild);
      log.appendChild(typingNode);
      scrollToEnd(true);
    }

    function stepsList(steps) {
      return el('ol', { class: 'pxc-thinking' }, steps.map(function (st) {
        var running = st.state === 'running';
        return el('li', { class: 'pxc-thinking__step' + (running ? ' pxc-thinking__step--running' : '') }, [
          running ? el('span', { class: 'pxc-spinner', 'aria-hidden': 'true' }) : picture('stepDone', 16),
          el('span', { text: st.text }),
          el('span', { class: 'pxc-sr-only', text: running ? t('chat.stepRunning') : t('chat.stepDone') })
        ]);
      }));
    }
    function showSteps(steps) {
      if (!typingNode) return;
      var box = typingNode.querySelector('.pxc-reply');
      var old = box.querySelector('.pxc-thinking, .pxc-dots');
      var list = stepsList(steps);
      var seen = old && old.classList.contains('pxc-thinking') ? old.children.length : 0;
      Array.prototype.slice.call(list.children, 0, seen).forEach(function (li) { li.classList.add('pxc-thinking__step--seen'); });
      if (old) old.replaceWith(list); else box.insertBefore(list, box.firstChild);
      scrollToEnd(true);
      if (talk && talk.phase === 'thinking') showThinking(runningStep() || t('chat.thinking'));
    }

    function push(msg) {
      var flowId = msg.role !== 'user' && msg.content && msg.content.flowId;
      if (flowId) {
        // One live card per flow: the newest details / preview / created card replaces the earlier ones.
        state.messages.forEach(function (m) {
          if (m !== msg && !m._hidden && m.role !== 'user' && m.content && m.content.flowId === flowId) {
            m._hidden = true;
            var n = log.querySelector('[data-msg-id="' + CSS.escape(m.id) + '"]');
            if (n) n.remove();
          }
        });
      }
      state.messages.push(msg);
      if (msg.conversationTitle) state.title = msg.conversationTitle; // optional, from the backend
      // A support person joined / left (proposed: role 'agent' messages and a 'notice' with event 'agent_left')
      if (msg.role === 'agent' && msg.agent && (!state.agent || state.agent.id !== msg.agent.id)) { state.agent = msg.agent; updateHeader(); }
      if (msg.type === 'notice' && msg.content && msg.content.event === 'agent_left') { state.agent = null; updateHeader(); }
      save();
      updateMiniBar();
      var empty = log.querySelector('.pxc-welcome');
      if (empty) { empty.remove(); setWelcome(false); }
      var node = renderMessage(msg);
      node.classList.add('pxc-msg--new'); // enter animation for messages added now (not for restored history)
      if (msg.role !== 'user' && msg.type !== 'notice') prepareReveal(node);
      if (typingNode) log.insertBefore(node, typingNode); else log.appendChild(node);
      if (node._reveal) queueReveal(node);
      scrollToEnd(true);
    }

    // ---------- typing like a person ----------
    // New answers are written out word by word; cards, lists and buttons fade in after the words.
    // Several messages in one answer follow each other. Off under reduced motion. Sending a new
    // message, re-rendering or closing shows everything at once.
    var revealChain = Promise.resolve(), revealing = [];
    function prepareReveal(node) {
      if (!motionOK || !ready) return;
      var reply = node.querySelector('.pxc-reply');
      if (!reply) return;
      var parts = Array.prototype.filter.call(reply.children, function (c) { return !c.classList.contains('pxc-sr-only'); });
      if (!parts.length) return;
      parts.forEach(function (c) { c.classList.add('pxc-reveal-wait'); });
      node.setAttribute('aria-busy', 'true');
      node._reveal = parts;
    }
    function queueReveal(node) {
      var job = { node: node, done: false, finish: null };
      revealing.push(job);
      revealChain = revealChain.then(function () { return job.done ? null : runReveal(job); });
    }
    function runReveal(job) {
      return new Promise(function (resolve) {
        var parts = job.node._reveal || [], i = 0, timer = 0;
        function show(c) { if (c.classList.contains('pxc-reveal-wait')) { c.classList.remove('pxc-reveal-wait'); c.classList.add('pxc-revealed'); } }
        function end() {
          if (job.done) return; job.done = true; clearTimeout(timer);
          parts.forEach(function (c) {
            if (c._full != null) { c.textContent = c._full; c._full = null; }
            show(c);
          });
          job.node.removeAttribute('aria-busy');
          revealing = revealing.filter(function (j) { return j !== job; });
          resolve();
        }
        job.finish = end;
        function next() {
          if (job.done) return;
          if (!job.node.isConnected || i >= parts.length) { end(); scrollToEnd(false); return; }
          var c = parts[i++];
          var typeable = c.tagName === 'P' && !c.children.length && c.textContent && !c.classList.contains('pxc-source') && !c.classList.contains('pxc-chosen');
          if (!typeable) { show(c); scrollToEnd(false); timer = setTimeout(next, 110); return; }
          c._full = c.textContent;
          var words = c._full.split(/(\s+)/), w = 0;
          var step = Math.max(16, Math.min(48, 1400 / Math.max(1, words.length)));
          c.textContent = ''; show(c); c.classList.add('pxc-typing-caret');
          (function type() {
            if (job.done) return;
            w += 2; c.textContent = words.slice(0, w).join('');
            if (w % 16 === 0) scrollToEnd(false);
            if (w < words.length) timer = setTimeout(type, step);
            else { c.textContent = c._full; c._full = null; c.classList.remove('pxc-typing-caret'); timer = setTimeout(next, 140); }
          })();
        }
        next();
      });
    }
    function flushReveal() {
      revealing.slice().forEach(function (j) { if (j.finish) j.finish(); else j.done = true; });
      revealing = [];
      log.querySelectorAll('.pxc-reveal-wait').forEach(function (c) { c.classList.remove('pxc-reveal-wait'); });
      log.querySelectorAll('.pxc-typing-caret').forEach(function (c) { c.classList.remove('pxc-typing-caret'); });
      log.querySelectorAll('[aria-busy]').forEach(function (n) { n.removeAttribute('aria-busy'); });
    }

    function replace(msg) {
      save();
      var old = log.querySelector('[data-msg-id="' + CSS.escape(msg.id) + '"]');
      if (old) old.replaceWith(renderMessage(msg));
    }

    // Voice / chat entry on a screen: the answer carries screenAction { screenId, name, args }. The screen itself
    // makes the change (adapter.runScreenAction) and returns the sentence to show and say. Only draft
    // entry goes through here: saving and completing stay on the screen's own buttons.
    function runScreenAction(m) {
      var a = m.screenAction, res = null;
      if (a.screenId !== context().screenId) res = { text: t('chat.screenChanged') };
      else if (adapter.runScreenAction) { try { res = adapter.runScreenAction(a); } catch (e) { res = null; } }
      m.content.text = (res && res.text) || t('chat.screenActionFailed');
      delete m.screenAction; // run once: never again from the saved history
    }

    // Every action that opens a screen (Open product, Open setting, View Help Article, links)
    // comes through here. The wide pop-up docks back to narrow first, so the screen is visible.
    function go(route) {
      if (!route || !adapter.navigate) return;
      if (wide && state.open && !panel.hidden) toggleWide();
      adapter.navigate(route);
    }

    // ---------- actions ----------
    function onAction(msg, action) {
      switch (action.action) {
        case 'confirm':
        case 'edit':
        case 'cancel':
          msg._chosen = action.action;
          replace(msg);
          input.focus();
          request('sendAction', {
            conversationId: state.conversationId, messageId: msg.id, actionId: action.id, action: action.action,
            previewToken: msg.content && msg.content.previewToken, context: context()
          });
          break;
        case 'open_setting':
          if (msg.content && msg.content.setting) go(msg.content.setting.route);
          break;
        case 'start_flow':
          // e.g. Add Product on the created card: asks the backend to start the same flow again
          request('sendAction', {
            conversationId: state.conversationId, messageId: msg.id, actionId: action.id, action: 'start_flow',
            flow: action.flow || (msg.content && msg.content.flow), context: context()
          });
          break;
        case 'handover':
        case 'handover_decline':
          // Talk to a person: only after the user taps Connect me (the offer says what support will see)
          msg._chosen = action.action;
          replace(msg);
          request('sendAction', {
            conversationId: state.conversationId, messageId: msg.id, actionId: action.id, action: action.action,
            context: context(), user: user
          });
          break;
        case 'ask_admin':
          msg._chosen = 'ask_admin';
          replace(msg);
          request('sendAction', {
            conversationId: state.conversationId, messageId: msg.id, actionId: action.id, action: 'ask_admin',
            context: context()
          });
          break;
        case 'retry':
          if (msg._retry) {
            state.messages = state.messages.filter(function (m) { return m !== msg; });
            var node = log.querySelector('[data-msg-id="' + CSS.escape(msg.id) + '"]');
            if (node) node.remove();
            save();
            request(msg._retry.method, msg._retry.req);
          }
          break;
        default:
          break;
      }
    }

    function onFeedback(msg, value) {
      msg.feedback = msg.feedback || { enabled: true, value: null };
      msg.feedback.value = msg.feedback.value === value ? null : value;
      replace(msg);
      var node = log.querySelector('[data-msg-id="' + CSS.escape(msg.id) + '"] [data-fb="' + value + '"]');
      if (node) node.focus();
      if (node && msg.feedback.value && motionOK) playOnce(node, 'pxc-is-popping');
      if (msg.feedback.value) announce(t('chat.feedbackThanks'));
      Promise.resolve(adapter.api.sendFeedback && adapter.api.sendFeedback({
        messageId: msg.id, conversationId: state.conversationId, value: msg.feedback.value
      })).catch(function () { /* feedback is best effort */ });
    }

    // ---------- rendering ----------
    function renderAll() {
      flushReveal();
      log.textContent = '';
      typingNode = null;
      setWelcome(!state.messages.length);
      if (!state.messages.length) log.appendChild(renderWelcome());
      state.messages.forEach(function (m) { log.appendChild(renderMessage(m)); });
      if (pending) showTyping(true);
      updateContext();
      scrollToEnd();
    }

    // Welcome: Copilot/Orb lg, greeting, suggested Prompt Chips
    function renderWelcome() {
      var c = context();
      var list = (adapter.suggestions && adapter.suggestions(c)) || [];
      var name = user.displayName || user.name || '';
      var pattern = el('div', { class: 'pxc-welcome__pattern', 'aria-hidden': 'true' });
      pattern.style.setProperty('--pxc-pattern', 'url("' + asset(PICTURES.pattern) + '")');
      pattern.style.setProperty('--pxc-pattern-mask', 'url("' + asset(PICTURES.patternMask) + '")');
      suggestLabel = list.length ? el('p', { class: 'pxc-suggest__label' }) : null;
      return el('div', { class: 'pxc-welcome' }, [
        el('div', { class: 'pxc-welcome__aurora', 'aria-hidden': 'true' }),
        pattern,
        opts.welcomeOrb ? opts.welcomeOrb() : orb('lg'), // PosX Pilot: the app's own animated icon
        el('p', { class: 'pxc-welcome__hello', text: persona
          ? t(name ? 'chat.helloPersona' : 'chat.helloPersonaNoName', { name: name.split(' ')[0], assistant: persona.name })
          : (name ? t('chat.hello', { name: name }) : t('chat.helloNoName')) }),
        el('h3', { class: 'pxc-welcome__ask', text: t('chat.empty.title') }),
        list.length ? el('div', { class: 'pxc-suggest' }, [suggestLabel].concat(list.map(function (s) {
          return chip(s, function () { sendText(s); });
        }))) : null
      ]);
    }

    function btn(text, style, onClick) {
      var cls = 'pxc-btn pxc-hit' + (style === 'primary' ? ' pxc-btn--primary' : style === 'destructive' ? ' pxc-btn--destructive' : '');
      return el('button', { type: 'button', class: cls, onClick: onClick, text: text });
    }

    function actionLabel(a) {
      var map = { confirm: 'chat.confirm', edit: 'chat.edit', cancel: 'chat.cancel', open_setting: 'chat.openSetting', ask_admin: 'chat.askAdmin', retry: 'chat.retry' };
      return a.label || t(map[a.action] || a.action);
    }
    function actionStyle(a) {
      if (a.action === 'cancel') return 'destructive';
      if (a.style === 'primary') return 'primary';
      return 'secondary';
    }

    // Answer Actions
    function renderActions(msg, extra) {
      var acts = msg.actions || [];
      if (msg._chosen) {
        var key = msg._chosen === 'ask_admin' ? 'chat.askAdminSent' : 'chat.chose.' + msg._chosen;
        return el('p', { class: 'pxc-chosen', text: t(key) });
      }
      var buttons = acts.map(function (a) { return btn(actionLabel(a), actionStyle(a), function () { onAction(msg, a); }); });
      if (extra) buttons.push(extra);
      return buttons.length ? el('div', { class: 'pxc-actions' }, buttons) : null;
    }

    function linkButton(link, style) {
      if (!link || !link.route) return null;
      return btn(link.label || link.route, style || 'secondary', function () { go(link.route); });
    }

    // Reply Actions: View Help Article + feedback
    function renderReplyActions(msg) {
      var c = msg.content || {};
      var help = c.helpArticle && c.helpArticle.route
        ? el('button', { type: 'button', class: 'pxc-linkbtn pxc-hit', text: c.helpArticle.label || t('chat.viewHelp'), onClick: function () { go(c.helpArticle.route); } })
        : null;
      var fbNode = null;
      if (msg.feedback && msg.feedback.enabled) {
        var v = msg.feedback.value;
        var fb = function (value, key, pic) {
          var b = el('button', {
            type: 'button', class: 'pxc-icon-btn pxc-icon-btn--sm pxc-hit', 'data-fb': value,
            'aria-pressed': v === value ? 'true' : 'false',
            onClick: function () { onFeedback(msg, value); }
          }, [picture(pic, 20)]);
          label(b, key);
          return b;
        };
        fbNode = el('div', { class: 'pxc-feedback' }, [fb('up', 'chat.helpful', 'thumbsUp'), fb('down', 'chat.notHelpful', 'thumbsDown')]);
      }
      return help || fbNode ? el('div', { class: 'pxc-reply-actions' }, [help, fbNode]) : null;
    }

    // Answer Card of numbered Copilot/Answer Rows
    function numbered(items) {
      return el('ol', { class: 'pxc-card' }, items.map(function (r, i) {
        return el('li', { class: 'pxc-row' }, [
          el('span', { class: 'pxc-row__num', 'aria-hidden': 'true', text: num(i + 1) }),
          el('div', { class: 'pxc-row__text' }, [
            el('span', { class: 'pxc-row__title', text: r.title }),
            r.desc ? el('span', { class: 'pxc-row__desc', text: r.desc }) : null
          ])
        ]);
      }));
    }
    // Answer Card of label / value Copilot/Answer Rows (no number)
    function pairs(items) {
      return el('dl', { class: 'pxc-card' }, items.map(function (r) {
        return el('div', { class: 'pxc-row' }, [
          el('div', { class: 'pxc-row__text' }, [
            el('dt', { class: 'pxc-row__title', text: r.label }),
            el('dd', { class: 'pxc-row__desc', text: typeof r.value === 'string' ? r.value : formatValue(r.value) })
          ])
        ]);
      }));
    }
    function tipNote(text) {
      return el('div', { class: 'pxc-tipnote' }, [picture('info', 16), el('span', { text: text })]);
    }
    // Alert (Error & No Permission): featured icon with rings, title, text, and the next step inside
    function alertBox(kind, heading, body, next) {
      return el('div', { class: 'pxc-alert pxc-alert--' + kind }, [
        el('span', { class: 'pxc-alert__icon', 'aria-hidden': 'true' }, [picture(kind === 'error' ? 'alertError' : kind === 'success' ? 'alertSuccess' : 'alertInfo', 20)]),
        el('div', { class: 'pxc-alert__content' }, [
          el('div', { class: 'pxc-alert__text' }, [
            el('p', { class: 'pxc-alert__title', text: heading }),
            body ? el('p', { class: 'pxc-alert__body', text: body }) : null
          ]),
          next
        ])
      ]);
    }
    function title(text, variant, iconName) {
      return el('p', { class: 'pxc-reply__title pxc-reply__title--' + variant }, [icon(iconName), el('span', { text: text })]);
    }

    // ---------- record cards (create-by-chat) ----------
    function valueText(v) { return typeof v === 'string' ? v : formatValue(v); }
    // Text put back in the box when editing: plain amounts and values, not formatted money
    function editText(v) {
      if (!v || typeof v !== 'object') return v ? String(v) : '';
      if (v.kind === 'money') return String(v.amount);
      if (v.kind === 'quantity') return String(v.value);
      return valueText(v);
    }
    function linkBtn(text, onClick, extraLabel) {
      var b = el('button', { type: 'button', class: 'pxc-linkbtn pxc-hit', onClick: onClick, text: text });
      if (extraLabel) b.setAttribute('aria-label', text + ': ' + extraLabel);
      return b;
    }
    // Product details card: one row per field. Done = check + Edit, still needed = amber row + Add.
    function detailsCard(msg) {
      var c = msg.content || {};
      var rows = (c.provided || []).map(function (f) { return Object.assign({}, f, { done: true }); })
        .concat((c.fields || []).map(function (f) { return Object.assign({}, f, { done: f.value !== undefined && f.value !== null && f.value !== '' }); }));
      return el('div', { class: 'pxc-rcard' }, [
        el('div', { class: 'pxc-rcard__head' }, [
          el('div', { class: 'pxc-rcard__heading' }, [
            el('p', { class: 'pxc-rcard__title', text: c.title || t('chat.detailsTitle') }),
            el('p', { class: 'pxc-rcard__sub', text: c.subtitle || t('chat.detailsSub') })
          ])
        ]),
        el('div', { class: 'pxc-rcard__divider', 'aria-hidden': 'true' }),
        el('ul', { class: 'pxc-fields' }, rows.map(function (f) {
          var shown = f.done ? valueText(f.value) : (f.example ? t('chat.example', { value: valueText(f.example) }) : t(f.required ? 'chat.required' : 'chat.optional'));
          return el('li', { class: 'pxc-field' + (f.done ? ' pxc-field--done' : ' pxc-field--pending') }, [
            picture(f.done ? 'fieldDone' : 'fieldPending', 20),
            el('div', { class: 'pxc-field__text' }, [
              el('span', { class: 'pxc-field__label', text: f.label }),
              el('span', { class: 'pxc-field__value', dir: 'auto', text: shown }),
              el('span', { class: 'pxc-sr-only', text: f.done ? t('chat.fieldDone') : t(f.required ? 'chat.required' : 'chat.optional') })
            ]),
            linkBtn(t(f.done ? 'chat.edit' : 'chat.add'), function () { setField(f, c.flowId, f.done ? editText(f.value) : ''); }, f.label)
          ]);
        }))
      ]);
    }
    function fieldGrid(fields) {
      var n = (fields || []).length;
      // 2 or 4 values read better in 2 columns; otherwise 3 (Figma)
      return el('dl', { class: 'pxc-fgrid' + (n === 2 || n === 4 ? ' pxc-fgrid--2' : '') }, (fields || []).map(function (f) {
        return el('div', { class: 'pxc-fgrid__item' }, [
          el('dt', { class: 'pxc-fgrid__label', text: f.label }),
          el('dd', { class: 'pxc-fgrid__value', dir: 'auto', text: valueText(f.value) })
        ]);
      }));
    }
    // Preview card: featured icon, record name, Edit; field grid; Confirm / Cancel
    function previewCard(msg) {
      var c = msg.content || {};
      var acts = msg.actions || [];
      var editAct = acts.filter(function (a) { return a.action === 'edit'; })[0];
      // Cancel first, Confirm last, right-aligned (Beta 3 preview card)
      var main = acts.filter(function (a) { return a.action !== 'edit'; })
        .sort(function (a, b) { return (a.action === 'confirm') - (b.action === 'confirm'); });
      // Cancel is a plain secondary button here (Figma), not the destructive style used elsewhere
      var buttons = msg._chosen ? renderActions(msg) : el('div', { class: 'pxc-actions pxc-actions--end' }, main.map(function (a) {
        return btn(actionLabel(a), a.style === 'primary' ? 'primary' : 'secondary', function () { onAction(msg, a); });
      }));
      return el('div', { class: 'pxc-rcard pxc-rcard--record' }, [
        el('div', { class: 'pxc-rcard__head' }, [
          el('span', { class: 'pxc-ficon', 'aria-hidden': 'true' }, [picture('record', 20)]),
          el('div', { class: 'pxc-rcard__heading' }, [
            c.recordType ? el('span', { class: 'pxc-sr-only', text: c.recordType }) : null,
            el('p', { class: 'pxc-rcard__title pxc-rcard__title--sm', dir: 'auto', text: c.title || '' })
          ]),
          editAct && !msg._chosen ? linkBtn(actionLabel(editAct), function () { onAction(msg, editAct); }, c.title) : null
        ]),
        el('div', { class: 'pxc-rcard__divider', 'aria-hidden': 'true' }),
        fieldGrid(c.fields),
        (c.warnings || []).length ? el('div', null, c.warnings.map(function (w) { return tipNote(w.text); })) : null,
        el('div', { class: 'pxc-rcard__divider', 'aria-hidden': 'true' }),
        buttons
      ]);
    }
    // Lookup card: (record icon) title, optional code, link in the header; values in the field grid.
    // Proposed: content.record { type, display, code } for lookups about one record (product, customer…).
    function lookupCard(msg) {
      var c = msg.content || {};
      var rec = c.record || null;
      var heading = (rec && rec.display) || c.text || '';
      return el('div', { class: 'pxc-rcard pxc-rcard--record' }, [
        el('div', { class: 'pxc-rcard__head' }, [
          rec ? el('span', { class: 'pxc-ficon', 'aria-hidden': 'true' }, [picture('record', 20)]) : null,
          el('div', { class: 'pxc-rcard__heading' }, [
            el('p', { class: 'pxc-rcard__title pxc-rcard__title--sm', dir: 'auto', text: heading }),
            rec && rec.code ? el('p', { class: 'pxc-rcard__sub', dir: 'auto', text: rec.code })
              : (c.subtitle ? el('p', { class: 'pxc-rcard__sub', dir: 'auto', text: c.subtitle }) : null),
          ]),
          c.link && c.link.route ? linkBtn(c.link.label || c.link.route, function () { go(c.link.route); }) : null
        ]),
        el('div', { class: 'pxc-rcard__divider', 'aria-hidden': 'true' }),
        c.table ? rowsTable(c.rows, c.table) : fieldGrid(c.rows)
      ]);
    }
    // Proposed: content.table { columns: [nameHeader, valueHeader], ranked } shows the rows as a table
    // (one row per item, values right-aligned) instead of the field grid. For lists and rankings.
    function rowsTable(rows, tbl) {
      var cols = tbl.columns || [];
      var ranked = !!tbl.ranked;
      return el('div', { class: 'pxc-tablewrap' }, [el('table', { class: 'pxc-table' }, [ // PosX Pilot: wrapper scrolls sideways when the columns don't fit
        el('thead', {}, [el('tr', {}, [
          ranked ? el('th', { scope: 'col', class: 'pxc-table__rank', text: '#' }) : null,
          el('th', { scope: 'col', text: cols[0] || '' })
        ].concat(cols.slice(1).map(function (h) { return el('th', { scope: 'col', class: 'pxc-table__num', text: h }); })))]),
        el('tbody', {}, (rows || []).map(function (r, i) {
          return el('tr', {}, [
            ranked ? el('td', { class: 'pxc-table__rank', text: String(i + 1) }) : null,
            el('th', { scope: 'row', dir: 'auto', text: r.label })
          ].concat((r.values || [r.value]).map(function (v) { return el('td', { class: 'pxc-table__num', dir: 'auto', text: valueText(v) }); }))); // PosX Pilot: r.values = more than one value column
        }))
      ])]);
    }

    // Created card: success featured icon, status line + record name, badge; field grid
    function createdCard(msg) {
      var c = msg.content || {};
      return el('div', { class: 'pxc-rcard pxc-rcard--record' }, [
        el('div', { class: 'pxc-rcard__head pxc-rcard__head--top' }, [
          el('span', { class: 'pxc-ficon pxc-ficon--success', 'aria-hidden': 'true' }, [picture('created', 20)]),
          el('div', { class: 'pxc-rcard__heading' }, [
            el('p', { class: 'pxc-rcard__status', text: c.text || '' }),
            el('p', { class: 'pxc-rcard__title pxc-rcard__title--sm', dir: 'auto', text: (c.record && c.record.display) || '' })
          ]),
          c.badge ? el('span', { class: 'pxc-badge pxc-badge--success', text: c.badge }) : null
        ]),
        el('div', { class: 'pxc-rcard__divider', 'aria-hidden': 'true' }),
        fieldGrid(c.fields)
      ]);
    }
    function successAlert(c) {
      var a = c.alert || {};
      var link = c.link && c.link.route
        ? el('div', { class: 'pxc-alert__actions' }, [linkBtn(c.link.label || c.link.route, function () { go(c.link.route); })])
        : null;
      var box = alertBox('success', a.title || c.text || '', a.text || '', link);
      box.setAttribute('role', 'status');
      return box;
    }

    function renderMessage(msg) {
      if (msg._hidden || msg._field) return el('div', { class: 'pxc-msg pxc-msg--hidden', 'data-msg-id': msg.id, hidden: true });
      var wrap = el('div', {
        class: 'pxc-msg ' + (msg.role === 'user' ? 'pxc-msg--user' : 'pxc-msg--bot'),
        'data-msg-id': msg.id,
        dir: msg.direction || 'auto',
        lang: msg.locale || null
      });
      var c = msg.content || {};

      if (msg.type === 'notice') {
        wrap.className = 'pxc-msg pxc-notice';
        wrap.setAttribute('role', 'status');
        wrap.appendChild(el('span', { class: 'pxc-notice__text', text: c.text || '' }));
        return wrap;
      }
      if (msg.role === 'agent') {
        var ag = msg.agent || {};
        wrap.className = 'pxc-msg pxc-msg--bot pxc-msg--agent';
        var areply = el('div', { class: 'pxc-reply' }, [
          el('p', { class: 'pxc-agent__name' }, [
            el('span', { text: ag.name || '' }),
            ag.team ? el('span', { class: 'pxc-agent__team', text: ' · ' + ag.team }) : null,
            ag.simulated ? el('span', { class: 'pxc-agent__demo', text: t('chat.demoAgent') }) : null
          ]),
          el('p', { class: 'pxc-agent__text', text: c.text || '' })
        ]);
        wrap.appendChild(agentAvatar(ag));
        wrap.appendChild(areply);
        return wrap;
      }
      if (msg.role === 'user') {
        wrap.appendChild(el('span', { class: 'pxc-sr-only', text: t('chat.youSaid') }));
        wrap.appendChild(el('div', { class: 'pxc-bubble-user', text: c.text || '' }));
        return wrap;
      }

      // Record cards (details / preview / created) use the full width, as in Figma: no avatar.
      if (msg.type === 'ask_details' || msg.type === 'preview_confirm' || (msg.type === 'success' && (c.fields || c.alert))) wrap.classList.add('pxc-msg--card');
      var reply = el('div', { class: 'pxc-reply' }, [el('span', { class: 'pxc-sr-only', text: persona ? persona.name : t('chat.assistantSaid') })]);
      wrap.appendChild(avatar());
      wrap.appendChild(reply);
      function add(node) { if (node) reply.appendChild(node); }
      var linkInActions = null;
      var actionsInside = false;
      if (msg._steps && msg._steps.length) {
        add(el('details', { class: 'pxc-stepsdone' }, [
          el('summary', null, [picture('stepDone', 16), el('span', { text: (msg._steps.length === 1 ? t('chat.stepsDoneOne') : t('chat.stepsDone', { n: num(msg._steps.length) })) })]),
          stepsList(msg._steps)
        ]));
      }

      switch (msg.type) {
        case 'text':
          add(el('p', { text: c.text || '' }));
          break;

        case 'steps':
          if (c.intro) add(el('p', { text: c.intro }));
          add(numbered((c.steps || []).map(function (s) { return { title: s.text, desc: s.detail }; })));
          if (c.outro) add(tipNote(c.outro));
          break;

        case 'ask_details':
          if (c.text) add(el('p', { text: c.text }));
          add(detailsCard(msg));
          break;

        case 'preview_confirm':
          add(previewCard(msg));
          actionsInside = true;
          break;

        case 'success':
          if (c.fields || c.alert) {
            add(createdCard(msg));
            if (c.alert) add(successAlert(c));
            var endActs = renderActions(msg);
            if (endActs) { endActs.classList.add('pxc-actions--end'); add(endActs); }
            actionsInside = true;
          } else {
            add(title(c.text || '', 'success', 'success'));
            if (c.record && c.record.display) add(el('p', { text: c.record.display }));
            linkInActions = linkButton(c.link, 'primary');
          }
          break;

        case 'option_disabled':
          add(title(t('chat.optionOff'), 'warning', 'warning'));
          add(el('p', { text: c.reason || '' }));
          if (c.settingsPath && c.settingsPath.length) {
            var sep = locale().dir === 'rtl' || msg.direction === 'rtl' ? ' ‹ ' : ' › ';
            add(pairs([{ label: t('chat.setting'), value: c.settingsPath.join(sep) }]));
          }
          break;

        case 'no_permission':
          add(alertBox('gray', c.title || t('chat.noPermission'), c.text || '', renderActions(msg)));
          actionsInside = true;
          break;

        case 'error':
          reply.setAttribute('role', 'alert');
          if (c.code === 'OFFLINE') {
            add(alertBox('error', t('chat.offlineTitle'), t(context().app === 'POS' ? 'chat.offlineBodyPos' : 'chat.offlineBody'), renderActions(msg)));
          } else {
            add(alertBox('error', c.title || t('chat.errorTitle'), c.text || t('chat.errorBody'), renderActions(msg)));
          }
          actionsInside = true;
          break;

        case 'navigate':
          add(c._open ? openCard(msg) : el('p', { text: c.text || '' }));
          if (!c.autoNavigate) linkInActions = linkButton(c.link, 'primary'); // it opens by itself: no button
          break;

        case 'lookup':
          add(lookupCard(msg));
          break;

        default:
          add(el('p', { text: c.text || '' }));
      }
      if (!actionsInside) add(renderActions(msg, linkInActions));
      if (msg.type === 'lookup' && c.asOf) add(el('p', { class: 'pxc-source', text: t('chat.asOf', { time: formatValue({ kind: 'dateTime', value: c.asOf }) }) }));
      if (c.source) add(el('p', { class: 'pxc-source', text: t('chat.fromHelp', { title: c.source }) }));
      add(renderReplyActions(msg));
      if (msg.followUps && msg.followUps.length) {
        add(el('div', { class: 'pxc-followups' }, msg.followUps.map(function (f) { return chip(f, function () { sendText(f); }); })));
      }
      return wrap;
    }

    // ---------- start ----------
    applyLocale();
    if (state.open) open(); else if (state.minimized) minimize(); else close(false);
    settleOpen();
    // A spoken "open …" loaded this page: carry Talk mode on. Browsers may want one tap first (Resume).
    if (takeTalkResume() && talkBtn) { if (!state.open) open(); startTalk(); if (talk) talk.resumed = true; }
    ready = true;

    return {
      open: open,
      close: function () { close(false); },
      toggle: toggle,
      minimize: minimize,
      // PosX Pilot: used by the app shell
      isOpen: function () { return state.open; },
      /** Ask a question for the user (from an insight). Waits for a running answer; not repeated if it was the last one asked. */
      ask: function ask(q) {
        if (pending) return void setTimeout(function () { if (state.open) ask(q); }, 200);
        var last = state.messages.filter(function (m) { return m.role === 'user'; }).pop();
        if (!last || last.content.text !== q) sendText(q);
      },
      /** Call when the route, record or on-screen error changes. */
      contextChanged: function () { updateContext(); if (!state.messages.length) renderAll(); },
      /** Call when the language or direction changes. */
      localeChanged: applyLocale,
      /** Call on logout: removes this user's conversation from storage. */
      clear: function () { stop(true); storage.removeItem(storeKey); state = { conversationId: uid('conv'), messages: [], open: false }; close(false); updateHeader(); renderAll(); }, // PosX Pilot: updateHeader, so a live chat's name does not stay
      destroy: function () { cancelTypedGo(); endTalk(false); stop(true); clearTimeout(autoTuckTimer); document.removeEventListener('pointerdown', onOutsidePointer, true); root.remove(); launcherBtn.remove(); miniBar.remove(); }
    };
  }

  global.PosxChatbot = { mount: mount, icons: ICONS };
})(window);
