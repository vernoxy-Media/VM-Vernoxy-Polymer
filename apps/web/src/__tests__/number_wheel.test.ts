import { describe, it, expect, afterEach } from 'vitest';
import { disableNumberWheel } from '../lib/disableNumberWheel';

describe('mouse wheel and Up / Down keys on number boxes (whole website)', () => {
  let stop: (() => void) | undefined;
  afterEach(() => {
    stop?.();
    document.body.innerHTML = '';
  });

  const box = (type: string) => {
    const el = document.createElement('input');
    el.type = type;
    document.body.appendChild(el);
    el.focus();
    return el;
  };
  const wheel = (el: Element) => el.dispatchEvent(new Event('wheel', { bubbles: true }));

  it('takes focus off a focused number box, so the browser cannot change its value', () => {
    stop = disableNumberWheel();
    const el = box('number'); // added after the listener, like a popup field
    el.value = '25';
    wheel(el);
    expect(document.activeElement).not.toBe(el);
    expect(el.value).toBe('25');
  });

  it('leaves text and other boxes focused', () => {
    stop = disableNumberWheel();
    const el = box('text');
    wheel(el);
    expect(document.activeElement).toBe(el);
  });

  it('keeps the number box being typed in focused when the wheel turns somewhere else', () => {
    stop = disableNumberWheel();
    const other = document.createElement('div');
    document.body.appendChild(other);
    const el = box('number');
    wheel(other);
    expect(document.activeElement).toBe(el);
  });

  // dispatchEvent returns false when the browser's own action (changing the number) was cancelled
  const press = (el: Element, key: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

  it('stops the Up / Down keys on a number box, but not typing, Tab or Left / Right', () => {
    stop = disableNumberWheel();
    const el = box('number');
    expect(press(el, 'ArrowUp')).toBe(false);
    expect(press(el, 'ArrowDown')).toBe(false);
    for (const key of ['5', '.', 'Tab', 'ArrowLeft', 'ArrowRight', 'Backspace', 'Enter']) expect(press(el, key)).toBe(true);
  });

  it('leaves Up / Down working in other boxes', () => {
    stop = disableNumberWheel();
    expect(press(box('text'), 'ArrowUp')).toBe(true);
  });
});
