// Compatibilité avec les anciens WebView Android
if (!Array.prototype.at) {
  Object.defineProperty(Array.prototype, 'at', { configurable: true, writable: true, value(n) { n = Math.trunc(n) || 0; if (n < 0) n += this.length; return this[n]; } });
}
if (typeof globalThis.structuredClone !== 'function') globalThis.structuredClone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
