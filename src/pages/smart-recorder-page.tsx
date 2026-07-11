import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Clipboard, Copy, Download, Pause, Play, Plus, RefreshCw, Square, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { QuickTutorial } from '@/components/ui/quick-tutorial'
import { SectionHeader } from '@/components/ui/section-header'
import { useCatalogProjectsQuery } from '@/services/catalog-api'
import {
  createSmartRecorderSession,
  createSmartRecorderStep,
  deleteSmartRecorderStep,
  exportSmartRecorderJson,
  finalizeSmartRecorderSession,
  getSmartRecorderSession,
  pauseSmartRecorderSession,
  resumeSmartRecorderSession,
  updateSmartRecorderStep,
  type SmartRecorderExport,
  type SmartRecorderSession,
  type SmartRecorderStep,
} from '@/services/smart-recorder-api'

const actions = ['click', 'type', 'select', 'check', 'uncheck', 'submit', 'assertVisible', 'assertText', 'assertUrl'] as const
const SMART_RECORDER_DRAFT_KEY = 'qa-orbit-smart-recorder-draft'
const quickSteps = [
  {
    title: '1. Prepare a gravacao',
    description: 'Escolha o projeto, nomeie o fluxo e informe a URL inicial do sistema alvo.',
  },
  {
    title: '2. Grave o fluxo',
    description: 'Cole o snippet no sistema alvo, siga o fluxo como tester e observe o painel flutuante.',
  },
  {
    title: '3. Confira a captura',
    description: 'Remova ruido, confira seletores e confirme se os passos representam o fluxo real.',
  },
  {
    title: '4. Envie ao Blueprint',
    description: 'Exporte o JSON capturado para refinar o fluxo na etapa de Blueprint.',
  },
]

interface SmartRecorderDraft {
  projectId: string
  flowName: string
  startUrl: string
  environment: string
  notes: string
  session: SmartRecorderSession | null
  manualStep: Partial<SmartRecorderStep>
  editingStepId: string
  exportData: SmartRecorderExport | null
}

function readSmartRecorderDraft(): Partial<SmartRecorderDraft> {
  if (typeof window === 'undefined') return {}

  try {
    const rawDraft = window.localStorage.getItem(SMART_RECORDER_DRAFT_KEY)
    if (!rawDraft) return {}
    const parsed = JSON.parse(rawDraft) as Partial<SmartRecorderDraft>
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed
  } catch {
    window.localStorage.removeItem(SMART_RECORDER_DRAFT_KEY)
    return {}
  }
}

function saveSmartRecorderDraft(draft: SmartRecorderDraft) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(SMART_RECORDER_DRAFT_KEY, JSON.stringify(draft))
}

function clearSmartRecorderDraft() {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(SMART_RECORDER_DRAFT_KEY)
}

function isEmptyRecorderDraft(draft: SmartRecorderDraft) {
  const emptyManual = emptyManualStep()
  return (
    !draft.projectId &&
    !draft.flowName &&
    !draft.startUrl &&
    !draft.environment &&
    !draft.notes &&
    !draft.session &&
    !draft.editingStepId &&
    !draft.exportData &&
    JSON.stringify(draft.manualStep) === JSON.stringify(emptyManual)
  )
}

function normalizeText(value: unknown, limit = 120) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, limit)
}

function cssQuote(value: unknown) {
  return String(value || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

function cssAttr(name: string, value: string) {
  return `[${name}='${cssQuote(value)}']`
}

function parseContainsSelector(selector: string) {
  const match = normalizeText(selector, 1000).match(/^([a-z0-9_-]+):contains\((['"])(.*?)\2\)$/i)
  return match ? { tagName: match[1].toLowerCase(), text: normalizeText(match[3]) } : null
}

function isDynamicText(value: string) {
  return /carregando|entrando|salvando|aguarde|processando|enviando|loading|saving/i.test(value)
}

function isStableId(value: string) {
  if (!value || /^[0-9]+$/.test(value) || value.length > 80) return false
  return !/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}/i.test(value)
}

function isWeakCssSelector(selector: string) {
  const normalized = normalizeText(selector, 1000)
  if (!normalized) return true
  if (normalized.includes(':contains(')) return true
  if (/^\/\//.test(normalized) || normalized.startsWith('/html')) return true
  if (/:nth-child|:nth-of-type/i.test(normalized)) return true
  if ((normalized.match(/>/g) || []).length >= 3) return true
  if (/\.(btn|button|primary|active|disabled)\b/i.test(normalized)) return true
  return false
}

function variableNameFromValue(value: string) {
  const match = normalizeText(value, 200).match(/^\{\{([^{}]+)\}\}$/)
  return match ? match[1] : null
}

function suggestionSlug(step: Partial<SmartRecorderStep>) {
  return normalizeText(step.elementText || step.title || step.elementName || step.ariaLabel || step.action || 'elemento', 80)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'elemento'
}

function buildStepTarget(step: Partial<SmartRecorderStep>) {
  if (step.action === 'assertUrl') {
    return {
      strategy: 'css',
      selector: 'url',
      text: null,
      recommendedCommand: 'get',
      fallbackSelector: 'url',
      selectorQuality: 'strong',
      warning: '',
      improvementSuggestion: '',
    }
  }

  const tagName = normalizeText(step.tagName, 80).toLowerCase()
  const elementType = normalizeText(step.elementType, 80).toLowerCase()
  const selector = normalizeText(step.selectorRecommended, 1000)
  const fallbackSelector = normalizeText(step.selectorFallback, 1000) || (tagName === 'input' && elementType ? `input[type='${cssQuote(elementType)}']` : tagName || '*')
  const containsSelector = parseContainsSelector(selector)
  const elementText = normalizeText(step.elementText || containsSelector?.text)
  const improvementSuggestion = `Adicionar data-testid='${suggestionSlug(step)}'`

  if (step.dataTestId) return { strategy: 'css', selector: cssAttr('data-testid', step.dataTestId), text: null, recommendedCommand: 'get', fallbackSelector, selectorQuality: 'strong', warning: '', improvementSuggestion: '' }
  if (step.dataCy) return { strategy: 'css', selector: cssAttr('data-cy', step.dataCy), text: null, recommendedCommand: 'get', fallbackSelector, selectorQuality: 'strong', warning: '', improvementSuggestion: '' }
  if (step.dataTest) return { strategy: 'css', selector: cssAttr('data-test', step.dataTest), text: null, recommendedCommand: 'get', fallbackSelector, selectorQuality: 'strong', warning: '', improvementSuggestion: '' }
  if (isStableId(normalizeText(step.elementId, 250))) return { strategy: 'css', selector: `#${step.elementId}`, text: null, recommendedCommand: 'get', fallbackSelector, selectorQuality: 'strong', warning: '', improvementSuggestion: '' }
  if (step.elementName) return { strategy: 'css', selector: `${tagName || 'input'}[name='${cssQuote(step.elementName)}']`, text: null, recommendedCommand: 'get', fallbackSelector, selectorQuality: 'medium', warning: '', improvementSuggestion }
  if (step.ariaLabel && !isDynamicText(step.ariaLabel)) return { strategy: 'css', selector: cssAttr('aria-label', step.ariaLabel), text: null, recommendedCommand: 'get', fallbackSelector, selectorQuality: 'medium', warning: '', improvementSuggestion }
  if (['button', 'a'].includes(containsSelector?.tagName || tagName) && elementText && !isDynamicText(elementText)) {
    const selectorTag = containsSelector?.tagName || tagName
    return { strategy: 'text', selector: selectorTag, text: elementText, recommendedCommand: 'contains', fallbackSelector: selectorTag, selectorQuality: 'medium', warning: '', improvementSuggestion }
  }
  if (tagName === 'input' && ['password', 'email', 'text'].includes(elementType)) {
    return { strategy: 'css', selector: `input[type='${cssQuote(elementType)}']`, text: null, recommendedCommand: 'get', fallbackSelector, selectorQuality: 'medium', warning: '', improvementSuggestion }
  }

  const quality = isWeakCssSelector(selector || fallbackSelector) ? 'weak' : 'medium'
  return {
    strategy: 'css',
    selector: selector && !isWeakCssSelector(selector) ? selector : fallbackSelector,
    text: null,
    recommendedCommand: 'get',
    fallbackSelector,
    selectorQuality: quality,
    warning: quality === 'weak' ? 'Este seletor pode quebrar facilmente. Recomenda-se adicionar data-testid no sistema.' : '',
    improvementSuggestion,
  }
}

function emptyManualStep(): Partial<SmartRecorderStep> {
  return {
    action: 'click',
    title: '',
    currentUrl: '',
    selectorRecommended: '',
    selectorFallback: '',
    selectorReason: '',
    elementText: '',
    tagName: '',
    elementType: '',
    elementId: '',
    elementName: '',
    dataTestId: '',
    dataCy: '',
    dataTest: '',
    ariaLabel: '',
    roleName: '',
    classes: '',
    inputValue: '',
    valueMode: 'literal',
    htmlSnippet: '',
    expectedResult: '',
    notes: '',
  }
}

function buildSnippet(session: SmartRecorderSession | null) {
  if (!session?.id || !session.captureToken) return ''
  return `(function () {
  const sessionId = ${JSON.stringify(session.id)};
  const token = ${JSON.stringify(session.captureToken)};
  const endpoint = 'http://localhost:3001/api/smart-recorder/capture/' + encodeURIComponent(sessionId) + '/steps';
  const state = { paused: false, stopped: false, lastSubmitClickAt: 0, queue: Promise.resolve(), inputTimers: new WeakMap(), lastInputAt: new WeakMap(), widget: null, statusText: null, statusDot: null, pauseButton: null };

  function mountWidget() {
    const existing = document.getElementById('qa-orbit-recorder-widget');
    if (existing) existing.remove();

    const widget = document.createElement('div');
    widget.id = 'qa-orbit-recorder-widget';
    widget.setAttribute('data-qa-orbit-recorder-widget', 'true');
    widget.style.cssText = [
      'position:fixed',
      'right:18px',
      'bottom:18px',
      'z-index:2147483647',
      'width:270px',
      'font-family:Inter,Segoe UI,Arial,sans-serif',
      'color:#e8f7ff',
      'background:rgba(5,18,32,.96)',
      'border:1px solid rgba(45,190,255,.45)',
      'box-shadow:0 18px 48px rgba(0,0,0,.35)',
      'border-radius:14px',
      'padding:12px',
      'backdrop-filter:blur(10px)'
    ].join(';');

    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:4px';

    const dot = document.createElement('span');
    dot.style.cssText = 'width:9px;height:9px;border-radius:999px;background:#39d98a;box-shadow:0 0 14px rgba(57,217,138,.9);flex:0 0 auto';

    const title = document.createElement('strong');
    title.textContent = 'QA Orbit Recorder';
    title.style.cssText = 'font-size:13px;letter-spacing:0;font-weight:700';

    const status = document.createElement('div');
    status.textContent = 'Gravando nesta pagina';
    status.style.cssText = 'font-size:12px;color:#9fb8c9;margin:0 0 10px 17px;line-height:1.35';

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px';

    const pauseButton = document.createElement('button');
    pauseButton.type = 'button';
    pauseButton.textContent = 'Pausar';
    pauseButton.style.cssText = 'flex:1;border:1px solid rgba(45,190,255,.45);background:#11304a;color:#e8f7ff;border-radius:10px;padding:8px 10px;font-size:12px;cursor:pointer';

    const stopButton = document.createElement('button');
    stopButton.type = 'button';
    stopButton.textContent = 'Parar';
    stopButton.style.cssText = 'flex:1;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#d7e6ef;border-radius:10px;padding:8px 10px;font-size:12px;cursor:pointer';

    pauseButton.addEventListener('click', function () {
      if (state.stopped) return;
      if (state.paused) {
        state.paused = false;
        setWidgetStatus('recording', 'Gravando nesta pagina');
      } else {
        state.paused = true;
        setWidgetStatus('paused', 'Pausado manualmente');
      }
    });

    stopButton.addEventListener('click', function () {
      state.paused = true;
      state.stopped = true;
      setWidgetStatus('stopped', 'Parado nesta pagina. Cole o snippet de novo para voltar.');
    });

    header.appendChild(dot);
    header.appendChild(title);
    actions.appendChild(pauseButton);
    actions.appendChild(stopButton);
    widget.appendChild(header);
    widget.appendChild(status);
    widget.appendChild(actions);
    document.documentElement.appendChild(widget);

    state.widget = widget;
    state.statusText = status;
    state.statusDot = dot;
    state.pauseButton = pauseButton;
  }

  function setWidgetStatus(status, text) {
    if (!state.widget) mountWidget();
    if (state.statusText) state.statusText.textContent = text;
    if (state.pauseButton) state.pauseButton.textContent = status === 'paused' ? 'Retomar' : 'Pausar';
    if (!state.statusDot) return;
    if (status === 'recording') state.statusDot.style.cssText = 'width:9px;height:9px;border-radius:999px;background:#39d98a;box-shadow:0 0 14px rgba(57,217,138,.9);flex:0 0 auto';
    if (status === 'paused') state.statusDot.style.cssText = 'width:9px;height:9px;border-radius:999px;background:#ffd166;box-shadow:0 0 14px rgba(255,209,102,.85);flex:0 0 auto';
    if (status === 'stopped') state.statusDot.style.cssText = 'width:9px;height:9px;border-radius:999px;background:#ff6b6b;box-shadow:0 0 14px rgba(255,107,107,.85);flex:0 0 auto';
    if (status === 'leaving') state.statusDot.style.cssText = 'width:9px;height:9px;border-radius:999px;background:#38bdf8;box-shadow:0 0 14px rgba(56,189,248,.85);flex:0 0 auto';
  }

  function shortText(value, limit) {
    return String(value || '').replace(/\\s+/g, ' ').trim().slice(0, limit || 160);
  }

  function safeUrl() {
    return window.location.origin + window.location.pathname;
  }

  function escapeCss(value) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(String(value || ''));
    return String(value || '').replace(/[^a-zA-Z0-9_-]/g, '\\\\$&');
  }

  function cssPath(element) {
    if (!element || !element.tagName) return '';
    if (element.id) return '#' + escapeCss(element.id);
    const parts = [];
    let current = element;
    while (current && current.nodeType === 1 && parts.length < 3) {
      let part = current.tagName.toLowerCase();
      const type = current.getAttribute('type');
      if (part === 'input' && type) part += '[type="' + String(type).replace(/"/g, '') + '"]';
      const parent = current.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((item) => item.tagName === current.tagName);
        if (siblings.length > 1) part += ':nth-of-type(' + (siblings.indexOf(current) + 1) + ')';
      }
      parts.unshift(part);
      current = parent;
    }
    return parts.join(' > ');
  }

  function selectorFor(element) {
    const tag = String(element.tagName || '').toLowerCase();
    const dataTestId = element.getAttribute('data-testid');
    if (dataTestId) return { selector: '[data-testid="' + dataTestId.replace(/"/g, '\\\\"') + '"]', reason: 'data-testid' };
    const dataCy = element.getAttribute('data-cy');
    if (dataCy) return { selector: '[data-cy="' + dataCy.replace(/"/g, '\\\\"') + '"]', reason: 'data-cy' };
    const dataTest = element.getAttribute('data-test');
    if (dataTest) return { selector: '[data-test="' + dataTest.replace(/"/g, '\\\\"') + '"]', reason: 'data-test' };
    if (element.id) return { selector: '#' + escapeCss(element.id), reason: 'id' };
    if (element.name) return { selector: tag + '[name="' + String(element.name).replace(/"/g, '\\\\"') + '"]', reason: 'name' };
    const ariaLabel = element.getAttribute('aria-label');
    if (ariaLabel) return { selector: '[aria-label="' + ariaLabel.replace(/"/g, '\\\\"') + '"]', reason: 'aria-label' };
    const visibleText = shortText(element.innerText || element.textContent, 80);
    const role = element.getAttribute('role');
    if ((tag === 'button' || tag === 'a' || role === 'button' || role === 'option' || role === 'menuitem') && visibleText) return { selector: tag || '[role="' + role + '"]', reason: 'texto visivel' };
    return { selector: cssPath(element), reason: 'css curto' };
  }

  function closestInteractive(element) {
    if (!element || !element.closest) return element;
    return element.closest('button,a,input,textarea,select,[role="button"],[role="option"],[role="menuitem"],[data-testid],[data-cy],[data-test],[onclick],tr,[tabindex]') || element;
  }

  function actionFromEvent(event, element) {
    const tag = String(element.tagName || '').toLowerCase();
    const type = String(element.type || '').toLowerCase();
    if (event.type === 'submit') return 'submit';
    if ((event.type === 'input' || event.type === 'change') && tag === 'select') return 'select';
    if (event.type === 'change' && type === 'checkbox') return element.checked ? 'check' : 'uncheck';
    if (event.type === 'change' && type === 'radio') return 'check';
    if (event.type === 'input' || event.type === 'change') return 'type';
    return 'click';
  }

  function shouldIgnore(event, element) {
    if (element.closest && element.closest('#qa-orbit-recorder-widget,[data-qa-orbit-recorder-widget="true"]')) return true;
    const tag = String(element.tagName || '').toLowerCase();
    const type = String(element.type || '').toLowerCase();
    if (event.type === 'click' && ['input', 'textarea', 'select', 'option'].includes(tag)) return true;
    if (event.type === 'click' && tag === 'button' && (type === 'submit' || element.closest('form'))) state.lastSubmitClickAt = Date.now();
    if (event.type === 'submit' && Date.now() - state.lastSubmitClickAt < 2500) return true;
    if (event.type === 'change' && state.lastInputAt.has(element) && Date.now() - state.lastInputAt.get(element) < 1500) return true;
    if (event.type === 'click') {
      const interactive = closestInteractive(element);
      const interactiveTag = String(interactive.tagName || '').toLowerCase();
      const hasExplicitHook = interactive.getAttribute('data-testid') || interactive.getAttribute('data-cy') || interactive.getAttribute('data-test') || interactive.id || interactive.getAttribute('role') || interactive.getAttribute('onclick') || interactive.hasAttribute('tabindex');
      const visibleText = shortText(interactive.innerText || interactive.textContent, 80);
      if (['td', 'th', 'span', 'div'].includes(interactiveTag) && !hasExplicitHook && !visibleText) return true;
    }
    return false;
  }

  function variableForSensitiveField(element) {
    const meta = [
      element.type,
      element.id,
      element.name,
      element.getAttribute('aria-label'),
      element.getAttribute('autocomplete'),
      element.getAttribute('placeholder')
    ].join(' ').toLowerCase();
    if (/password|senha/.test(meta)) return '{{password}}';
    if (/token|secret|authorization|cookie|session/.test(meta)) return '{{secret}}';
    if (/cpf/.test(meta)) return '{{cpf}}';
    if (/cnpj/.test(meta)) return '{{cnpj}}';
    if (/email|e-mail|mail/.test(meta)) return '{{email}}';
    if (/phone|telefone|celular/.test(meta)) return '{{phone}}';
    return '';
  }

  function safeValue(action, element) {
    if (!['type', 'select'].includes(action)) return { value: '', valueMode: '' };
    const variable = variableForSensitiveField(element);
    if (variable) return { value: variable, valueMode: 'variable' };
    return { value: String(element.value || '').slice(0, 300), valueMode: 'literal' };
  }

  function miniTag(element) {
    const tag = String(element.tagName || 'element').toLowerCase().replace(/[^a-z0-9-]/g, '') || 'element';
    const attrs = [];
    const dataTestId = element.getAttribute('data-testid');
    const dataCy = element.getAttribute('data-cy');
    const dataTest = element.getAttribute('data-test');
    const ariaLabel = element.getAttribute('aria-label');
    if (dataTestId) attrs.push('data-testid="' + dataTestId.replace(/"/g, '') + '"');
    if (dataCy) attrs.push('data-cy="' + dataCy.replace(/"/g, '') + '"');
    if (dataTest) attrs.push('data-test="' + dataTest.replace(/"/g, '') + '"');
    if (element.id) attrs.push('id="' + String(element.id).replace(/"/g, '') + '"');
    if (element.name) attrs.push('name="' + String(element.name).replace(/"/g, '') + '"');
    if (ariaLabel) attrs.push('aria-label="' + ariaLabel.replace(/"/g, '') + '"');
    if (element.type) attrs.push('type="' + String(element.type).replace(/"/g, '') + '"');
    return '<' + tag + (attrs.length ? ' ' + attrs.join(' ') : '') + '>';
  }

  function payload(event, element) {
    const targetElement = event.type === 'click' ? closestInteractive(element) : element;
    const tag = String(targetElement.tagName || '').toLowerCase();
    const type = String(targetElement.type || '').toLowerCase();
    const action = actionFromEvent(event, targetElement);
    const selected = selectorFor(targetElement);
    const capturedValue = safeValue(action, element);
    const visibleText = shortText(targetElement.innerText || targetElement.textContent || element.innerText || element.textContent, 120);
    return {
      action,
      title: action + ' ' + (shortText(visibleText || targetElement.getAttribute('aria-label') || targetElement.name || targetElement.id || tag, 80) || tag),
      currentUrl: safeUrl(),
      selectorRecommended: selected.selector,
      selectorReason: selected.reason,
      selectorFallback: selected.reason === 'css curto' ? selected.selector : cssPath(targetElement),
      elementText: visibleText,
      tagName: tag,
      elementType: type,
      elementId: targetElement.id || '',
      elementName: targetElement.name || '',
      dataTestId: targetElement.getAttribute('data-testid') || '',
      dataCy: targetElement.getAttribute('data-cy') || '',
      dataTest: targetElement.getAttribute('data-test') || '',
      ariaLabel: targetElement.getAttribute('aria-label') || '',
      roleName: targetElement.getAttribute('role') || '',
      inputValue: capturedValue.value,
      valueMode: capturedValue.valueMode,
      htmlSnippet: miniTag(targetElement),
      notes: 'Capturado com dados minimos pelo QA Orbit Recorder Snippet'
    };
  }

  function enqueue(payloadData) {
    state.queue = state.queue.then(async function () {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-QA-Orbit-Recorder-Token': token
        },
        body: JSON.stringify(payloadData)
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      if (!state.paused && !state.stopped) setWidgetStatus('recording', 'Gravando nesta pagina');
    }).catch(function (error) {
      setWidgetStatus('paused', 'Falha ao enviar passo. Verifique o QA Orbit e retome.');
      state.paused = true;
      console.warn('[QA Orbit Recorder] Falha ao enviar passo', error);
    });
  }

  async function send(event) {
    if (state.paused) return;
    const element = event.target;
    if (!element || !element.tagName) return;
    if (shouldIgnore(event, element)) return;
    if (event.type === 'input') {
      state.lastInputAt.set(element, Date.now());
      const previousTimer = state.inputTimers.get(element);
      if (previousTimer) clearTimeout(previousTimer);
      const timer = setTimeout(function () {
        enqueue(payload(event, element));
        state.inputTimers.delete(element);
      }, 550);
      state.inputTimers.set(element, timer);
      return;
    }
    enqueue(payload(event, element));
  }

  mountWidget();
  setWidgetStatus('recording', 'Gravando nesta pagina');
  window.addEventListener('beforeunload', function () {
    state.paused = true;
    setWidgetStatus('leaving', 'Pagina trocando. Se o painel sumir, cole o snippet novamente.');
  });
  ['click', 'input', 'change', 'submit'].forEach((eventName) => document.addEventListener(eventName, send, true));
  window.qaOrbitRecorder = {
    pause: function () { state.paused = true; setWidgetStatus('paused', 'Pausado manualmente'); console.log('[QA Orbit Recorder] pausado'); },
    resume: function () { state.stopped = false; state.paused = false; setWidgetStatus('recording', 'Gravando nesta pagina'); console.log('[QA Orbit Recorder] gravando'); },
    stop: function () { state.paused = true; state.stopped = true; setWidgetStatus('stopped', 'Parado nesta pagina. Cole o snippet de novo para voltar.'); console.log('[QA Orbit Recorder] finalizado nesta pagina'); }
  };
  console.log('[QA Orbit Recorder] gravando. Se a pagina recarregar ou navegar fora de uma SPA, cole o snippet novamente na nova tela. Use window.qaOrbitRecorder.pause(), resume() ou stop().');
})();`
}

function buildLocalBlueprint(session: SmartRecorderSession | null) {
  if (!session) return {}
  return {
    id: session.id,
    name: session.name,
    project: {
      id: Number(session.projectId || 0),
      name: session.projectName,
    },
    startUrl: session.startUrl,
    environment: session.environment,
    steps: session.steps.map((step) => {
      const target = buildStepTarget(step)
      return {
        order: step.order,
        action: step.action === 'assertion' ? 'assertVisible' : step.action,
        target: {
          strategy: target.strategy,
          selector: target.selector,
          text: target.text,
          recommendedCommand: target.recommendedCommand,
          fallbackSelector: target.fallbackSelector,
        },
        value: step.inputValue || null,
        variableName: variableNameFromValue(step.inputValue),
        expectedResult: step.expectedResult || '',
        selectorQuality: target.selectorQuality,
        warning: target.warning,
        improvementSuggestion: target.improvementSuggestion,
      }
    }),
  }
}

export function SmartRecorderPage() {
  const initialDraft = useMemo(() => readSmartRecorderDraft(), [])
  const projectsQuery = useCatalogProjectsQuery()
  const projects = projectsQuery.data ?? []
  const [projectId, setProjectId] = useState(initialDraft.projectId || '')
  const [flowName, setFlowName] = useState(initialDraft.flowName || '')
  const [startUrl, setStartUrl] = useState(initialDraft.startUrl || '')
  const [environment, setEnvironment] = useState(initialDraft.environment || '')
  const [notes, setNotes] = useState(initialDraft.notes || '')
  const [session, setSession] = useState<SmartRecorderSession | null>(initialDraft.session || null)
  const [manualStep, setManualStep] = useState<Partial<SmartRecorderStep>>(() => initialDraft.manualStep || emptyManualStep())
  const [editingStepId, setEditingStepId] = useState(initialDraft.editingStepId || '')
  const [exportData, setExportData] = useState<SmartRecorderExport | null>(initialDraft.exportData || null)
  const [isBusy, setIsBusy] = useState(false)
  const [message, setMessage] = useState(initialDraft.session ? 'Rascunho restaurado. Atualize para buscar passos capturados em outra aba.' : 'Crie uma sessao e copie o snippet para capturar interacoes no sistema alvo.')
  const projectExists = Boolean(projectId && projects.some((project) => project.id === projectId))

  const snippet = useMemo(() => buildSnippet(session), [session])
  const localBlueprint = useMemo(() => buildLocalBlueprint(session), [session])
  const jsonPreview = useMemo(() => JSON.stringify(exportData?.blueprint ?? localBlueprint, null, 2), [exportData, localBlueprint])
  const promptPreview = exportData?.prompt || 'Finalize ou exporte a sessao para gerar o prompt completo.'
  const currentTutorialStep = useMemo(() => {
    if (exportData) return 3
    if (session?.steps.length) return 2
    if (session?.status === 'recording' || session?.status === 'paused') return 1
    return 0
  }, [exportData, session])

  useEffect(() => {
    if (projectsQuery.isLoading || !projectId) return
    if (projectExists) return

    clearSmartRecorderDraft()
    setProjectId('')
    setSession(null)
    setExportData(null)
    setEditingStepId('')
    setMessage('Projeto local removido porque nao existe no banco atual. Cadastre ou selecione um projeto de automacao valido.')
  }, [projectExists, projectId, projectsQuery.isLoading])

  useEffect(() => {
    const draft = {
      projectId,
      flowName,
      startUrl,
      environment,
      notes,
      session,
      manualStep,
      editingStepId,
      exportData,
    }
    if (isEmptyRecorderDraft(draft)) {
      clearSmartRecorderDraft()
      return
    }
    saveSmartRecorderDraft(draft)
  }, [editingStepId, environment, exportData, flowName, manualStep, notes, projectId, session, startUrl])

  useEffect(() => {
    const restoredSessionId = initialDraft.session?.id
    if (!restoredSessionId) return

    let isMounted = true
    getSmartRecorderSession(restoredSessionId)
      .then((next) => {
        if (!isMounted) return
        setSession((current) => ({ ...next, captureToken: current?.captureToken || initialDraft.session?.captureToken }))
        setProjectId(String(next.projectId || initialDraft.projectId || ''))
        setFlowName(next.name || initialDraft.flowName || '')
        setStartUrl(next.startUrl || initialDraft.startUrl || '')
        setEnvironment(next.environment || initialDraft.environment || '')
        setNotes(next.notes || initialDraft.notes || '')
        setMessage('Rascunho restaurado e sincronizado com os passos salvos.')
      })
      .catch((error) => {
        if (!isMounted) return
        setMessage(error instanceof Error ? `Nao foi possivel sincronizar o rascunho salvo: ${error.message}` : 'Nao foi possivel sincronizar o rascunho salvo.')
      })

    return () => {
      isMounted = false
    }
  }, [initialDraft])

  async function refreshSession() {
    if (!session?.id) return
    const next = await getSmartRecorderSession(session.id)
    setSession((current) => ({ ...next, captureToken: current?.captureToken }))
  }

  function handleClearRecording() {
    clearSmartRecorderDraft()
    setProjectId('')
    setFlowName('')
    setStartUrl('')
    setEnvironment('')
    setNotes('')
    setSession(null)
    setExportData(null)
    setEditingStepId('')
    setManualStep(emptyManualStep())
    setMessage('Gravacao limpa neste navegador. Crie uma nova sessao quando quiser iniciar outro fluxo.')
  }

  async function handleCreateSession() {
    if (!projectId || !flowName.trim() || !startUrl.trim()) {
      setMessage('Projeto, nome do fluxo e URL inicial sao obrigatorios.')
      return
    }

    if (!projectExists) {
      clearSmartRecorderDraft()
      setProjectId('')
      setSession(null)
      setExportData(null)
      setMessage('Selecione um projeto que exista no banco orbit_automation antes de iniciar a gravacao.')
      return
    }

    setIsBusy(true)
    try {
      const created = await createSmartRecorderSession({
        projectId,
        name: flowName.trim(),
        startUrl: startUrl.trim(),
        environment,
        notes,
      })
      setSession(created)
      setExportData(null)
      setMessage('Sessao criada. Copie o snippet e cole no console do sistema alvo.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel criar a sessao.')
    } finally {
      setIsBusy(false)
    }
  }

  async function handleManualStep() {
    if (!session?.id) {
      setMessage('Crie uma sessao antes de adicionar passos.')
      return
    }

    setIsBusy(true)
    try {
      if (editingStepId) {
        const updated = await updateSmartRecorderStep(session.id, editingStepId, manualStep)
        setSession((current) => ({ ...updated, captureToken: current?.captureToken }))
        setEditingStepId('')
        setMessage('Passo atualizado.')
      } else {
        await createSmartRecorderStep(session.id, manualStep)
        await refreshSession()
        setMessage('Passo adicionado.')
      }
      setManualStep(emptyManualStep())
      setExportData(null)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Nao foi possivel salvar o passo.')
    } finally {
      setIsBusy(false)
    }
  }

  function applyVerificationTemplate(kind: 'url' | 'text' | 'element') {
    if (kind === 'url') {
      setManualStep((current) => ({
        ...current,
        action: 'assertUrl',
        title: 'Validar carregamento da tela',
        selectorRecommended: 'url',
        selectorFallback: 'url',
        selectorReason: 'Verificacao final adicionada manualmente',
        expectedResult: '/Dashboard',
        notes: 'Verifica se a navegacao chegou na tela esperada depois da acao principal.',
      }))
      return
    }

    if (kind === 'text') {
      setManualStep((current) => ({
        ...current,
        action: 'assertText',
        title: 'Validar texto da tela',
        selectorRecommended: 'body',
        selectorFallback: 'body',
        selectorReason: 'Verificacao final adicionada manualmente',
        elementText: 'Dashboard',
        expectedResult: 'Dashboard',
        notes: 'Verifica se um texto da tela esperada ficou visivel.',
      }))
      return
    }

    setManualStep((current) => ({
      ...current,
      action: 'assertVisible',
      title: 'Validar elemento da tela',
      selectorRecommended: '[data-testid="dashboard"]',
      selectorFallback: 'body',
      selectorReason: 'Verificacao final adicionada manualmente',
      expectedResult: 'Elemento da tela carregado',
      notes: 'Troque o seletor pelo elemento mais forte da tela esperada.',
    }))
  }

  async function handleDeleteStep(stepId: string) {
    if (!session?.id) return
    const updated = await deleteSmartRecorderStep(session.id, stepId)
    setSession((current) => ({ ...updated, captureToken: current?.captureToken }))
    setExportData(null)
    setMessage('Passo excluido.')
  }

  async function moveStep(step: SmartRecorderStep, direction: -1 | 1) {
    if (!session?.id) return
    const ordered = [...session.steps].sort((left, right) => left.order - right.order)
    const index = ordered.findIndex((item) => item.id === step.id)
    const target = ordered[index + direction]
    if (!target) return

    await updateSmartRecorderStep(session.id, step.id, { ...step, order: target.order })
    const updated = await updateSmartRecorderStep(session.id, target.id, { ...target, order: step.order })
    setSession((current) => ({ ...updated, captureToken: current?.captureToken }))
    setExportData(null)
  }

  async function handleFinalize() {
    if (!session?.id) return
    const updated = await finalizeSmartRecorderSession(session.id)
    setSession((current) => ({ ...updated, captureToken: current?.captureToken }))
    setMessage('Gravacao finalizada.')
  }

  async function handleTogglePause() {
    if (!session?.id) return
    const updated = session.status === 'paused' ? await resumeSmartRecorderSession(session.id) : await pauseSmartRecorderSession(session.id)
    setSession((current) => ({ ...updated, captureToken: current?.captureToken }))
    setMessage(updated.status === 'paused' ? 'Gravacao pausada. O endpoint de captura nao aceitara novos passos.' : 'Gravacao retomada.')
  }

  async function handleExport() {
    if (!session?.id) return
    const exported = await exportSmartRecorderJson(session.id)
    setExportData(exported)
    setMessage('JSON tecnico e prompt atualizados.')
  }

  async function copyText(text: string, nextMessage: string) {
    await navigator.clipboard.writeText(text)
    setMessage(nextMessage)
  }

  function downloadJson() {
    const blob = new Blob([jsonPreview], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${session?.name || 'smart-recorder-blueprint'}.json`.replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
    anchor.click()
    URL.revokeObjectURL(url)
  }

  function startEdit(step: SmartRecorderStep) {
    setEditingStepId(step.id)
    setManualStep(step)
    setMessage(`Editando passo ${step.order}.`)
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Automacao"
        title="Smart Recorder"
        description="Grave um fluxo real do sistema e gere o JSON inicial que sera refinado no Blueprint de Automacao."
      />

      <QuickTutorial
        title="Entrada do fluxo"
        description="Aqui o tester captura o comportamento real. A saida desta etapa e um JSON bruto com passos, seletores e dados capturados."
        steps={quickSteps}
        currentStep={currentTutorialStep}
      />

      <section className="space-y-6">
        <div className="space-y-6">
          <Card className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Passo 1</p>
                <h2 className="font-display text-xl font-bold text-foreground">Prepare a gravacao</h2>
                <p className="mt-1 text-sm text-muted">Informe o minimo necessario para o QA Orbit salvar o fluxo no projeto correto.</p>
              </div>
              {session ? <Badge tone={session.status === 'finalized' ? 'success' : 'info'}>{session.status}</Badge> : null}
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Projeto</span>
                <select
                  value={projectId}
                  onChange={(event) => setProjectId(event.target.value)}
                  className="h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none transition focus:border-accent/40"
                >
                  <option value="">{projectsQuery.isLoading ? 'Carregando...' : 'Selecione um projeto'}</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Nome do fluxo</span>
                <Input value={flowName} onChange={(event) => setFlowName(event.target.value)} placeholder="Ex.: Login admin" />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">URL inicial</span>
                <Input value={startUrl} onChange={(event) => setStartUrl(event.target.value)} placeholder="https://app.exemplo.com/login" />
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Ambiente</span>
                <Input value={environment} onChange={(event) => setEnvironment(event.target.value)} placeholder="HML, QA, Local" />
              </label>
            </div>

            <label className="block space-y-2">
              <span className="text-sm font-semibold text-foreground">Observacoes</span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="min-h-24 w-full rounded-2xl border border-border bg-black/20 px-4 py-3 text-sm text-foreground outline-none transition focus:border-accent/40"
                placeholder="Contexto do fluxo, pre-condicoes e cuidados."
              />
            </label>

            <div className="flex flex-wrap gap-3">
              <Button type="button" onClick={() => void handleCreateSession()} disabled={isBusy}>
                <Play className="mr-2 h-4 w-4" />
                Iniciar gravacao
              </Button>
              <Button type="button" variant="secondary" onClick={() => void handleTogglePause()} disabled={!session || session.status === 'finalized'}>
                <Pause className="mr-2 h-4 w-4" />
                {session?.status === 'paused' ? 'Retomar' : 'Pausar'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => void handleFinalize()} disabled={!session}>
                <Square className="mr-2 h-4 w-4" />
                Finalizar gravacao
              </Button>
              <Button type="button" variant="ghost" onClick={handleClearRecording}>
                Limpar gravacao
              </Button>
              <Button type="button" variant="secondary" onClick={() => void handleExport()} disabled={!session}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Exportar JSON
              </Button>
              <Button type="button" variant="secondary" onClick={() => void copyText(promptPreview, 'Prompt copiado.')} disabled={!exportData}>
                <Clipboard className="mr-2 h-4 w-4" />
                Copiar prompt para Cypress
              </Button>
            </div>

            <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">{message}</div>
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Snippet de captura assistida</p>
                <h2 className="font-display text-xl font-bold text-foreground">QA Orbit Recorder Snippet</h2>
              </div>
              <Button type="button" variant="secondary" onClick={() => void copyText(snippet, 'Snippet copiado. Cole no console do sistema alvo.')} disabled={!snippet}>
                <Copy className="mr-2 h-4 w-4" />
                Copiar snippet
              </Button>
            </div>
            <pre className="max-h-64 max-w-full whitespace-pre-wrap break-words overflow-auto rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">
              {snippet || 'Crie uma sessao para gerar o snippet.'}
            </pre>
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Passo manual ou edicao</p>
                <h2 className="font-display text-xl font-bold text-foreground">{editingStepId ? 'Editar passo' : 'Adicionar passo'}</h2>
              </div>
              <Button type="button" variant="ghost" onClick={() => { setEditingStepId(''); setManualStep(emptyManualStep()) }}>
                Novo
              </Button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Acao</span>
                <select
                  value={manualStep.action || 'click'}
                  onChange={(event) => setManualStep((current) => ({ ...current, action: event.target.value as SmartRecorderStep['action'] }))}
                  className="h-11 w-full rounded-2xl border border-border bg-black/20 px-4 text-sm text-foreground outline-none transition focus:border-accent/40"
                >
                  {actions.map((action) => (
                    <option key={action} value={action}>
                      {action}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-2">
                <span className="text-sm font-semibold text-foreground">Titulo amigavel</span>
                <Input value={manualStep.title || ''} onChange={(event) => setManualStep((current) => ({ ...current, title: event.target.value }))} />
              </label>
            </div>

            <div className="rounded-2xl border border-accent/25 bg-accent/10 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">Verificacao final do fluxo</p>
                  <p className="mt-1 text-sm text-muted">
                    Adicione a prova de sucesso depois da ultima acao, como uma nova tela carregada ou um texto visivel.
                  </p>
                </div>
                <Badge tone="info">Recomendado</Badge>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => applyVerificationTemplate('url')}>
                  URL contem
                </Button>
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => applyVerificationTemplate('text')}>
                  Texto visivel
                </Button>
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => applyVerificationTemplate('element')}>
                  Elemento visivel
                </Button>
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <Input value={manualStep.selectorRecommended || ''} onChange={(event) => setManualStep((current) => ({ ...current, selectorRecommended: event.target.value }))} placeholder="Seletor recomendado" />
              <Input value={manualStep.selectorFallback || ''} onChange={(event) => setManualStep((current) => ({ ...current, selectorFallback: event.target.value }))} placeholder="Seletor alternativo" />
              <Input value={manualStep.elementText || ''} onChange={(event) => setManualStep((current) => ({ ...current, elementText: event.target.value }))} placeholder="Texto visivel" />
              <Input value={manualStep.inputValue || ''} onChange={(event) => setManualStep((current) => ({ ...current, inputValue: event.target.value }))} placeholder="Valor ou {{variavel}}" />
              <Input value={manualStep.tagName || ''} onChange={(event) => setManualStep((current) => ({ ...current, tagName: event.target.value }))} placeholder="Tag HTML" />
              <Input value={manualStep.elementType || ''} onChange={(event) => setManualStep((current) => ({ ...current, elementType: event.target.value }))} placeholder="Tipo" />
              <Input value={manualStep.dataTestId || ''} onChange={(event) => setManualStep((current) => ({ ...current, dataTestId: event.target.value }))} placeholder="data-testid" />
              <Input value={manualStep.ariaLabel || ''} onChange={(event) => setManualStep((current) => ({ ...current, ariaLabel: event.target.value }))} placeholder="aria-label" />
            </div>

            <textarea
              value={manualStep.htmlSnippet || ''}
              onChange={(event) => setManualStep((current) => ({ ...current, htmlSnippet: event.target.value }))}
              className="min-h-20 w-full rounded-2xl border border-border bg-black/20 px-4 py-3 text-sm text-foreground outline-none transition focus:border-accent/40"
              placeholder="HTML resumido do elemento"
            />
            <textarea
              value={manualStep.expectedResult || ''}
              onChange={(event) => setManualStep((current) => ({ ...current, expectedResult: event.target.value }))}
              className="min-h-20 w-full rounded-2xl border border-border bg-black/20 px-4 py-3 text-sm text-foreground outline-none transition focus:border-accent/40"
              placeholder="Resultado esperado manual"
            />
            <Button type="button" onClick={() => void handleManualStep()} disabled={isBusy || !session}>
              <Plus className="mr-2 h-4 w-4" />
              {editingStepId ? 'Salvar edicao' : 'Adicionar passo'}
            </Button>
          </Card>
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Passos gravados</p>
                <h2 className="font-display text-xl font-bold text-foreground">{session?.steps.length || 0} passo(s)</h2>
              </div>
              <Button type="button" variant="secondary" onClick={() => void refreshSession()} disabled={!session}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Atualizar
              </Button>
            </div>

            <div className="space-y-3">
              {session?.steps.length ? (
                [...session.steps].sort((left, right) => left.order - right.order).map((step) => {
                  const target = buildStepTarget(step)
                  return (
                  <div key={step.id} className="rounded-2xl border border-border bg-white/[0.02] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="info">#{step.order}</Badge>
                          <Badge tone="neutral">{step.action}</Badge>
                          <Badge tone={target.selectorQuality === 'strong' ? 'success' : target.selectorQuality === 'medium' ? 'info' : 'warning'}>{target.selectorQuality}</Badge>
                          <p className="font-semibold text-foreground">{step.title || 'Passo sem titulo'}</p>
                        </div>
                        <p className="mt-2 truncate text-sm text-muted">{step.currentUrl}</p>
                        <p className="mt-2 break-all text-sm text-foreground">{target.selector}</p>
                        <p className="mt-1 text-xs text-muted">
                          Estrategia: {target.strategy} | Comando: {target.recommendedCommand}
                          {target.text ? ` | Texto: ${target.text}` : ''} | Fallback: {target.fallbackSelector || '-'}
                        </p>
                        <p className="mt-1 text-xs text-muted">Motivo: {step.selectorReason || '-'} | Tag: {step.tagName || '-'} | Tipo: {step.elementType || '-'}</p>
                        {step.inputValue ? <p className="mt-1 text-xs text-muted">Valor: {step.inputValue}</p> : null}
                        {target.warning ? <p className="mt-2 text-xs text-amber-200">{target.warning}</p> : null}
                        {target.improvementSuggestion ? <p className="mt-1 text-xs text-muted">Sugestao: {target.improvementSuggestion}</p> : null}
                        {step.expectedResult ? <p className="mt-2 text-sm text-muted">Esperado: {step.expectedResult}</p> : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="ghost" className="h-9 px-3" onClick={() => void moveStep(step, -1)}>
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button type="button" variant="ghost" className="h-9 px-3" onClick={() => void moveStep(step, 1)}>
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                        <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => startEdit(step)}>
                          Editar
                        </Button>
                        <Button type="button" variant="ghost" className="h-9 px-3 text-red-200 hover:bg-red-500/10 hover:text-red-100" onClick={() => void handleDeleteStep(step.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )})
              ) : (
                <div className="rounded-2xl border border-border bg-white/[0.02] p-4 text-sm text-muted">
                  Nenhum passo gravado ainda.
                </div>
              )}
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Preview tecnico</p>
                <h2 className="font-display text-xl font-bold text-foreground">Blueprint JSON</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={() => void copyText(jsonPreview, 'JSON copiado.')}>
                  <Copy className="h-4 w-4" />
                </Button>
                <Button type="button" variant="secondary" className="h-9 px-3" onClick={downloadJson} disabled={!session}>
                  <Download className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <pre className="max-h-[420px] max-w-full whitespace-pre-wrap break-words overflow-auto rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">
              {jsonPreview}
            </pre>
          </Card>

          <Card className="space-y-4">
            <div>
              <p className="text-sm text-muted">Sugestoes para geracao futura</p>
              <h2 className="font-display text-xl font-bold text-foreground">Page Object e steps</h2>
            </div>
            <pre className="max-h-56 max-w-full whitespace-pre-wrap break-words overflow-auto rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">
              {exportData?.pageObjectSuggestion || 'Exporte a sessao para gerar a sugestao de Page Object.'}
            </pre>
            <pre className="max-h-56 max-w-full whitespace-pre-wrap break-words overflow-auto rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">
              {exportData?.cypressStepsSuggestion || 'Exporte a sessao para gerar a sugestao de steps Cypress.'}
            </pre>
          </Card>

          <Card className="space-y-4">
            <div>
              <p className="text-sm text-muted">Prompt pronto</p>
              <h2 className="font-display text-xl font-bold text-foreground">Codex / IA</h2>
            </div>
            <pre className="max-h-72 max-w-full whitespace-pre-wrap break-words overflow-auto rounded-2xl border border-border bg-black/30 p-4 text-xs leading-5 text-foreground">
              {promptPreview}
            </pre>
          </Card>
        </div>
      </section>
    </div>
  )
}
