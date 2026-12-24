// The Desktop's living wallpapers (3.3.2): which there are, and their colours through the day.
// Pure: no page, no drawing. Loaded by the page (76-looks.js draws them) and by test/wall.test.js.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Wall = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  const LIVE = [['aurora', 'Aurora'], ['tide', 'Tide'], ['drift', 'Drift'], ['stars', 'Night sky'], ['twinkle', 'Twinkling stars'], ['sea', 'Under the sea']];
  // [hour, sky at the top, sky at the bottom, first light, second light]
  const DAY = {
    aurora: [[0, '#050b1c', '#0b1a33', '#1fbf8f', '#5a4fd0'], [6, '#1a1c3d', '#5b3f63', '#58c9a5', '#f08a7a'], [10, '#123a5c', '#2b7a8c', '#7fe3c0', '#6fa8ff'], [15, '#12385f', '#2f6f9c', '#69dcc4', '#8f8cff'], [19, '#23173f', '#7a3a58', '#ff9a6b', '#a45fe0'], [22, '#070d22', '#10203f', '#27c79a', '#6a55dc']],
    tide: [[0, '#04101f', '#072a44', '#0f5f86', '#1c8aa8'], [6, '#2a3358', '#c27a72', '#4a7fa6', '#f3b48c'], [10, '#2b7fb8', '#8fd3e6', '#1f8fb8', '#d6f5f2'], [15, '#2a78b4', '#9ad7e0', '#1a86ae', '#e3f4d8'], [19, '#3a2a5e', '#e0785c', '#4f5f9c', '#ffc07a'], [22, '#06142a', '#0a3350', '#146a90', '#2a94b0']],
    drift: [[0, '#0b0f22', '#1a1636', '#3b4fb8', '#7a3fa0'], [6, '#2a2348', '#a85f78', '#ff9f8a', '#7f7be6'], [10, '#24508f', '#5fa3cf', '#8fd0ff', '#c4a6ff'], [15, '#2a4f9a', '#6f9fd8', '#7fc4ff', '#ffb3d1'], [19, '#33204f', '#b0506a', '#ff8f5f', '#a55fd6'], [22, '#0d1128', '#1f1a3f', '#4a5cc8', '#8a48b0']],
    stars: [[0, '#03050f', '#0c1430', '#24356e', '#4a2f78'], [6, '#151a3a', '#6a4766', '#5a5fae', '#c9797f'], [10, '#16305c', '#40669a', '#4a7fc4', '#8f86d6'], [15, '#17305e', '#456aa0', '#4f86ca', '#9a88d8'], [19, '#1b1436', '#6e3856', '#6d4fae', '#c96a6a'], [22, '#050817', '#101a3a', '#2c3f80', '#56378a']],
    twinkle: [[0, '#040818', '#1a2350', '#0a1236', '#2a2f7a'], [6, '#232a5e', '#e08a7a', '#5a4a86', '#8a6ab0'], [10, '#1c4080', '#7fb0dc', '#3a6cb0', '#6a8fd8'], [15, '#1d4284', '#86b4e0', '#3d70b4', '#7a92dc'], [19, '#1a1840', '#c0607a', '#4a2f6e', '#7a4aa0'], [22, '#050a1e', '#24306a', '#0d1740', '#333a92']],
    // the water above, the deep, the light that falls in, what glows
    sea: [[0, '#04142c', '#020816', '#1f6f9a', '#5fe0d8'], [6, '#1c4a70', '#0a1f3c', '#f0a58a', '#7fe6d0'], [10, '#1583ae', '#06405f', '#bff3ee', '#8ff0dc'], [15, '#147aa8', '#063a5c', '#c8f4e6', '#8fe8d8'], [19, '#33406e', '#0c1836', '#ff9a72', '#7ad8e0'], [22, '#061a36', '#030a1a', '#2a7aa6', '#64e4dc']]
  };
  // the light theme's own: clear and full, so that no white has to be laid over them
  const LIGHT = {
    aurora: [[0, '#5f7fe0', '#d9c0ff', '#7dffd0', '#ff9be6'], [6, '#6f9cf0', '#ffc4b0', '#a6ffd8', '#ff93c4'], [11, '#2f8fe6', '#a9e4ff', '#8dffcf', '#c08cff'], [16, '#3a88e8', '#bfe8ff', '#96ffdc', '#ff9fe0'], [19, '#6a70e2', '#ffb894', '#ffe08a', '#ff86c8']],
    tide: [[0, '#7fb0ea', '#dcd8ff', '#2f86c8', '#e8f4ff'], [6, '#8fb8f0', '#ffd2bd', '#3f94c8', '#fff0e0'], [11, '#4fb0ee', '#d2f3ff', '#1690c8', '#f2ffff'], [16, '#55aeec', '#dff5f2', '#148cc0', '#fbfff0'], [19, '#8a8be8', '#ffc49c', '#4678c8', '#ffe6c8']],
    drift: [[0, '#7f8ff2', '#cdb2ff', '#5fcaff', '#ff8fcb'], [6, '#93a4f8', '#ffb6b4', '#ffab7a', '#9a8cff'], [11, '#4f9cf6', '#a6d4ff', '#5fe6dc', '#bb88ff'], [16, '#569cf8', '#b8d0ff', '#74dcff', '#ff93c2'], [19, '#8a7cf0', '#ffb08c', '#ff9068', '#bd78ff']],
    // the light theme has no night sky but a morning above the clouds: sky, horizon, a cloud's shade, a cloud in the sun
    stars: [[0, '#6f86e6', '#f3c6ee', '#a9a8f0', '#fff0fa'], [6, '#6a94ec', '#ffc4a8', '#b3a2ea', '#ffefe2'], [11, '#3f8cea', '#ffe0bd', '#8fb0f2', '#fffaf2'], [16, '#4a90e6', '#ffd29a', '#9aaaf0', '#fff5e0'], [19, '#6a6fdc', '#ffa67c', '#a98ee0', '#ffe2c6']],
    twinkle: [[0, '#4a55c0', '#f2b8dc', '#8f86dc', '#b58cf0'], [6, '#5668cc', '#ffc2b0', '#a48fe0', '#d694e8'], [11, '#4468cc', '#cfd2ff', '#7f98ea', '#a88cf4'], [16, '#4a68cc', '#ffcfd8', '#8e96e8', '#c08cf0'], [19, '#5858c4', '#ffb094', '#a272cc', '#d87ccc']],
    sea: [[0, '#5fb6ea', '#a9dcf2', '#f4f8ff', '#ff9fb8'], [6, '#74bcec', '#ffd9c6', '#fff0dc', '#ff9a8a'], [11, '#3fc0ea', '#b4ecf0', '#ffffff', '#ff9a7a'], [16, '#46bce6', '#c4eee6', '#fffdf0', '#ffa27c'], [19, '#6f9ee6', '#ffd0b4', '#ffeccc', '#ff8f86']]
  };
  /** What it is called: in the light theme the night sky is another picture. */
  const nameOf = (id, light) => (light && id === 'stars' ? 'Above the clouds' : LIVE.find(([k]) => k === known(id))[1]);
  const known = (id) => (LIVE.some(([k]) => k === id) ? id : 'aurora');
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const ease = (t) => t * t * (3 - 2 * t);

  /** The four colours at an hour of the day (0 to 24, parts of an hour count), each [r, g, b]. `light`: for the light theme. */
  function colours(id, hour, light) {
    const list = (light ? LIGHT : DAY)[known(id)];
    const h = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 22;
    let i = list.length - 1;
    while (i > 0 && list[i][0] > h) i--;
    const a = list[i], b = list[(i + 1) % list.length];
    const to = b[0] > a[0] ? b[0] : b[0] + 24;
    const t = ease(Math.min(1, Math.max(0, (h - a[0]) / (to - a[0]))));
    return [1, 2, 3, 4].map((k) => { const x = rgb(a[k]), y = rgb(b[k]); return x.map((v, j) => Math.round(v + (y[j] - v) * t)); });
  }
  /** The hour to draw: the clock's, or late evening (noon in the light theme) when it should not follow the day. */
  const hourOf = (date, follow, light) => (follow ? date.getHours() + date.getMinutes() / 60 : light ? 12 : 22);
  /** How much the stars show: fully at night, not at noon. */
  function night(hour) {
    const h = ((hour % 24) + 24) % 24;
    const up = h < 12 ? 1 - Math.min(1, Math.max(0, (h - 5) / 3)) : Math.min(1, Math.max(0, (h - 18) / 3));
    return ease(up);
  }
  /** The same as one CSS background, for a small picture or where drawing is not possible. */
  function css(id, hour, light) {
    const [top, low, a, b] = colours(id, hour, light).map((c) => `rgb(${c.join(', ')})`);
    return `radial-gradient(60% 50% at 25% 40%, ${a}, transparent 75%), radial-gradient(55% 55% at 80% 55%, ${b}, transparent 75%), linear-gradient(180deg, ${top}, ${low})`;
  }
  return { LIVE, known, nameOf, colours, hourOf, night, css };
});
