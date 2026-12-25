// The Desktop's living wallpapers (3.3.2): which there are, and their colours through the day.
// Pure: no page, no drawing. Loaded by the page (76-looks.js draws them) and by test/wall.test.js.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Wall = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  const LIVE = [['aurora', 'Aurora'], ['tide', 'Tide'], ['drift', 'Drift'], ['stars', 'Night sky'], ['twinkle', 'Twinkling stars'], ['sea', 'Under the sea'], ['meadow', 'Firefly meadow'], ['snow', 'Norwegian snowfall'], ['lanterns', 'Lantern lake'], ['blossom', 'Blossom garden'], ['rain', 'Rainy town'], ['pnight', 'Painted night'], ['psun', 'Sunflower field'], ['priver', 'River lights'], ['plavender', 'Lavender hills'], ['valley', 'Hidden valley'], ['oasis', 'Desert oasis'], ['drammen', 'Drammen'], ['newyork', 'New York'], ['damascus', 'Damascus'], ['pmill', 'Sunflower mill'], ['pwheat', 'Wheat field']];
  // [hour, sky at the top, sky at the bottom, first light, second light]
  const DAY = {
    aurora: [[0, '#050b1c', '#0b1a33', '#1fbf8f', '#5a4fd0'], [6, '#1a1c3d', '#5b3f63', '#58c9a5', '#f08a7a'], [10, '#123a5c', '#2b7a8c', '#7fe3c0', '#6fa8ff'], [15, '#12385f', '#2f6f9c', '#69dcc4', '#8f8cff'], [19, '#23173f', '#7a3a58', '#ff9a6b', '#a45fe0'], [22, '#070d22', '#10203f', '#27c79a', '#6a55dc']],
    tide: [[0, '#04101f', '#072a44', '#0f5f86', '#1c8aa8'], [6, '#2a3358', '#c27a72', '#4a7fa6', '#f3b48c'], [10, '#2b7fb8', '#8fd3e6', '#1f8fb8', '#d6f5f2'], [15, '#2a78b4', '#9ad7e0', '#1a86ae', '#e3f4d8'], [19, '#3a2a5e', '#e0785c', '#4f5f9c', '#ffc07a'], [22, '#06142a', '#0a3350', '#146a90', '#2a94b0']],
    drift: [[0, '#0b0f22', '#1a1636', '#3b4fb8', '#7a3fa0'], [6, '#2a2348', '#a85f78', '#ff9f8a', '#7f7be6'], [10, '#24508f', '#5fa3cf', '#8fd0ff', '#c4a6ff'], [15, '#2a4f9a', '#6f9fd8', '#7fc4ff', '#ffb3d1'], [19, '#33204f', '#b0506a', '#ff8f5f', '#a55fd6'], [22, '#0d1128', '#1f1a3f', '#4a5cc8', '#8a48b0']],
    stars: [[0, '#03050f', '#0c1430', '#24356e', '#4a2f78'], [6, '#151a3a', '#6a4766', '#5a5fae', '#c9797f'], [10, '#16305c', '#40669a', '#4a7fc4', '#8f86d6'], [15, '#17305e', '#456aa0', '#4f86ca', '#9a88d8'], [19, '#1b1436', '#6e3856', '#6d4fae', '#c96a6a'], [22, '#050817', '#101a3a', '#2c3f80', '#56378a']],
    twinkle: [[0, '#040818', '#1a2350', '#0a1236', '#2a2f7a'], [6, '#232a5e', '#e08a7a', '#5a4a86', '#8a6ab0'], [10, '#1c4080', '#7fb0dc', '#3a6cb0', '#6a8fd8'], [15, '#1d4284', '#86b4e0', '#3d70b4', '#7a92dc'], [19, '#1a1840', '#c0607a', '#4a2f6e', '#7a4aa0'], [22, '#050a1e', '#24306a', '#0d1740', '#333a92']],
    // the water above, the deep, the light that falls in, what glows
    sea: [[0, '#04142c', '#020816', '#1f6f9a', '#5fe0d8'], [6, '#1c4a70', '#0a1f3c', '#f0a58a', '#7fe6d0'], [10, '#1583ae', '#06405f', '#bff3ee', '#8ff0dc'], [15, '#147aa8', '#063a5c', '#c8f4e6', '#8fe8d8'], [19, '#33406e', '#0c1836', '#ff9a72', '#7ad8e0'], [22, '#061a36', '#030a1a', '#2a7aa6', '#64e4dc']],
    // the sky above, the sky low down, grass in the light, a firefly (by day the sun)
    meadow: [[0, '#050a1c', '#14364e', '#2f6d4c', '#d8f27a'], [6, '#2b2d5c', '#e2937d', '#5f7f4e', '#ffd9a0'], [10, '#2a76b4', '#a9d6e6', '#5f9a3c', '#fff2c4'], [15, '#2c74b0', '#b4dae0', '#659a3a', '#ffedb8'], [19, '#33285e', '#e07a5c', '#57663e', '#ffb070'], [22, '#070d24', '#1a3f5a', '#2c6a4a', '#dcf07c']],
    // the sky above, the sky low down, snow, the lamp in the window
    snow: [[0, '#050a1e', '#24406e', '#7f9bd2', '#ffbf66'], [6, '#2e3468', '#f0a58e', '#c9b4d6', '#ffc27a'], [10, '#3f86c6', '#cfe6f4', '#e6f0ff', '#ffd9a0'], [15, '#4486c4', '#d8e8f2', '#e9f1ff', '#ffd49a'], [19, '#33305f', '#e88d76', '#b9a4cf', '#ffb866'], [22, '#070d26', '#2a4878', '#86a2da', '#ffc46c']],
    // the sky above, the sky low down, the hills around the lake, the light in a lantern (by day the sun)
    lanterns: [[0, '#070a24', '#3b3f7e', '#24446a', '#ffb04a'], [6, '#363a78', '#f4a88e', '#5a7a88', '#ffbd73'], [10, '#3c8ccf', '#d9edf3', '#5f9f86', '#ffd79a'], [15, '#4189c8', '#e6ecdf', '#639c80', '#ffcf8c'], [19, '#38306c', '#f0896c', '#54627e', '#ffae58'], [22, '#0a0e2c', '#434688', '#294b72', '#ffb450']],
    // the sky above, the sky low down, the blossom, the light in a lantern (by day the sun)
    blossom: [[0, '#0b0e2c', '#4a3f7e', '#c779a8', '#ffb25c'], [6, '#3e3d7e', '#f8b0a0', '#ee9fb8', '#ffc88c'], [10, '#4a9ad8', '#f3e3ea', '#f7a8c2', '#ffe0b4'], [15, '#5a9fd6', '#f8e4dc', '#f6a4bc', '#ffd8a4'], [19, '#452f70', '#f7937e', '#e887a8', '#ffb464'], [22, '#0f1236', '#544488', '#cc7eac', '#ffb660']],
    // the clouds above, the sky low down, the wet street, the light in the windows
    rain: [[0, '#0b1020', '#27344e', '#1c2740', '#ffb45c'], [6, '#2c3350', '#8a7f95', '#4a5068', '#ffbe74'], [10, '#5a6b82', '#a9b8c6', '#62717f', '#ffc988'], [15, '#5c6a80', '#b0b9c2', '#646f7c', '#ffc680'], [19, '#2a2a48', '#95707f', '#454560', '#ffb260'], [22, '#0e1428', '#2d3a56', '#202b46', '#ffb862']],
    // the paintings bring their own colours; these are what they are in the main, for all that asks
    pnight: [[0, '#0a1740', '#3d7bbd', '#0d1120', '#f9d254'], [12, '#0f2050', '#4a86c4', '#141a2e', '#f9d968']],
    psun: [[0, '#3f49a8', '#8a62b0', '#2c3a55', '#e0843a'], [12, '#4650b0', '#9468b4', '#31405c', '#e88c40']],
    priver: [[0, '#0d1c4e', '#4f86bf', '#173a7c', '#ffb347'], [12, '#11225a', '#578ec6', '#1c4286', '#ffbc58']],
    plavender: [[0, '#2f3aa6', '#7a4f8e', '#4a34a8', '#d8d8f0'], [12, '#3540ae', '#805494', '#503ab0', '#e0e0f4']],
    // the sky above, the sky low down, the lake, the light of sun or moon
    valley: [[0, '#0a1838', '#2c4474', '#1c3a5c', '#cfe0ff'], [6, '#3a3f70', '#e6a48c', '#3f5f7c', '#ffc98c'], [10, '#3787d6', '#cfe2ea', '#2a6f8c', '#fff3d2'], [15, '#3787d6', '#cfe2ea', '#2a6f8c', '#fff3d2'], [19, '#3a3f70', '#e6a48c', '#3f5f7c', '#ffc98c'], [22, '#0a1838', '#2c4474', '#1c3a5c', '#cfe0ff']],
    // the sky above, the sky low down, sand, the light of the fire (by day the sun)
    oasis: [[0, '#0a0c2a', '#4a4080', '#9a7ea0', '#ff9a44'], [6, '#3c3f7e', '#f9b396', '#e0a47e', '#ffbe7c'], [10, '#3f8fd2', '#f2e2cc', '#e6b476', '#ffe2a8'], [15, '#468ecc', '#f6dfc0', '#e8b070', '#ffd898'], [19, '#4a2f6c', '#fb8f66', '#d98a62', '#ffa856'], [22, '#0e1032', '#544688', '#a284a4', '#ff9c48']],
    // the cities are painted in colours of their own (cities.js); these are what they are in the main: sky above, sky low down, snow, lamps
    drammen: [[0, '#071026', '#2c4a80', '#48629c', '#ffbe66'], [7, '#35386e', '#ffab72', '#a784ac', '#ffc277'], [12, '#4f9fe8', '#dff0fb', '#b4cdea', '#fff3d2'], [18, '#35386e', '#ffab72', '#a784ac', '#ffc277'], [22, '#071026', '#2c4a80', '#48629c', '#ffbe66']],
    newyork: [[0, '#060c22', '#4b4675', '#48629c', '#ffbe66'], [7, '#2f3a78', '#ffa766', '#a784ac', '#ffc277'], [12, '#4f9fe8', '#dff0fb', '#b4cdea', '#fff3d2'], [18, '#2f3a78', '#ffa766', '#a784ac', '#ffc277'], [22, '#060c22', '#4b4675', '#48629c', '#ffbe66']],
    damascus: [[0, '#070b26', '#54467c', '#8a7fa8', '#ffbe66'], [7, '#37356f', '#ffb468', '#d99a78', '#ffc277'], [12, '#3b8fdc', '#f4e9d2', '#e6d3b0', '#fff3d2'], [18, '#37356f', '#ffb468', '#d99a78', '#ffc277'], [22, '#070b26', '#54467c', '#8a7fa8', '#ffbe66']],
    pmill: [[0, '#27308c', '#e08a86', '#33486a', '#e88c40'], [12, '#27308c', '#e08a86', '#33486a', '#e88c40']],
    pwheat: [[0, '#141d5c', '#e0946c', '#a8683c', '#ffcf74'], [12, '#141d5c', '#e0946c', '#a8683c', '#ffcf74']]
  };
  // the light theme's own: clear and full, so that no white has to be laid over them
  const LIGHT = {
    aurora: [[0, '#5f7fe0', '#d9c0ff', '#7dffd0', '#ff9be6'], [6, '#6f9cf0', '#ffc4b0', '#a6ffd8', '#ff93c4'], [11, '#2f8fe6', '#a9e4ff', '#8dffcf', '#c08cff'], [16, '#3a88e8', '#bfe8ff', '#96ffdc', '#ff9fe0'], [19, '#6a70e2', '#ffb894', '#ffe08a', '#ff86c8']],
    tide: [[0, '#7fb0ea', '#dcd8ff', '#2f86c8', '#e8f4ff'], [6, '#8fb8f0', '#ffd2bd', '#3f94c8', '#fff0e0'], [11, '#4fb0ee', '#d2f3ff', '#1690c8', '#f2ffff'], [16, '#55aeec', '#dff5f2', '#148cc0', '#fbfff0'], [19, '#8a8be8', '#ffc49c', '#4678c8', '#ffe6c8']],
    drift: [[0, '#7f8ff2', '#cdb2ff', '#5fcaff', '#ff8fcb'], [6, '#93a4f8', '#ffb6b4', '#ffab7a', '#9a8cff'], [11, '#4f9cf6', '#a6d4ff', '#5fe6dc', '#bb88ff'], [16, '#569cf8', '#b8d0ff', '#74dcff', '#ff93c2'], [19, '#8a7cf0', '#ffb08c', '#ff9068', '#bd78ff']],
    // the light theme has no night sky but a morning above the clouds: sky, horizon, a cloud's shade, a cloud in the sun
    stars: [[0, '#6f86e6', '#f3c6ee', '#a9a8f0', '#fff0fa'], [6, '#6a94ec', '#ffc4a8', '#b3a2ea', '#ffefe2'], [11, '#3f8cea', '#ffe0bd', '#8fb0f2', '#fffaf2'], [16, '#4a90e6', '#ffd29a', '#9aaaf0', '#fff5e0'], [19, '#6a6fdc', '#ffa67c', '#a98ee0', '#ffe2c6']],
    twinkle: [[0, '#4a55c0', '#f2b8dc', '#8f86dc', '#b58cf0'], [6, '#5668cc', '#ffc2b0', '#a48fe0', '#d694e8'], [11, '#4468cc', '#cfd2ff', '#7f98ea', '#a88cf4'], [16, '#4a68cc', '#ffcfd8', '#8e96e8', '#c08cf0'], [19, '#5858c4', '#ffb094', '#a272cc', '#d87ccc']],
    sea: [[0, '#5fb6ea', '#a9dcf2', '#f4f8ff', '#ff9fb8'], [6, '#74bcec', '#ffd9c6', '#fff0dc', '#ff9a8a'], [11, '#3fc0ea', '#b4ecf0', '#ffffff', '#ff9a7a'], [16, '#46bce6', '#c4eee6', '#fffdf0', '#ffa27c'], [19, '#6f9ee6', '#ffd0b4', '#ffeccc', '#ff8f86']],
    meadow: [[0, '#8fa8f0', '#ffd9e6', '#8fc46a', '#fff3c8'], [6, '#8ab8f2', '#ffd6b8', '#93c866', '#ffe6b0'], [11, '#5cb2f2', '#e2f6ff', '#7ec850', '#fff6cf'], [16, '#62b4f0', '#f4f3d8', '#86c650', '#ffeeb4'], [19, '#8a8ee6', '#ffc396', '#90b85a', '#ffd59a']],
    snow: [[0, '#8fb0f0', '#ffe0ea', '#f4f6ff', '#ffe2b0'], [6, '#8cbcf4', '#ffd9c0', '#fff2ee', '#ffd59c'], [11, '#58a8f0', '#e4f4ff', '#fbfdff', '#fff0c8'], [16, '#62aef0', '#f6eedd', '#fffdf8', '#ffe6b0'], [19, '#8a90e6', '#ffc8a4', '#f6e2ee', '#ffd090']],
    lanterns: [[0, '#8f9bf0', '#ffdcea', '#8fb6c8', '#ffe0a8'], [6, '#86b0f4', '#ffd8c0', '#8dbcae', '#ffd8a0'], [11, '#5cb0f2', '#eef8ff', '#74bf9c', '#fff0c4'], [16, '#66b2ee', '#fbf0d8', '#7cbd96', '#ffe8b0'], [19, '#8a8ae6', '#ffc09c', '#8aa2b0', '#ffd090']],
    blossom: [[0, '#93a2f2', '#ffdcec', '#f8b0d0', '#ffe2b4'], [6, '#8cb8f6', '#ffdccc', '#fbb0c6', '#ffdcac'], [11, '#62b8f4', '#fff0f4', '#fcb2ca', '#fff2d0'], [16, '#70b8f0', '#fff0e2', '#fbacc4', '#ffeabc'], [19, '#9088e8', '#ffc2a8', '#f79cbc', '#ffd498']],
    // the light theme's own: the rain has just gone
    rain: [[0, '#8ea4ee', '#ffe0e4', '#a9b9d6', '#ffe0a8'], [6, '#86b4f2', '#ffdcc4', '#b2bfd0', '#ffd8a0'], [11, '#55aef0', '#eaf6ff', '#a6bccf', '#fff0c4'], [16, '#62b0ec', '#fdf0d8', '#aebccb', '#ffe8b0'], [19, '#8a86e4', '#ffc4a0', '#a99fc0', '#ffd090']],
    pnight: [[0, '#2b79bf', '#bfe3e6', '#86b94a', '#ffe14d'], [12, '#2b79bf', '#bfe3e6', '#86b94a', '#ffe14d']],
    psun: [[0, '#6fa6d6', '#f3e2a6', '#6f9440', '#f8c431'], [12, '#6fa6d6', '#f3e2a6', '#6f9440', '#f8c431']],
    priver: [[0, '#86a8c9', '#f8c98c', '#7c8f45', '#fff0bd'], [12, '#86a8c9', '#f8c98c', '#7c8f45', '#fff0bd']],
    plavender: [[0, '#5f86c9', '#ffd98a', '#8a63c4', '#fff3c0'], [12, '#5f86c9', '#ffd98a', '#8a63c4', '#fff3c0']],
    valley: [[0, '#3787d6', '#eef4ea', '#4f9ab0', '#fff3d2'], [12, '#3787d6', '#eef4ea', '#4f9ab0', '#fff3d2']],
    oasis: [[0, '#8c98f0', '#ffe0d8', '#f4cfa0', '#ffe2a8'], [6, '#86b2f4', '#ffdcc0', '#f6cd9a', '#ffd8a0'], [11, '#52acf2', '#f2f4f4', '#f8d498', '#fff2c8'], [16, '#60aeee', '#fdeccc', '#f8cd8c', '#ffe8b0'], [19, '#8c84e2', '#ffbe94', '#f2b684', '#ffcc86']],
    drammen: [[0, '#4f9fe8', '#dff0fb', '#b4cdea', '#fff3d2'], [12, '#4f9fe8', '#dff0fb', '#b4cdea', '#fff3d2']],
    newyork: [[0, '#4f9fe8', '#dff0fb', '#b4cdea', '#fff3d2'], [12, '#4f9fe8', '#dff0fb', '#b4cdea', '#fff3d2']],
    damascus: [[0, '#3b8fdc', '#f4e9d2', '#e6d3b0', '#fff3d2'], [12, '#3b8fdc', '#f4e9d2', '#e6d3b0', '#fff3d2']],
    pmill: [[0, '#4f93cc', '#f6e6ae', '#6f9440', '#f8c431'], [12, '#4f93cc', '#f6e6ae', '#6f9440', '#f8c431']],
    pwheat: [[0, '#2f7fc4', '#e8f0cc', '#e0a52e', '#f6d25a'], [12, '#2f7fc4', '#e8f0cc', '#e0a52e', '#f6d25a']]
  };
  /** What it is called: in the light theme some of them are another picture. */
  const BY_DAY = { stars: 'Above the clouds', meadow: 'Summer meadow', snow: 'Norwegian morning', lanterns: 'Balloon lake', blossom: 'Blossom morning', rain: 'After the rain', pnight: 'Painted meadow', priver: 'River at sunset', plavender: 'Lavender sunset', valley: 'Valley morning', oasis: 'Golden dunes' };
  const nameOf = (id, light) => (light && BY_DAY[id]) || LIVE.find(([k]) => k === known(id))[1];
  // 3.7.0's Ocean coast is gone: whoever had it gets the valley that took its place
  const WAS = { ocean: 'valley' }, known = (id) => (LIVE.some(([k]) => k === id) ? id : WAS[id] || 'aurora');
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
  /** The lanterns over the lake. fly: 28 times [x, y, how near 0 to 1, how much of it shows], four by four
      from the top down, the far ones of a four first; band: from which to which height a four and its glow reach.
      Worked out here once a drawing and not for every point of the picture. t in seconds; asp: width / height. */
  function lanterns(t, asp, night) {
    const some = (k, j) => { const v = Math.sin(k * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
    const step = (a, b, x) => ease(Math.min(1, Math.max(0, (x - a) / (b - a)))), dusk = step(0, 0.42, night), out = [];
    for (let k = 0; k < 28; k++) {
      const z = k < 14 ? 0.16 + 0.022 * k : k < 25 ? 0.46 + 0.028 * (k - 14) : 0.80 + 0.07 * (k - 25), up = some(k, 1) + t * (0.0026 + 0.0034 * z), rise = up - Math.floor(up);
      const shown = Math.min(1, Math.max(0, (dusk - some(k, 4) * 0.99) * 8)) * step(0, 0.05, rise) * (1 - step(0.9, 1, rise));
      if (shown > 0) out.push([(some(k, 2) * 1.06 - 0.03) * asp + 0.03 * Math.sin(t * 0.09 + k * 2.4) + (rise - 0.5) * 0.12, 0.635 - rise * 0.855, z, shown]);
    }
    const fly = new Float32Array(112), band = new Float32Array(14).fill(-9);
    out.sort((a, b) => a[1] - b[1]);
    for (let g = 0; g * 4 < out.length; g++) {
      const four = out.slice(g * 4, g * 4 + 4).sort((a, b) => a[2] - b[2]), far = (f) => 4.25 * (0.0042 + 0.0298 * f[2] * f[2]);
      four.forEach((f, i) => fly.set(f, (g * 4 + i) * 4));
      band.set([Math.min(...four.map((f) => f[1] - far(f))), Math.max(...four.map((f) => f[1] + far(f)))], g * 2);
    }
    return { fly, band };
  }
  /** The same as one CSS background, for a small picture or where drawing is not possible. */
  function css(id, hour, light) {
    const [top, low, a, b] = colours(id, hour, light).map((c) => `rgb(${c.join(', ')})`);
    return `radial-gradient(60% 50% at 25% 40%, ${a}, transparent 75%), radial-gradient(55% 55% at 80% 55%, ${b}, transparent 75%), linear-gradient(180deg, ${top}, ${low})`;
  }
  return { LIVE, known, nameOf, colours, hourOf, night, lanterns, css };
});
