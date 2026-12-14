const entities = Object.freeze({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' });

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => entities[character]);
}

// Callers encode path segments. Escape the resulting URL once when inserting it into HTML.
export function routeHref(path, params = {}) {
  const query = new URLSearchParams(params).toString();
  return '#/' + path + (query ? '?' + query : '');
}
