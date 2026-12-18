/**
 * Vidhyut Saathi - Isolated Content Protection & Browser Security Layer
 * Does not alter business logic, forms, calculators, sliders, or Shopify checkout.
 */
(function() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__vsContentProtectionLoaded) return;
  window.__vsContentProtectionLoaded = true;

  function isEditableTarget(target) {
    if (!target || target.nodeType !== 1) {
      if (target && target.parentElement) {
        target = target.parentElement;
      } else {
        return false;
      }
    }

    var tag = target.tagName ? target.tagName.toLowerCase() : '';
    if (tag === 'input') {
      var type = (target.getAttribute('type') || 'text').toLowerCase();
      return ['button', 'submit', 'reset', 'checkbox', 'radio', 'image', 'file'].indexOf(type) === -1;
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
      var tag = node.tagName ? node.tagName.toLowerCase() : '';
      if (tag === 'img' && node.getAttribute('draggable') !== 'false') {
        node.setAttribute('draggable', 'false');
      } else if (tag === 'video') {
        if (node.getAttribute('draggable') !== 'false') {
          node.setAttribute('draggable', 'false');
        }
        var currentList = node.getAttribute('controlsList') || node.getAttribute('controlslist') || '';
        var tokens = currentList ? currentList.split(/\s+/).filter(Boolean) : [];
        if (tokens.indexOf('nodownload') === -1) {
          tokens.push('nodownload');
          node.setAttribute('controlsList', tokens.join(' '));
        }
        if ('disablePictureInPicture' in node && !node.disablePictureInPicture) {
          node.disablePictureInPicture = true;
        }
      }
    }

    if (node.querySelectorAll) {
      var imgs = node.querySelectorAll('img');
      for (var i = 0; i < imgs.length; i++) {
        if (imgs[i].getAttribute('draggable') !== 'false') {
          imgs[i].setAttribute('draggable', 'false');
        }
      }
      var videos = node.querySelectorAll('video');
      for (var j = 0; j < videos.length; j++) {
        protectMediaNode(videos[j]);
      }
    }
  }

  function applyFrameGuard() {
    try {
      if (window.top === window.self) return;
      var host = window.location.hostname || '';
      var isLocal = host === 'localhost' || host === '127.0.0.1';
      var isDesignMode = Boolean(window.Shopify && window.Shopify.designMode);
      var ancestorOrigins = window.location.ancestorOrigins;
      var topOrigin = ancestorOrigins && ancestorOrigins.length ? ancestorOrigins[ancestorOrigins.length - 1] : '';
      var allowedOriginPattern = /^https:\/\/([a-z0-9-]+\.)?(shopify\.com|myshopify\.com|shopifypreview\.com)$/i;
      var refAllowed =
        Boolean(document.referrer) &&
        /^https:\/\/([a-z0-9-]+\.)?(shopify\.com|myshopify\.com|shopifypreview\.com)\//i.test(document.referrer);
      var sameTopOrigin = Boolean(topOrigin && topOrigin === window.location.origin);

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

  applyFrameGuard();

  // 1. Disable Right-Click Context Menu (preserve inputs/textareas)
  document.addEventListener(
    'contextmenu',
    function(e) {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    },
    true
  );

  // 2. Restrict Text Selection & Copy/Cut outside editable inputs
  document.addEventListener(
    'selectstart',
    function(e) {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    },
    true
  );

  document.addEventListener(
    'copy',
    function(e) {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    },
    true
  );

  document.addEventListener(
    'cut',
    function(e) {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    },
    true
  );

  // 3. Protect Images & Videos from Dragging
  document.addEventListener(
    'dragstart',
    function(e) {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    },
    true
  );

  // 4. Restrict DevTools & Copy/View-Source Keyboard Shortcuts
  document.addEventListener(
    'keydown',
    function(e) {
      var key = (e.key || '').toLowerCase();
      var keyCode = e.keyCode || e.which || 0;
      var ctrlOrMeta = Boolean(e.ctrlKey || e.metaKey);

      if (key === 'f12' || keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (
        (ctrlOrMeta && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k')) ||
        (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c'))
      ) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if ((ctrlOrMeta && key === 'u') || (e.metaKey && e.altKey && key === 'u')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (ctrlOrMeta && !e.altKey && key === 's') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (ctrlOrMeta && !e.shiftKey && !e.altKey && (key === 'c' || key === 'x' || key === 'a')) {
        if (!isEditableTarget(e.target)) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    },
    true
  );

  // 5. Harden existing and dynamically added <img> and <video> nodes
  function runMediaHardening() {
    protectMediaNode(document);
    if (typeof MutationObserver !== 'undefined' && (document.body || document.documentElement)) {
      var observer = new MutationObserver(function(mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var added = mutations[i].addedNodes;
          for (var j = 0; j < added.length; j++) {
            if (added[j] && added[j].nodeType === 1) {
              protectMediaNode(added[j]);
            }
          }
        }
      });
      observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runMediaHardening, { once: true });
  } else {
    runMediaHardening();
  }
})();
