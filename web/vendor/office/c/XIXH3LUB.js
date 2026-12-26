import{a as E,b as K,c as I,d as s,e as L}from"./FNZFQ2PD.js";import{a as r,b as d,c,d as n,e as T,f as C,g as S,h as l}from"./252U5K2W.js";import{c as y}from"./VRD5PWJR.js";var b="data-office-look",R=["default","cards"],h=':where([data-office-look="cards"], [data-office-look="cards"] [data-office-theme])',_={"--_office-look-menu-radius":"var(--office-radius-toolbar, 12px)","--_office-look-menu-shadow":`var(--office-shadow-card-strong, ${r["--office-shadow-card-strong"]})`,"--_office-look-pill":"var(--office-radius-full, 999px)","--_office-look-pill-track":"color-mix(in srgb, currentColor 9%, transparent)","--_office-look-control-radius":"var(--office-radius-control, 7px)","--_office-look-heading-size":"var(--office-font-size, 13px)","--_office-look-heading-height":"var(--office-pane-heading-height, 36px)"},H={"--_office-look-cards":"","--_office-look-gap":"var(--office-workspace-gap, 12px)","--_office-look-surface-radius":"var(--office-radius-surface, 14px)","--_office-look-toolbar-radius":"var(--office-radius-toolbar, 12px)","--_office-look-card-edge":"1px solid var(--office-card-border, transparent)","--_office-look-card-shadow":`var(--office-shadow-card, ${r["--office-shadow-card"]})`,"--_office-look-canvas-shadow":`0 0 0 1px var(--office-card-border, transparent), var(--office-shadow-card, ${r["--office-shadow-card"]})`,"--_office-look-clip":"clip","--_office-look-clear":"transparent","--_office-look-focus-inset":"-2px","--_office-look-bar-inset":"calc(var(--office-workspace-gap, 12px) + 2px)","--_office-look-flush":"0px","--_office-look-status-gap":"4px","--_office-look-fill":"100%","--_office-look-pane-width":"var(--office-side-pane-width, 320px)"},j={"--_office-look-card-edge":"1px solid CanvasText","--_office-look-canvas-outline":"1px solid CanvasText"},g=e=>Object.entries(e).map(([o,i])=>`	${o}: ${i};`).join(`
`),m=`${h} {
${g(_)}
}
@media (min-width: 768px) {
${h} {
${g(H)}
}
}
@media (min-width: 768px) and (forced-colors: active) {
${h} {
${g(j)}
}
}
`;function O(e){return e==="cards"?"cards":"default"}function A(e,o){O(o)==="default"?e.removeAttribute(b):e.setAttribute(b,"cards")}var f=e=>`var(${e}, ${c[e]})`,F={foreground:"--office-foreground",background:"--office-background",surface:"--office-surface",border:"--office-border",accent:"--office-accent",selected:"--office-selected",ring:"--office-ring",font:"--office-font",radius:"--office-radius"};function z(e){let o=e==="visio"?{foreground:"ink",background:"surface",surface:"surface",border:"border",accent:"accent",selected:"accent-soft",ring:"focus",font:"font",radius:"radius"}:{foreground:"foreground",background:"background",surface:"card",border:"border",accent:"primary",selected:"accent",ring:"ring",font:"font",radius:"radius"},i={docx:"--dve-",xlsx:"--xve-",visio:"--vv-",pptx:"--pptx-"}[e];return`:where([data-office-block][data-office-product="${e}"]) {
${Object.entries(F).map(([a,t])=>`--_office-block-${a}: var(${i}${o[a]}, ${f(t)});`).join(`
`)}
}`}var v=`
:where([data-office-block]) {
${Object.entries(F).map(([e,o])=>`--_office-block-${e}: ${f(o)};`).join(`
`)}
  box-sizing: border-box;
  color: var(--_office-block-foreground);
  background: var(--_office-block-surface);
  font-family: var(--_office-block-font);
  font-size: ${f("--office-font-size")};
  line-height: ${f("--office-line-height")};
}
${["docx","xlsx","visio","pptx"].map(z).join(`
`)}
:where([data-office-block="toolbar"], [data-office-block="formula-bar"], [data-office-block="tabs"]:not(select)) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${f("--office-space-1")};
  padding: ${f("--office-space-1")};
  border: ${f("--office-border-width")} solid var(--_office-block-border);
  border-radius: var(--_office-block-radius);
}
:where([data-office-block] button, [data-office-block] input, [data-office-block] select,
  button[data-office-block], input[data-office-block], select[data-office-block]) {
  box-sizing: border-box;
  font-family: var(--_office-block-font);
  font-size: ${f("--office-font-size")};
  line-height: ${f("--office-line-height")};
  color: var(--_office-block-foreground);
  background: var(--_office-block-background);
  border: ${f("--office-border-width")} solid var(--_office-block-border);
  border-radius: var(--_office-block-radius);
  min-height: ${f("--office-target-size")};
  padding: ${f("--office-space-1")} ${f("--office-space-2")};
}
:where([data-office-block] button, button[data-office-block]) { cursor: pointer; }
:where([data-office-block] button:hover:not(:disabled)) { background: var(--_office-block-selected); }
:where([data-office-block] [aria-pressed="true"], [data-office-block] [aria-pressed="mixed"],
  [data-office-block] [aria-selected="true"]) {
  background: var(--_office-block-selected);
  border-color: var(--_office-block-accent);
}
:where([data-office-block] :focus-visible, [data-office-block]:focus-visible) {
  outline: ${f("--office-focus-width")} solid var(--_office-block-ring);
  outline-offset: ${f("--office-focus-offset")};
}
:where([data-office-block] :disabled, [data-office-block]:disabled) { opacity: .55; cursor: default; }
:where([data-office-block] [aria-invalid="true"]) { border-color: ${f("--office-danger")}; }
:where([data-office-block="formula-bar"] input:last-child) { flex: 1; min-width: 8em; }
:where([data-office-block="inspector"]) { padding: ${f("--office-space-2")}; }
:where([data-office-block="inspector"] dl) { display: grid; grid-template-columns: auto 1fr; gap: ${f("--office-space-1")}; }
:where([data-office-block="inspector"] dt) { font-weight: ${f("--office-font-weight-bold")}; }
:where([data-office-block="inspector"] dd) { margin: 0; overflow-wrap: anywhere; }
:where([data-office-block="inspector"] a) { color: var(--_office-block-accent); }
@media (forced-colors: active) {
  :where([data-office-block] [aria-pressed="true"], [data-office-block] [aria-pressed="mixed"],
    [data-office-block] [aria-selected="true"]) {
    forced-color-adjust: none;
    border-color: Highlight;
    background: Highlight;
    color: HighlightText;
  }
}
`,u="office-ui-theme",P=`
	--office-foreground: #f9fafb;
	--office-muted-foreground: #9ca3af;
	--office-background: #111827;
	--office-surface: #1f2937;
	--office-border: #374151;
	--office-accent: #6366f1;
	--office-color-scheme: dark;
	--office-ring: #818cf8;
	--office-danger: #f87171;
	--office-selected: #374151;
	--office-notice-background: rgb(120 53 15 / 20%);
	--office-notice-foreground: #fde68a;
	--office-notice-accent: #fbbf24;
	--office-info: #60a5fa;
	--office-warning: #f59e0b;
	--office-teams-brand: #7f85f5;
	--office-teams-brand-subtle: #2f2f4a;
	--office-teams-rail: #141414;
	--office-teams-panel: #1f1f1f;
	--office-teams-bubble: #2d2d2d;
	--office-teams-bubble-own: #2f2f4a;
	--office-teams-divider: #3d3d3d;
	--office-teams-text-subtle: #adadad;
	--office-shadow: 0 6px 20px rgb(0 0 0 / 45%);
	--office-shadow-lg: 0 10px 25px rgb(0 0 0 / 45%);
${Object.entries(d).map(([e,o])=>`	${e}: ${o};`).join(`
`)}`,B=Object.entries(c).filter(([e])=>!n(e)).map(([e,o])=>`	${e}: ${o};`).join(`
`),U=[...P.matchAll(/(--office-[\w-]+): ([^;]+);/g)].map(e=>[e[1],e[2]]),M=Object.fromEntries(U.map(([e])=>[e,c[e]])),G=Object.fromEntries(U),k=(e,o)=>s(e,{...M,...o?G:{},"--office-accent-foreground":c["--office-accent-foreground"]})+`${e} { color-scheme: ${o?"dark":"light"}; }`,$={ja:'"Yu Gothic UI", "Meiryo UI", Meiryo, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans CJK JP", "Noto Sans JP"',ko:'"Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans CJK KR", "Noto Sans KR"',"zh-CN":'"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Noto Sans SC"'},J=c["--office-font"].replace(/,\s*sans-serif$/,""),Y=Object.entries($).map(([e,o])=>`:where(${(e==="zh-CN"?[e,"zh-Hans"]:[e]).map(i=>`:root:lang(${i}), [lang|="${i}"]`)}, [locale|="${e}"], [data-office-language|="${e}"]) { --office-font: ${J}, ${o}, sans-serif; }`).join(`
`),x=`
:where(:root) {
${B}
color-scheme: light;
}
${Y}
${k(':where([data-office-theme="light"], [data-office-theme="auto"])',!1)}
${k(':where([data-office-theme="dark"])',!0)}
@media (prefers-color-scheme: dark) {
	${k(':where(:root:not([data-office-theme="light"]), [data-office-theme="auto"])',!0)}
}
@media ${l} {
	:where(:root) { --office-target-size: var(--office-target-size-touch); }
}
@media (forced-colors: active) {
	:where(:root, [data-office-theme]) {
		--office-foreground: CanvasText;
		--office-muted-foreground: GrayText;
		--office-background: Canvas;
		--office-surface: Canvas;
		--office-border: CanvasText;
		--office-control-border: CanvasText;
		--office-accent: Highlight;
		--office-accent-foreground: CanvasText;
		--office-ring: Highlight;
		--office-danger: CanvasText;
		--office-card-border: CanvasText;
	}
}
${v}
${m}`;function p(e=globalThis.document){if(!e)return!1;let o=e.nodeType===9;if(!o&&!("host"in e))return!1;let i=o?e:e.ownerDocument,a=o?e.head:e;if(!i||!a)return!1;if(!e.getElementById(u)){let t=i.createElement("style");t.id=u,t.textContent=x,a.append(t)}return!0}function N(e){let o=p(e.ownerDocument),i=e.getRootNode();for(;i.nodeType===11&&"host"in i;){let a=i;o=p(a)&&o,i=a.host.getRootNode()}return o}function w(e){let o=N(e);return queueMicrotask(()=>{N(e)}),o}function D(e,o,i){e.setAttribute("data-office-block",o),i&&e.setAttribute("data-office-product",i),w(e)}var q={};y(q,{BUILDING_BLOCKS_CSS:()=>v,CARDS_LOOK_CSS:()=>m,CARDS_LOOK_PROPERTIES:()=>_,CJK_UI_FONTS:()=>$,COMPACT:()=>S,FOCUS_RING:()=>C,LEGACY_OFFICE_THEME_TOKENS:()=>E,LOOK_DARK_TOKENS:()=>d,LOOK_TOKENS:()=>r,OFFICE_LOOKS:()=>R,OFFICE_LOOK_ATTRIBUTE:()=>b,OFFICE_TOKENS:()=>c,THEME_CSS:()=>x,THEME_STYLE_ID:()=>u,TOUCH:()=>l,applyOfficeLook:()=>A,installOfficeUiTheme:()=>p,installOfficeUiThemeFor:()=>w,isDerivedToken:()=>n,legacyThemeAliases:()=>K,legacyThemeBridge:()=>I,normalizeOfficeLook:()=>O,prepareOfficeUiBlock:()=>D,shadcnBridge:()=>L,themeBridge:()=>s,tok:()=>T});export{p as a,w as b,q as c};
