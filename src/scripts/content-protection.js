/**
 * Vidhyut Saathi - Isolated Content Protection & Browser Security Layer
 * Does not alter business logic, forms, calculators, sliders, or Shopify checkout.
 */

function isEditableTarget(target) {
  if (!target || target.nodeType !== 1) {
    if (target && target.parentElement) {
      target = target.parentElement;
    } else {
      return false;
    }
  }

  const tag = target.tagName ? target.tagName.toLowerCase() : '';
  if (tag === 'input') {
    const type = (target.getAttribute('type') || 'text').toLowerCase();
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'image', 'file'].includes(type);
  }
  if (tag === 'textarea' || tag === 'select' || tag === 'option') {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  return Boolean(
    target.closest &&
      target.closest('input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"]')
  );
}

function protectMediaNode(node) {
  if (!node) return;
  if (node.nodeType === 1) {
    const tag = node.tagName ? node.tagName.toLowerCase() : '';
    if (tag === 'img' && node.getAttribute('draggable') !== 'false') {
      node.setAttribute('draggable', 'false');
    } else if (tag === 'video') {
      if (node.getAttribute('draggable') !== 'false') {
        node.setAttribute('draggable', 'false');
      }
      const currentList = node.getAttribute('controlsList') || node.getAttribute('controlslist') || '';
      const tokens = currentList ? currentList.split(/\s+/).filter(Boolean) : [];
      if (!tokens.includes('nodownload')) {
        tokens.push('nodownload');
        node.setAttribute('controlsList', tokens.join(' '));
      }
      if ('disablePictureInPicture' in node && !node.disablePictureInPicture) {
        node.disablePictureInPicture = true;
      }
    }
  }

  if (node.querySelectorAll) {
    node.querySelectorAll('img').forEach((img) => {
      if (img.getAttribute('draggable') !== 'false') {
        img.setAttribute('draggable', 'false');
      }
    });
    node.querySelectorAll('video').forEach((video) => {
      protectMediaNode(video);
    });
  }
}

function applyFrameGuard() {
  try {
    if (window.top === window.self) return;
    const host = window.location.hostname || '';
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    const isDesignMode = Boolean(window.Shopify && window.Shopify.designMode);
    const ancestorOrigins = window.location.ancestorOrigins;
    const topOrigin = ancestorOrigins && ancestorOrigins.length ? ancestorOrigins[ancestorOrigins.length - 1] : '';
    const allowedOriginPattern = /^https:\/\/([a-z0-9-]+\.)?(shopify\.com|myshopify\.com|shopifypreview\.com)$/i;
    const refAllowed =
      Boolean(document.referrer) &&
      /^https:\/\/([a-z0-9-]+\.)?(shopify\.com|myshopify\.com|shopifypreview\.com)\//i.test(document.referrer);
    const sameTopOrigin = Boolean(topOrigin && topOrigin === window.location.origin);

    if (!isLocal && !isDesignMode && !sameTopOrigin && !(topOrigin && allowedOriginPattern.test(topOrigin)) && !refAllowed) {
      document.documentElement.style.display = 'none';
      try {
        window.top.location = window.self.location;
      } catch (_err) {
        // Cross-origin top navigation blocked by browser; document remains hidden against clickjacking
      }
    }
  } catch (_frameErr) {}
}

export function initContentProtection() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__vsContentProtectionLoaded) return;
  window.__vsContentProtectionLoaded = true;

  applyFrameGuard();

  // 1. Disable Right-Click Context Menu (preserve inputs/textareas)
  document.addEventListener(
    'contextmenu',
    (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    },
    { capture: true }
  );

  // 2. Restrict Text Selection & Copy/Cut outside editable inputs
  document.addEventListener(
    'selectstart',
    (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    },
    { capture: true }
  );

  document.addEventListener(
    'copy',
    (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    },
    { capture: true }
  );

  document.addEventListener(
    'cut',
    (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    },
    { capture: true }
  );

  // 3. Protect Images & Videos from Dragging
  document.addEventListener(
    'dragstart',
    (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    },
    { capture: true }
  );

  // 4. Restrict DevTools & Copy/View-Source Keyboard Shortcuts
  document.addEventListener(
    'keydown',
    (e) => {
      const key = (e.key || '').toLowerCase();
      const keyCode = e.keyCode || e.which || 0;
      const ctrlOrMeta = Boolean(e.ctrlKey || e.metaKey);

      // F12
      if (key === 'f12' || keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Ctrl+Shift+I / J / C / K or Cmd+Option+I / J / C
      if (
        (ctrlOrMeta && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k')) ||
        (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c'))
      ) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Ctrl+U / Cmd+Option+U (View Source)
      if ((ctrlOrMeta && key === 'u') || (e.metaKey && e.altKey && key === 'u')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Ctrl+S / Cmd+S (Save Page)
      if (ctrlOrMeta && !e.altKey && key === 's') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Ctrl+C / Ctrl+X / Ctrl+A outside editable controls
      if (ctrlOrMeta && !e.shiftKey && !e.altKey && (key === 'c' || key === 'x' || key === 'a')) {
        if (!isEditableTarget(e.target)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    },
    { capture: true }
  );

  // 5. Harden existing and dynamically added <img> and <video> nodes
  const runMediaHardening = () => {
    protectMediaNode(document);
    if (typeof MutationObserver !== 'undefined' && (document.body || document.documentElement)) {
      const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          for (const added of mutation.addedNodes) {
            if (added && added.nodeType === 1) {
              protectMediaNode(added);
            }
          }
        }
      });
      observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runMediaHardening, { once: true });
  } else {
    runMediaHardening();
  }
}

initContentProtection();
