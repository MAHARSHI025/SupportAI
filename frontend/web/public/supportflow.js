(() => {
  const script = document.currentScript;
  const key = script?.dataset.widgetKey;
  if (!key || !/^[a-f0-9-]{36}$/.test(key)) return;
  const origin = new URL(script.src).origin;
  const frame = document.createElement('iframe');
  frame.src = origin + '/chat/' + key;
  frame.title = 'Support chat';
  // The visitor chat contains forms for contact details and messages.
  // Keep the iframe sandboxed while allowing those forms to submit.
  frame.setAttribute(
    'sandbox',
    'allow-scripts allow-same-origin allow-forms allow-downloads',
  );
  frame.style.cssText =
    'display:none;position:fixed;bottom:14px;z-index:2147483646;border:0;background:transparent;max-width:calc(100vw - 28px);max-height:calc(100dvh - 28px);color-scheme:light';
  window.addEventListener('message', (event) => {
    if (event.source !== frame.contentWindow || event.origin !== origin) return;
    if (event.data === 'supportflow:ready')
      frame.contentWindow.postMessage('supportflow:init', origin);
    if (event.data?.type !== 'supportflow:size') return;
    const { enabled, position, open } = event.data;
    Object.assign(frame.style, {
      display: enabled ? 'block' : 'none',
      left: position === 'left' ? '14px' : 'auto',
      right: position === 'right' ? '14px' : 'auto',
      width: open ? '390px' : '74px',
      height: open ? '610px' : '74px',
    });
  });
  function mount() {
    document.body.append(frame);
  }
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
})();
