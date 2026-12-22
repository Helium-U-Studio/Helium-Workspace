// Walks through the main screens so they can be photographed from outside (timed 2.5 s apart).
(async () => {
  const inv = window.__TAURI__.core.invoke, q = (s) => document.querySelector(s), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const now = new Date(); const d = (h, m, add = 0) => { const x = new Date(now); x.setDate(x.getDate() + add); x.setHours(h, m, 0, 0); return x.getTime(); };
  const data = await inv('load_data');
  if (!data.events.length) {
    const cat = data.categories[0]?.id;
    [['Team stand-up', 9, 0, 0, '#5b8def'], ['Lunch with Sam', 12, 30, 1, '#e8a23b'], ['Gym', 18, 0, -1, '#3fb67d'], ['Dentist', 15, 0, 2, '#e5534b']]
      .forEach(([title, h, m, add, color], i) => data.events.push({ id: 'e' + i, title, start: d(h, m, add), end: d(h + 1, m, add), color, category: cat, kind: 'event' }));
    await inv('save_data', { data });
    location.reload(); return;
  }
  await wait(2500);                                   // shot 1: week view
  q('[data-view=month]').click(); await wait(2500);  // shot 2: month
  q('[data-mode=boards]').click(); await wait(2500); // shot 3: boards
  q('[data-mode=calendar]').click(); q('#btn-music').click(); await wait(2500); // shot 4: music
  await inv('test_exit', { code: 0 });
})();
