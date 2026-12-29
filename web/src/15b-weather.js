  // ---------- the weather card (3.5) ----------
  // Laid out like a phone's: the place, the hours, the days with a bar for their warmth, and small
  // tiles. Behind it is the sky as it is there now (web/sky.js): stars at night, sun, clouds, rain,
  // snow, fog and storms. Settings › Online: moving, a still picture, or none.
  //
  // Ownership: `wxSky` is the one canvas there is. It is taken along when the card is drawn again,
  // and moves only while it is on the screen, the panel is open and motion is not reduced.
  const WX_SKY_MS = 33; // about 30 pictures a second
  const WX_SKY_SHARP = 1.6; // no sharper than this: it is soft anyway
  const WX_SKY_STILL_S = 12; // the second that is shown when it stands still
  const wxSky = { canvas: null, painter: null, raf: 0, last: 0, on: false, ro: null, io: null, t0: 0, draws: 0 };
  const wxSkyMode = () => (['still', 'off'].includes(state.settings.weatherSky) ? state.settings.weatherSky : 'live');
  const wxSkyShown = () => wxSkyMode() !== 'off' && !document.body.classList.contains('hc');
  const wxSkyMoves = () => wxSkyMode() === 'live' && !calmMotion();
  // the minute of the day it is now at the place (its clock when the forecast came, and the time since)
  function wxNowAt(c) { const m = Sky.minutes(c.data.current.time); return m == null ? null : (m + Math.round((Date.now() - c.at) / MIN) % 1440 + 1440) % 1440; }
  function wxScene(c) {
    const cur = c.data.current, d = c.data.daily || {};
    return Sky.scene({ code: cur.weather_code, now: wxNowAt(c), rise: Sky.minutes(d.sunrise && d.sunrise[0]), set: Sky.minutes(d.sunset && d.sunset[0]), isDay: !!cur.is_day, wind: cur.wind_speed_10m, from: cur.wind_direction_10m });
  }
  function wxSkySize() {
    const c = wxSky.canvas;
    if (!c || !c.clientWidth || !c.clientHeight) return;
    wxSky.painter.size(c.clientWidth, c.clientHeight, Math.min(WX_SKY_SHARP, window.devicePixelRatio || 1));
  }
  function wxSkyDraw(t) {
    const c = wxSky.canvas, edge = c.closest('.wg-weather') && c.closest('.wg-weather').querySelector('.wx-pane');
    let ledge = null;
    if (edge) { const a = c.getBoundingClientRect(), b = edge.getBoundingClientRect(); ledge = { x: b.left - a.left, y: b.top - a.top, w: b.width }; }
    wxSky.painter.draw(t, ledge); wxSky.draws++;
  }
  function wxSkyRun() {
    cancelAnimationFrame(wxSky.raf); wxSky.raf = 0;
    const c = wxSky.canvas;
    if (!c || !c.isConnected || !wxSky.painter.scene) return;
    wxSkySize();
    if (!wxSkyMoves()) return wxSkyDraw(WX_SKY_STILL_S);
    const step = (now) => {
      wxSky.raf = 0;
      if (!c.isConnected || !wxSky.on || arUI.on || !$('#widgets').classList.contains('open')) return; // it stands still beside a running game, and goes on after it (arGame)
      if (now - wxSky.last >= WX_SKY_MS - 4) { wxSky.last = now; wxSkyDraw((now - wxSky.t0) / 1000); }
      wxSky.raf = requestAnimationFrame(step);
    };
    wxSkyDraw((performance.now() - wxSky.t0) / 1000);
    wxSky.raf = requestAnimationFrame(step);
  }
  function wxSkyBox(c) {
    if (!wxSky.canvas) {
      wxSky.canvas = el('canvas', 'wx-canvas'); wxSky.canvas.setAttribute('aria-hidden', 'true');
      wxSky.painter = new Sky.Painter(wxSky.canvas); wxSky.t0 = performance.now() - 1000 * WX_SKY_STILL_S;
      wxSky.ro = new ResizeObserver(() => { if (wxSky.canvas.isConnected) wxSkyRun(); });
      wxSky.io = new IntersectionObserver((list) => { wxSky.on = list[list.length - 1].isIntersecting; if (wxSky.on && !wxSky.raf) wxSkyRun(); });
      wxSky.ro.observe(wxSky.canvas); wxSky.io.observe(wxSky.canvas);
    }
    wxSky.painter.set(wxScene(c), Date.now());
    const back = el('div', 'wx-back'); back.append(wxSky.canvas);
    requestAnimationFrame(wxSkyRun);
    return back;
  }

  const WX_WIND = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const wxFrom = (deg) => WX_WIND[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  const wxUv = (v) => (v < 3 ? 'Low' : v < 6 ? 'Moderate' : v < 8 ? 'High' : v < 11 ? 'Very high' : 'Extreme');
  // blue when freezing, over green and yellow, to red in the heat
  const WX_WARM = [[-15, '#7b8cff'], [-5, '#6aa8ff'], [4, '#63cdf5'], [12, '#6fdcb0'], [18, '#c3df66'], [24, '#ffcf4a'], [30, '#ff9a42'], [38, '#ff5a4a']];
  function wxWarm(c) {
    const i = WX_WARM.findIndex(([t]) => t > c);
    if (i === 0) return WX_WARM[0][1];
    if (i < 0) return WX_WARM[WX_WARM.length - 1][1];
    const [a, x] = WX_WARM[i - 1], [b, y] = WX_WARM[i];
    return `color-mix(in srgb, ${y} ${Math.round((c - a) / (b - a) * 100)}%, ${x})`;
  }

  function wxSearchBox() {
    const search = el('div', 'wx-search'), inp = el('input', 'plain-input'), results = el('div', 'wx-results');
    search.hidden = WX().places.length > 0;
    inp.placeholder = 'Town or city, e.g. London'; inp.setAttribute('aria-label', 'Find a place');
    search.append(inp, results);
    let t = 0;
    inp.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        const q = inp.value.trim();
        if (q.length < 2) return results.replaceChildren();
        results.replaceChildren(el('div', 'set-hint', 'Searching…'));
        try {
          const list = await api.weatherSearch(q);
          results.replaceChildren();
          if (!list.length) results.append(el('div', 'set-hint', 'No places found.'));
          for (const r of list) {
            const area = [r.admin1, r.country].filter(Boolean).join(', '), b = el('button', 'wx-result');
            b.append(el('b', null, r.name), el('span', 'set-hint', ` ${area}`));
            b.onclick = () => {
              const id = `${r.latitude.toFixed(3)},${r.longitude.toFixed(3)}`;
              if (!WX().places.some((p) => p.id === id)) WX().places.push({ id, name: r.name, area, lat: r.latitude, lon: r.longitude });
              WX().current = id;
              save(); paintWidgets(); refreshWeather(true);
            };
            results.append(b);
          }
        } catch (e) {
          results.replaceChildren(el('div', 'set-hint', String(e && e.message || e) === 'offline' ? 'No internet connection: places can be added when you’re back online.' : `Couldn’t search: ${e && e.message || e}`));
        }
      }, 350);
    });
    return search;
  }
  function wxRemove(p) {
    WX().places = WX().places.filter((x) => x !== p);
    delete WX().cache[p.id];
    if (WX().current === p.id) WX().current = WX().places[0] ? WX().places[0].id : null;
    save(); paintWidgets(); paintWeatherChip();
  }
  function wxPlacesRow(search) {
    const box = el('div', 'wx-places'), row = el('div', 'wx-places-in');
    for (const p of WX().places) {
      const chip = el('button', 'wx-place' + (wxPlace() === p ? ' on' : ''), pvText(p.name));
      chip.title = `${pvAttr(p.area)} · right-click or Delete to remove it`;
      if (wxPlace() === p) chip.setAttribute('aria-current', 'true');
      chip.onclick = () => { WX().current = p.id; save(); paintWidgets(); paintWeatherChip(); refreshWeather(); };
      chip.oncontextmenu = (e) => { e.preventDefault(); wxRemove(p); };
      chip.onkeydown = (e) => { if (e.key === 'Delete') { e.preventDefault(); wxRemove(p); } };
      row.append(chip);
    }
    const add = el('button', 'wx-place add', '+ Place');
    add.onclick = () => { search.hidden = !search.hidden; if (!search.hidden) search.querySelector('input').focus(); };
    row.append(add); box.append(row);
    box.setAttribute('aria-label', 'Places');
    return glideRow(box);
  }

  // the next 24 hours, with sunrise and sunset where they fall
  function wxHours(d) {
    const box = el('div', 'wx-hours'), row = el('div', 'wx-hours-in'), { hourly, daily } = d;
    const cur = String(d.current.time || '').slice(0, 13), from = Math.max(0, hourly.time.findIndex((x) => String(x).slice(0, 13) >= cur));
    const suns = [...((daily && daily.sunrise) || []).map((t) => [String(t), 'Sunrise']), ...((daily && daily.sunset) || []).map((t) => [String(t), 'Sunset'])];
    for (let j = from; j < Math.min(from + 24, hourly.time.length); j++) {
      const h = el('div', 'wx-hour'), at = String(hourly.time[j]), pp = hourly.precipitation_probability && hourly.precipitation_probability[j];
      h.append(el('span', 'set-hint', j === from ? 'Now' : at.slice(11, 16)), wxIcon(hourly.weather_code[j], !!hourly.is_day[j], 24), el('span', 'wx-rain', pp ? `${pp}%` : ''), el('b', null, temp(hourly.temperature_2m[j])));
      row.append(h);
      const sun = suns.find(([t]) => t.slice(0, 13) === at.slice(0, 13) && t >= String(d.current.time));
      if (sun) { const s = el('div', 'wx-hour-sun'); s.append(el('span', 'set-hint', sun[0].slice(11, 16)), wxSunIcon(sun[1] === 'Sunrise'), el('span', 'wx-rain', ''), el('b', null, sun[1])); row.append(s); }
    }
    box.append(row);
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'The next 24 hours');
    return { box: glideRow(box), from };
  }
  function wxSunIcon(up) {
    const s = el('span', 'wx-icon');
    s.append(SVG('svg', { viewBox: '0 0 24 24', width: 24, height: 24, 'aria-hidden': 'true', fill: 'none', stroke: '#ffc94a', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
      SVG('path', { d: 'M7.6 17a4.4 4.4 0 0 1 8.8 0', fill: '#ffc94a' }), SVG('path', { d: 'M2.5 17h19M4.6 10.6l1.5 1.3M19.4 10.6l-1.5 1.3M6 20.5h12' }), SVG('path', { d: up ? 'M12 9V3.5M9.6 5.8 12 3.4l2.4 2.4' : 'M12 3.5V9M9.6 6.7 12 9.1l2.4-2.4' })));
    return s;
  }
  // the days: every bar lies on one scale, from the coldest night to the warmest day of them all
  function wxDays(d) {
    const box = el('div', 'wx-days'), { daily } = d, low = daily.temperature_2m_min, high = daily.temperature_2m_max;
    const most = Math.max(...high), least = Math.min(...low), span = Math.max(1, most - least);
    daily.time.forEach((day, j) => {
      const row = el('div', 'wx-day'), pp = daily.precipitation_probability_max && daily.precipitation_probability_max[j], bar = el('span', 'wx-bar'), fill = el('i');
      fill.style.left = `${(low[j] - least) / span * 100}%`; fill.style.right = `${(most - high[j]) / span * 100}%`;
      fill.style.background = `linear-gradient(90deg, ${wxWarm(low[j])}, ${wxWarm((low[j] + high[j]) / 2)}, ${wxWarm(high[j])})`;
      bar.append(fill);
      if (j === 0) { const dot = el('u'); dot.style.left = `${Math.max(0, Math.min(1, (d.current.temperature_2m - least) / span)) * 100}%`; bar.append(dot); }
      bar.setAttribute('aria-hidden', 'true');
      const icon = el('span', 'wx-dicon'); icon.append(wxIcon(daily.weather_code[j], true, 22), el('span', 'wx-rain', pp ? `${pp}%` : ''));
      row.append(el('span', 'wx-dname', j === 0 ? 'Today' : DOW_SHORT_JS[new Date(`${day}T12:00:00`).getDay()]), icon, el('span', 'wx-low', temp(low[j])), bar, el('span', 'wx-high', temp(high[j])));
      row.title = `${WX_TEXT[daily.weather_code[j]] || ''}, ${temp(low[j])} to ${temp(high[j])}`;
      box.append(row);
    });
    return box;
  }
  function wxTiles(c) {
    const d = c.data, cur = d.current, day = d.daily || {}, out = [], has = (v) => typeof v === 'number' && isFinite(v);
    const tile = (id, name, big, note, art) => { const t = el('div', `wx-pane wx-tile wx-t-${id}`); t.append(el('h4', null, name), el('b', 'wx-tv', big)); if (art) t.append(art); if (note) t.append(el('span', 'wx-tn', note)); out.push(t); };
    if (has(cur.apparent_temperature)) { const by = Math.round(cur.apparent_temperature - cur.temperature_2m); tile('feels', 'Feels like', temp(cur.apparent_temperature), by <= -2 ? 'Wind makes it feel colder.' : by >= 2 ? 'Humidity makes it feel warmer.' : 'Close to the real temperature.'); }
    if (has(cur.wind_speed_10m)) {
      const dial = SVG('svg', { viewBox: '0 0 80 80', class: 'wx-compass', 'aria-hidden': 'true' });
      for (let i = 0; i < 36; i++) dial.append(SVG('line', { x1: 40, y1: 5, x2: 40, y2: i % 9 ? 9 : 11, transform: `rotate(${i * 10} 40 40)`, 'stroke-opacity': i % 9 ? 0.4 : 1 }));
      for (const [t, x, y] of [['N', 40, 19], ['E', 62, 41], ['S', 40, 63], ['W', 18, 41]]) dial.append(SVG('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, t));
      dial.append(SVG('path', { d: 'M40 70V13M34.5 19.5 40 12l5.5 7.5', class: 'wx-arrow', transform: `rotate(${(cur.wind_direction_10m || 0) + 180} 40 40)` })); // it points where the wind goes
      tile('wind', 'Wind', wind(cur.wind_speed_10m), `From the ${wxFrom(cur.wind_direction_10m || 0)}${has(cur.wind_gusts_10m) ? `, gusts ${wind(cur.wind_gusts_10m)}` : ''}`, dial);
    }
    const rise = Sky.minutes(day.sunrise && day.sunrise[0]), set = Sky.minutes(day.sunset && day.sunset[0]), now = wxNowAt(c);
    if (rise != null && set > rise && now != null) {
      // the sun on its way over the horizon: up at sunrise, down at sunset
      const X = (m) => 4 + m / 1440 * 112, Y = (m) => 28 - 24 * Math.cos((m - (rise + set) / 2) / 1440 * 2 * Math.PI), edge = Y(rise), path = [];
      for (let m = 0; m <= 1440; m += 20) path.push(`${m ? 'L' : 'M'}${X(m).toFixed(1)} ${Y(m).toFixed(1)}`);
      const up = now >= rise && now <= set;
      const art = SVG('svg', { viewBox: '0 0 120 56', class: 'wx-sunway', 'aria-hidden': 'true' }, SVG('path', { d: path.join(''), class: 'way' }), SVG('path', { d: `M0 ${edge.toFixed(1)}H120`, class: 'land' }), SVG('circle', { cx: X(now).toFixed(1), cy: Y(now).toFixed(1), r: up ? 5 : 4, class: up ? 'sun' : 'sun low' }));
      const next = now < rise ? ['Sunrise', day.sunrise[0], `Sunset ${String(day.sunset[0]).slice(11, 16)}`] : now < set ? ['Sunset', day.sunset[0], `Sunrise ${String(day.sunrise[0]).slice(11, 16)}`] : ['Sunrise', day.sunrise[1] || day.sunrise[0], `Sunset was ${String(day.sunset[0]).slice(11, 16)}`];
      tile('sun', next[0], String(next[1]).slice(11, 16), next[2], art);
    }
    const uv = day.uv_index_max && day.uv_index_max[0];
    if (has(uv)) { const art = el('span', 'wx-uv'), dot = el('i'); dot.style.left = `${Math.min(1, uv / 11) * 100}%`; art.append(dot); tile('uv', 'UV index', String(Math.round(uv)), `${wxUv(Math.round(uv))} at its highest today`, art); }
    const rain = day.precipitation_sum && day.precipitation_sum[0];
    if (has(rain)) tile('rain', 'Rain and snow', state.settings.weatherUnits === 'f' ? `${(rain / 25.4).toFixed(2)} in` : `${rain < 10 ? Math.round(rain * 10) / 10 : Math.round(rain)} mm`, `Today. Tomorrow ${has(day.precipitation_sum[1]) ? (state.settings.weatherUnits === 'f' ? `${(day.precipitation_sum[1] / 25.4).toFixed(2)} in` : `${Math.round(day.precipitation_sum[1] * 10) / 10} mm`) : 'not known yet'}`);
    if (has(cur.relative_humidity_2m)) tile('humid', 'Humidity', `${Math.round(cur.relative_humidity_2m)}%`, has(cur.dew_point_2m) ? `Dew point ${temp(cur.dew_point_2m)}` : '');
    if (has(cur.visibility)) { const km = cur.visibility / 1000; tile('see', 'Visibility', state.settings.weatherUnits === 'f' ? `${Math.round(km / 1.609)} mi` : `${km < 10 ? Math.round(km * 10) / 10 : Math.round(km)} km`, km >= 20 ? 'Perfectly clear view.' : km >= 8 ? 'A clear view.' : km >= 2 ? 'Hazy.' : 'Hard to see far.'); }
    if (has(cur.pressure_msl)) tile('press', 'Pressure', `${Math.round(cur.pressure_msl)} hPa`, cur.pressure_msl >= 1022 ? 'High: settled weather.' : cur.pressure_msl <= 1000 ? 'Low: unsettled weather.' : 'About average.');
    if (out.length % 2) out[out.length - 1].classList.add('wide');
    return out;
  }

  function weatherCard() {
    const card = el('section', 'wg wg-weather'), inner = el('div', 'wx-in'), head = el('div', 'wg-head');
    card.dataset.wg = 'weather';
    head.append(el('h3', null, 'Weather'));
    inner.append(head); card.append(inner);
    if (!state.settings.weatherOn) {
      inner.append(el('p', 'set-hint', 'Weather is the only part of Helium Workspace that uses the internet. It asks open-meteo.com for forecasts (no account needed). Everything else keeps working offline.'));
      const on = el('button', 'btn primary', 'Turn on weather');
      on.onclick = () => { state.settings.weatherOn = true; save(); paintWidgets(); refreshWeather(true); };
      inner.append(on);
      return card;
    }
    const units = el('button', 'btn ghost wg-mini', state.settings.weatherUnits === 'f' ? '°F' : '°C');
    units.title = 'Switch between °C and °F';
    units.onclick = () => { state.settings.weatherUnits = state.settings.weatherUnits === 'f' ? 'c' : 'f'; save(); paintWidgets(); paintWeatherChip(); };
    head.append(units);
    const search = wxSearchBox(), p = wxPlace(), c = p && WX().cache[p.id], d = c && c.data;
    inner.append(wxPlacesRow(search), search);
    if (wxError === 'offline' || (wxError && !d)) {
      inner.append(el('div', 'wx-offline', wxError === 'offline'
        ? (d ? `Offline: showing the forecast from ${untilAgo(c.at)}. The rest of the app works as normal.` : 'No internet connection: the weather will load when you’re back online. The rest of the app works as normal.')
        : `The weather service had a problem: ${wxError}`));
    }
    if (d && d.current) {
      const cur = d.current, day = d.daily, hero = el('div', 'wx-now');
      if (wxSkyShown()) { card.classList.add('wx-sky'); card.prepend(wxSkyBox(c)); }
      hero.append(el('div', 'wx-name', pvText(p.name)), el('div', 'wx-temp', temp(cur.temperature_2m)), el('div', 'wx-cond', WX_TEXT[cur.weather_code] || ''));
      if (day && day.temperature_2m_max) hero.append(el('div', 'wx-hl', `H:${temp(day.temperature_2m_max[0])}  L:${temp(day.temperature_2m_min[0])}`));
      inner.append(hero);
      if (d.hourly && d.hourly.time) {
        const pane = el('div', 'wx-pane'), { box, from } = wxHours(d), line = Sky.summary(d.hourly, from, cur.weather_code);
        if (line) pane.append(el('p', 'wx-line', line));
        pane.append(box); inner.append(pane);
      }
      if (day && day.time) { const pane = el('div', 'wx-pane'); pane.append(el('h4', null, `Next ${day.time.length} days`), wxDays(d)); inner.append(pane); }
      const tiles = wxTiles(c);
      if (tiles.length) { const grid = el('div', 'wx-tiles'); grid.append(...tiles); inner.append(grid); }
    } else if (p && !wxError) inner.append(el('p', 'set-hint', wxBusy ? 'Loading the weather…' : 'No forecast yet.'));
    if (p) {
      const foot = el('div', 'wx-foot'), r = el('button', 'btn ghost wg-mini', wxBusy ? 'Updating…' : 'Refresh'), off = el('button', 'btn ghost wg-mini', 'Turn off');
      r.disabled = wxBusy; r.onclick = () => refreshWeather(true);
      off.title = 'Stop using the internet for weather';
      off.onclick = () => { state.settings.weatherOn = false; save(); paintWidgets(); paintWeatherChip(); };
      foot.append(el('span', 'set-hint', c ? `Updated ${untilAgo(c.at)} · forecast by Open-Meteo` : 'Forecast by Open-Meteo'), r, off);
      inner.append(foot);
    }
    return card;
  }
  window.heliumDiagnostics.wxSky = () => ({ mode: wxSkyMode(), shown: !!wxSky.canvas && wxSky.canvas.isConnected, moving: !!wxSky.raf, draws: wxSky.draws, scene: wxSky.painter && wxSky.painter.scene });
  window.heliumDiagnostics.wxSet = (change) => { const p = wxPlace(), c = p && WX().cache[p.id]; if (!c) return false; Object.assign(c.data.current, change.current || {}); Object.assign(c.data.daily, change.daily || {}); c.at = Date.now(); paintWidgets(); return true; };
