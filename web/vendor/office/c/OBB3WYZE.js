import{c as kt,d as yt,f as St}from"./JAD45PLO.js";import{c as $,d as me,e as j,f as I,g as _,h as V,i as K,j as Pt,l as we,m as Y,n as Tt,o as zt,p as ke,q as Nt,r as Ot,s as $t,t as Z,u as _t}from"./ZNEAWB7D.js";import{b as Ct}from"./6D3JCB6W.js";import{c as he,d as ve,p as ge}from"./TTNLDMIL.js";import{c as At}from"./KLL6OZK3.js";import{e as Et}from"./KGWW5DDS.js";import{c as be}from"./D6CGLYBK.js";import{Gc as ue,R as xe,V as wt,h as mt,i as fe}from"./SFYEHKNT.js";import{a as et,b as W}from"./NXD4MQFO.js";import{a as qe,c as Ke,d as Ye,e as Qe}from"./D2DLSDMQ.js";import{c as Ze,d as Je}from"./457TDZOM.js";import{f as Me}from"./U5S3KTQ7.js";import{c as le}from"./KEXSL53X.js";import{S as He,d as Ie,n as Re,u as De,x as Be,z as Ue}from"./SDSSQGNE.js";import{d as je}from"./ECGCJ4CA.js";import{d as We}from"./FBGSPIGU.js";import{b as Fe,c as Le}from"./FNZFQ2PD.js";import{A as Xe,d as Ve,f as Ge}from"./LYEQRLQA.js";import{Ea as vt,Qa as gt,Ra as pe,b as ft,c as ce,na as bt,ra as ht,u as xt,v as ut}from"./NQ2UNMWJ.js";import{b as pt}from"./DU3EAVD2.js";import{e as U,f as ct,j as de,k as O,m as H}from"./UZDZUM6Q.js";import{h as nt,j as st,n as lt,o as dt}from"./EADZQQUA.js";import{v as it}from"./OTYDKLCR.js";import{Mb as rt}from"./GZY46JQL.js";import{g as tt}from"./SMQFGJRC.js";import{e as ot,j as at}from"./3GLJLJKZ.js";var Qt=`/* The cards look (look.ts): the ribbon, formula bar, grid with its sheet tabs, and task panes float
   as cards on a workspace background. The look reaches this shadow root as --_office-look-*
   properties; outside it every value here is the property's initial value, so nothing changes.
   First in the sheet: each part keeps its own default edge and fill where it is styled. */
:host {
	--_xve-look-card: var(--_office-look-cards) var(--chrome);
	--_xve-look-workspace: var(--_office-look-cards)
		color-mix(in oklab, var(--xve-secondary, var(--office-surface)) 55%, var(--chrome));
}
.xve-ribbon,
.xve-formula-row,
.xve-comments-pane,
.xve-pivot-pane,
.xve-selection-pane,
.xve-connections-pane,
.xve-a11y-pane,
.xve-chart-series-pane {
	border: var(--_office-look-card-edge, 0);
	border-radius: var(--_office-look-surface-radius, 0);
	box-shadow: var(--_office-look-card-shadow, none);
}
.xve-ribbon,
.xve-formula-row {
	border-radius: var(--_office-look-toolbar-radius, 0);
}
.xve-ribbon {
	margin-inline: var(--_office-look-gap, 0);
}
.xve-formula-row {
	margin-bottom: var(--_office-look-gap, 0);
}
.xve-canvas-row {
	gap: var(--_office-look-gap, normal);
	padding: var(--_office-look-gap, 0) var(--_office-look-gap, 0) 0;
}
/* The grid and its sheet tabs are one card. The grid measures its own box, so its edge is a shadow
   and never takes a pixel from the cells. */
.xve-grid-host {
	border-radius: var(--_office-look-surface-radius, 0) var(--_office-look-surface-radius, 0) 0 0;
	box-shadow: var(--_office-look-canvas-shadow, none);
	outline: var(--_office-look-canvas-outline, none);
}
.xve-tabs-row {
	overflow: var(--_office-look-clip, visible);
	border-radius: 0 0 var(--_office-look-surface-radius, 0) var(--_office-look-surface-radius, 0);
	box-shadow: var(--_office-look-canvas-shadow, none);
	outline: var(--_office-look-canvas-outline, none);
}
.xve-empty {
	border-radius: var(--_office-look-surface-radius, 0);
}
.xve-status {
	margin-top: var(--_office-look-status-gap, 0);
}
`,eo=`/* Frame, title bar and status bar. Mirrors docx-viewer's chrome (styles/base.css,
   chrome-titlebar.css, status-dialogs.css) with --xve-* tokens. */
:host {
	--xl: var(--xve-primary, var(--office-accent));
	--xl-strong: color-mix(in srgb, var(--xve-primary, var(--office-accent)) 70%, #000);
	--xl-soft: color-mix(in srgb, var(--xve-primary, var(--office-accent)) 12%, transparent);
	--accent-soft: var(--xl-soft);
	--ink: var(--xve-foreground, var(--office-foreground));
	--muted: var(--xve-muted-foreground, var(--office-muted-foreground));
	--line: var(--xve-border, var(--office-border));
	/* Form control boundaries (combo boxes, fields): 3:1 against the chrome. */
	--control-line: var(--xlsx-theme-input);
	--surface: var(--xve-card, var(--office-surface));
	--chrome: var(--xve-background, var(--office-background));
	display: block;
	box-sizing: border-box;
	width: 100%;
	height: 100%;
	min-height: 0;
	color: var(--ink);
	font: var(--office-font-size, 13px)/var(--office-line-height, 1.4)
		var(--xve-font, var(--office-font, system-ui, sans-serif));
}
.xve-frame {
	position: relative;
	display: flex;
	box-sizing: border-box;
	width: 100%;
	height: 100%;
	min-height: 0;
	min-width: 0;
	flex-direction: column;
	overflow: hidden;
	background: var(--_xve-look-workspace, var(--surface));
}
:focus-visible {
	outline: 2px solid var(--xve-ring, var(--office-ring));
	outline-offset: 1px;
}
[hidden],
[data-xve-hidden] {
	display: none !important;
}
.xve-icon {
	flex: none;
}
.xve-icon-button {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 28px;
	height: 28px;
	padding: 0 6px;
	border: 0;
	border-radius: 4px;
	background: none;
	color: inherit;
	font: inherit;
	cursor: pointer;
}
.xve-icon-button:hover:not(:disabled),
.xve-icon-button[aria-pressed='true'] {
	background: var(--xl-soft);
}
.xve-icon-button:disabled {
	opacity: 0.4;
	cursor: default;
}

/* Workspace: formula bar, grid and sheet tabs between the ribbon and the status bar. */
.xve-workspace {
	position: relative;
	display: flex;
	flex: 1;
	min-height: 0;
	min-width: 0;
	flex-direction: column;
	background: var(--_office-look-clear, var(--xve-sheet-bg, var(--office-paper)));
}
.xve-formula-row {
	flex: none;
	min-width: 0;
	border-bottom: var(--_office-look-card-edge, 1px solid var(--line));
	background: var(--_xve-look-card, var(--surface));
}
.xve-grid-host {
	position: relative;
	display: flex;
	flex: 1;
	min-height: 0;
	min-width: 0;
	overflow: hidden;
	background: var(--xve-sheet-bg, var(--office-paper));
	color-scheme: light;
}
.xve-grid-host > * {
	flex: 1;
	min-width: 0;
}
.xve-tabs-row {
	flex: none;
	min-width: 0;
	border-top: 1px solid var(--line);
	background: var(--chrome);
}
.xve-comments-pane,
.xve-pivot-pane,
.xve-selection-pane,
.xve-connections-pane,
.xve-a11y-pane {
	flex: none;
	width: 230px;
	max-width: 40%;
	overflow: auto;
	box-sizing: border-box;
	padding: 10px;
	border-left: var(--_office-look-card-edge, 1px solid var(--line));
	background: var(--_xve-look-card, var(--surface));
}
.xve-comments-pane,
.xve-connections-pane,
.xve-a11y-pane {
	width: var(--_office-look-pane-width, 300px);
}
.xve-connections-pane header,
.xve-a11y-pane header {
	display: flex;
	align-items: center;
	justify-content: space-between;
}
.xve-connections-pane h2,
.xve-a11y-pane h2 {
	margin: 0;
	font-size: 14px;
}
.xve-a11y-pane h3 {
	margin: 12px 0 4px;
	font-size: 13px;
}
.xve-a11y-list {
	margin: 0;
	padding: 0;
	list-style: none;
}
.xve-a11y-list li {
	display: flex;
	flex-direction: column;
	align-items: stretch;
	gap: 2px;
	padding-block: 2px;
}
.xve-a11y-list li > button:first-child {
	text-align: start;
	font: inherit;
	color: inherit;
	background: transparent;
	border: 0;
	padding: 4px;
}
.xve-a11y-list li > button:first-child:hover {
	background: var(--xl-soft);
}
.xve-a11y-list li > button:not(:first-child) {
	align-self: flex-start;
	margin-inline-start: 4px;
}
/* The plain buttons of the panes; a pane's own rules win. */
:where(.xve-comments-pane, .xve-a11y-pane, .xve-pivot-pane, .xve-selection-pane) :where(button),
:where(.xve-chart-series-pane > button) {
	min-height: 28px;
	padding: 3px 10px;
	border: 1px solid var(--line);
	border-radius: var(--xve-radius, var(--office-radius, 4px));
	background: var(--surface);
	color: var(--ink);
	font: inherit;
	cursor: pointer;
}
:where(.xve-comments-pane, .xve-a11y-pane, .xve-pivot-pane, .xve-selection-pane)
	:where(button:hover:not(:disabled)),
:where(.xve-chart-series-pane > button:hover) {
	background: var(--xl-soft);
}
:where(.xve-pivot-pane button:disabled) {
	opacity: 0.5;
	cursor: default;
}
.xve-connections-pane .xve-listbox {
	max-height: 40vh;
}
.xve-connections-actions {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	margin-block: 8px;
}
.xve-pivot-pane {
	width: var(--_office-look-pane-width, 280px);
	display: flex;
	flex-direction: column;
	gap: 6px;
}
.xve-pivot-pane[hidden] {
	display: none;
}
.xve-pivot-pane header {
	display: flex;
	align-items: center;
	justify-content: space-between;
}
.xve-pivot-pane h2 {
	margin: 0;
	font-size: 14px;
}
.xve-pivot-pane h3 {
	margin: 0 0 2px;
	font-size: 12px;
}
.xve-pivot-pane-note {
	margin: 0;
	padding: 4px 6px;
	border-left: 3px solid var(--line);
	font-size: 12px;
}
.xve-pivot-pane-fields {
	margin: 0;
	padding: 4px;
	max-height: 200px;
	overflow: auto;
	list-style: none;
	border: 1px solid var(--line);
}
.xve-pivot-pane-field label {
	display: flex;
	align-items: center;
	gap: 6px;
}
.xve-pivot-pane-areas {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 8px;
}
.xve-pivot-pane-area ul {
	margin: 0;
	padding: 2px;
	min-height: 48px;
	list-style: none;
	border: 1px solid var(--line);
}
.xve-pivot-pane-over {
	outline: 2px dashed var(--accent, currentColor);
}
.xve-pivot-pane-item {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 2px 4px;
	cursor: grab;
}
.xve-pivot-pane-item:focus-visible {
	outline: 2px solid var(--accent, currentColor);
	outline-offset: -2px;
}
.xve-pivot-pane-item-menu {
	cursor: pointer;
}
.xve-pivot-pane-footer {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
}
.xve-pivot-pane-live {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}
.xve-comments-pane header {
	display: flex;
	align-items: center;
	justify-content: space-between;
}
.xve-comments-pane h2 {
	margin: 0;
	font-size: 14px;
}
.xve-comments-new {
	margin-block: 8px;
}
.xve-selection-pane header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
}
.xve-selection-pane h2 {
	margin: 0;
	font-size: 1em;
}
.xve-selection-pane ul {
	margin: 8px 0 0;
	padding: 0;
	list-style: none;
}
.xve-selection-pane li {
	display: flex;
	flex-wrap: wrap;
}
.xve-selection-pane li > ul {
	flex: 1 0 100%;
	margin: 0;
	padding-inline-start: 16px;
}
.xve-selection-pane li > button {
	flex: 1 1 0;
	min-width: 0;
	text-align: start;
	font: inherit;
	color: inherit;
	background: transparent;
	border: 0;
	padding: 6px;
}
.xve-selection-pane li > .xve-selection-visibility {
	flex: none;
	width: 32px;
	text-align: center;
}
.xve-selection-pane li > button:hover:not(:disabled),
.xve-selection-pane li > button[aria-pressed='true'] {
	background: var(--xl-soft);
}
.xve-empty {
	position: absolute;
	z-index: 5;
	inset: 0;
	display: grid;
	place-items: center;
	color: var(--muted);
	background: var(--chrome);
}
:host([show-formula-bar='false']) .xve-formula-row,
:host([show-toolbar='false']) .xve-ribbon {
	display: none;
}

/* Title bar: drawn by the shared office-ui-title-bar; the mark, background and borders come from its tokens. */
.xve-titlebar,
[part='quick-access-toolbar'] {
	display: block;
	flex: none;
	--office-title-bar-background: var(--chrome);
	--office-title-bar-foreground: var(--ink);
	--office-title-bar-border: var(--line);
	--office-title-bar-mark-background: var(--xl);
	--office-title-bar-mark-foreground: var(
		--xve-primary-foreground,
		var(--office-accent-foreground)
	);
}

/* Status bar: drawn by the shared office-ui-status-bar; this places it and styles the slotted stats. */
.xve-status {
	display: block;
	flex: none;
	min-width: 0;
	border-top: 1px solid var(--_office-look-clear, var(--line));
}
.xve-status-stats {
	margin-inline-end: 10px;
	min-width: 0;
	overflow: hidden;
	color: var(--ink);
	font-size: 11px;
	text-overflow: ellipsis;
	white-space: nowrap;
}

/* Forced colours: selected, current and pressed states keep a system highlight. */
@media (forced-colors: active) {
	.xve-icon-button[aria-pressed='true'],
	.xve-selection-pane li > button[aria-pressed='true'] {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`,to=`/* Ribbon: tabs, panels, groups and controls. Mirrors docx-viewer's styles/ribbon*.css. */
.xve-ribbon-gallery[data-office-gallery] .trigger {
	flex-direction: column;
	justify-content: flex-start;
	gap: 2px;
	height: 76px;
	padding: 3px 3px 2px;
	font-size: 11px;
	line-height: 1.15;
	white-space: normal;
	text-align: center;
}
.xve-ribbon-gallery[data-office-gallery] .trigger > svg {
	width: 28px;
	height: 28px;
}
.xve-ribbon-gallery[data-office-gallery] .trigger > span:not([aria-hidden]) {
	max-width: 56px;
}
.xve-ribbon-gallery[data-office-gallery] .trigger > span[aria-hidden] {
	line-height: 12px;
}
.ribbon-group[data-label='Illustrations'] :is(button.ribbon-large, .xve-ribbon-gallery .trigger) {
	min-width: 58px;
}
.ribbon-group[data-label='Illustrations'] button.ribbon-menu-button > .ribbon-icon:last-child {
	margin-top: 0;
}
.xve-ribbon {
	position: relative;
	display: flex;
	flex: none;
	min-width: 0;
	flex-direction: column;
	background: var(--_xve-look-card, var(--surface));
	border-bottom: var(--_office-look-card-edge, 1px solid var(--line));
}
/* The tab row, File button and collapse button are the shared office-ui-ribbon; these colour it. */
.xve-ribbon {
	--office-ribbon-contextual: var(--office-accent-ink);
}
.xve-ribbon::part(file) {
	font-weight: 600;
}
.ribbon-panel {
	display: flex;
	flex: none;
	box-sizing: border-box;
	height: 104px;
	min-width: 0;
	align-items: stretch;
	gap: 4px;
	padding: 6px 10px 4px;
	overflow-x: auto;
	overflow-y: hidden;
	scrollbar-width: thin;
}
.ribbon-group {
	position: relative;
	display: flex;
	flex: 0 0 auto;
	align-items: flex-start;
	min-width: 0;
	gap: 2px;
	padding: 2px 10px 18px 2px;
	border-right: 1px solid var(--line);
}
.ribbon-group:last-child {
	border: 0;
}
.ribbon-group::after {
	position: absolute;
	right: 0;
	bottom: 2px;
	left: 0;
	color: var(--muted);
	font-size: 10px;
	line-height: 1.1;
	text-align: center;
	white-space: nowrap;
	content: attr(data-caption);
}
.ribbon-caption-sizer {
	position: absolute;
	visibility: hidden;
	font-size: 10px;
	white-space: nowrap;
}
.ribbon-stack {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 2px;
}
.ribbon-stack > .ribbon-stack {
	flex-direction: row;
	align-items: center;
}
.ribbon-separator {
	align-self: stretch;
	width: 1px;
	margin: 2px 3px;
	background: var(--line);
}
.ribbon-stack > .ribbon-separator {
	width: auto;
	height: 1px;
}
.ribbon-stack > .ribbon-stack > .ribbon-separator {
	width: 1px;
	height: 20px;
}

/* Buttons */
.ribbon-group button {
	flex: none;
	min-width: 28px;
	height: 28px;
	max-width: 100%;
	padding: 0 4px;
	overflow: hidden;
	border: 1px solid transparent;
	border-radius: 4px;
	background: transparent;
	color: var(--ink);
	font: 400 var(--office-font-size-sm, 12px)/var(--office-line-height, 1.4)
		var(--xve-font, var(--office-font, system-ui, sans-serif));
	text-overflow: ellipsis;
	white-space: nowrap;
	cursor: pointer;
}
.ribbon-group button:hover:not(:disabled) {
	border-color: var(--line);
	background: var(--accent-soft);
}
.ribbon-group button[aria-pressed='true'],
.ribbon-group button[aria-expanded='true'] {
	border-color: color-mix(in srgb, var(--xl) 45%, transparent);
	background: color-mix(in srgb, var(--xl) 20%, transparent);
}
.ribbon-group button:active:not(:disabled) {
	background: color-mix(in srgb, var(--xl) 28%, transparent);
}
.ribbon-group button:focus-visible {
	outline: 2px solid var(--xl);
	outline-offset: -2px;
}
.ribbon-group button:disabled,
.ribbon-group input:disabled {
	opacity: 0.4;
	cursor: default;
}
.ribbon-group button.ribbon-small {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: 4px;
	height: 24px;
	padding: 0 3px;
}
.ribbon-group button.ribbon-small.ribbon-labelled {
	justify-content: flex-start;
	padding: 0 6px 0 4px;
}
.ribbon-group button.ribbon-large {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: flex-start;
	gap: 2px;
	width: auto;
	min-width: 48px;
	height: 76px;
	padding: 3px 3px 2px;
	font-size: 11px;
	line-height: 1.15;
	white-space: normal;
	text-align: center;
}
.ribbon-large > .ribbon-icon:last-child:not(:first-child) {
	margin-top: auto;
}
.ribbon-large > span,
.ribbon-caption {
	/* Two balanced lines (see ribbon/caption.ts); the button grows to the widest. */
	white-space: pre;
}
.ribbon-icon {
	flex: none;
}
.ribbon-icon[data-icon$='-caret'],
.ribbon-icon[data-icon='caret'] {
	opacity: 0.8;
}

/* Split buttons: a main half and a caret that opens a menu or the colour grid. */
.ribbon-split {
	display: inline-flex;
	align-items: stretch;
}
.ribbon-split.ribbon-split-large {
	flex-direction: column;
}
.ribbon-group .ribbon-split > button:first-child {
	border-top-right-radius: 0;
	border-bottom-right-radius: 0;
}
.ribbon-group .ribbon-split > .ribbon-caret {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	padding: 0;
	border-top-left-radius: 0;
	border-bottom-left-radius: 0;
}
/* WCAG 2.5.8: the caret is a 24px target. Its face stays 14px wide, as in Excel; the 10px after
   it is a clear right border no state paints, so the hit area grows without the button looking
   any different. */
.ribbon-group .ribbon-split:not(.ribbon-split-large) > .ribbon-caret {
	/* As tall as its small main half, so a stack of splits keeps the 24px rows of the others. */
	height: 24px;
	width: 24px;
	min-width: 24px;
	border-right: 10px solid transparent;
	background-clip: padding-box;
}
.ribbon-group
	.ribbon-split:not(.ribbon-split-large)
	> .ribbon-caret:is(:hover, :active, [aria-expanded='true']) {
	border-right-color: transparent;
	background-clip: padding-box;
	box-shadow: inset -1px 0 var(--line);
}
/* The icon half and the caption half share the large button's 76px; the caption half holds two
   caption lines over the caret, as Excel's "Add Chart Element" does. */
.ribbon-group .ribbon-split-large > button:first-child {
	height: 37px;
	border-radius: 4px 4px 0 0;
}
.ribbon-group .ribbon-split-large > .ribbon-caret {
	width: auto;
	height: 39px;
	padding: 0 3px 1px;
	border-radius: 0 0 4px 4px;
	font-size: 11px;
	line-height: 1.15;
	flex-direction: column;
	justify-content: flex-start;
	gap: 0;
}
.ribbon-color {
	position: relative;
}
.ribbon-group button.ribbon-color::after {
	position: absolute;
	right: 4px;
	bottom: 2px;
	left: 4px;
	height: 3px;
	background: var(--bar, transparent);
	outline: 1px solid var(--line);
	content: '';
}

/* Editable combo boxes (font name and size) and plain selects. */
.ribbon-labelled-select {
	display: grid;
	grid-template-columns: 1fr 58px;
	align-items: center;
	gap: 4px;
	white-space: nowrap;
}

.ribbon-combo {
	display: inline-flex;
	align-items: stretch;
	height: 24px;
	border: 1px solid var(--control-line);
	border-radius: 3px;
	background: var(--surface);
}
.ribbon-combo:focus-within {
	border-color: var(--xl);
	outline: 1px solid var(--xl);
}
.ribbon-combo input {
	flex: 1;
	min-width: 0;
	padding: 0 6px;
	border: 0;
	background: transparent;
	color: var(--ink);
	font: var(--office-font-size-sm, 12px)/var(--office-line-height, 1.4)
		var(--xve-font, var(--office-font, system-ui, sans-serif));
	outline: none;
}
.ribbon-group .ribbon-combo .ribbon-caret {
	width: 18px;
	min-width: 18px;
	height: 100%;
	padding: 0;
	border: 0;
	border-radius: 0;
}

/* Plain drop-downs (Number Format) and gallery previews. */
.ribbon-group select.ribbon-select {
	height: 24px;
	padding: 0 6px;
	border: 1px solid var(--control-line);
	border-radius: 3px;
	background: var(--surface);
	color: var(--ink);
	font: var(--office-font-size-sm, 12px)/var(--office-line-height, 1.4)
		var(--xve-font, var(--office-font, system-ui, sans-serif));
	text-overflow: ellipsis;
}
.ribbon-group select.ribbon-select:focus-visible {
	outline: 2px solid var(--xl);
	outline-offset: -1px;
}
.ribbon-gallery-preview {
	display: block;
	height: 36px;
	margin-bottom: 3px;
	border: 1px solid var(--line);
	border-radius: 2px;
	background: #fff;
	color: #1f1f1f;
	font-size: 11px;
	line-height: 36px;
	text-align: center;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}
.ribbon-gallery-preview > svg {
	display: block;
	width: 100%;
	height: 100%;
}

/* Dialog launcher: the corner arrow of a group. */
.ribbon-group button.ribbon-launcher {
	position: absolute;
	right: 2px;
	bottom: 0;
	z-index: 1;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 14px;
	min-width: 14px;
	height: 14px;
	padding: 0;
	color: var(--muted);
}

/* Collapsed groups: a narrow ribbon folds its rightmost groups into one dropdown each. An
   unfolded group keeps its button, hidden by a rule that must outrank \`button.ribbon-large\`. */
.ribbon-group:not([data-collapsed]) > .ribbon-overflow-button {
	display: none;
}
.ribbon-group[data-collapsed] {
	padding-right: 4px;
}
.ribbon-group[data-collapsed] > :not(.ribbon-overflow-button) {
	display: none !important;
}
.ribbon-group[data-collapsed] > button.ribbon-overflow-button {
	display: flex;
}
.ribbon-group[data-collapsed]::after {
	display: none;
}
.ribbon-overflow-panel .ribbon-group {
	min-height: 84px;
	padding-right: 2px;
	border: 0;
}

/* KeyTips */
.xve-keytip {
	position: absolute;
	bottom: -2px;
	left: 50%;
	z-index: 70;
	min-width: 16px;
	padding: 1px 4px;
	border: 1px solid var(--line);
	border-radius: 3px;
	background: var(--office-keytip-background, #fff);
	color: var(--office-keytip-foreground, #1f1f1f);
	font: 600 var(--office-font-size-xs, 11px)/var(--office-line-height, 1.4)
		var(--xve-font, var(--office-font, system-ui, sans-serif));
	text-align: center;
	pointer-events: none;
	transform: translateX(-50%);
}
.xve-keytip-command {
	position: fixed;
	bottom: auto;
}

/* Command icon accents inherit the common semantic palette. */
:host {
	--ribbon-accent-blue: var(--office-info, #2b7cd3);
	--ribbon-accent-green: var(--office-accent, #2f9e5f);
	--ribbon-accent-red: var(--office-danger, #d13438);
	--ribbon-accent-orange: var(--office-warning, #d9822b);
}
.ribbon-icon[data-accent='blue'] {
	color: var(--ribbon-accent-blue);
}
.ribbon-icon[data-accent='green'] {
	color: var(--ribbon-accent-green);
}
.ribbon-icon[data-accent='red'] {
	color: var(--ribbon-accent-red);
}
.ribbon-icon[data-accent='orange'] {
	color: var(--ribbon-accent-orange);
}

/* Forced colours: selected, current and pressed states keep a system highlight. */
@media (forced-colors: active) {
	.ribbon-group button[aria-pressed='true'] {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`,oo=`.xve-cell-styles[mode='inline'] .strip {
	display: grid;
	grid-template-columns: repeat(2, 106px);
	grid-template-rows: repeat(2, 30px);
	padding: 2px;
}
.xve-cell-styles[mode='inline'] .trigger {
	min-width: 18px;
	width: 18px;
	max-width: 18px;
	height: 66px;
	padding: 0;
}
.xve-cell-styles[mode='inline'] .trigger > span:not([aria-hidden]),
.xve-cell-styles[mode='inline'] .trigger > svg {
	display: none;
}
`,ao=`/* Floating surfaces: ribbon popovers, menus, the colour grid, Tell me, toasts and the shell dialogs. */
.ribbon-popover {
	position: fixed;
	z-index: 1000;
	box-sizing: border-box;
	padding: 4px;
	border: 1px solid var(--line);
	border-radius: var(--_office-look-menu-radius, 6px);
	background: var(--xve-popover, var(--office-popover));
	box-shadow: var(--_office-look-menu-shadow, 0 6px 20px rgb(0 0 0 / 0.18));
	color: var(--xve-popover-foreground, var(--office-popover-foreground));
	font: var(--office-font-size-sm, 12px)/var(--office-line-height, 1.4)
		var(--xve-font, var(--office-font, system-ui, sans-serif));
}
/* In the top layer (ribbon/top-layer.ts) the UA's popover rules would centre and restyle it;
   :where keeps this no stronger than the base rule so the variants below still win. */
.ribbon-popover:where([popover]) {
	inset: auto;
	margin: 0;
	overflow: visible;
}
.ribbon-popover.ribbon-menu-list,
.ribbon-popover.ribbon-list {
	display: flex;
	min-width: 180px;
	max-height: min(70vh, 420px);
	flex-direction: column;
	overflow-y: auto;
}
.ribbon-menu-list [role='menuitem'],
.ribbon-menu-list [role='menuitemcheckbox'],
.ribbon-list [role='option'] {
	display: flex;
	align-items: center;
	gap: 10px;
	width: 100%;
	padding: 5px 12px 5px 8px;
	border: 0;
	border-radius: 3px;
	background: none;
	color: inherit;
	font: inherit;
	text-align: left;
	white-space: nowrap;
	cursor: pointer;
}
.ribbon-menu-list [role^='menuitem']:hover:not(:disabled),
.ribbon-menu-list [role^='menuitem']:focus-visible,
.ribbon-list [role='option']:hover,
.ribbon-list [role='option']:focus-visible {
	background: var(--accent-soft);
	outline: none;
}
.ribbon-menu-list [role^='menuitem']:disabled {
	opacity: 0.45;
	cursor: default;
}
.ribbon-menu-list [aria-checked='true'] {
	font-weight: 600;
}
.ribbon-menu-list .ribbon-menu-icon {
	display: inline-flex;
	width: 16px;
}
.ribbon-menu-list .ribbon-menu-shortcut {
	margin-left: auto;
	padding-left: 18px;
	color: var(--muted);
}
.ribbon-menu-list [role='separator'] {
	height: 1px;
	margin: 4px 2px;
	background: var(--line);
}
.ribbon-list [aria-selected='true'] {
	color: var(--xl);
	font-weight: 600;
}
.ribbon-popover.ribbon-gallery-menu {
	display: grid;
	grid-template-columns: repeat(var(--gallery-columns, 4), 96px);
	gap: 4px;
	max-height: min(70vh, 420px);
	overflow-y: auto;
}
.ribbon-popover.ribbon-gallery-compact {
	grid-template-columns: repeat(var(--gallery-columns), minmax(56px, 72px));
}
.ribbon-gallery-section {
	display: contents;
}
.ribbon-gallery-heading {
	grid-column: 1 / -1;
	font-weight: 600;
	padding: 4px;
}
.ribbon-gallery-menu button {
	padding: 4px;
	border: 1px solid transparent;
	border-radius: 3px;
	background: none;
	color: inherit;
	font: inherit;
	cursor: pointer;
}
.ribbon-gallery-menu button:hover,
.ribbon-gallery-menu button:focus-visible {
	border-color: var(--line);
	background: var(--accent-soft);
	outline: none;
}

/* Colour picker: the shared office-ui-color-grid in a ribbon popover. */
.ribbon-popover.color-grid {
	display: block;
	padding: 4px;
}
.color-grid-input {
	position: absolute;
	width: 0;
	height: 0;
	padding: 0;
	border: 0;
	opacity: 0;
	pointer-events: none;
}

/* Toasts */
.xve-toasts {
	position: absolute;
	z-index: 90;
	right: 16px;
	bottom: 40px;
	display: flex;
	max-width: min(420px, calc(100% - 32px));
	flex-direction: column;
	gap: 8px;
	pointer-events: none;
}
.xve-toast {
	display: flex;
	align-items: flex-start;
	gap: 8px;
	padding: 10px 12px;
	border: 1px solid var(--line);
	border-left: 4px solid var(--xl);
	border-radius: 6px;
	background: var(--xve-popover, var(--office-popover));
	box-shadow: 0 8px 24px #0003;
	color: var(--xve-popover-foreground, var(--office-popover-foreground));
	pointer-events: auto;
}
.xve-toast[data-kind='warning'] {
	border-left-color: #b7791f;
}
.xve-toast[data-kind='error'] {
	border-left-color: var(--xve-destructive, var(--office-danger));
}
.xve-toast-text {
	flex: 1;
}

/* Shell dialogs (shortcut help, prompts) */
.xve-dialog {
	position: absolute;
	z-index: 85;
	top: 120px;
	left: 50%;
	display: grid;
	box-sizing: border-box;
	width: min(440px, calc(100% - 32px));
	gap: 10px;
	padding: 18px 20px;
	border: 1px solid var(--line);
	border-radius: 8px;
	background: var(--xve-popover, var(--office-popover));
	box-shadow: 0 12px 32px #0003;
	color: var(--ink);
	transform: translateX(-50%);
}
.xve-dialog h2 {
	margin: 0 0 4px;
	font-size: 16px;
	font-weight: 600;
}
.xve-dialog-actions {
	display: flex;
	justify-content: flex-end;
	gap: 8px;
	margin-top: 6px;
}
.xve-dialog-actions button {
	min-height: 30px;
	padding: 0 14px;
	border: 1px solid var(--line);
	border-radius: 4px;
	background: var(--surface);
	color: var(--ink);
	font: inherit;
	cursor: pointer;
}
.xve-dialog-actions .xve-dialog-primary {
	border-color: var(--xl);
	background: var(--xl);
	color: var(--xve-primary-foreground, var(--office-accent-foreground));
}
.xve-shortcut-help {
	width: min(620px, calc(100% - 32px));
	max-height: calc(100% - 160px);
	overflow: auto;
}
.xve-shortcut-help p {
	margin: 0;
	color: var(--muted);
	font-size: 12px;
}
.xve-shortcut-help table {
	width: 100%;
	border-collapse: collapse;
}
.xve-shortcut-help th,
.xve-shortcut-help td {
	padding: 5px 8px;
	border-bottom: 1px solid var(--line);
	text-align: left;
	vertical-align: top;
}
.xve-shortcut-help th {
	color: var(--muted);
	font-size: 12px;
	font-weight: 600;
}
.xve-shortcut-help kbd {
	padding: 1px 6px;
	border: 1px solid var(--line);
	border-radius: 4px;
	background: var(--surface);
	font:
		12px/1.4 ui-monospace,
		Consolas,
		monospace;
	white-space: nowrap;
}

/* Forced colours: selected, current and pressed states keep a system highlight. */
@media (forced-colors: active) {
	.ribbon-list [aria-selected='true'] {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}

/* See theme.ts. */
@media (forced-colors: active) {
	.xve-dialog-actions .xve-dialog-primary {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`,ro=`/* File backstage: the shared office-ui-backstage draws the navigation; these style the page content.
   The nav colours come from its tokens. */
.xve-backstage {
	z-index: 40;
	--office-background: var(--surface);
	--office-backstage-nav-width: 220px;
	--office-backstage-nav-background: var(--xl);
	--office-backstage-item-hover: var(--xl-strong);
	--office-backstage-nav-foreground: var(--xve-primary-foreground, var(--office-accent-foreground));
}
.xve-backstage-content {
	overflow: auto;
	padding: 28px 40px;
	color: var(--ink);
}
.xve-backstage-content h2 {
	margin: 0 0 20px;
	font-size: 30px;
	font-weight: 300;
}
.xve-backstage-content h3 {
	margin: 24px 0 10px;
	font-size: 15px;
	font-weight: 600;
}
.xve-backstage-content .xve-backstage-title {
	margin: 0 0 4px;
	/* Narrow windows shrink the name before it has to break, and then only between words. */
	font-size: clamp(18px, 2.2vw, 26px);
	font-weight: 400;
	overflow-wrap: break-word;
}
.xve-backstage-muted {
	color: var(--muted);
}
.xve-backstage-facts {
	display: grid;
	grid-template-columns: max-content minmax(0, 1fr);
	gap: 6px 24px;
	margin: 0;
}
.xve-backstage-facts dt {
	color: var(--muted);
}
.xve-backstage-facts dd {
	margin: 0;
	overflow-wrap: anywhere;
}
.xve-compatibility-notes {
	display: grid;
	gap: 8px;
	max-width: 760px;
	margin: 0;
	padding: 0;
	list-style: none;
}
.xve-compatibility-notes li {
	display: flex;
	gap: 8px;
	padding: 10px 12px;
	border: 1px solid var(--line);
	border-radius: 6px;
	line-height: 1.45;
}
.xve-compatibility-notes .xve-icon {
	margin-top: 2px;
	color: #b7791f;
}
.xve-backstage-columns {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 300px;
	gap: 40px;
	align-items: start;
}
.xve-backstage-properties {
	padding: 4px 0 0 24px;
	border-left: 1px solid var(--line);
}
.xve-backstage-properties h3 {
	margin-top: 0;
}
.xve-backstage-tiles {
	display: flex;
	flex-wrap: wrap;
	gap: 12px;
}
.xve-backstage-tile {
	display: inline-flex;
	flex-direction: column;
	gap: 8px;
	padding: 8px;
	border: 1px solid transparent;
	border-radius: 6px;
	background: none;
	color: var(--ink);
	font: inherit;
	cursor: pointer;
}
.xve-backstage-tile:hover {
	border-color: var(--line);
	background: var(--xl-soft);
}
.xve-backstage-tile-preview {
	display: block;
	width: 150px;
	height: 112px;
	border: 1px solid var(--line);
	background-color: #fff;
	background-image:
		linear-gradient(#e1e1e1 1px, transparent 1px),
		linear-gradient(90deg, #e1e1e1 1px, transparent 1px);
	background-size: 30px 14px;
	box-shadow: 0 1px 3px #0002;
}
.xve-backstage-tile-preview[data-template]::before {
	display: block;
	height: 14px;
	background: var(--xl);
	content: '';
	opacity: 0.85;
}
.xve-backstage-card {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 24px;
	max-width: 760px;
	margin-bottom: 12px;
	padding: 14px 18px;
	border: 1px solid var(--line);
	border-radius: 6px;
}
.xve-backstage-card h3 {
	margin: 0 0 4px;
}
.xve-backstage-card p {
	margin: 0;
}
.xve-backstage-actions {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;
	gap: 8px;
}
.xve-backstage-primary:disabled {
	opacity: 0.55;
	cursor: default;
}
.xve-backstage-link {
	padding: 0;
	border: 0;
	background: none;
	color: var(--xl);
	font: inherit;
	cursor: pointer;
	margin: 6px 0 18px;
	text-decoration: underline;
	text-underline-offset: 2px;
}
.xve-backstage-link:hover {
	color: var(--xl-strong);
}
.xve-backstage-primary {
	padding: 8px 18px;
	border: 0;
	border-radius: 4px;
	background: var(--xl);
	color: var(--xve-primary-foreground, var(--office-accent-foreground));
	font: inherit;
	cursor: pointer;
	white-space: nowrap;
}
.xve-backstage-field {
	display: grid;
	gap: 4px;
	max-width: 420px;
	margin-bottom: 14px;
	color: var(--muted);
	font-size: 12px;
}
.xve-backstage-field input,
.xve-backstage-field select {
	height: 32px;
	padding: 0 8px;
	border: 1px solid var(--line);
	border-radius: 4px;
	background: var(--surface);
	color: var(--ink);
	font: var(--office-font-size-md, 14px)/var(--office-line-height, 1.4)
		var(--xve-font, var(--office-font, system-ui, sans-serif));
}
/* File > Options > Customize Ribbon, shown in the shared Options dialog. */
.xve-options-note {
	margin: 0 0 8px;
	color: var(--muted);
	font-size: 11px;
}
.xve-options-action {
	margin: 0 0 8px;
	padding: 6px 11px;
	border: 1px solid var(--line);
	border-radius: 4px;
	background: transparent;
	color: inherit;
	font: inherit;
	font-size: 12px;
	cursor: pointer;
}
.xve-options h3 {
	margin: 14px 0 4px;
	padding-bottom: 2px;
	border-bottom: 1px solid var(--line);
	color: var(--muted);
	font-size: 10px;
	font-weight: 700;
	letter-spacing: 0.04em;
	text-transform: uppercase;
}
/* File > Options > Advanced > Edit Custom Lists. */
.xve-custom-lists {
	display: grid;
	grid-template-columns: 1fr 1fr auto;
	gap: 10px;
	align-items: start;
	margin-bottom: 10px;
}
.xve-custom-lists-col {
	display: flex;
	flex-direction: column;
	gap: 4px;
	font-size: 12px;
}
.xve-custom-lists-select,
.xve-custom-lists-entries,
.xve-custom-lists-range {
	border: 1px solid var(--line);
	border-radius: 4px;
	padding: 4px 6px;
	background: var(--surface);
	color: var(--ink);
	font: inherit;
	font-size: 12px;
}
.xve-custom-lists-actions {
	display: flex;
	flex-direction: column;
	padding-top: 20px;
}
.xve-custom-lists-import {
	display: flex;
	align-items: center;
	gap: 8px;
	font-size: 12px;
}
.xve-custom-lists-import .xve-options-action {
	margin: 0;
}
@media (max-width: 760px) {
	.xve-backstage-content {
		padding: 20px;
	}
	.xve-backstage-columns {
		grid-template-columns: minmax(0, 1fr);
	}
	.xve-backstage-properties {
		padding-left: 0;
		border-left: 0;
	}
}

/* See theme.ts. */
@media (forced-colors: active) {
	.xve-backstage-primary {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`,io=`.xve-canvas-row {
	display: flex;
	flex: 1;
	min-width: 0;
	min-height: 0;
}
.xve-chart-series-pane {
	box-sizing: border-box;
	width: var(--_office-look-pane-width, 300px);
	max-width: 45%;
	flex: none;
	overflow: auto;
	border-left: var(--_office-look-card-edge, 1px solid var(--line));
	background: var(--_xve-look-card, var(--surface));
}
.xve-chart-series-pane .xve-field {
	display: grid;
	grid-template-columns: 1fr 70px 12px;
	align-items: center;
	gap: 6px;
	margin: 14px 0;
}
.xve-chart-series-pane .xve-input-number {
	box-sizing: border-box;
	width: 70px;
	min-width: 0;
}
.xve-chart-series-range .office-range-control {
	box-sizing: border-box;
	width: 100%;
	margin: 0 0 8px;
}
.xve-chart-series-fill .xve-field:first-of-type {
	margin-top: 0;
}
.xve-chart-series-pane .xve-field:has(select),
.xve-chart-series-pane .xve-field:has(.xve-chart-series-color),
.xve-chart-series-pane .xve-field:has(office-ui-gallery) {
	grid-template-columns: 1fr minmax(100px, 1fr);
}
.xve-chart-series-pane office-ui-gallery .trigger {
	box-sizing: border-box;
	width: 100%;
	white-space: normal;
}
.xve-chart-series-color {
	height: 28px;
	background: var(--series-fill);
	border: 1px solid var(--line);
	cursor: pointer;
}
.xve-chart-series-color:disabled {
	opacity: 0.5;
	cursor: default;
}
.xve-chart-series-gradient {
	margin-top: 18px;
}
.xve-chart-gradient-buttons {
	display: flex;
	gap: 8px;
	justify-content: flex-end;
}
.xve-chart-gradient-selector {
	display: flex;
	align-items: center;
	gap: 8px;
}
.xve-chart-gradient-selector .office-gradient-stop-track {
	flex: 1;
	min-width: 0;
}
.xve-chart-gradient-buttons .xve-button {
	width: 26px;
	height: 28px;
	padding: 0;
	font-size: 18px;
}
/* The shared SmartArt text pane, beside the grid while a SmartArt graphic is selected. */
.xve-smartart-text-pane {
	box-sizing: border-box;
	flex: none;
	align-self: flex-start;
	width: 260px;
	max-width: 40%;
	margin: var(--_office-look-flush, 8px);
}
.xve-smartart-text-pane[hidden] {
	display: none;
}
.xve-cmd-dialog .xve-smartart-picker {
	display: grid;
	width: min(760px, 86vw);
}
`,no=":host{color-scheme:var(--office-color-scheme, light);}"+Fe(":host","--xve-","--xlsx-theme-"),Ia=We([no,Le(".xve-frame","--xlsx-theme-"),Qt,eo,to,oo,ao,ro,io,je].join(`
`)),so=["locale","read-only","file-name","author-name","theme","show-toolbar","show-formula-bar"],re="Book1.xlsx",lo="Author";function Ra(e){return so.includes(e)}function Da(e,t,o){switch(t){case"locale":xe(o??"en")!==e.locale&&(e.locale=o??"en");return;case"read-only":e.readOnly=o!==null&&o!=="false";return;case"file-name":{let a=o||re;a!==e.fileName&&(e.fileName=a);return}case"author-name":{let a=o||lo;a!==e.authorName&&(e.authorName=a);return}case"theme":{let a=ue(o);a!==e.theme&&(e.theme=a);return}case"show-toolbar":o!=="false"!==e.showToolbar&&(e.showToolbar=o!=="false");return;case"show-formula-bar":o!=="false"!==e.showFormulaBar&&(e.showFormulaBar=o!=="false")}}function Ba(e,t,o){if(typeof e.setAttribute!="function")return;if((t==="show-toolbar"||t==="show-formula-bar")&&typeof o=="boolean"){e.getAttribute(t)!==(o?null:"false")&&(o?e.removeAttribute(t):e.setAttribute(t,"false"));return}if(typeof o=="boolean"){e.hasAttribute(t)!==o&&e.toggleAttribute(t,o);return}let a=e.getAttribute(t);a!==o&&(t==="locale"&&a!==null&&xe(a)===o||e.setAttribute(t,o))}function k(e,t,o="h2"){let a=e.doc.createElement(o);return a.textContent=t,a}function C(e,t,o=""){let a=e.doc.createElement("p");return a.textContent=t,o&&(a.className=o),a}function E(e,t,o){let a=e.doc.createElement("button");return a.type="button",a.className="xve-backstage-primary",a.textContent=t,a.addEventListener("click",o),a}function R(e,t,o){let a=e.doc.createElement("label");a.className="xve-backstage-field";let i=e.doc.createElement("span");return i.textContent=t,o.setAttribute("aria-label",t),a.append(i,o),a}function X(e,t,o,a){let i=e.doc.createElement("div");i.className="xve-backstage-card";let r=e.doc.createElement("div");return r.append(k(e,t,"h3"),C(e,o,"xve-backstage-muted")),i.append(r,a),i}function Se(e,t){let o=e.doc.createElement("dl");o.className="xve-backstage-facts";for(let[a,i]of t){let r=e.doc.createElement("dt");r.textContent=e.t(a);let n=e.doc.createElement("dd");n.textContent=i,o.append(r,n)}return o}function co(e,t,o){let a=e.doc.createElement("ul");a.className="xve-compatibility-notes";for(let i of t){let r=e.doc.createElement("li"),n=e.doc.createElement("span");n.textContent=i,r.append(Ct(e.doc,"warning",16),n),r.querySelector("svg")?.classList.add("xve-icon"),a.append(r)}if(!t.length){let i=e.doc.createElement("li");i.textContent=o,a.append(i)}return a}var F=(e,t,o)=>()=>{e.host.close(),e.host.fileCommand(t,o)};function po(e,t){let{doc:o,host:a,t:i}=e,r=o.createElement("section"),n=()=>{r.replaceChildren(k(e,i("Custom properties"),"h3"));let c=t.properties.custom??[];for(let[u,f]of c.entries()){let h=o.createElement("input");h.type=f.type==="bool"?"checkbox":f.type==="i4"||f.type==="r8"?"number":"text",h.disabled=a.ctx.readOnly()||f.type==="raw",f.type==="bool"?h.checked=f.value:h.value=f.type==="raw"?f.xml:String(f.value),h.addEventListener("change",()=>{if(a.ctx.readOnly()||f.type==="raw"||a.ctx.workbook()!==t)return;let p=f;if(f.type==="bool")p={...f,value:h.checked};else if(f.type==="i4"||f.type==="r8"){let d=Number(h.value);if(!h.value.trim()||!Number.isFinite(d)||f.type==="i4"&&(!Number.isInteger(d)||d<-2147483648||d>2147483647)){h.value=String(f.value);return}p={...f,value:d}}else if(f.type==="lpwstr"||f.type==="filetime"){if(f.type==="filetime"&&!Number.isFinite(Date.parse(h.value))){h.value=f.value;return}p={...f,value:h.value}}a.setProperty("custom",(t.properties.custom??[]).map((d,v)=>v===u?p:d))});let x=E(e,i("Remove"),()=>{a.ctx.readOnly()||a.ctx.workbook()!==t||(a.setProperty("custom",(t.properties.custom??[]).filter((p,d)=>d!==u)),n())});x.disabled=a.ctx.readOnly(),r.append(R(e,f.name,h),x)}let s=o.createElement("input"),l=o.createElement("input");s.disabled=l.disabled=a.ctx.readOnly();let b=E(e,i("Add text property"),()=>{if(a.ctx.readOnly()||a.ctx.workbook()!==t)return;let u=s.value.trim(),f=t.properties.custom??[];!u||f.some(h=>h.name.toLowerCase()===u.toLowerCase())||(a.setProperty("custom",[...f,{name:u,type:"lpwstr",value:l.value}]),n())});b.disabled=a.ctx.readOnly(),r.append(R(e,i("Property name"),s),R(e,i("Property value"),l),b)};return n(),r}function Bt(e,t){let o=Y(e);return o==="xls"&&e.legacyAddin?[t("Save converts this add-in to an .xlam copy. Keep the original .xla file for features that cannot be converted.")]:o==="xls"?[e.vba?.trusted?t("Save creates an .xlsm copy with the VBA project. Keep the original Excel 97-2003 file for features that cannot be converted."):t("Save converts this Excel 97-2003 file to .xlsx. Keep the original for features that cannot be converted.")]:o==="xlsb"?[e.vba?.trusted?t("Save creates a macro-enabled workbook (.xlsm) with the VBA project and leaves the original .xlsb unchanged."):t("This workbook was opened from an Excel Binary Workbook (.xlsb). Save writes an Excel Workbook (.xlsx); the original .xlsb file is not changed.")]:o==="csv"?[t("This workbook was opened from a CSV file, which keeps values only. Save writes an Excel Workbook (.xlsx); use Export to write CSV.")]:[]}function Ut(e,t){let o=[],a=e.sheets;return a.some(i=>i.drawings.some(r=>r.kind==="formControl"&&r.activeX))&&o.push(t("ActiveX controls are drawn from their saved picture and kept in the file, but they do not run in this editor.")),a.some(i=>i.namedSheetViews?.length)&&o.push(t("Use Sheet View on the View tab to switch between saved filters.")),o}function fo(e,t){return[...Bt(e,t),...Ut(e,t),...e.warnings]}var xo=[["title","Title"],["subject","Subject"],["creator","Author"],["keywords","Tags"],["description","Comments"]],uo=[["category","Category"],["contentStatus","Content status"],["company","Company"],["manager","Manager"],["hyperlinkBase","Hyperlink base"]],bo={xlsx:"Excel Workbook (.xlsx)",xlsm:"Excel Macro-Enabled Workbook (.xlsm)",xltx:"Excel Template (.xltx)",xltm:"Excel Macro-Enabled Template (.xltm)",xlam:"Excel Add-In (.xlam)",xls:"Excel 97-2003 Workbook (.xls)",xlsb:"Excel Binary Workbook (.xlsb)",csv:"CSV (Comma delimited)",ods:"OpenDocument Spreadsheet (.ods)",new:"New workbook"};function ho(e){let t=0,o=0;for(let a of e.sheets)for(let i of a.rows.values())for(let r of i.values())t++,r.formula&&o++;return{cells:t,formulas:o}}function Ft(e,t,o){let{doc:a,host:i,t:r}=e,n=a.createElement("div");n.className="xve-backstage-property-fields";for(let[c,s]of o){let l=a.createElement("input");l.type="text",l.value=t.properties[c]??"",l.readOnly=i.ctx.readOnly(),l.addEventListener("change",()=>i.setProperty(c,l.value)),n.append(R(e,r(s),l))}return n}function vo(e,t){let{doc:o,t:a}=e,i=o.createElement("div");i.className="xve-backstage-more-properties",i.id="xve-backstage-more-properties",i.hidden=!0,i.append(Ft(e,t,uo),po(e,t));let r=o.createElement("button");r.type="button",r.className="xve-backstage-link",r.setAttribute("aria-controls",i.id);let n=()=>{r.textContent=a(i.hidden?"Show all properties":"Show fewer properties"),r.setAttribute("aria-expanded",String(!i.hidden))};return r.addEventListener("click",()=>{i.hidden=!i.hidden,n()}),n(),[Ft(e,t,xo),i,r]}var go="file.encrypt";function mo(e){let{doc:t,host:o,t:a}=e;if(!o.setPassword||o.ctx.readOnly()||o.isHidden?.(go))return null;let i=o.passwordProtected?.()??!1,r=t.createElement("div");r.className="xve-backstage-actions";let n=E(e,a(i?"Change password":"Encrypt Workbook"),()=>{o.setPassword?.()});return r.append(n),i&&r.append(E(e,a("Remove password"),()=>o.removePassword?.())),X(e,a("Protect Workbook"),a(i?"Excel saves are encrypted with the password set for this workbook. CSV exports are not encrypted.":"Saving writes this workbook without a password. Set a password here to encrypt Excel saves."),r)}function wo(e,t){let{host:o,t:a}=e,{ctx:i}=o,r=de(t);if(!r.length)return;let n=i.session(),c=()=>n?.recoverWorksheetModules&&i.session()===n&&i.workbook()===t&&!i.readOnly()&&!t.structureLocked&&!i.isCollaborating?.()&&!i.collaborationActive?.(),s=E(e,a("Attach to blank sheets"),()=>{if(!c()||!n?.recoverWorksheetModules)return;let b=de(t);if(b.length!==r.length||b.some((u,f)=>u.id!==r[f]?.id)){Ht(e);return}try{let u=n.recoverWorksheetModules();if(i.session()!==n)return;i.setActiveSheet(u),o.close()}catch(u){i.toast(a(u instanceof Error?u.message:String(u)),"warning")}});s.disabled=!c();let l=a("Use Undo to restore deleted sheets and their data. Attaching VBA to blank sheets recovers only the code.");return X(e,a("Recover worksheet VBA"),`${l} (${r.map(b=>b.name).join(", ")})`,s)}function Ht(e){let{host:t,t:o,doc:a,content:i}=e,r=t.ctx.workbook(),n=t.saveState(),c=n==="dirty"?"Unsaved changes":n==="saved-local"?"Saved to this device":"Saved",s=k(e,t.fileName());s.classList.add("xve-backstage-title");let l=a.createElement("div");l.append(s,C(e,o(c),"xve-backstage-muted"),...qe(a,r?.signatures,t.ctx.locale()));let b=r?mo(e):null;b&&l.append(b);let u=r&&wo(e,r);u&&l.append(u),l.append(k(e,o("Inspect Workbook"),"h3"),C(e,o("Compatibility notes"),"xve-backstage-muted"),co(e,r?fo(r,o):[],o("No compatibility notes for this workbook.")));let f=a.createElement("aside");if(f.className="xve-backstage-properties",f.append(k(e,o("Properties"),"h3")),r){let{cells:x,formulas:p}=ho(r),d=r.sheets.reduce((w,g)=>w+(g.pivotTables?.length??0),0);l.append(k(e,o("Manage Workbook"),"h3"),Se(e,[["Sheets",String(r.sheets.length)],["Cells with content",String(x)],["Formulas",String(p)],["Defined names",String(r.definedNames.length)],["PivotTables",String(d)]]));let v=w=>w?new Date(w).toLocaleString(t.ctx.locale()):"-";f.append(...vo(e,r),Se(e,[["Format",I(t.fileName(),r)==="xla"?o("Excel 97-2003 Add-In (.xla)"):o(bo[Y(r)])],["Created",v(r.properties.created)],["Last modified",v(r.properties.modified)]]))}let h=a.createElement("div");h.className="xve-backstage-columns",h.append(l,f),i.replaceChildren(k(e,o("Info")),h)}var D=e=>e.replace(/[&<>"']/g,t=>`&#${t.charCodeAt(0)};`),J=e=>e?`${e.style==="double"?3:e.widthPx}px ${e.style} ${e.color}`:"none";function ko(e){let{font:t}=e,o=[`font-family:${pe(t.family.replace(/[;<>{}]/g,""))}`,`font-size:${t.sizePx}px`,`color:${t.color}`,`text-align:${e.hAlign==="centerContinuous"?"center":e.hAlign==="distributed"||e.hAlign==="fill"?"justify":e.hAlign}`,`vertical-align:${e.vAlign==="center"?"middle":e.vAlign==="top"?"top":"bottom"}`,`white-space:${e.wrap?"pre-wrap":"pre"}`,`border-top:${J(e.borders.top)}`,`border-right:${J(e.borders.right)}`,`border-bottom:${J(e.borders.bottom)}`,`border-left:${J(e.borders.left)}`];t.bold&&o.push("font-weight:700"),t.italic&&o.push("font-style:italic");let a=[t.underline?"underline":"",t.strike?"line-through":""].filter(Boolean);a.length&&o.push(`text-decoration:${a.join(" ")}`),e.indentPx&&o.push(`padding-left:${e.indentPx+2}px`);let i=e.fill;return i&&"background"in i?o.push(`background:${i.background}`):i&&"gradient"in i?o.push(`background:${i.gradient}`):i&&"pattern"in i&&o.push(`background:${i.fg}`),o.join(";")}function yo(e,t,o,a,i,r){let n=e.sheets[t],c=n.pageSetup??{},s=(c.firstPageNumber??1)+a-1,l=nt(c,a,s),b={page:s,pages:o.pages.length,sheet:n.name,file:(r.fileName??i).split(/[\\/]/).at(-1),...r.date?{date:r.date}:{},...r.locale?{locale:r.locale}:{},themeColors:e.theme.colors},u=(c.alignWithMargins===!1?.7:o.margins.left)*96,f=(c.alignWithMargins===!1?.7:o.margins.right)*96,h=1056/72*(c.scaleWithDoc===!1?1:o.scale),x=(p,d)=>{if(!d)return"";let v=st(d,b).sections,w=g=>v[g].map(({text:y,style:m,picture:A})=>{if(A){let N=gt(n,p,g,a,s),B=N?yt(e,N):void 0;if(!N||!B)return"";let{width:L,height:T}=St(N,c.scaleWithDoc===!1?1:o.scale);return`<img src="${D(B)}" alt="" style="width:${L}px;height:${T}px;vertical-align:top">`}let S=[m.font?`font-family:${pe(m.font.replace(/[;<>{}]/g,""))}`:"",m.size?`font-size:${m.size/11*h}px`:"",m.color?`color:${m.color}`:"",`font-weight:${m.bold?700:400}`,`font-style:${m.italic?"italic":"normal"}`,`text-decoration:${[m.underline||m.doubleUnderline?"underline":"",m.strike?"line-through":""].filter(Boolean).join(" ")||"none"}${m.doubleUnderline?";text-decoration-style:double":""}`,m.superscript?"vertical-align:super;font-size:smaller":"",m.subscript?"vertical-align:sub;font-size:smaller":""].filter(Boolean).join(";");return`<span style="${D(S)}">${D(y)}</span>`}).join("");return`<div class="xve-print-${p}" style="position:absolute;${p==="header"?"top":"bottom"}:${o.margins[p]*96}px;left:${u}px;right:${f}px;font-size:${h}px;display:flex;line-height:1.2">${["left","center","right"].map(g=>`<span style="width:33.333%;white-space:pre-wrap;text-align:${g};overflow:hidden">${w(g)}</span>`).join("")}</div>`};return x("header",l.header)+x("footer",l.footer)}function So(e,t,o,a={}){let i=e.sheets[t],r=it(i,{zoom:100}),n=a.headings??!!i.printOptions?.headings,c=a.gridLines??!!i.printOptions?.gridLines,s=vt(i.merges,o.rows,o.columns),l=i.tables.length?ht(e,i):void 0,b=`${n?'<col style="width:24px">':""}${o.columns.map(h=>`<col style="width:${r.colWidth(h)}px">`).join("")}`,u=n?`<tr style="height:24px"><th></th>${o.columns.map(h=>`<th>${ot({row:0,col:h}).replace(/\d+$/,"")}</th>`).join("")}</tr>`:"",f=o.rows.map(h=>{let x=o.columns.map(p=>{let d=s.at(h,p);if(d&&(h!==d.row||p!==d.col))return"";let v={row:d?.range.start.row??h,col:d?.range.start.col??p},w=l?.(v.row,v.col),g=rt(e,t,v.row,v.col,void 0,{merged:!!d,...a.printErrors&&{printErrors:!0},...w?{tableStyle:w}:{}}),y=ko(g);if(c)for(let m of["top","right","bottom","left"])g.borders[m]||(y+=`;border-${m}:1px solid #d9d9d9`);return`<td${`${d&&d.colspan>1?` colspan="${d.colspan}"`:""}${d&&d.rowspan>1?` rowspan="${d.rowspan}"`:""}`} style="${D(y)}">${D(g.text)}</td>`}).join("");return`<tr style="height:${r.rowHeight(h)}px">${n?`<th>${h+1}</th>`:""}${x}</tr>`}).join("");return`<table style="width:${o.width+(n?24:0)}px"><colgroup>${b}</colgroup><tbody>${u}${f}</tbody></table>`}function Eo(e,t,o,a={}){let i={date:new Date,...a},r=dt(e,t),n=e.sheets[t],c=r.pages.map(s=>{let l=n.printOptions?.headings?24:0,b=n.printOptions?.horizontalCentered?Math.max(0,(r.contentWidth-(s.width+l)*r.scale)/2):0,u=n.printOptions?.verticalCentered?Math.max(0,(r.contentHeight-(s.height+l)*r.scale)/2):0;return`<section class="xve-print-page" data-page="${s.number}" style="position:relative;width:${r.paperWidth}px;height:${r.paperHeight}px;padding:${r.margins.top}in ${r.margins.right}in ${r.margins.bottom}in ${r.margins.left}in">${yo(e,t,r,s.number,o,i)}<div class="xve-print-content" style="width:${r.contentWidth}px;height:${r.contentHeight}px"><div style="position:absolute;left:${b}px;top:${u}px;transform:scale(${r.scale});transform-origin:top left">${So(e,t,s,{printErrors:!0})}</div></div></section>`}).join("");return`<!doctype html><html><head><meta charset="utf-8"><title>${D(o)}</title><style>
@page{size:${r.paperWidth/96}in ${r.paperHeight/96}in;margin:0}
body{margin:0;background:#e8eaed;font-family:"Calibri","Carlito",sans-serif}.xve-print-page{box-sizing:border-box;background:white;margin:16px auto;box-shadow:0 1px 5px #0003;overflow:hidden;break-after:page}.xve-print-content{position:relative;overflow:hidden}
table{border-collapse:collapse;table-layout:fixed}td{overflow:hidden;padding:0 3px;box-sizing:border-box;line-height:1.2}th{box-sizing:border-box;font-size:12px;font-weight:400;color:#444;border:1px solid #ccc;overflow:hidden}
@media print{body{background:white}.xve-print-page{margin:0;box-shadow:none}.xve-print-page:last-child{break-after:auto}}
</style></head><body>${c}</body></html>`}var Co=6e4,Q=new WeakMap;function Lt(e,t,o){if(globalThis.heliumPrint)return void globalThis.heliumPrint(t);Q.get(e)?.();let a=e.createElement("iframe");a.setAttribute("aria-hidden","true"),a.tabIndex=-1,a.setAttribute("sandbox","allow-same-origin allow-modals"),a.style.cssText="position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden",e.body.append(a);let i=a.contentWindow,r=a.contentDocument;if(!i||!r){a.remove();return}r.open(),r.write(t),r.close();let n,c=()=>{n!==void 0&&clearTimeout(n),i.removeEventListener("afterprint",c),a.remove(),Q.get(e)===c&&Q.delete(e)};Q.set(e,c),i.addEventListener("afterprint",c),n=setTimeout(c,Co);let s=()=>setTimeout(()=>{if(a.isConnected)try{i.focus(),i.print()}catch(l){c(),console.error("xlsx-editor: printing failed",l)}},50);o?o(r).then(s):s()}async function Ao(e,t,o,a,i=[]){pt(t);let r=Eo(t,o,a);if(!i.length)return Lt(e,r);Lt(e,...(await import("./KNTSDL2W.js")).printWithFonts(r,i))}function Mt(e,t,o,a){let{doc:i}=e,r=i.createElement("button");r.type="button",r.className="xve-backstage-tile";let n=i.createElement("span");n.className="xve-backstage-tile-preview",a&&(n.dataset.template=a);let c=i.createElement("span");return c.textContent=t,r.append(n,c),r.setAttribute("aria-label",t),r.addEventListener("click",o),r}function Po(e){let{t,host:o,doc:a}=e,i=a.createElement("div");i.className="xve-backstage-tiles",i.append(Mt(e,t("Blank workbook"),F(e,"new")));for(let r of mt){let n=Mt(e,t(r.label),()=>{o.close(),o.newFromTemplate(r.id)},r.id);n.title=t(r.description),i.append(n)}e.content.replaceChildren(k(e,t("New")),i)}function To(e){let{t,host:o,doc:a}=e,i=a.createElement("input");i.type="text",i.value=o.fileName().replace(/\.[^.]+$/,"");let r=a.createElement("select"),n=o.ctx.workbook(),c=we(o.fileName(),n),s=I(o.fileName(),n),l=o.ctx.hasVbaEdits?.(),b=l&&c!=="xlam"?c==="xltm"||c==="xltx"?"xltm":"xlsm":c,u={ods:"OpenDocument Spreadsheet (*.ods)",fods:"Flat OpenDocument Spreadsheet (*.fods)",xlsm:"Excel Macro-Enabled Workbook (*.xlsm)",xltx:"Excel Template (*.xltx)",xltm:"Excel Macro-Enabled Template (*.xltm)",xlam:"Excel Add-In (*.xlam)",xlsx:"Excel Workbook (*.xlsx)"},f=l||V("",n,"workbook")==="xlsm",h=new Set([b,f?"xlsm":"xlsx",f?"xltm":"xltx","xlam","ods","fods"]);r.append(...[...h].map(p=>new Option(t(u[p]),p)),new Option(t("CSV UTF-8 (Comma delimited) (*.csv), current sheet only"),"csv")),(s==="xls"||s==="xla")&&(!l||n?.legacyVbaCopy&&n.vba?.trusted&&!O(n))&&r.append(new Option(t(s==="xla"?"Excel 97-2003 Add-In (.xla)":"Excel 97-2003 Workbook (.xls)"),s)),n?.format==="xlsb"&&!n.signatures&&!n.vba?.suspicious&&(!l||n.vba?.trusted&&!n.vba.signed&&!O(n))&&r.append(new Option(t("Excel Binary Workbook (.xlsb)"),"xlsb"));let x=()=>{let p=i.value.trim();if(!p)return;let d=r.value==="csv";F(e,d?"exportCsv":"saveAs",_(p,d?"csv":r.value))()};i.addEventListener("keydown",p=>{p.key==="Enter"&&x()}),e.content.replaceChildren(k(e,t("Save As")),C(e,t("Save a copy of this workbook to your device."),"xve-backstage-muted"),R(e,t("File name"),i),R(e,t("Format"),r),E(e,t("Save"),x))}function zo(e){let{t,host:o}=e,a=o.ctx.workbook(),i=o.ctx.activeSheet(),r=a?lt(a,i):void 0,n=!!a?.sheets[i]?.pageSetup?.printArea;e.content.replaceChildren(k(e,t("Print")),E(e,t("Print"),F(e,"print")),Se(e,[["Sheet",a?.sheets[i]?.name??"-"],[n?"Print area":"Used range",r?at(r):t("Empty sheet")]]),C(e,t("Browser printing includes page setup, manual breaks, leading print titles and header/footer fields. Drawings and unsupported formatting are preserved but not rendered."),"xve-backstage-muted"))}function No(e){let{t}=e;e.content.replaceChildren(k(e,t("Export")),X(e,t("Create a PDF"),t("Opens the print dialog; choose Save as PDF as the destination."),E(e,t("Create PDF"),F(e,"print"))),X(e,t("Save a copy as XLSX"),t("Download the workbook as an Excel .xlsx file."),E(e,t("Save a copy as XLSX"),F(e,"export"))),X(e,t("Export the current sheet as CSV"),t("Download the values of the current sheet as CSV UTF-8, as the cells display them."),E(e,t("Export as CSV"),F(e,"exportCsv"))))}function Oo(e){return{signInHeading:e("Sign in to {provider}"),signInText:e("Sign in to open and save your files in {provider}."),signIn:e("Sign in"),signOut:e("Sign out"),providers:e("Places"),recent:e("Recent"),myFiles:e("My files"),location:e("Location"),searchPlaceholder:e("Search files"),openLink:e("Open from a link"),openLinkPlaceholder:e("Paste a sharing link"),openLinkButton:e("Open"),files:e("Files"),name:e("Name"),modified:e("Modified"),size:e("Size"),loadMore:e("Load more"),loading:e("Loading"),empty:e("There are no files here."),emptySearch:e("No files match your search."),unsupported:e("This file cannot be opened here"),opening:e("Opening {name}"),openingPercent:e("Opening {name} ({percent}%)"),cancel:e("Cancel"),folder:e("Folder"),failed:e("Something went wrong.")}}var Wt=new WeakMap;function jt(e){let{t}=e;return[C(e,t("Open an Excel workbook (.xlsx, .xlsm, .xltx, .xltm, .xlam, .xlsb, .xls, .xla), an OpenDocument spreadsheet (.ods) or a CSV file from this device.")),E(e,t("Browse..."),F(e,"open")),C(e,t("Files are processed entirely in the browser."),"xve-backstage-muted")]}function $o(e){let{t,host:o,doc:a}=e,i=o.fileProviders?.()??[];if(!i.length){e.content.replaceChildren(k(e,t("Open")),...jt(e));return}De();let r=a.createElement("office-ui-open-places");r.providers=i,r.accept=["xlsx"],r.labels={...Oo(t),thisDevice:t("This device"),places:t("Places")},r.locale=o.options().locale,r.selected=Wt.get(o)??r.selected,r.addEventListener("office-open-place-change",n=>Wt.set(o,n.detail.place)),r.addEventListener("office-cloud-file-open",n=>{n.stopPropagation(),o.openCloudFile?.(n.detail.file)}),r.append(...jt(e)),e.content.replaceChildren(k(e,t("Open")),r)}function _o(e){let{t,host:o,doc:a}=e,i=(o.customization?.()??be).account,r;if(o.fileProviders?.().length&&(Be(),r=a.createElement("office-ui-connected-services"),r.providers=o.fileProviders?.()??[],r.labels=Ye(t)),!i){e.content.replaceChildren(k(e,t("Account")),...r?[r]:[]);return}He();let n=a.createElement("office-ui-account");n.hostProfile={name:i.name,...i.email?{email:i.email}:{},...i.organization?{organization:i.organization}:{},...i.avatarUrl?{avatarUrl:i.avatarUrl}:{},...i.manageUrl?{manageUrl:i.manageUrl}:{},...i.signOut?{canSignOut:!0}:{}},n.hostLabels={heading:t("Account"),manage:t("Manage Account"),signOut:t("Sign Out")},n.addEventListener("office-account-sign-out",()=>i.signOut?.()),r&&n.append(r),e.content.replaceChildren(n)}var Fo={off:"Not sharing.",connecting:"Connecting...",connected:"Connected.",disconnected:"Disconnected. Changes are kept and sent when the connection returns.",error:"The connection failed. Changes are kept and sent when the connection returns."};function Lo(e){let{t,doc:o}=e,a=e.host.share;if(!a){e.content.replaceChildren(k(e,t("Share")));return}let i=a.state(),r=C(e,t(i.status==="connected"&&!i.synced?"Joining the session...":Fo[i.status]),"xve-share-status");r.setAttribute("role","status");let n=[k(e,t("Share")),C(e,t("Edit this workbook together with other people. Everyone who joins the same session sees changes as they are made."))];if(i.active&&n.push(C(e,t("Session: {room}",{room:i.roomId??""}))),n.push(r),i.active){Ie();let s=o.createElement("office-ui-presence");s.className="xve-share-people",s.setAttribute("label",t("People in this session")),s.participants=Mo(i),n.push(s)}let c=E(e,t("Share with people"),()=>a.open());if(c.dataset.share="open",n.push(c),i.active){let s=E(e,t("Stop sharing"),()=>a.stop());s.dataset.share="stop",n.push(s)}n.push(C(e,t("Cell values, formulas, formats, sheets, rows, columns, merges and names are shared. Charts, pictures, comments, conditional formats, data validation, tables and page setup stay in this window."),"xve-backstage-muted"),C(e,t("Without a server set by the page, a session connects only windows and tabs of this browser. Nothing is uploaded."),"xve-backstage-muted")),e.content.replaceChildren(...n)}function Mo(e){return e.people.map(t=>({id:String(t.clientId),name:t.name,color:t.color,...t.self?{self:!0}:{}}))}var It=[["info","Info"],["new","New"],["open","Open"],["saveAs","Save As"],["print","Print"],["share","Share"],["export","Export"],["account","Account"]],Wo={info:Ht,new:Po,open:$o,saveAs:To,print:zo,share:Lo,export:No,account:_o};function Ua(e){let{ctx:t}=e,o=t.host.ownerDocument;Re();let a=o.createElement("office-ui-backstage");a.className="xve-backstage",a.setAttribute("part","backstage");let i=new Map;for(let[x]of It){let p=o.createElement("div");p.className="xve-backstage-content",p.dataset.backstagePage=x,p.hidden=!0,i.set(x,p),a.append(p)}let r=()=>e.customization?.()??be,n=()=>!!e.fileProviders?.().length||!!r().account,c=Qe(a,{context:x=>e.regionContext(x),pageClass:"xve-backstage-content",label:"[xlsx-editor]"}),s="info",l,b=0,u=x=>{s=x,Wo[x]({host:e,content:i.get(x),t:t.t,doc:o})},f=async x=>{let p=++b;if(!l)try{let{createExcelOptions:d}=await import("./HBBOHD23.js"),v=r();if(p!==b||!a.isConnected||v.fileHidden||v.backstagePages.has("options"))return;l=d(e),a.after(l.element)}catch(d){p===b&&a.isConnected&&t.toast(t.t(d instanceof Error?d.message:String(d)),"error");return}a.open&&a.close(),e.close(),l.show(x)};a.addEventListener("office-backstage-select",x=>{let p=x.detail.id;b++,!c.show(p)&&(p==="save"?(e.close(),e.fileCommand("save")):p==="close"?(e.close(),e.fileCommand("close")):p==="options"?f():i.has(p)&&u(p))}),a.addEventListener("office-backstage-close",x=>{x.detail.reason!=="api"&&e.close()});let h=()=>{a.setAttribute("label",t.t("File")),a.setAttribute("back-label",t.t("Back to workbook"));let x=(g,y,m)=>({id:g,label:t.t(y),...m?{group:m}:{}}),p=new Map(It),d=g=>x(g,p.get(g));c.setPages(r().extraPages);let v=r().backstagePages,w=!n();a.items=c.items([d("info"),d("new"),d("open"),x("save","Save"),d("saveAs"),d("print"),d("share"),d("export"),x("close","Close"),d("account"),x("options","Options","footer")].filter(g=>!v.has(g.id)&&!(w&&g.id==="account"))),l?.relocalize(),a.open&&u(s)};return h(),{element:a,open(x="info"){if(r().fileHidden)return;let p=r().backstagePages.has(x==="customize"?"options":x)||x==="account"&&!n()?"info":x;if(p==="options"||p==="customize")return f(p==="customize"?"ribbon":void 0);b++,u(p),a.show(p)},close(){b++,a.close()},get isOpen(){return a.open},relocalize:h,refresh(x){a.open&&s===x&&u(x)},applyCustomization(){r().fileHidden&&a.open&&(a.close(),e.close()),h(),c.refresh()},destroy(){b++,c.destroy()}}}function jo(e,t=!1){let o=ve(e);o.type="password",o.autocomplete=t?"new-password":"current-password";let a=ve(e);return a.type="password",a.autocomplete="new-password",At(e,{name:t?"encrypt-workbook":"open-password",heading:t?"Encrypt Workbook":"Password required",body:[he(e,"Password:",o),...t?[he(e,"Confirm password:",a)]:[]],opened:()=>o.focus(),submit:()=>o.value?t&&o.value!==a.value?ge(e,a,"Confirmation password is not identical."):o.value:ge(e,o,"Enter a password.")})}var Io=e=>e.replace(/^\//,"").toLowerCase(),Ro=[80,75,3,4],Do=e=>Ro.every((t,o)=>e[o]===t),Vt=e=>({...e.fileName===void 0?{}:{fileName:e.fileName},...e.password===void 0?{}:{password:e.password},...e.limits===void 0?{}:{limits:e.limits},...e.csv===void 0?{}:{csv:e.csv}});async function Bo(e,t={}){let o=e instanceof Uint8Array?e:new Uint8Array(e);if(t.password===void 0&&Do(o)){let i;try{i=await ft(o,t.limits?{limits:t.limits}:{})}catch{}let r=new Set([...i?.source?.parts.keys()??[]].map(Io));if(i&&!r.has("xl/workbook.bin"))return i}let{loadWorkbook:a}=await import("./PIQ5FXWY.js");return a(o,Vt(t))}var Uo={pageMs:250,pageWorkCap:25e7,startMs:1e4,readMs:6e4,calculateMs:1e4},Ho=5e3,Vo=3e4,Go=class{constructor(e){this.create=e}create;idle;idleTimer;started=new WeakSet;acquire(){clearTimeout(this.idleTimer);let e=this.idle;if(this.idle=void 0,e)return e;try{return this.create()}catch{return}}hasStarted(e){return this.started.has(e)}markStarted(e){this.started.add(e)}release(e){if(e.onmessage=t=>{t.data.kind==="ready"&&this.started.add(e)},e.onerror=null,this.idle)return e.terminate();this.idle=e,this.idleTimer=setTimeout(()=>{this.idle===e&&(this.idle=void 0,e.terminate())},Vo)}discard(e){e.onmessage=null,e.onerror=null,e.terminate()}};function Xo(e,t,o,a){return new Promise(i=>{let r=e.acquire();if(!r)return i({kind:"unavailable"});let n,c=(l,b=!1)=>{clearTimeout(n),b?e.discard(r):e.release(r),i(l)},s=l=>{clearTimeout(n),n=setTimeout(()=>c({kind:"stopped"},!0),l)};r.onmessage=l=>{let b=l.data;switch(b.kind){case"ready":return e.markStarted(r),s(a.readMs);case"read":return s(a.calculateMs+Ho);case"done":case"skipped":return c(b);case"stopped":return c({kind:"stopped"});case"error":return c({kind:"unavailable"},!0)}},r.onerror=l=>{l.preventDefault?.(),c({kind:"unavailable"},!0)},e.hasStarted(r)?s(a.readMs):n=setTimeout(()=>c({kind:"unavailable"},!0),a.startMs);try{let l=(t instanceof Uint8Array?t:new Uint8Array(t)).slice(),b={bytes:l.buffer,timeLimitMs:a.calculateMs,...Vt(o)};r.postMessage(b,[l.buffer])}catch{c({kind:"unavailable"},!0)}})}function ye(e,t){try{let{ran:o,stopped:a}=ut(e,t);return{workbook:e,calculated:o&&!a,calculationStopped:!!a}}catch(o){return console.error(o),{workbook:e,calculated:!1,calculationStopped:!1}}}function qo(e,t=Uo){let o=typeof Worker>"u"?void 0:()=>new Worker(new URL("./xlsx-open-worker.js",import.meta.url),{type:"module"}),a=o&&new Go(o),i={timeLimitMs:t.calculateMs};return async(r,n)=>{let c=performance.now(),s=await Bo(r,n);if(n.deferCalculation||!xt(s))return{workbook:s,calculated:!1,calculationStopped:!1};if(!a)return ye(s,i);let l=ye(s,{timeLimitMs:Math.max(t.pageMs,performance.now()-c),workCap:t.pageWorkCap});if(!l.calculationStopped)return l;let b=await Xo(a,r,n,t);switch(b.kind){case"done":return bt(s,b.cells),{workbook:s,calculated:!0,calculationStopped:!1};case"stopped":return{workbook:s,calculated:!1,calculationStopped:!0};default:return ye(s,i)}}}var Ko=Xe(async()=>{let{mergeWorkbookSnapshots:e}=await import("./GOO77O7J.js");return e}),Yo=e=>e instanceof Error?e:new Error(String(e)),Zo,Jo=()=>Zo??=qo(),Qo=(e,t)=>Jo()(e,t);function Gt(e,t){let o=Yo(t);return $(e.host,"workbook-error",{error:o,message:o.message}),e.shell?.toast(o.message,"error"),o}function Ae(e,t,o,a,i=!0,r=!1){let n=e.setWorkbook(t,{calculate:i});return e.openedEncrypted=r,e.fileName=o,a?.fileNameChanged(),a?.setSaveState("saved"),$(e.host,"workbook-change",{workbook:t}),n}async function q(e,t,o,a,i,r,n,c=!!r&&e.live.isPicked){let s=!!r,l=++e.loadGeneration,{fileGeneration:b}=e;n||e.live.host.loading(e);let u=e.limits&&{...e.limits},f=s&&(Ee(e)||Te(e)||H(e.workbook)||Nt(e.workbook)),h=!1,x,p=Et();e.loading=!0,e.requestRender();try{e.webfonts.prefetch(t);let d,v,w=!1,g=e.imageProvider!==void 0;for(;;)try{({workbook:v,calculationStopped:w}=await Qo(t,{deferCalculation:g,csv:p,...u===void 0?{}:{limits:u},...o?{fileName:o}:{},...d===void 0?{}:{password:d}}));break}catch(A){if(l!==e.loadGeneration)return;let{isOoxmlCryptoError:S}=await import("./PIQ5FXWY.js");if(n||!S(A)||A.code==="data-integrity"||!e.host.isConnected)throw A;if(A.code==="incorrect-password"&&e.ctx.toast(e.ctx.t(A.message),"warning"),d=await jo(e.ctx),d===void 0||l!==e.loadGeneration)return}if(l!==e.loadGeneration||(await Promise.all([e.webfonts.prepare(v),Me(e.hostFonts),kt(v)]),l!==e.loadGeneration))return;n||(e.startedNew=!1);let y=n?n(v,g):Ae(e,v,o||e.fileName||re,a,g,d!==void 0);if(v.format==="ods"&&v.hasBasicCatalog&&!v.vba&&e.workbook===v){let A=Uint8Array.from(t instanceof Uint8Array?t:new Uint8Array(t));e.vba.document({basic:"spreadsheet",bytes:()=>A})}if((w||y)&&e.shell?.toast(e.ctx.t("Formulas were not all recalculated on open because it took too long or needed too much memory. Some values shown are the saved ones; press F9 to recalculate."),"warning"),n)return;e.live.isPicked=c,i&&(e.fileStorage=i.storage,i.canEdit||(e.setFileReadOnly(!0),e.shell?.toast(e.ctx.t("This workbook is read-only because the file cannot be edited."),"info"))),v.warnings.length&&$(e.host,"workbook-warning",{warnings:[...v.warnings]});let m=[...Bt(v,e.ctx.t),...Ut(v,e.ctx.t)];m[0]&&e.shell?.toast(m[0],"info"),h=d===void 0,x={workbook:v,fileName:e.fileName},s&&(e.dirty.set(!0),a?.setSaveState("dirty"))}catch(d){if(l!==e.loadGeneration)return;throw n&&et(d)?d:Gt(e,d)}finally{l===e.loadGeneration&&(e.loading=!1,!n&&e.fileGeneration===b&&e.live.host.loading(),e.requestRender(),o&&h&&e.recovery?.opened({name:o,original:t instanceof Uint8Array?t:new Uint8Array(t),protectOriginal:f||s&&Ee(e),restore:(d,v)=>q(e,d,o,a,i,v)},r),x&&e.workbook===x.workbook&&$(e.host,"workbook-load",{workbook:x.workbook,fileName:x.fileName,sheetCount:x.workbook.sheets.length}))}}async function ea(e,t,o){let{revision:a,workbook:i}=e,r=()=>W({open:e.host.isConnected&&!!i&&e.workbook===i,readOnly:e.readOnly,shared:e.collab.busy||!!e.collab.wanted,changed:e.revision!==a||!!e.ctx.grid()?.isEditing()});if(r(),e.loading)throw new Error("Wait for the workbook to finish loading.");let n=!1;await q(e,t,void 0,o,void 0,void 0,(c,s)=>(r(),n=!0,oa(e,i,c,s,o))),W({open:n})}async function ta(e,{bytes:t,fileName:o},a){W({open:e.host.isConnected,shared:e.collab.busy||!!e.collab.wanted});let{fileGeneration:i,fileStorage:r}=e;await q(e,t,o,a,r&&{storage:r,canEdit:!0}),W({open:e.fileGeneration!==i})}function oa(e,t,o,a,i){let r=t.sheets[e.activeSheet]?.name,{active:n,anchor:c,ranges:s}=e.selection.get(),l=H(t)||Te(e)||!!t.vba?.hasProject&&!o.vba?.hasProject;Tt(t,o);let b=o.sheets.findIndex(f=>f.name===r&&f.state==="visible");b>=0&&(o.activeSheet=b);let u=e.setWorkbook(o,{calculate:a,sameFile:!0});return l&&e.recovery?.protect(),b>=0?e.selection.set({sheet:b,active:n,anchor:c,ranges:s}):$(e.host,"sheet-change",{index:e.activeSheet,name:o.sheets[e.activeSheet]?.name??""}),i?.setSaveState("dirty"),$(e.host,"workbook-change",{workbook:o}),u}var te=e=>e.dirty.dirty||ne(e);function oe(e,t){let o=e.ctx.t;return le({title:o("Unsaved changes"),message:o(t),confirmLabel:o("Discard"),cancelLabel:o("Cancel"),tone:"danger",host:e.host})}async function Ha(e,t,o,a){return te(e)&&!await oe(e,"Discard unsaved changes and open another workbook?")?!1:(a?.(),await q(e,t.bytes,t.fileName,o,t),e.fileStorage===t.storage)}function aa(e,t){e.loadGeneration++;let o=`${wt(e.ctx.t)}1`;Ae(e,tt({sheets:[o]}),re,t)}function ra(e,t,o){e.loadGeneration++;let a=fe(t,e.ctx.t);Ae(e,a,Xt(e,t),o)}async function ia(e,t,o){if(e.customization.commands.has(Jt.new))return;let a=o&&(()=>na(e,o));if(!me(e.host,"new",void 0,a)||te(e)&&!await oe(e,"Discard unsaved changes and start a new workbook?"))return;e.collab.busy&&e.shell?.toast(e.ctx.t("Sharing stopped because another workbook was opened.")),e.collab.stop();let i=e.startedNew;e.startedNew=!0;try{o?ra(e,o,t):aa(e,t)}catch(r){throw e.startedNew=i,r}}var Xt=(e,t)=>_(e.ctx.t(t==="todo"?"To-do list":t==="budget"?"Monthly budget":"Invoice"),"xlsx");async function na(e,t){let o=fe(t,e.ctx.t);return{fileName:Xt(e,t),bytes:await ce(o)}}function Pe(e){let t=e.workbook;if(!t)throw new Error("No workbook is open");let o=e.ctx.grid();if(o?.isEditing()&&!o.commitEdit())throw new Error(e.ctx.t("Finish or cancel the current cell edit before saving."));if(e.workbook!==t)throw new Error("The workbook changed during save.");return e.session?.calculation?.finish(),t}async function qt(e,t="xlsx",o,a){return Kt(e,Pe(e),t,o,a)}function sa(e,t){let o=e.ctx.t("PivotTables left out of the file because their definition is not valid: {names}. Their cells were saved.",{names:t.slice(0,5).join(", ")+(t.length>5?", \u2026":"")});e.shell?.toast(o,"warning")}async function la(e,t,o,a=!1,i=r=>{a||sa(e,r)}){let r=U(t),n=e.vba.saveCheckpoint();if(O(t))throw new Error(e.ctx.t("Restore the removed sheets with Undo or recover their VBA under File > Info before saving."));let c=!e.vba.hasProjectChanges&&ct(t).length>0,s=await ce(t,{...o&&{packageKind:o},onPivotsLeftOut:i,...!c&&{saveVba:l=>e.vba.save(l,a)}});if(n(),e.workbook!==t||r!==U(t)||O(t))throw new Error("The workbook changed during save.");return s}var ie=new WeakMap;async function Kt(e,t,o,a,i,r){if(o==="xlsx"){let s=e.savePassword,l=await la(e,t,a),b=e.vba.extensionOf(l)??V("",t,a),u=l;if(s!==void 0){let f=U(t),h=e.vba.saveCheckpoint(),{encryptOoxmlPackage:x}=await import("./V7RREFK4.js");if(u=await x(l,s),h(),f!==U(t)||O(t))throw new Error("The worksheet bindings changed while encrypting the workbook.")}if(e.workbook!==t||s!==e.savePassword)throw new Error("The workbook changed during save.");return ie.set(u,b),u}let n=e.activeSheet,{saveWorkbook:c}=await import("./PIQ5FXWY.js");return c(t,o,{sheetIndex:n,...o==="ods"||o==="fods"?{ods:{...r&&{basicModules:r},onLoss:i??(()=>e.shell?.toast(e.ctx.t("Some workbook features could not be preserved in the .ods copy."),"info"))}}:{}})}var Rt=e=>V(e,void 0)==="ods"?"ods":"xlsx";function Ee(e){return K(e.workbook)||e.vba.hasProjectChanges||e.savePassword!==void 0||e.openedEncrypted}function Te(e){return!!e.workbook?.signatures||e.vba.removesSignature}function da(e){return e.ctx.t("Saving these changes will remove digital signatures from the copy.")}function Yt(e){return!Ee(e)&&we(e.fileName,e.workbook)==="ods"?"ods":"xlsx"}async function Va(e){let t=e.workbook,o=e.fileName,a=Yt(e),i=await qt(e,a);if(e.workbook!==t)throw new Error("The workbook changed during save.");return $t(i,_(o,ie.get(i)??ze(e,a)))}var ze=(e,t,o)=>t==="ods"?"ods":e.vba.savedExtension??V("",e.workbook,o);function ca(e){let t=j(e);if(t==="xlam")return"addin";if(t==="xltx"||t==="xltm")return"template";if(t==="xlsx"||t==="xlsm")return"workbook"}var ee=new WeakMap,ne=e=>ee.get(e)?.file===e.fileGeneration;function Ne(e){let t={file:e.fileGeneration};return ee.set(e,t),()=>{ee.get(e)===t&&ee.delete(e)}}function ae(e,t){let o=e.ctx.t;return le({title:o("Save As"),message:t,confirmLabel:o("Save"),cancelLabel:o("Cancel"),tone:"danger",host:e.host})}function pa(e){return e.ctx.t("This copy will have no password. Anyone with the copy can open it. Set a password under File > Info to save an encrypted Excel workbook.")}function Oe(e,t){let o=[],a=e.ctx.t;return e.recovery?.requiresCopy&&o.push(a("Save the recovered workbook separately to keep the original file.")),(t==="xlsx"?e.openedEncrypted&&e.savePassword===void 0:e.openedEncrypted||e.savePassword!==void 0)&&o.push(pa(e)),Te(e)&&o.push(da(e)),t==="xlsx"?H(e.workbook)&&o.push(a("Some macro content cannot be saved safely. Keep the original file.")):(K(e.workbook)||e.vba.hasProjectChanges||t==="csv"&&e.workbook?.requiresMacroCopy)&&o.push(a(t==="ods"?"An .ods copy cannot keep Excel add-ins or macros. Save a copy and keep the original open?":"A CSV copy keeps only the current sheet\u2019s values. It cannot keep Excel add-ins or macros.")),o}function Zt(e,t,o){return o==="ods"&&(K(e.workbook)||e.vba.hasProjectChanges)?t.join(`

`):[...t,e.ctx.t("Save a separate copy and keep the original open?")].join(`

`)}function G(e,t,o){for(let a of Oe(e,t))if(!o.includes(a))throw new Error(a)}async function Dt(e,t,o){if(ne(e))return;let a=e.workbook,i=Oe(e,o),r=Ne(e);try{if(i.length&&!await ae(e,Zt(e,i,o))||e.workbook!==a)return;let n=await qt(e,o);if(e.workbook!==a)return;G(e,o,i);let c=o==="csv"?"csv":ie.get(n)??ze(e,"xlsx"),s=_(t??e.fileName,c);(i.length||a&&ke(a))&&s.toLowerCase()===e.fileName.toLowerCase()&&(s=e.ctx.t("Copy of {name}",{name:s})),Z(e.host.ownerDocument,n,s),o==="csv"&&(a?.sheets.length??0)>1&&e.shell?.toast(e.ctx.t("Only the current sheet was saved as CSV."),"info")}finally{r()}}async function fa(e,t){let o=e.workbook,a=o?.format;if(!o||a!=="xls"&&a!=="xlsb")return;let i=I(e.fileName,o);if(!i||j(t)!==i)return;let r=e.savePassword,n=(a==="xlsb"||o.legacyVbaCopy)&&e.vba.hasProjectChanges?e.vba.binaryProjectEdit("excel"):void 0,c=!1,s=()=>c=!0,l=()=>!c&&o.format===a&&e.workbook===o&&I(e.fileName,o)===i&&(n?n.current()&&o.vba?.trusted&&!O(o):!e.vba.hasProjectChanges)&&e.savePassword===r&&(a==="xlsb"?!e.openedEncrypted||r!==void 0:!e.openedEncrypted&&r===void 0),b=()=>new Error(e.ctx.t("These edits cannot be saved in the original {format} format. Save a converted copy and keep the original file.",{format:`.${i}`}));if(!l())throw b();let u=Ne(e);try{let f=a==="xls"?e.ctx.t(n?"Save an {format} copy with the edited VBA project and supported cell values? Changed text loses rich formatting. Recalculate formulas in Excel.":"Save an {format} copy with the original macros and supported cell values? Changed text loses rich formatting. Recalculate formulas in Excel.",{format:`.${i}`}):n?e.ctx.t("Save an .xlsb copy with the edited VBA project and supported edits to cells and workbook settings? Recalculate formulas in Excel."):e.ctx.t("Save an .xlsb copy with the original macros and supported edits to cells and workbook settings? Recalculate formulas in Excel.");if(!await ae(e,f)||!l()||Pe(e)!==o||!l())return;e.host.addEventListener("workbook-change",s);let{saveWorkbook:h}=await import("./PIQ5FXWY.js");if(!l())throw b();let x=await h(o,a,{...r!==void 0&&{password:r},...n&&(a==="xls"?{xlsProject:n.project}:{xlsbProject:n.project})}).catch(()=>{throw b()});if(!l())throw b();let p=_(t,i);p.toLowerCase()===e.fileName.toLowerCase()&&(p=e.ctx.t("Copy of {name}",{name:p})),Z(e.host.ownerDocument,x,p)}finally{e.host.removeEventListener("workbook-change",s),u()}}function Ga(e,t,o){return Ce(e,t,o?"saveAs":"save",o,!0)}async function Ce(e,t,o="save",a=e.fileName,i=!1){if(ne(e))return;if(o==="saveAs"&&j(a)===I(e.fileName,e.workbook))return fa(e,a);let r,n=e.workbook,c=e.fileGeneration,s=()=>e.fileGeneration===c,l=n&&Y(n),b=!i&&o==="saveAs"?ca(a):void 0,u=o==="saveAs"?Rt(a):Yt(e),f=o==="saveAs"&&u==="ods"&&j(a)==="fods",h=S=>f?S.replaceAll(".ods",".fods"):S,x=Oe(e,u),p=x.length>0,d=a,v=i||e.customization.commands.has("file.save")?void 0:e.fileStorage??e.storage,w=!1,g=()=>w=!0,y,m=!1,A=Ne(e);try{if(p&&(!await ae(e,h(Zt(e,x,u)))||e.workbook!==n))return;let S=!i&&o==="saveAs"&&u==="ods"&&!f&&l==="ods"&&n?.hasBasicCatalog?await e.vba.chooseBasicCopy():void 0;if(S===!1||e.workbook!==n)return;S&&(p=!0,G(e,u,x));let N=Pe(e);if(!i&&!p&&u==="xlsx"){let P=await e.vba.beginWorkbookSave(o==="saveAs");if(P===!1||e.workbook!==n)return;y=P,G(e,u,x)}r=e.recovery?.saveAcknowledgement(),t?.setSaveState("saving"),e.host.addEventListener("workbook-change",g);let B=l==="ods"&&!!N.warnings.length,L=await Kt(e,N,f?"fods":u,b,()=>{B=!0},S?.basicModules);if(!s())return;if(S&&!S.current()){t?.setSaveState(e.dirty.dirty?"dirty":"saved");return}if(G(e,u,x),u==="ods"&&!p&&B){let P=await ae(e,h(e.ctx.t("Some workbook features cannot be preserved in .ods. Save a separate copy and keep the original open?")));if(!s())return;if(!P){t?.setSaveState(e.dirty.dirty?"dirty":"saved");return}p=!0}G(e,u,x),p||=f;let T=f?"fods":ie.get(L)??ze(e,u,b);d=_(d,T);let $e=ke(N);(p||$e)&&d.toLowerCase()===e.fileName.toLowerCase()&&(d=e.ctx.t("Copy of {name}",{name:d}));let _e=p||$e||e.startedNew?"saveAs":Ve(e.fileName,d,o);if(v){let P=await Je({storage:await e.recovery?.savingTo(v)??v,bytes:L,meta:{...Ge(d,_e,Ot(d)),...p?{keepOriginal:!0}:{},merge:Ko,onProgress:z=>{s()&&t?.setSaveState("saving",Ue(z,se=>e.ctx.t(se)))}},host:e.host,locale:()=>e.locale,isEdited:()=>!s()||w||!!e.ctx.grid()?.isEditing(),showCombined:async z=>{let se=y;y=void 0,await se?.(!0),W({open:s(),changed:w}),await((e.vba.hasProjectChanges?void 0:e.live.session)?.show(z)??ea(e,z.bytes,t)),w=!1},openLatest:z=>ta(e,z,t),noticeAfter:()=>e.vbaNotices});if(P.isReopened)return e.live.saved(!1,v);d=P.fileName,p||=P.keepOriginal}else Z(e.host.ownerDocument,L,d);m=!0,v&&s()&&!p&&(e.recovery?.stored(L),e.live.saved(_e==="saveAs",v));let M=s()&&!p?e.workbook:void 0;if(M&&v&&(e.startedNew=!1),M&&!i&&Pt(M,u),M&&b&&(T==="xlsx"||T==="xlsm"||T==="xltx"||T==="xltm"||T==="xlam")&&zt(M,T),M&&!i&&d!==e.fileName){e.fileName=d,t?.fileNameChanged();let P=Rt(d),z=j(d);(z==="xlsx"||z==="ods")&&(l==="xls"||l==="xlsb"||l==="csv"||l==="ods"&&P==="ods")&&e.shell?.toast(e.ctx.t(P==="ods"?"Saved as an OpenDocument Spreadsheet (.ods): {name}. Some features of the original format may differ.":"Saved as an Excel Workbook (.xlsx): {name}. Some features of the original format may differ.",{name:d}),"info")}}catch(S){throw s()&&t?.setSaveState(e.dirty.dirty?"dirty":"saved"),S}finally{try{y&&e.workbook===n&&await y(m)}finally{e.host.removeEventListener("workbook-change",g),A()}}if(s()){if(p||i){t?.setSaveState(e.dirty.dirty?"dirty":"saved");return}if(w)return t?.setSaveState("dirty");r?.(d),e.dirty.set(!1),t?.setSaveState(v?"saved":"saved-local")}}var Jt={new:"file.new",open:"file.open",save:"file.save",saveAs:"file.save-as",export:"file.export",exportCsv:"file.export-csv",print:"file.print",share:"file.share",close:"file.close"};async function Xa(e,t,o,a={}){if(e.customization.commands.has(Jt[t]))return;if(t==="save"||t==="saveAs"){let r=e.live.session?.saving;if(r&&await r,ne(e))return}let{chrome:i}=a;if(!(t!=="new"&&!me(e.host,t,o)))try{switch(t){case"new":return await ia(e,i);case"open":{let r=await Ke({mayLose:()=>te(e),version:()=>`${e.fileGeneration}/${e.revision}`,ask:()=>oe(e,"Discard unsaved changes and open another workbook?")});if(!r)return;let n=e.storage,c=!n?.open,s=n?.open?await n.open().then(l=>l&&{bytes:l.bytes,name:l.fileName}):await _t(e.host.shadowRoot??e.host);s&&await r()&&await q(e,s.bytes,s.name,i,void 0,void 0,void 0,c);return}case"save":return await Ce(e,i);case"saveAs":{let r=(o??"").trim();return r?await Ce(e,i,"saveAs",r):a.openBackstage?.("saveAs")}case"export":return await Dt(e,o,"xlsx");case"exportCsv":return await Dt(e,o,"csv");case"share":return a.openShare?.();case"close":{let r=e.workbook;if(!await e.vba.beforeWorkbookClose()||e.workbook!==r||te(e)&&!await oe(e,"Discard unsaved changes and close this workbook?")||e.workbook!==r)return;e.loadGeneration++,e.setWorkbook(void 0),e.startedNew=!1,e.fileName=re,i?.fileNameChanged(),i?.setSaveState("saved"),e.requestRender();return}case"print":return e.workbook?Ao(e.host.ownerDocument,e.workbook,e.activeSheet,e.fileName,await e.hostFonts.printFonts()):void 0}}catch(r){Ze(r)||Gt(e,r)}}export{Ia as a,so as b,re as c,lo as d,Ra as e,Da as f,Ba as g,go as h,So as i,Eo as j,Lt as k,Mo as l,Ua as m,jo as n,Uo as o,Ko as p,Qo as q,Gt as r,q as s,ea as t,oa as u,Ha as v,aa as w,ia as x,qt as y,sa as z,la as A,Te as B,Yt as C,Va as D,ne as E,Ne as F,Oe as G,Ga as H,Xa as I};
