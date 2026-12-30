import { icon } from '../icons.js';

function compute(a, b, operator) {
  const x = Number(a);
  const y = Number(b);
  if (operator === '+') return x + y;
  if (operator === '-') return x - y;
  if (operator === '×') return x * y;
  if (operator === '÷') {
    if (y === 0) return null;
    return x / y;
  }
  return y;
}

function pretty(value) {
  if (typeof value === 'string') return value;
  if (!Number.isFinite(value)) return 'Error';
  const rounded = Number.parseFloat(Number(value).toPrecision(12));
  if (Math.abs(rounded) >= 1e15 || (rounded !== 0 && Math.abs(rounded) < 1e-9)) {
    return rounded.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return String(rounded);
}

function grouped(raw) {
  if (raw === 'Error') return raw;
  const text = String(raw);
  if (/[eE]/.test(text)) return text;
  const negative = text.startsWith('-');
  const body = negative ? text.slice(1) : text;
  const [whole, fraction] = body.split('.');
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}${withCommas}${fraction !== undefined ? '.' + fraction : text.endsWith('.') ? '.' : ''}`;
}

export function mount(root, ctx, host) {
  root.innerHTML = `
    <div class="app calc-app" data-calc>
      <div class="calc-display">
        <div class="calc-history" id="calcHistory" aria-live="off"></div>
        <div class="calc-value" id="calcValue" aria-live="polite">0</div>
      </div>
      <div class="calc-keys" role="group" aria-label="Calculator keys">
        <button class="calc-key is-fn" type="button" data-action="clear" aria-label="Clear everything">AC</button>
        <button class="calc-key is-fn" type="button" data-action="sign" aria-label="Change sign">±</button>
        <button class="calc-key is-fn" type="button" data-action="percent" aria-label="Percent">%</button>
        <button class="calc-key is-op" type="button" data-op="÷" aria-label="Divide">÷</button>
        <button class="calc-key" type="button" data-digit="7">7</button>
        <button class="calc-key" type="button" data-digit="8">8</button>
        <button class="calc-key" type="button" data-digit="9">9</button>
        <button class="calc-key is-op" type="button" data-op="×" aria-label="Multiply">×</button>
        <button class="calc-key" type="button" data-digit="4">4</button>
        <button class="calc-key" type="button" data-digit="5">5</button>
        <button class="calc-key" type="button" data-digit="6">6</button>
        <button class="calc-key is-op" type="button" data-op="-" aria-label="Subtract">−</button>
        <button class="calc-key" type="button" data-digit="1">1</button>
        <button class="calc-key" type="button" data-digit="2">2</button>
        <button class="calc-key" type="button" data-digit="3">3</button>
        <button class="calc-key is-op" type="button" data-op="+" aria-label="Add">+</button>
        <button class="calc-key" type="button" data-action="decimal">.</button>
        <button class="calc-key" type="button" data-digit="0">0</button>
        <button class="calc-key is-fn" type="button" data-action="backspace" aria-label="Backspace">${icon('chevron-left')}</button>
        <button class="calc-key is-equals" type="button" data-action="equals" aria-label="Equals">=</button>
      </div>
      <p class="calc-foot">Keyboard ready · Enter calculates · Esc clears</p>
    </div>`;

  const valueEl = root.querySelector('#calcValue');
  const historyEl = root.querySelector('#calcHistory');
  const state = { current: '0', previous: null, operator: null, overwrite: true, history: '', error: false };

  function render() {
    valueEl.textContent = grouped(state.current);
    historyEl.textContent = state.history;
  }

  function reset() {
    state.current = '0';
    state.previous = null;
    state.operator = null;
    state.overwrite = true;
    state.history = '';
    state.error = false;
    render();
  }

  function recover() {
    if (state.error) reset();
  }

  function inputDigit(digit) {
    recover();
    if (state.overwrite) {
      state.current = digit;
      state.overwrite = false;
    } else if (state.current.replace('-', '').replace('.', '').length < 14) {
      state.current = state.current === '0' ? digit : state.current + digit;
    }
    render();
  }

  function inputDecimal() {
    recover();
    if (state.overwrite) {
      state.current = '0.';
      state.overwrite = false;
    } else if (!state.current.includes('.')) {
      state.current += '.';
    }
    render();
  }

  function applyOperator(operator) {
    recover();
    if (state.operator && !state.overwrite) {
      const result = compute(state.previous, state.current, state.operator);
      if (result === null) {
        state.current = 'Error';
        state.history = 'Cannot divide by zero';
        state.error = true;
        state.previous = null;
        state.operator = null;
        state.overwrite = true;
        render();
        return;
      }
      state.current = pretty(result);
    }
    state.previous = Number(state.current);
    state.operator = operator;
    state.overwrite = true;
    state.history = `${grouped(state.current)} ${operator}`;
    render();
  }

  function equals() {
    if (state.error) return;
    if (state.operator === null || state.previous === null) {
      state.history = `${grouped(state.current)} =`;
      state.overwrite = true;
      render();
      return;
    }
    const left = pretty(state.previous);
    const right = state.current;
    const result = compute(state.previous, state.current, state.operator);
    if (result === null) {
      state.history = `${grouped(left)} ${state.operator} ${grouped(right)}`;
      state.current = 'Error';
      state.error = true;
      state.previous = null;
      state.operator = null;
      state.overwrite = true;
      render();
      return;
    }
    state.history = `${grouped(left)} ${state.operator} ${grouped(right)} =`;
    state.current = pretty(result);
    state.previous = null;
    state.operator = null;
    state.overwrite = true;
    render();
  }

  function percent() {
    recover();
    const old = state.current;
    const value = Number(old);
    if (!Number.isFinite(value)) return;
    state.current = pretty(value / 100);
    state.history = `${grouped(old)}%`;
    state.overwrite = true;
    render();
  }

  function sign() {
    recover();
    if (state.current === '0') return;
    state.current = state.current.startsWith('-') ? state.current.slice(1) : `-${state.current}`;
    render();
  }

  function backspace() {
    if (state.error) { reset(); return; }
    if (state.overwrite) return;
    state.current = state.current.length <= 1 || (state.current.length === 2 && state.current.startsWith('-'))
      ? '0'
      : state.current.slice(0, -1);
    if (state.current === '-') state.current = '0';
    if (state.current === '0') state.overwrite = true;
    render();
  }

  function runAction(target) {
    if (!target) return;
    const { digit, op, action } = target.dataset;
    if (digit !== undefined) inputDigit(digit);
    else if (op) applyOperator(op);
    else if (action === 'decimal') inputDecimal();
    else if (action === 'clear') reset();
    else if (action === 'sign') sign();
    else if (action === 'percent') percent();
    else if (action === 'backspace') backspace();
    else if (action === 'equals') equals();
  }

  function pulse(target) {
    if (!target) return;
    target.classList.add('is-pressed');
    setTimeout(() => target.classList.remove('is-pressed'), 110);
  }

  const onClick = (event) => {
    const target = event.target.closest('[data-digit], [data-op], [data-action]');
    if (!target) return;
    runAction(target);
  };

  const keyMap = {
    '+': '[data-op="+"]',
    '-': '[data-op="-"]',
    '*': '[data-op="×"]',
    'x': '[data-op="×"]',
    'X': '[data-op="×"]',
    '/': '[data-op="÷"]',
    'Enter': '[data-action="equals"]',
    '=': '[data-action="equals"]',
    '.': '[data-action="decimal"]',
    ',': '[data-action="decimal"]',
    'Backspace': '[data-action="backspace"]',
    'Escape': '[data-action="clear"]',
    'Delete': '[data-action="clear"]',
    '%': '[data-action="percent"]'
  };

  const onKey = (event) => {
    if (!host.window.classList.contains('is-active')) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    let selector = null;
    if (/^[0-9]$/.test(event.key)) selector = `[data-digit="${event.key}"]`;
    else if (keyMap[event.key]) selector = keyMap[event.key];
    if (!selector) return;
    event.preventDefault();
    const target = root.querySelector(selector);
    pulse(target);
    runAction(target);
  };

  root.addEventListener('click', onClick);
  window.addEventListener('keydown', onKey);
  render();

  return () => {
    root.removeEventListener('click', onClick);
    window.removeEventListener('keydown', onKey);
  };
}
