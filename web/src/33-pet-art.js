  // ---------- the two women, drawn as 2D anime figures ----------
  // Original characters. Line art over flat colour with hard-edged cel shadows, the way anime
  // is painted, lit from the upper left. Adult proportions, about six and a half heads tall.
  // Everything is fixed shapes and the colours in PET_WOMEN: nothing from outside goes in.
  // Classes on parts are what the stylesheet and the springs move (see the character styles).
  const PET_LINE = '#3b2a35';
  const PET_SKIN = '#fbe3d6', PET_SKIN_SHADE = '#eec1ae', PET_SKIN_DEEP = '#e2a996';
  function petWoman(id, w) {
    const L = `stroke="${PET_LINE}" stroke-width="0.85" stroke-linejoin="round" stroke-linecap="round"`;
    const thin = `stroke="${PET_LINE}" stroke-width="0.55" stroke-linecap="round" fill="none"`;
    const dark = (c, k = 0.24) => petTone(c, -k), light = (c, k = 0.3) => petTone(c, k);
    const mirror = (inner) => `<g transform="matrix(-1 0 0 1 100 0)">${inner}</g>`;
    const eyeWhite = 'M39.6 26.6 C41.3 24.6 45.8 24.2 47.6 26.3 C47.6 29.4 47.1 31.4 46.1 32.4 C44.3 33.4 41.9 33.2 40.6 32.1 C39.9 30.6 39.6 28.6 39.6 26.6 Z';
    const defs = `<defs>
      <linearGradient id="${id}-iris" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dark(w.eye, 0.55)}"/><stop offset="0.45" stop-color="${w.eye}"/><stop offset="1" stop-color="${light(w.eye, 0.45)}"/></linearGradient>
      <clipPath id="${id}-eyeL"><path d="${eyeWhite}"/></clipPath>
      <clipPath id="${id}-eyeR"><path d="${eyeWhite}" transform="matrix(-1 0 0 1 100 0)"/></clipPath></defs>`;

    // ---- one eye (the left; the right is the same drawing mirrored) ----
    const iris = (cx, clip) => `<g clip-path="url(#${id}-${clip})"><path d="${eyeWhite}" fill="#fdfcff"${clip === 'eyeR' ? ' transform="matrix(-1 0 0 1 100 0)"' : ''}/>
      <rect x="36" y="23" width="28" height="4.2" fill="#c9c3dc" opacity=".7"/>
      <g class="pet-pupils"><ellipse class="pet-iris" cx="${cx}" cy="29.4" rx="3.05" ry="3.95" fill="url(#${id}-iris)" stroke="${dark(w.eye, 0.6)}" stroke-width="0.4"/>
      <ellipse cx="${cx}" cy="29.8" rx="1.25" ry="2.05" fill="${dark(w.eye, 0.7)}"/>
      <circle cx="${cx + 1.15}" cy="27.7" r="1.05" fill="#fff"/><circle cx="${cx - 1.2}" cy="31.5" r="0.5" fill="#ffffffd0"/></g></g>`;
    const lashL = 'M39.1 27.0 C40.7 24.0 45.9 23.4 48.2 26.0 L47.6 26.9 C45.6 25.1 41.5 25.3 39.9 27.7 Z M39.4 27.1 L38.2 28.4 L40 27.9 Z';
    const eyes = `<g class="pet-eyes">${iris(43.7, 'eyeL')}${iris(56.3, 'eyeR')}
      <path d="${lashL}" fill="${PET_LINE}"/>${mirror(`<path d="${lashL}" fill="${PET_LINE}"/>`)}
      <path d="M41.4 32.9 Q43.8 33.7 46.2 32.6" ${thin}/>${mirror(`<path d="M41.4 32.9 Q43.8 33.7 46.2 32.6" ${thin}/>`)}</g>`;

    // ---- legs: bare thighs, then stockings or trousers, and shoes ----
    const legOuter = 'M35 120 C34.5 135 37 150 38.5 160 C39.5 172 40.5 188 41 200 L45 200 C45.5 188 46 172 46.5 160 C47.5 150 49.5 135 49.5 122 Z';
    const legShade = 'M45.6 126 C47 136 46.6 150 45.6 160 C45.1 172 44.6 188 44.3 200 L45 200 C45.5 188 46 172 46.5 160 C47.5 150 49.5 135 49.5 122 Z';
    const shoe = `<path d="M39.6 199 C39.1 203 37.6 206 38.1 208.6 Q41.6 211 46.6 209 C47.1 206 46.1 203 45.6 199 Z" fill="${w.shoes}" ${L}/><path d="M39.2 205.5 Q42.5 207 46.4 205.6" ${thin}/>`;
    const stocking = 'M36.6 142 C37.5 150 38 155 38.5 160 C39.5 172 40.5 188 41 200 L45 200 C45.5 188 46 172 46.5 160 C47 155 47.8 148 48.4 142 Q42.5 144.6 36.6 142 Z';
    const leg = w.trousers
      ? `<path d="M34.6 112 C34 132 37 150 38.3 160 C39.3 172 40 188 40.4 200 L45.6 200 C46 188 46.5 172 47 160 C48.2 148 50 130 50 112 Z" fill="${w.legs}" ${L}/>
         <path d="M46 116 C48 132 47 150 46 160 C45.5 172 45 188 44.8 200 L45.6 200 C46 188 46.5 172 47 160 C48.2 148 50 130 50 112 Z" fill="${dark(w.legs, 0.3)}"/>
         <path d="M42.5 128 C42 145 42.6 160 43 175" ${thin} opacity=".35"/>${shoe}`
      : `<path d="${legOuter}" fill="${PET_SKIN}" ${L}/><path d="${legShade}" fill="${PET_SKIN_SHADE}"/>
         <path d="${stocking}" fill="${w.legs}" ${L}/><path d="M45.2 146 C46.4 152 46.2 156 46 160 C45.4 172 44.8 188 44.5 200 L45 200 C45.5 188 46 172 46.5 160 C47 155 47.8 148 48.4 142 Z" fill="${dark(w.legs, 0.35)}"/>
         <path d="M36.6 142 Q42.5 144.6 48.4 142" stroke="${light(w.legs, 0.25)}" stroke-width="1.1" fill="none"/>
         <path d="M40.6 150 C41 156 41.4 164 41.8 172" stroke="${light(w.legs, 0.35)}" stroke-width="0.9" fill="none" stroke-linecap="round" opacity=".55"/>${shoe}`;
    // the step animation goes on these outer groups; the mirror stays inside, so it is never replaced
    const legs = `<g class="pet-leg pet-leg-l">${leg}</g><g class="pet-leg pet-leg-r">${mirror(leg)}</g>`;

    // ---- the body: neck, then the top (a knitted dress, or a fitted shirt under a coat) ----
    const torso = 'M42 52 L58 52 C62 53 66 55 66.5 59 C67 64 65.5 68 65.5 71 C65.5 76 62.5 79 61.5 82 C60.5 86 60.5 90 61 93 C63 99 66.5 105 67 112 C67.5 118 67 122 66.5 126 Q50 129 33.5 126 C33 122 32.5 118 33 112 C33.5 105 37 99 39 93 C39.5 90 39.5 86 38.5 82 C37.5 79 34.5 76 34.5 71 C34.5 68 33 64 33.5 59 C34 55 38 53 42 52 Z';
    const torsoShade = 'M59 54 C64 55.5 66.5 58 66.5 61 C66.5 66 65.5 69 65.5 71 C65.5 76 62.5 79 61.5 82 C60.5 86 60.5 90 61 93 C63 99 66.5 105 67 112 C67.5 118 67 122 66.5 126 Q62.5 127.2 58.5 127.6 C60.5 118 60 107 57.5 98 C56 92 56.5 87 58.5 82 C61 76.5 61.5 66 59 54 Z';
    const bust = `<path d="M37 75.5 C41 80.5 46 80.2 49.5 77 C53 80.2 58 80.5 63 75.5 C61.8 79 60.8 81 60.4 83 C55 84.6 45 84.6 39.6 83 C39.2 81 38.2 79 37 75.5 Z" fill="${dark(w.top, 0.2)}"/>
      <path d="M36.4 71.5 C38 76.2 44.5 79 48.8 75.6" ${thin}/><path d="M51.2 75.6 C55.5 79 62 76.2 63.6 71.5" ${thin}/>
      <path d="M39 65 Q43 62.5 46 64.5" stroke="${light(w.top, 0.4)}" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".8"/>`;
    const neck = `<path d="M45.6 38 L45.4 49 L54.6 49 L54.4 38 Z" fill="${PET_SKIN}" ${L}/><path d="M45.5 41 Q50 45.5 54.5 41 L54.5 44.5 Q50 48 45.5 44.5 Z" fill="${PET_SKIN_DEEP}"/>`;
    const sleeve = (c) => `<path d="M36 56 C31.5 57.5 29.5 62 29.3 68 C29 76 28.6 84 28.2 92 C27.9 98 28.3 104 28.8 109 Q31.3 110.5 34 109 C34 103 34.3 97 34.8 91 C35.5 84 36.5 76 37 70 Z" fill="${c}" ${L}/>
      <path d="M33 62 C34.5 70 34.2 80 33.6 90 C33.2 97 33.2 103 33.4 108.6 Q33.8 108.8 34 109 C34 103 34.3 97 34.8 91 C35.5 84 36.5 76 37 70 L36 56 Z" fill="${dark(c, 0.22)}"/>
      <path d="M28.8 106.3 Q31.4 107.8 34.1 106.3 L34 109.6 Q31.3 111.1 28.8 109.6 Z" fill="${dark(c, 0.12)}" ${L}/>
      <path d="M29.3 110 C28.4 113 29 116.6 30.8 117.1 C32.6 117.4 33.9 114.6 33.6 110.3 Z" fill="${PET_SKIN}" ${L}/>`;
    const arm = (c) => `<g class="pet-arm pet-arm-l">${sleeve(c)}</g><g class="pet-arm pet-arm-r">${mirror(sleeve(c))}</g>`;
    let body;
    if (w.coat) {
      const panel = `<path d="M42.5 52 C36.5 53 33.8 56 33.6 60.5 C33.8 70 34.4 80 35 92 C34 110 32.2 130 30.6 153 L39.8 149 C40.4 130 41.6 110 42.6 95 C43.6 80 44.2 64 45.2 53.5 Z" fill="${w.coat}" ${L}/>
        <path d="M40.4 60 C40.6 75 41 88 40.4 98 C39.6 115 38.6 132 37.6 150 L39.8 149 C40.4 130 41.6 110 42.6 95 C43.6 80 44.2 64 45.2 53.5 Z" fill="${dark(w.coat, 0.25)}"/>
        <path d="M33.8 95 Q38 96 42.4 95.5" stroke="${w.trim}" stroke-width="1.1" fill="none"/>`;
      body = `<path d="${torso}" fill="${w.top}" ${L}/><path d="${torsoShade}" fill="${dark(w.top, 0.2)}"/>${bust}
        <path d="M38.5 98 Q50 100.5 61.5 98 L61.8 102 Q50 104.5 38.2 102 Z" fill="${w.trim}" ${L}/><rect x="48" y="98.6" width="4" height="4" rx=".8" fill="${light(w.trim, 0.5)}" ${L}/>
        <g class="pet-skirt">${panel}</g><g class="pet-skirt">${mirror(panel)}</g>
        <path d="M43 45.5 L50 54 L57 45.5 L59.5 53.5 L50 60 L40.5 53.5 Z" fill="${w.trim}" ${L}/>`;
    } else {
      body = `<path d="${torso}" fill="${w.top}" ${L}/><path d="${torsoShade}" fill="${dark(w.top, 0.2)}"/>${bust}
        <path d="M40 86 C39.5 98 37 110 35 124 M45 87 C44.5 100 43.5 112 42.8 126.8 M50 87.5 L50 127.6 M55 87 C55.5 100 56.5 112 57.2 126.8 M60 86 C60.5 98 63 110 65 124" stroke="${dark(w.top, 0.16)}" stroke-width="0.5" fill="none"/>
        <path class="pet-skirt" d="M33.3 121.4 Q50 124.5 66.7 121.4 L66.5 126 Q50 129 33.5 126 Z" fill="${dark(w.top, 0.12)}" ${L}/>
        <path d="M42.8 45.4 C45 43.8 55 43.8 57.2 45.4 L58.4 53 C55 55.4 45 55.4 41.6 53 Z" fill="${w.top}" ${L}/><path d="M44 48 Q50 50 56 48 M43.4 50.6 Q50 52.8 56.6 50.6" ${thin} opacity=".5"/>
        <path d="M54 45 L57.2 45.4 L58.4 53 C57 54 55.5 54.5 54.5 54.7 Z" fill="${dark(w.top, 0.2)}"/>`;
    }

    // ---- hair: what hangs behind the body, and what frames the face ----
    const h = w.hair, hs = dark(w.hair, 0.28), hh = light(w.hair, 0.42);
    const back = w.bob
      ? `<path class="pet-hair-back" d="M35 15 C30.5 25 30.6 38 32.6 47.5 L36.6 44.6 L37.8 50 L42 44 L50 46 L58 44 L62.2 50 L63.4 44.6 L67.4 47.5 C69.4 38 69.5 25 65 15 Z" fill="${hs}" ${L}/>`
      : `<path class="pet-hair-back" d="M35 14 C30 26 29 44 30 62 C30.5 74 29 86 27.5 98 L31.5 94 L33 101 L35.5 93 L37.5 99 L39 88 C39.5 70 39 50 40 36 L60 36 C61 50 60.5 70 61 88 L62.5 99 L64.5 93 L67 101 L68.5 94 L72.5 98 C71 86 69.5 74 70 62 C71 44 70 26 65 14 Z" fill="${hs}" ${L}/>`;
    const crown = w.bob
      ? 'M35 24 C33.4 12 40.4 4.6 50 4.6 C59.6 4.6 66.6 12 65 24 L64.2 29 L62.2 21 L60 26.5 L57.6 18 L54.4 24.6 L51.8 15.8 L47.6 24.2 L43.4 16.6 L41 25 L38.6 19.4 L36.4 27.4 Z'
      : 'M34.6 24 C33 12 40 4.5 50 4.5 C60 4.5 67 12 65.4 24 L65 30 L63 26 L61 18.5 L58.5 25 L56 17 L52.5 24.5 L50 16.5 L47 24.5 L44 17.5 L41.5 25 L39 18.5 L37 26 L35 30 Z';
    const side = w.bob
      ? `<path class="pet-lock" d="M35.2 20 C33.4 29 33.6 37 35 45.6 L37 42.6 L38.2 46.8 C38.4 38 38.4 29 38.8 22 Z" fill="${h}" ${L}/>${mirror(`<path class="pet-lock" d="M35.2 20 C33.4 29 33.6 37 35 45.6 L37 42.6 L38.2 46.8 C38.4 38 38.4 29 38.8 22 Z" fill="${h}" ${L}/>`)}`
      : `<path class="pet-lock" d="M35 20 C33 30 33.5 40 34.5 48 L36.5 44 L37.5 49 C38 40 38 30 38.5 22 Z" fill="${h}" ${L}/>
         <path class="pet-lock" d="M62 22 C66 34 66.5 48 64 62 C62.5 72 63.5 82 61 92 L59.5 86 L58 93 C59 80 58.5 70 59.5 60 C61 46 60 34 58.5 24 Z" fill="${h}" ${L}/>
         <path d="M61 30 C63 42 63 52 61.5 62 C60.5 70 61 80 59.6 88" ${thin} opacity=".55"/>`;
    const head = `<g class="pet-head">
      <path d="M37 21 C37 11.5 43 7.5 50 7.5 C57 7.5 63 11.5 63 21 C63 28.5 61 34 57.5 38 C55 40.8 52.5 42.5 50 43 C47.5 42.5 45 40.8 42.5 38 C39 34 37 28.5 37 21 Z" fill="${PET_SKIN}" ${L}/>
      <path d="M60.6 26.5 C60.5 32 58.5 36 55.6 39.4 C58.3 37.5 61.6 33 62.7 24.6 Z" fill="${PET_SKIN_SHADE}"/>
      <path d="M37.6 22 Q50 27.8 62.4 22 L62.4 25.4 Q50 30.6 37.6 25.4 Z" fill="${PET_SKIN_SHADE}" opacity=".85"/>
      ${eyes}
      <g class="pet-lids"><path d="M39.8 29.4 q4 2.6 8 0"/><path d="M52.2 29.4 q4 2.6 8 0"/></g>
      <g class="pet-x"><path d="M40.6 26.6 l6 5.4 m0 -5.4 l-6 5.4"/><path d="M53.4 26.6 l6 5.4 m0 -5.4 l-6 5.4"/></g>
      <path d="M50.5 33.4 L49.8 35 L50.7 35.1" ${thin}/>
      <ellipse class="pet-cheek" cx="41.2" cy="35.4" rx="2.7" ry="1.3"/><ellipse class="pet-cheek" cx="58.8" cy="35.4" rx="2.7" ry="1.3"/>
      <path class="pet-mouth" d="M48.6 37.7 Q50 38.5 51.4 37.7"/><path class="pet-smile" d="M47.9 37.2 Q50 40.2 52.1 37.2 Z"/><ellipse class="pet-o" cx="50" cy="38.3" rx="1.1" ry="1.45"/><path class="pet-pout" d="M48.6 38.5 Q50 37.5 51.4 38.5"/>
      <path class="pet-gloom" d="M38 16.5 H62 V27.5 H38 Z"/>
      <path d="${crown}" fill="${h}" ${L}/>
      <path d="M38.6 12.2 Q50 6.6 61.4 12.2 Q50 9.6 38.6 14 Z" fill="${hh}" opacity=".75"/><path d="M44 8.6 Q47 7.6 50 7.4" stroke="#fff" stroke-width=".7" fill="none" opacity=".8"/>
      <path d="M43.8 18 L44.4 23.4 M50 17 L50.2 23.4 M56 17.6 L55.4 23.6" ${thin} opacity=".5"/>
      ${side}
      <path class="pet-brow pet-brow-l" d="M40.2 23.2 Q43.8 21.9 47 22.9"/><path class="pet-brow pet-brow-r" d="M59.8 23.2 Q56.2 21.9 53 22.9"/>
      ${w.bob ? '' : `<path class="pet-ahoge" d="M50.5 5 q-6 -7 2.6 -6.4 q-3.4 1.8 -0.6 6.4 z" fill="${h}" ${L}/>`}
      ${w.clip ? `<path d="M37.8 15.6 l4.6 -2.4 l0.8 1.6 l-4.6 2.4 z" fill="${w.clip}" ${L}/>` : ''}
      <path class="pet-vein" d="M61 12 l-3 3 m6 0 l-3 3 m-3 0 l3 3 m3 -6 l-3 -3"/></g>`;

    return `<svg viewBox="0 0 100 214" aria-hidden="true">${defs}<ellipse class="pet-shadow" cx="50" cy="210" rx="16" ry="2.6"/>
      ${back}${legs}${neck}${body}${arm(w.coat || w.top)}${head}</svg>`;
  }
