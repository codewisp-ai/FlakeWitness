// Incremental NDJSON decoder. Pure: no DOM, no network. Bounded line length.
export const MAX_LINE = 512 * 1024;

export function createDecoder(onEvent, onError = () => {}) {
  let carry = '';
  let completed = false;
  let lastSeq = 0;
  const line = text => {
    if (!text.trim()) return;
    let event;
    try { event = JSON.parse(text); } catch { return onError('malformed'); }
    if (!event || typeof event !== 'object' || Array.isArray(event)) return onError('malformed');
    if (event.v !== 1) return onError('version');
    if (event.v === 1) {
      if (event.seq !== lastSeq + 1) return onError('sequence');
      lastSeq = event.seq;
      if (!['phase', 'probe', 'accept', 'verify-row', 'complete'].includes(event.type) || (completed && event.type !== 'complete')) return onError('unexpected');
      if (event.type === 'complete') {
        if (completed) return onError('duplicate-complete');
        if (!event.result || typeof event.result !== 'object') return onError('malformed');
        completed = true;
      }
    }
    onEvent(event);
  };
  return {
    // Chunks must already be decoded text (TextDecoderStream handles split code points).
    push(text) {
      carry += text;
      const lines = carry.split('\n');
      carry = lines.pop();
      for (const item of lines) item.length > MAX_LINE ? onError('too-long') : line(item);
      if (carry.length > MAX_LINE) { carry = ''; onError('too-long'); }
    },
    end() {
      if (carry) line(carry);
      carry = '';
      return { completed };
    }
  };
}
