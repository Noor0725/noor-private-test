const entities = Object.freeze({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' });

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => entities[character]);
}

// Callers encode path segments. Escape the resulting URL once when inserting it into HTML.
export function routeHref(path, params = {}) {
  const query = new URLSearchParams(params).toString();
  return '#/' + path + (query ? '?' + query : '');
}

export function element(tag, className, text, doc = document) {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
}

export function formActions(submitLabel, cancelLabel = '取消') {
  return `<p class="form-error" role="alert"></p><div class="button-row"><button type="button" class="outline-button" data-action="close-dialog">${escapeHtml(cancelLabel)}</button><button type="submit" class="primary-button">${escapeHtml(submitLabel)}</button></div>`;
}
