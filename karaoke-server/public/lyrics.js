// Shared by the browser and node tests (no deps).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Lyrics = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // events: [{ i, from, to }] sorted by from, times in ms of audio. index = line of the latest event started at or before t
  // (-1 before the first), lit = that line is still highlighted (false in a gap before the next line).
  function activeAt(events, t) {
    let index = -1, lit = false;
    for (const e of events) {
      if (e.from > t) break;
      index = e.i;
      lit = e.to == null || t < e.to;
    }
    return { index, lit };
  }

  // Lines to show around `index` (the start when nothing has been sung yet); offset 0 = the current line.
  function windowAround(lines, index, before, after) {
    const c = index < 0 ? 0 : index;
    const from = Math.max(0, c - before);
    return lines.slice(from, Math.min(lines.length, c + after + 1)).map((text, k) => ({ text, offset: from + k - c }));
  }

  // The next event starting after t (null if none known yet).
  function upcoming(events, t) {
    return events.find((e) => e.from > t) || null;
  }

  return { activeAt, windowAround, upcoming };
});
