import { writable } from 'svelte/store';

const message = writable('');
export const toast = { subscribe: message.subscribe };

let timer: ReturnType<typeof setTimeout> | undefined;

/** Show one temporary message. The returned function dismisses only this toast. */
export function showToast(text: string) {
  clearTimeout(timer);
  function dismiss() {
    if (timer !== current) return;
    clearTimeout(current);
    timer = undefined;
    message.set('');
  }
  const current = setTimeout(dismiss, 5000);
  timer = current;
  message.set(text);
  return dismiss;
}
