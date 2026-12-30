/*
 * Small stand-in for the canvas runtime, so the SaveYourFood mock-up screens (*.dc.html)
 * open in any browser, on their own. Each screen defines window.DCComponent
 * (its Component class) in a plain script; this file reads the screen's template, fills
 * the {{holes}} with text or attribute values (never with HTML or code), expands <sc-if>
 * and <sc-for>, binds onClick and onChange to the component's functions, and draws the
 * screen again after setState. The 390 x 844 phone frame is scaled to fit the window.
 * A hash naming one of the screen's own presets (data-presets) opens it in that state.
 */
(function () {
  'use strict';

  var FRAME_W = 390;
  var FRAME_H = 844;
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
  var BOOLEAN = { checked: 1, disabled: 1, selected: 1, hidden: 1, readonly: 1, required: 1, open: 1, multiple: 1 };
  var URL_ATTRS = { href: 1, src: 1, action: 1, formaction: 1, xlinkhref: 1 };

  var head = document.head || document.getElementsByTagName('head')[0];
  var viewport = document.createElement('meta');
  viewport.name = 'viewport';
  viewport.content = 'width=device-width, initial-scale=1';
  head.appendChild(viewport);
  var baseStyle = document.createElement('style');
  baseStyle.textContent =
    'x-dc{display:contents}' +
    'html.dc-loading x-dc{visibility:hidden}' +
    'body.dc-fit{margin:0;display:flex;align-items:center;justify-content:center;overflow:hidden}';
  head.appendChild(baseStyle);
  document.documentElement.classList.add('dc-loading');

  var host = null;
  var template = null;
  var instance = null;
  var queued = false;
  var mounted = false;

  function DCLogic(props) {
    this.props = props || {};
    this.state = {};
  }
  DCLogic.prototype.setState = function (patch) {
    var next = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, next || {});
    queue();
  };
  DCLogic.prototype.forceUpdate = function () {
    queue();
  };
  window.DCLogic = DCLogic;

  function queue() {
    if (queued || !instance) return;
    queued = true;
    Promise.resolve().then(function () {
      queued = false;
      render();
    });
  }

  function lookup(path, scopes) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.');
    var value;
    for (var i = scopes.length - 1; i >= 0; i--) {
      var scope = scopes[i];
      if (scope && Object.prototype.hasOwnProperty.call(scope, parts[0])) {
        value = scope[parts[0]];
        break;
      }
    }
    for (var j = 1; j < parts.length && value != null; j++) {
      value = Object.prototype.hasOwnProperty.call(Object(value), parts[j]) ? value[parts[j]] : undefined;
    }
    return value;
  }

  function fill(text, scopes) {
    return text.replace(HOLE, function (match, path) {
      var value = lookup(path, scopes);
      return value == null ? '' : String(value);
    });
  }

  function safeSet(el, name, value) {
    if (URL_ATTRS[name.replace(':', '')] && /^\s*(javascript|data|vbscript):/i.test(value)) {
      el.removeAttribute(name);
      return;
    }
    el.setAttribute(name, value);
  }

  function bindAttributes(el, scopes) {
    Array.prototype.slice.call(el.attributes).forEach(function (attr) {
      var name = attr.name;
      var raw = attr.value;
      if (raw.indexOf('{{') === -1) return;
      var whole = raw.match(WHOLE);
      if (/^on/.test(name)) {
        // Events bind to the component's functions only; no text ever becomes an inline handler.
        el.removeAttribute(name);
        var handler = whole ? lookup(whole[1], scopes) : null;
        if (typeof handler === 'function') {
          el.addEventListener(name.slice(2), function (event) {
            handler(event);
          });
        }
        return;
      }
      if (whole) {
        var value = lookup(whole[1], scopes);
        if (BOOLEAN[name]) {
          if (value) el.setAttribute(name, '');
          else el.removeAttribute(name);
          if (name in el) {
            try {
              el[name] = !!value;
            } catch (e) {
              /* read-only property: the attribute is enough */
            }
          }
          return;
        }
        if (typeof value === 'boolean' && /^(aria|data)-/.test(name)) {
          // As in React: aria-pressed="false" still tells a screen reader that the button is a toggle.
          el.setAttribute(name, String(value));
          return;
        }
        if (value == null || value === false || typeof value === 'function' || typeof value === 'object') {
          el.removeAttribute(name);
        } else {
          safeSet(el, name, String(value));
        }
        return;
      }
      safeSet(el, name, fill(raw, scopes));
    });
  }

  function expand(node, scopes) {
    if (node.nodeType === 3) {
      if (node.nodeValue.indexOf('{{') !== -1) node.nodeValue = fill(node.nodeValue, scopes);
      return;
    }
    if (node.nodeType !== 1) return;
    var parent = node.parentNode;
    if (node.localName === 'sc-if') {
      var condition = (node.getAttribute('value') || '').match(WHOLE);
      if (condition && lookup(condition[1], scopes)) {
        Array.prototype.slice.call(node.childNodes).forEach(function (child) {
          parent.insertBefore(child, node);
          expand(child, scopes);
        });
      }
      parent.removeChild(node);
      return;
    }
    if (node.localName === 'sc-for') {
      var source = (node.getAttribute('list') || '').match(WHOLE);
      var list = source ? lookup(source[1], scopes) : null;
      var name = node.getAttribute('as') || 'item';
      if (Array.isArray(list)) {
        list.forEach(function (item, index) {
          var scope = { $index: index };
          scope[name] = item;
          var inner = scopes.concat([scope]);
          Array.prototype.forEach.call(node.childNodes, function (child) {
            var copy = child.cloneNode(true);
            parent.insertBefore(copy, node);
            expand(copy, inner);
          });
        });
      }
      parent.removeChild(node);
      return;
    }
    bindAttributes(node, scopes);
    Array.prototype.slice.call(node.childNodes).forEach(function (child) {
      expand(child, scopes);
    });
  }

  function frame() {
    for (var el = host.firstElementChild; el; el = el.nextElementSibling) {
      if (el.localName === 'div') return el;
    }
    return null;
  }

  function fit() {
    var root = frame();
    if (!root) return;
    var width = window.innerWidth || document.documentElement.clientWidth;
    var height = window.innerHeight || document.documentElement.clientHeight;
    var desktop = width >= 600;
    var scale = Math.min(width / FRAME_W, height / FRAME_H);
    if (desktop) scale = Math.min(scale, (height - 40) / FRAME_H, 1.25);
    document.body.classList.add('dc-fit');
    document.body.style.height = height + 'px';
    root.style.flex = 'none';
    root.style.transformOrigin = 'center center';
    root.style.transform = scale === 1 ? '' : 'scale(' + scale + ')';
    root.style.borderRadius = desktop ? '36px' : '';
    root.style.boxShadow = desktop ? '0 30px 80px -30px rgba(31,42,36,.45)' : '';
  }

  // Each redraw replaces the screen's elements. So that it feels like the canvas, a field the
  // visitor typed in keeps its text (unless a hole sets its value) and the focused element keeps
  // the focus. The template's focusable elements are numbered once to find them again.
  var FOCUSABLE = 'a[href],button,input,textarea,select,[tabindex]';

  function markTemplate(root) {
    Array.prototype.forEach.call(root.querySelectorAll(FOCUSABLE), function (el, i) {
      el.setAttribute('data-dc-key', String(i + 1));
      if (!/^(input|textarea|select)$/.test(el.localName)) return;
      var bound = /\{\{/.test((el.getAttribute('value') || '') + (el.getAttribute('checked') || ''));
      if (el.localName === 'textarea') bound = /\{\{/.test(el.textContent);
      if (el.localName === 'select') {
        bound = Array.prototype.some.call(el.querySelectorAll('option'), function (option) {
          return /\{\{/.test((option.getAttribute('selected') || '') + (option.getAttribute('value') || ''));
        });
      }
      if (!bound) el.setAttribute('data-dc-free', '');
    });
  }

  function eachKeyed(callback) {
    var seen = {};
    Array.prototype.forEach.call(host.querySelectorAll('[data-dc-key]'), function (el) {
      var key = el.getAttribute('data-dc-key');
      seen[key] = (seen[key] || 0) + 1;
      callback(el, key + '/' + seen[key]);
    });
  }

  function snapshot() {
    var kept = { fields: {}, focus: null };
    var active = document.activeElement;
    eachKeyed(function (el, id) {
      if (el.hasAttribute('data-dc-free')) kept.fields[id] = { value: el.value, checked: el.checked };
      if (el !== active) return;
      kept.focus = { id: id, start: null, end: null };
      try {
        kept.focus.start = el.selectionStart;
        kept.focus.end = el.selectionEnd;
      } catch (e) {
        /* this kind of field has no text selection */
      }
    });
    return kept;
  }

  function restore(kept) {
    var target = null;
    eachKeyed(function (el, id) {
      var saved = kept.fields[id];
      if (saved && el.hasAttribute('data-dc-free')) {
        if (el.type === 'checkbox' || el.type === 'radio') el.checked = saved.checked;
        else if (el.type !== 'file') el.value = saved.value;
      }
      if (kept.focus && kept.focus.id === id) target = el;
    });
    if (!target) return;
    target.focus({ preventScroll: true });
    if (kept.focus.start == null) return;
    try {
      target.setSelectionRange(kept.focus.start, kept.focus.end);
    } catch (e) {
      /* this kind of field has no text selection */
    }
  }

  function render() {
    var values = (instance.renderVals && instance.renderVals()) || {};
    var kept = mounted ? snapshot() : null;
    var scrolls = Array.prototype.map.call(host.querySelectorAll('.scroll'), function (el) {
      return [el.scrollTop, el.scrollLeft];
    });
    var fragment = template.content.cloneNode(true);
    Array.prototype.slice.call(fragment.childNodes).forEach(function (child) {
      expand(child, [values]);
    });
    host.replaceChildren(fragment);
    Array.prototype.forEach.call(host.querySelectorAll('.scroll'), function (el, i) {
      if (scrolls[i]) {
        el.scrollTop = scrolls[i][0];
        el.scrollLeft = scrolls[i][1];
      }
    });
    if (kept) restore(kept);
    fit();
    document.documentElement.classList.remove('dc-loading');
    if (!mounted) {
      mounted = true;
      if (instance.componentDidMount) instance.componentDidMount();
    }
  }

  function start() {
    host = document.querySelector('x-dc');
    var script = document.querySelector('script[data-dc-script]');
    var Component = window.DCComponent;
    if (!host || !script || typeof Component !== 'function') {
      document.documentElement.classList.remove('dc-loading');
      return;
    }
    var helmet = host.querySelector('helmet');
    if (helmet) {
      while (helmet.firstChild) head.appendChild(helmet.firstChild);
      helmet.parentNode.removeChild(helmet);
    }
    // Keep the parsed markup as the template: the nodes move as they are, nothing is parsed again.
    template = document.createElement('template');
    while (host.firstChild) template.content.appendChild(host.firstChild);
    markTemplate(template.content);
    var props = {};
    var presets = {};
    try {
      props = JSON.parse(script.getAttribute('data-props') || '{}');
      presets = JSON.parse(script.getAttribute('data-presets') || '{}');
    } catch (e) {
      /* malformed settings: start from the defaults */
    }
    instance = new Component(props);
    if (!instance.state) instance.state = {};
    var preset = window.location.hash.slice(1);
    if (preset && Object.prototype.hasOwnProperty.call(presets, preset)) {
      Object.assign(instance.state, presets[preset]);
    }
    render();
    window.addEventListener('resize', fit);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
