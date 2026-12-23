// The Desktop's living wallpapers (3.3.2): which there are, and their colours through the day.
// Pure: no page, no drawing. Loaded by the page (76-looks.js draws them) and by test/wall.test.js.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Wall = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  const LIVE = [['aurora', 'Aurora'], ['tide', 'Tide'], ['drift', 'Drift'], ['stars', 'Night sky']];
  // [hour, sky at the top, sky at the bottom, first light, second light]
  const DAY = {
    aurora: [[0, '#050b1c', '#0b1a33', '#1fbf8f', '#5a4fd0'], [6, '#1a1c3d', '#5b3f63', '#58c9a5', '#f08a7a'], [10, '#123a5c', '#2b7a8c', '#7fe3c0', '#6fa8ff'], [15, '#12385f', '#2f6f9c', '#69dcc4', '#8f8cff'], [19, '#23173f', '#7a3a58', '#ff9a6b', '#a45fe0'], [22, '#070d22', '#10203f', '#27c79a', '#6a55dc']],
    tide: [[0, '#04101f', '#072a44', '#0f5f86', '#1c8aa8'], [6, '#2a3358', '#c27a72', '#4a7fa6', '#f3b48c'], [10, '#2b7fb8', '#8fd3e6', '#1f8fb8', '#d6f5f2'], [15, '#2a78b4', '#9ad7e0', '#1a86ae', '#e3f4d8'], [19, '#3a2a5e', '#e0785c', '#4f5f9c', '#ffc07a'], [22, '#06142a', '#0a3350', '#146a90', '#2a94b0']],
    drift: [[0, '#0b0f22', '#1a1636', '#3b4fb8', '#7a3fa0'], [6, '#2a2348', '#a85f78', '#ff9f8a', '#7f7be6'], [10, '#24508f', '#5fa3cf', '#8fd0ff', '#c4a6ff'], [15, '#2a4f9a', '#6f9fd8', '#7fc4ff', '#ffb3d1'], [19, '#33204f', '#b0506a', '#ff8f5f', '#a55fd6'], [22, '#0d1128', '#1f1a3f', '#4a5cc8', '#8a48b0']],
    stars: [[0, '#03050f', '#0c1430', '#24356e', '#4a2f78'], [6, '#151a3a', '#6a4766', '#5a5fae', '#c9797f'], [10, '#16305c', '#40669a', '#4a7fc4', '#8f86d6'], [15, '#17305e', '#456aa0', '#4f86ca', '#9a88d8'], [19, '#1b1436', '#6e3856', '#6d4fae', '#c96a6a'], [22, '#050817', '#101a3a', '#2c3f80', '#56378a']],
  };
  const known = (id) => (LIVE.some(([k]) => k === id) ? id : 'aurora');
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const ease = (t) => t * t * (3 - 2 * t);

  /** The four colours at an hour of the day (0 to 24, parts of an hour count), each [r, g, b]. */
  function colours(id, hour) {
    const list = DAY[known(id)];
    const h = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 22;
    let i = list.length - 1;
    while (i > 0 && list[i][0] > h) i--;
    const a = list[i], b = list[(i + 1) % list.length];
    const to = b[0] > a[0] ? b[0] : b[0] + 24;
    const t = ease(Math.min(1, Math.max(0, (h - a[0]) / (to - a[0]))));
    return [1, 2, 3, 4].map((k) => { const x = rgb(a[k]), y = rgb(b[k]); return x.map((v, j) => Math.round(v + (y[j] - v) * t)); });
  }
  /** The hour to draw: the clock's, or late evening when it should not follow the day. */
  const hourOf = (date, follow) => (follow ? date.getHours() + date.getMinutes() / 60 : 22);
  /** How much the stars show: fully at night, not at noon. */
  function night(hour) {
    const h = ((hour % 24) + 24) % 24;
    const up = h < 12 ? 1 - Math.min(1, Math.max(0, (h - 5) / 3)) : Math.min(1, Math.max(0, (h - 18) / 3));
    return ease(up);
  }
  /** The same as one CSS background, for a small picture or where drawing is not possible. */
  function css(id, hour) {
    const [top, low, a, b] = colours(id, hour).map((c) => `rgb(${c.join(', ')})`);
    return `radial-gradient(60% 50% at 25% 40%, ${a}, transparent 75%), radial-gradient(55% 55% at 80% 55%, ${b}, transparent 75%), linear-gradient(180deg, ${top}, ${low})`;
  }
  return { LIVE, known, colours, hourOf, night, css };
});
