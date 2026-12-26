import{g as Ne}from"./5GTGOBVZ.js";import{a as je,b as We}from"./3OQFGJRT.js";import{a as Ze,b as I,c as Qe,d as fe}from"./EBWVXZ5P.js";import{a as Ve,b as Ge,c as de,d as Ye,e as Xe}from"./ECGCJ4CA.js";import{a as Je,b as et,d as tt}from"./F3MP6TSY.js";import{a as it}from"./CDODOKMW.js";import{a as ot}from"./BNNNULPK.js";import{a as j}from"./S6F7JOTM.js";import{a as L}from"./RPR7ZH5A.js";import{a as Be,b as Ke}from"./Q6VGMOLT.js";import{b as at}from"./NAXEJWNC.js";import{b as X}from"./OIBSWRPS.js";import{a as he}from"./A555YMRM.js";import{a as z,b as K,c as h,e as S,f as $,g as Fe,i as A}from"./FBGSPIGU.js";import{b as Ie,e as He}from"./HU464D36.js";import{a as rt,b as st}from"./ST4WPYEG.js";import{a as G,b as Y}from"./N5SNRTWR.js";import{a as x}from"./6HHLV4FI.js";import{a as U}from"./BX7G5MD2.js";import{a as ue}from"./PUJLB4HF.js";import{c as pe,d as Z,e as Q,f as be,o as ve,q as H,r as nt}from"./VOP7JMGX.js";import{c as B,e as P}from"./252U5K2W.js";import{Aa as De,Ca as Pe,Da as qe,b as Te,ga as ne,sa as Le,ya as Oe}from"./DFOGDVMX.js";import{b as s,f as C,i as R}from"./CAEKGVM4.js";import{d as Ue,j as le,k as ce}from"./WENDPTJH.js";import{A as Me,L as Re,M as V}from"./H6J24WIQ.js";import{Ya as _e}from"./SB5ZWZ7K.js";var _t=`/* Switch metrics are tokens so a host (a title bar) can size it: --office-switch-width, -height,
 * -border-width, -knob-size, -knob-offset, -knob-travel, -track, -track-on, -thumb, -thumb-on. */
:host {
	--_w: var(--office-switch-width);
	--_h: var(--office-switch-height);
	--_b: var(--office-switch-border-width);
	--_k: var(--office-switch-knob-size);
	--_o: var(--office-switch-knob-offset);
	display: inline-block;
	box-sizing: border-box;
	position: relative;
	width: var(--_w);
	height: var(--_h);
	flex: none;
	border: var(--_b) solid var(--office-switch-border);
	border-radius: var(--office-radius-full);
	background: var(--office-switch-track);
	cursor: pointer;
	vertical-align: middle;
	touch-action: manipulation;
	transition: background-color var(--office-duration);
}
.knob {
	display: block;
	position: absolute;
	top: calc((var(--_h) - 2 * var(--_b) - var(--_k)) / 2);
	left: var(--_o);
	width: var(--_k);
	height: var(--_k);
	border-radius: 50%;
	background: var(--office-switch-thumb);
	box-shadow: var(--office-shadow-sm);
	transition: transform var(--office-duration);
}
:host([checked]) {
	border-color: var(--office-switch-track-on);
	background: var(--office-switch-track-on);
}
:host([checked]) .knob {
	transform: translateX(
		var(--office-switch-knob-travel, calc(var(--_w) - var(--_k) - 2 * var(--_o) - 2 * var(--_b)))
	);
	background: var(--office-switch-thumb-on);
}
:host(:focus-visible) {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
:host([disabled]) {
	opacity: 0.5;
	cursor: not-allowed;
}
svg {
	display: none;
}

@media (pointer: coarse), (max-width: 767px) {
	:host {
		--_w: var(--office-switch-width-touch);
		--_h: var(--office-switch-height-touch);
		--_k: var(--office-switch-knob-size-touch);
	}
}
@media (forced-colors: active) {
	:host {
		border-color: CanvasText;
		background: Canvas;
		forced-color-adjust: none;
	}
	.knob {
		background: CanvasText;
	}
	:host([checked]) {
		border-color: Highlight;
		background: Highlight;
	}
	:host([checked]) .knob {
		background: HighlightText;
	}
}
`,Ut=class extends Ve{static styles=S(_t);semantics="switch";render(){return s`${this.renderCheck()}<span class="knob" part="knob"></span>`}},ge=z("office-ui-switch",()=>Ut),It=`:host {
	display: block;
}
:host([hidden]) {
	display: none;
}
button {
	box-sizing: border-box;
	display: flex;
	align-items: center;
	gap: var(--office-space-2);
	width: 100%;
	min-height: var(--office-target-size);
	padding: 0 var(--office-space-2-5) 0 var(--office-space-2);
	border: 0;
	border-radius: var(--office-radius-sm);
	background: transparent;
	color: inherit;
	font: inherit;
	font-size: var(--office-font-size-sm);
	text-align: start;
	cursor: pointer;
}
button:hover:not(:disabled),
button:focus-visible {
	background: var(--office-surface);
	outline: none;
}
button:disabled {
	cursor: not-allowed;
}
button:disabled:not([aria-describedby]),
button:disabled[aria-describedby] #label,
button:disabled[aria-describedby] .check,
button:disabled[aria-describedby] svg {
	opacity: 0.5;
}
#description {
	display: block;
	max-inline-size: 32ch;
	padding-block-end: var(--office-space-1);
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-xs);
	white-space: normal;
}
.check {
	width: var(--office-icon-size);
	text-align: center;
}
svg {
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	flex: none;
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
svg:not([data-painted]) {
	visibility: hidden;
}

@media (forced-colors: active) {
	button:focus-visible {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
	}
}
`,ct=class extends A{static shadowRootOptions={...R.shadowRootOptions,delegatesFocus:!0};static styles=S(It);static properties={label:{type:String},icon:{type:String},command:{type:String},description:{type:String},checked:{type:String},disabled:$};static get observedAttributes(){return[...super.observedAttributes,"title"]}constructor(){super(),this.label="",this.icon=null,this.command=null,this.description=null,this.checked=null,this.disabled=!1}attributeChangedCallback(e,t,i){super.attributeChangedCallback(e,t,i),e==="title"&&this.requestUpdate()}focus(e){this.renderRoot.querySelector("button")?.focus(e)}onClick(){!h(this.disabled)&&this.command&&this.fire("office-command",{command:this.command})}render(){let e=this.checked!==null,t=e&&this.checked!=="false";return s`
			<button
				type="button"
				tabindex="-1"
				role=${e?"menuitemcheckbox":"menuitem"}
				aria-checked=${x(e?String(t):void 0)}
				aria-labelledby=${x(this.description?"label":void 0)}
				aria-describedby=${x(this.description?"description":void 0)}
				title=${this.getAttribute("title")??""}
				?disabled=${h(this.disabled)}
				@click=${this.onClick}
			>
				<span class="check" aria-hidden="true">${t?"\u2713":""}</span>${L(this.icon)}<span>
					<span id="label">${this.label}</span>${this.description?s`<span id="description">${this.description}</span>`:""}
				</span>
			</button>
		`}},dt=z("office-ui-menu-item",()=>ct),Ht=`:host {
	display: inline-flex;
	vertical-align: middle;
}
:host([submenu]) {
	display: flex;
}
:host([submenu]) .wrap {
	width: 100%;
}
:host([submenu]) .main {
	flex: 1;
	justify-content: flex-start;
	padding-left: var(--office-space-6);
}
.wrap {
	display: inline-flex;
	align-items: stretch;
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
}
:host([variant='stacked']) .wrap {
	flex-direction: column;
}
button {
	box-sizing: border-box;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: var(--office-space-1);
	min-width: var(--office-target-size);
	min-height: var(--office-target-size);
	padding: 0 var(--office-space-1-5);
	border: 0;
	border-radius: var(--office-radius);
	background: transparent;
	color: var(--office-foreground);
	font: inherit;
	font-size: var(--office-font-size-sm);
	cursor: pointer;
	white-space: nowrap;
}
:host([variant='stacked']) .main {
	flex-direction: column;
	padding: var(--office-space-1) var(--office-space-1-5) 0;
}
/* WCAG 2.5.8: the stacked caret is a minimum-size target. Its face keeps the icon height, as in Office;
   the rest is a clear border that hangs below the control, so nothing moves. */
:host([variant='stacked']) .caret {
	/* The WCAG minimum target is the control height. */
	--_hang: calc(var(--office-control-height) - var(--office-icon-size-md));
	min-height: calc(var(--office-icon-size-md) + var(--_hang));
	margin-bottom: calc(-1 * var(--_hang));
	padding: 0 var(--office-space-1-5) var(--office-space-0);
	border-bottom: var(--_hang) solid transparent;
	background-clip: padding-box;
}
:host([variant='stacked']) .caret:is(:hover, [aria-expanded='true']) {
	background-clip: padding-box;
}
:host([variant='stacked']:not([command])) .main {
	padding-bottom: 0;
}
.wrap:hover:not(.disabled) {
	border-color: var(--office-border);
}
button:hover:not(:disabled) {
	background: var(--office-surface);
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
button:disabled {
	opacity: 0.5;
	cursor: not-allowed;
}
button[aria-expanded='true'] {
	background: var(--office-surface);
}
.caret svg {
	width: var(--office-icon-size-sm);
	height: var(--office-icon-size-sm);
}
svg {
	width: var(--office-icon-size-ml);
	height: var(--office-icon-size-ml);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
svg:not([data-painted]) {
	display: none;
}
.panel {
	position: fixed;
	inset: auto;
	margin: 0;
	min-width: var(--office-menu-min-width);
	padding: var(--office-space-1);
	box-sizing: border-box;
	background: var(--office-background);
	color: var(--office-foreground);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--_office-look-menu-radius, var(--office-radius));
	box-shadow: var(--_office-look-menu-shadow, var(--office-shadow));
}
.panel[hidden] {
	display: none;
}

@media (forced-colors: active) {
	button {
		color: ButtonText;
	}
	button:disabled {
		color: GrayText;
	}
	.panel {
		border-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
}
`;function lt(e){for(let t=e.parentElement;t;t=t.parentElement)if(t instanceof ft)return t}var ft=class J extends A{static styles=S(Ht);static properties={label:{type:String},icon:{type:String},command:{type:String,reflect:!0},keyshortcuts:{type:String},disabled:$,mainDisabled:{attribute:"main-disabled",...$},submenu:$,iconOnly:{attribute:"icon-only",...$},open:{state:!0}};outside;static get observedAttributes(){return[...super.observedAttributes,"title"]}constructor(){super(),this.label="",this.icon=null,this.command=null,this.keyshortcuts=null,this.disabled=!1,this.mainDisabled=!1,this.submenu=!1,this.iconOnly=!1,this.open=!1,this.addEventListener("office-command",t=>{t.target!==this&&this.hide(!0)})}attributeChangedCallback(t,i,o){super.attributeChangedCallback(t,i,o),t==="title"&&this.requestUpdate()}disconnectedCallback(){super.disconnectedCallback(),this.hide(!1)}get panel(){return this.renderRoot.querySelector(".panel")}get split(){return this.command!==null}get nativePopover(){return typeof(this.panel??HTMLElement.prototype).showPopover=="function"}items(){return[...this.querySelectorAll("*")].filter(t=>(t instanceof ct||t instanceof J&&h(t.submenu)||t.hasAttribute("data-menu-item"))&&!h(t.disabled)&&!t.hidden&&lt(t)===this)}focus(t){this.renderRoot.querySelector(this.split&&h(this.mainDisabled)?".caret":".main")?.focus(t)}toggle(){if(h(this.submenu)){this.show(0);return}this.open?this.hide(!0):this.show(0)}show(t){if(h(this.disabled))return;if(this.open){this.items()[t]?.focus();return}this.fire("office-menu-open",{});let i=lt(this);for(let n of i?.items()??[])n!==this&&n instanceof J&&n.hide(!1);let o=this.panel,a=this.renderRoot.querySelector(".wrap");if(!o||!a)return;let r=a.getBoundingClientRect();o.style.left=`${Math.round(r.left)}px`,o.style.top=`${Math.round(r.bottom+2)}px`,o.hasAttribute("popover")?o.showPopover?.():(this.outside=n=>{n.composedPath().includes(this)||this.hide(!1)},this.ownerDocument.addEventListener("pointerdown",this.outside,!0)),this.open=!0,this.place(o,r),this.items()[t]?.focus()}place(t,i){let o=this.ownerDocument.defaultView,a=t.offsetWidth,r=t.offsetHeight;if(!o||!a)return;let n=o.innerWidth-a-4;if(h(this.submenu)){t.style.left=`${Math.round(Math.max(4,Math.min(i.right+2+a>o.innerWidth?i.left-a-2:i.right+2,Math.max(4,n))))}px`,t.style.top=`${Math.round(Math.max(4,Math.min(i.top,o.innerHeight-r-4)))}px`;return}let d=i.left>n?Math.max(4,i.right-a):i.left,u=i.bottom+2+r>o.innerHeight&&i.top-r-2>0?i.top-r-2:i.bottom+2;t.style.left=`${Math.round(Math.min(d,Math.max(4,n)))}px`,t.style.top=`${Math.round(u)}px`}hide(t){if(!this.open)return;let i=this.panel;if(i?.hasAttribute("popover"))try{i.hidePopover?.()}catch{}this.closed(),t&&this.renderRoot.querySelector(this.split?".caret":".main")?.focus()}closed(){for(let t of this.items())t instanceof J&&t.hide(!1);this.outside&&this.ownerDocument.removeEventListener("pointerdown",this.outside,!0),this.outside=void 0,this.open=!1}onMain(){h(this.disabled)||this.split&&h(this.mainDisabled)||(this.command?this.fire("office-command",{command:this.command}):this.toggle())}onTriggerKey(t){(t.key==="ArrowDown"||h(this.submenu)&&t.key==="ArrowRight")&&!h(this.disabled)&&(t.preventDefault(),t.stopPropagation(),this.show(0))}onMenuKey(t){let i=this.items(),o=i.findIndex(r=>r===t.target||r.contains(t.target)),a=r=>{t.preventDefault(),t.stopPropagation(),i[(r+i.length)%i.length]?.focus()};t.key==="ArrowDown"?a(o+1):t.key==="ArrowUp"?a(o-1):t.key==="Home"?a(0):t.key==="End"?a(i.length-1):t.key==="Escape"||h(this.submenu)&&t.key==="ArrowLeft"?(t.preventDefault(),t.stopPropagation(),this.hide(!0)):t.key==="Tab"&&this.hide(!1)}willUpdate(){h(this.disabled)&&this.hide(!1)}render(){let{label:t,split:i,open:o}=this,a=h(this.iconOnly),r=h(this.disabled),n=this.getAttribute("title")??t,d=this.nativePopover;return s`
			<div class="wrap ${r?"disabled":""}">
				<button
					class="main"
					part="button"
					type="button"
					title=${n}
					aria-label=${x(a?t:void 0)}
					aria-keyshortcuts=${x(this.keyshortcuts||void 0)}
					aria-haspopup=${x(i?void 0:"menu")}
					role=${x(h(this.submenu)?"menuitem":void 0)}
					tabindex=${h(this.submenu)?-1:0}
					aria-expanded=${x(i?void 0:String(o))}
					?disabled=${r||i&&h(this.mainDisabled)}
					@click=${this.onMain}
					@keydown=${this.onTriggerKey}
					@pointerenter=${()=>h(this.submenu)&&this.show(-1)}
					>${L(this.icon)}<span class="text" ?hidden=${a}>${t}</span></button
				>
				<!-- Without a split command the caret is decoration on one control, not a second button. -->
				<button
					class="caret"
					part="caret"
					type="button"
					title=${i?`${t} options`:n}
					aria-label=${x(i?`${t} options`:void 0)}
					aria-hidden=${x(i?void 0:"true")}
					aria-haspopup="menu"
					aria-expanded=${String(o)}
					tabindex=${i?0:-1}
					?disabled=${r}
					@click=${()=>!r&&this.toggle()}
					@keydown=${this.onTriggerKey}
					>${L(h(this.submenu)?"chevronRight":"chevronDown","chevron")}</button
				>
			</div>
			<div
				class="panel"
				role="menu"
				popover=${x(d?"auto":void 0)}
				?hidden=${!d&&!o}
				@toggle=${u=>u.newState==="closed"&&this.closed()}
				@keydown=${this.onMenuKey}
			>
				<slot></slot>
			</div>
		`}},ht=z("office-ui-menu-button",()=>ft);var Ft=`:host {
	display: inline-flex;
	align-items: center;
}
ul {
	display: flex;
	margin: 0;
	padding: 0;
	list-style: none;
}
li {
	margin-inline-start: calc(-1 * var(--office-space-1-5));
}
li:first-child {
	margin-inline-start: 0;
}
button,
.more {
	box-sizing: border-box;
	display: inline-grid;
	place-items: center;
	width: var(--office-target-size);
	height: var(--office-target-size);
	padding: 0;
	border-radius: 50%;
	border: var(--office-border-width-thick) solid var(--office-avatar-color);
	background: var(--office-surface);
	color: var(--office-foreground);
	font: 600 var(--office-font-size-xs) var(--office-font);
	cursor: pointer;
}
.more {
	cursor: default;
	border-color: var(--office-border);
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
	z-index: 1;
}
button[data-status='idle'] {
	opacity: 0.7;
}
button[data-status='away'] {
	opacity: 0.45;
	border-style: dashed;
}
@media (forced-colors: active) {
	button,
	.more {
		border-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	button:focus-visible {
		outline-color: Highlight;
	}
}
`;var ee=e=>{let t=e.trim().split(/\s+/).filter(Boolean);if(t.length===0)return"?";let i=[...t[0]??""][0]??"?",o=t.length>1?[...t[t.length-1]??""][0]??"":"";return(i+o).toUpperCase()},Nt=class extends A{static styles=S(Ft);static properties={max:{type:String},label:{type:String}};people=[];constructor(){super(),this.max=null,this.label=null}get participants(){return this.people}set participants(e){this.people=[...e].sort((t,i)=>+!!i.self-+!!t.self),this.requestUpdate("participants")}get visible(){let e=Number(this.max??4);return Number.isFinite(e)&&e>=1?Math.floor(e):4}willUpdate(){this.setAttribute("role","group"),this.setAttribute("aria-label",this.label??`${this.people.length} collaborators`)}person(e){let t=e.status&&e.status!=="active"?`, ${e.status}`:"";return s`<li>
			<button
				type="button"
				data-id=${e.id}
				data-status=${e.status??"active"}
				style=${e.color?`--office-avatar-color:${e.color}`:""}
				aria-label="${e.name}${e.self?" (you)":""}${t}"
				title=${e.name}
				@click=${()=>this.fire("office-presence-select",{id:e.id})}
				>${ee(e.name)}</button
			>
		</li>`}render(){let e=this.people.slice(0,this.visible),t=this.people.length-e.length,i=this.people.slice(e.length).map(o=>o.name).join(", ");return s`<ul role="list">
			${e.map(o=>this.person(o))}
			${t>0?s`<li>
							<span class="more" title=${i} aria-label="${t} more: ${i}"
								>+${t}</span
							>
						</li>`:""}
		</ul>`}},gr=z("office-ui-presence",()=>Nt);var Bt=`:host {
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	overflow-y: auto;
	max-height: 70%;
	pointer-events: none;
}
:host([hidden]) {
	display: none !important;
}
[hidden] {
	display: none !important;
}
svg {
	flex: none;
	width: var(--office-icon-size);
	height: var(--office-icon-size);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
.header,
.toast,
.overflow {
	pointer-events: auto;
}
.header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 0 var(--office-space-1);
	color: var(--office-muted-foreground);
	font: 600 var(--office-font-size-xs)/1.4 var(--office-font);
}
.toast {
	box-sizing: border-box;
	display: flex;
	flex-wrap: wrap;
	align-items: flex-start;
	gap: var(--office-space-2);
	padding: var(--office-space-2) var(--office-space-2-5);
	margin-top: var(--office-space-2);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-md);
	background: var(--office-popover);
	color: var(--office-foreground);
	box-shadow: var(--office-shadow-lg);
	font: var(--office-font-size-sm)/1.4 var(--office-font);
}
.toast svg {
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	margin-top: var(--office-space-px);
}
.toast[data-severity='warning'] svg {
	color: var(--office-warning);
}
.toast[data-severity='info'] svg {
	color: var(--office-info);
}
.message {
	flex: 1;
	min-width: 0;
	margin: 0;
	overflow-wrap: anywhere;
}
/* Under the message, on its own row. */
details {
	flex-basis: 100%;
	min-width: 0;
	margin: 0 0 0 calc(var(--office-icon-size-md) + var(--office-space-2));
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-xs);
}
summary {
	cursor: pointer;
	color: var(--office-foreground);
}
summary:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
details ul {
	max-height: 12em;
	overflow-y: auto;
	margin: var(--office-space-1) 0 0;
	padding-inline-start: var(--office-space-4);
}
.overflow {
	margin: var(--office-space-2) 0 0;
	text-align: center;
	color: var(--office-muted-foreground);
	font: var(--office-font-size-xs) var(--office-font);
}
button {
	box-sizing: border-box;
	flex: none;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: var(--office-control-height);
	min-height: var(--office-control-height);
	padding: var(--office-space-0) var(--office-space-1);
	border: 0;
	border-radius: var(--office-radius);
	background: transparent;
	color: var(--office-muted-foreground);
	font: inherit;
	cursor: pointer;
	touch-action: manipulation;
}
button:hover {
	background: var(--office-surface);
	color: var(--office-foreground);
}
.dismiss-all {
	font-weight: 500;
	text-decoration: underline;
	text-underline-offset: var(--office-space-0);
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
@media (pointer: coarse) {
	button {
		min-width: var(--office-target-size-touch);
		min-height: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	.toast {
		border-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	.toast svg,
	button {
		color: ButtonText;
	}
	button:hover {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
	}
	button:focus-visible {
		outline-color: Highlight;
	}
}
`,Kt=5,jt=class extends A{static requestEvent="office-toasts-request";static testIdPrefix="office-toast";static styles=S(Bt);model={toasts:[]};get state(){return this.model}set state(e){this.model=e,this.requestUpdate("state")}willUpdate(e){let{testIdPrefix:t}=this.constructor;this.setAttribute("data-testid",`${t}s`),this.toggleAttribute("hidden",this.model.toasts.length===0)}render(){let{requestEvent:e,testIdPrefix:t}=this.constructor,i=this.model,o=i.toasts.slice(0,Kt),a=(i.overflowCount??0)+i.toasts.length-o.length,r=i.labels??{};return s`
			<div>
				<div class="header">
					<span>${r.title??"Compatibility"}</span>
					<button
						type="button"
						class="dismiss-all"
						data-testid="${t}s-dismiss-all"
						@click=${()=>this.fire(e,{id:"dismissAll"})}
						>${r.dismissAll??"Dismiss all"}</button
					>
				</div>
				${o.map(n=>s`<div
							class="toast"
							role="status"
							data-testid=${t}
							data-code=${x(n.code)}
							data-severity=${n.severity}
						>
							${L(n.severity==="warning"?"warning":"info","icon")}
							<p class="message">${n.message}</p>
							<button
								type="button"
								data-testid="${t}-dismiss"
								aria-label=${r.dismiss??"Dismiss"}
								@click=${()=>this.fire(e,{id:"dismiss",toastId:n.id})}
								>${L("close","icon")}</button
							>
							${n.details?.length?s`<details data-testid="${t}-details">
											<summary>${r.details??"Details"}</summary>
											<ul>
												${n.details.map(d=>s`<li>${d}</li>`)}
											</ul>
										</details>`:""}
						</div>`)}
				${a>0?s`<p class="overflow">+${a}</p>`:""}
			</div>
		`}},Wt=z("office-ui-toasts",()=>jt),Vt=`:host {
	position: fixed;
	z-index: 1100;
	display: block;
}
:host([hidden]) {
	display: none !important;
}
.toolbar {
	box-sizing: border-box;
	display: flex;
	align-items: center;
	gap: var(--office-space-0);
	padding: var(--office-space-1);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius);
	background: var(--office-popover);
	box-shadow: var(--office-shadow-lg);
	font: var(--office-font-size-xs)/1.2 var(--office-font);
}
button {
	box-sizing: border-box;
	min-height: var(--office-control-height);
	padding: var(--office-space-1) var(--office-space-2);
	border: 0;
	border-radius: var(--office-radius);
	background: transparent;
	color: var(--office-foreground);
	font: inherit;
	white-space: nowrap;
	cursor: pointer;
	touch-action: manipulation;
}
button:hover {
	background: var(--office-surface);
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
@media (pointer: coarse) {
	button {
		min-height: var(--office-target-size-touch);
		min-width: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	.toolbar {
		border-color: CanvasText;
		background: Canvas;
	}
	button {
		color: ButtonText;
	}
	button:hover {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
	}
	button:focus-visible {
		outline-color: Highlight;
	}
}
`,Gt=class extends A{static requestEvent="office-paste-options-request";static dismissEvent="office-paste-options-dismiss";static testIdPrefix="office-paste-options";static styles=S(Vt);model={left:0,top:0,options:[]};get state(){return this.model}set state(e){this.model=e,this.requestUpdate("state")}disarm;dismiss(){this.fire(this.constructor.dismissEvent,void 0)}connectedCallback(){super.connectedCallback();let e=this.ownerDocument.defaultView;if(!e)return;let t=o=>{let a=this.renderRoot.querySelector(".toolbar");a&&o.composedPath().includes(a)&&(!(o instanceof KeyboardEvent)||o.key!=="Escape")||this.dismiss()},i=e.setTimeout(()=>{e.addEventListener("pointerdown",t,!0),e.addEventListener("keydown",t,!0)},0);this.disarm=()=>{e.clearTimeout(i),e.removeEventListener("pointerdown",t,!0),e.removeEventListener("keydown",t,!0)}}disconnectedCallback(){super.disconnectedCallback(),this.disarm?.(),this.disarm=void 0}choose(e){this.fire(this.constructor.requestEvent,{format:e.id}),this.dismiss()}willUpdate(){let{left:e,top:t}=this.model;this.hostWrite(()=>{this.style.left=`calc(${e}px + ${P("--office-space-1")})`,this.style.top=`calc(${t}px + ${P("--office-space-1")})`})}render(){return s`
			<div
				class="toolbar"
				role="toolbar"
				tabindex="-1"
				aria-label=${this.model.label??"Paste Options"}
				@mousedown=${e=>e.stopPropagation()}
			>
				${U(this.model.options,e=>e.id,e=>s`<button
							type="button"
							data-format=${e.id}
							title=${e.label}
							@click=${()=>this.choose(e)}
							>${e.label}</button
						>`)}
			</div>
		`}},Yt=z("office-ui-paste-options",()=>Gt),Xt=`:host {
	display: block;
	flex: none;
}
:host([hidden]) {
	display: none !important;
}
[hidden] {
	display: none !important;
}
svg {
	flex: none;
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
	color: var(--office-notice-accent);
}
.banner {
	box-sizing: border-box;
	display: flex;
	align-items: center;
	gap: var(--office-space-3);
	padding: var(--office-space-1-5) var(--office-space-4);
	border-bottom: var(--office-border-width) solid var(--office-notice-border);
	background: var(--office-notice-background);
	color: var(--office-notice-foreground);
	font: var(--office-font-size-sm)/1.4 var(--office-font);
}
.text {
	flex: 1 1 auto;
	min-width: 0;
	margin: 0;
}
.form {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--office-space-2);
}
.sr-only {
	position: absolute;
	width: var(--office-space-px);
	height: var(--office-space-px);
	margin: calc(-1 * var(--office-space-px));
	padding: 0;
	overflow: hidden;
	clip: rect(0, 0, 0, 0);
	white-space: nowrap;
	border: 0;
}
button,
input {
	font: inherit;
}
button {
	box-sizing: border-box;
	flex: none;
	min-height: var(--office-control-height);
	padding: var(--office-space-1) var(--office-space-3);
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	color: inherit;
	font-weight: 500;
	cursor: pointer;
	touch-action: manipulation;
}
button.primary {
	border-color: color-mix(in srgb, var(--office-notice-accent) 50%, transparent);
}
button:hover {
	background: color-mix(in srgb, var(--office-notice-accent) 15%, transparent);
}
button:disabled {
	opacity: 0.6;
	cursor: not-allowed;
}
button:focus-visible,
input:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
input {
	box-sizing: border-box;
	min-height: var(--office-control-height);
	padding: var(--office-space-1) var(--office-space-2);
	border: var(--office-border-width) solid
		color-mix(in srgb, var(--office-notice-accent) 40%, transparent);
	border-radius: var(--office-radius);
	background: var(--office-background);
	color: var(--office-foreground);
}
.error {
	flex: none;
	color: var(--office-danger);
}
@media (pointer: coarse) {
	button,
	input {
		min-height: var(--office-target-size-touch);
		min-width: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	.banner {
		border-bottom-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	svg,
	.error {
		color: CanvasText;
	}
	button,
	input {
		border-color: ButtonText;
		color: ButtonText;
		background: ButtonFace;
	}
	button:focus-visible,
	input:focus-visible {
		outline-color: Highlight;
	}
}
`,Zt=class extends A{static requestEvent="office-read-only-request";static testIdPrefix="office-readonly";static styles=S(Xt);model={kind:null,message:""};get state(){return this.model}set state(e){this.model=e,this.requestUpdate("state")}promptWasOpen=!1;send(e){this.fire(this.constructor.requestEvent,e)}get input(){return this.renderRoot.querySelector("input")}onSubmit(e){e.preventDefault(),this.send({id:"submitPassword",password:this.input?.value??""})}willUpdate(){let{testIdPrefix:e}=this.constructor;this.setAttribute("data-testid",`${e}-banner`),this.model.kind?this.setAttribute("data-kind",this.model.kind):this.removeAttribute("data-kind")}updated(e){let t=this.model.passwordPromptOpen===!0;t&&!this.promptWasOpen?this.input?.focus():!t&&this.promptWasOpen&&this.input&&(this.input.value=""),this.promptWasOpen=t}render(){let{testIdPrefix:e}=this.constructor,t=this.model,i=t.labels??{},o=t.passwordPromptOpen===!0,a=t.passwordError??null;return s`
			<div class="banner" role="status" part="banner">
				${L("lock","icon")}
				<p class="text"
					><strong>${i.title??"Read-only recommended"}</strong>: <span>${t.message}</span></p
				>
				<button
					type="button"
					class="primary"
					data-testid="${e}-edit-anyway"
					?hidden=${o}
					@click=${()=>this.send({id:"editAnyway"})}
					>${i.editAnyway??"Edit anyway"}</button
				>
				<button
					type="button"
					data-testid="${e}-dismiss"
					?hidden=${o}
					@click=${()=>this.send({id:"dismiss"})}
					>${i.dismiss??"Dismiss"}</button
				>
				<form
					class="form"
					data-testid="${e}-password-form"
					?hidden=${!o}
					@submit=${this.onSubmit}
				>
					<label class="sr-only" for="password">${i.passwordLabel??"Password"}</label>
					<input
						id="password"
						type="password"
						autocomplete="off"
						data-testid="${e}-password-input"
						placeholder=${i.passwordPlaceholder??"Password"}
						aria-invalid=${String(a!==null)}
						aria-describedby=${x(a?"error":void 0)}
						?disabled=${t.checkingPassword===!0}
					/>
					<button
						type="submit"
						class="primary"
						data-testid="${e}-unlock"
						?disabled=${t.checkingPassword===!0}
						>${i.unlock??"Unlock"}</button
					>
					<button
						type="button"
						data-testid="${e}-password-cancel"
						@click=${()=>this.send({id:"cancelPassword"})}
						>${i.cancel??"Cancel"}</button
					>
					<span
						class="error"
						id="error"
						role="alert"
						data-testid="${e}-password-error"
						?hidden=${a===null}
						>${a??""}</span
					>
				</form>
			</div>
		`}},Qt=z("office-ui-read-only-banner",()=>Zt),Jt=`:host {
	display: inline-flex;
	flex: none;
	min-width: 0;
	--signature-accent: var(--office-warning);
}
:host([variant='notice']),
:host([variant='panel']) {
	display: block;
}
:host([data-state='verified']) {
	--signature-accent: var(--office-accent);
}
:host([data-state='invalid']) {
	--signature-accent: var(--office-danger);
}
:host([data-state='unsupported']) {
	--signature-accent: var(--office-muted-foreground);
}
:host([hidden]) {
	display: none !important;
}
.icon {
	flex: none;
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
	color: var(--signature-accent);
}
p,
h3,
ul {
	margin: 0;
}
button {
	box-sizing: border-box;
	font: inherit;
	color: inherit;
	cursor: pointer;
	touch-action: manipulation;
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
.badge {
	display: inline-flex;
	align-items: center;
	gap: var(--office-space-1);
	min-height: var(--office-target-size);
	padding: 0 var(--office-space-1);
	border: 0;
	border-radius: var(--office-radius-sm);
	background: transparent;
	white-space: nowrap;
}
button.badge:hover {
	background: var(--office-background);
}
/* Read by assistive technology only: the heading the interactive badge carries as its name. */
.hidden-text {
	position: absolute;
	width: var(--office-space-px);
	height: var(--office-space-px);
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}
.notice {
	box-sizing: border-box;
	display: flex;
	align-items: center;
	gap: var(--office-space-3);
	padding: var(--office-space-1-5) var(--office-space-4);
	border-bottom: var(--office-border-width) solid var(--office-notice-border);
	background: var(--office-notice-background);
	color: var(--office-notice-foreground);
	font: var(--office-font-size-sm)/1.4 var(--office-font);
}
.notice .text {
	flex: 1 1 auto;
	min-width: 0;
}
.notice button {
	flex: none;
	min-height: var(--office-control-height);
	padding: var(--office-space-1) var(--office-space-3);
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	font-weight: 500;
}
.notice .view {
	border-color: color-mix(in srgb, var(--office-notice-accent) 50%, transparent);
}
.notice .dismiss {
	padding: var(--office-space-1);
}
.notice .dismiss .icon {
	color: inherit;
}
.notice button:hover {
	background: color-mix(in srgb, var(--office-notice-accent) 15%, transparent);
}
.panel {
	display: grid;
	gap: var(--office-space-2);
	font: var(--office-font-size-sm)/1.4 var(--office-font);
	color: var(--office-foreground);
}
.heading {
	font-size: var(--office-font-size-md);
	font-weight: 600;
}
.state {
	display: flex;
	align-items: center;
	gap: var(--office-space-2);
}
.description,
.removed,
.caption {
	color: var(--office-muted-foreground);
}
.entries {
	display: grid;
	gap: var(--office-space-2);
	padding: 0;
	list-style: none;
}
.entry {
	display: flex;
	align-items: flex-start;
	gap: var(--office-space-2);
	padding: var(--office-space-2);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius);
}
.entry-state {
	font-weight: 600;
}
@media (pointer: coarse) {
	.badge,
	.notice button {
		min-height: var(--office-target-size-touch);
		min-width: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	.notice {
		border-bottom-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	.icon {
		color: CanvasText;
	}
	.description,
	.removed,
	.caption {
		color: CanvasText;
	}
	.entry {
		border-color: CanvasText;
	}
	button {
		color: ButtonText;
	}
	button:focus-visible {
		outline-color: Highlight;
	}
}
`,ei="M6 7.5a4 4 0 1 0 8 0 4 4 0 1 0-8 0M7.6 10.8 6.5 17l3.5-2 3.5 2-1.1-6.2",ti=(e,t)=>{let i=e?Date.parse(e):Number.NaN;if(Number.isFinite(i))try{return new Intl.DateTimeFormat(t,{dateStyle:"medium",timeStyle:"short"}).format(i)}catch{return new Date(i).toISOString()}},ii=class extends A{static activateEvent="office-signature-activate";static dismissEvent="office-signature-dismiss";static styles=S(Jt);static properties={summary:{attribute:!1},locale:{type:String},variant:{type:String,reflect:!0},noActivate:{attribute:"no-activate",...$}};constructor(){super(),Ke("signature")||Be("signature",ei),this.summary=void 0,this.locale="en",this.variant="badge",this.noActivate=!1}willUpdate(){let e=this.summary?.state??"unsigned";this.setAttribute("data-state",e),this.toggleAttribute("hidden",e==="unsigned")}send(e){this.fire(this.constructor[e],{state:this.summary?.state??"unsigned"})}entry(e){let t=le(this.locale),i=_e.signerDisplayName(e.signer),o=ti(e.signingTime,this.locale),a=ce(e.state,this.locale);return s`<li class="entry" data-state=${e.state}
			>${L("signature","icon")}<div
				><p class="entry-state">${a?.label??""}</p>${i?s`<p
								><span class="caption">${t.signer}</span>
								<span class="signer">${i}</span></p
							>`:C}${o?s`<p><span class="caption">${t.signedAt}</span> <span>${o}</span></p>`:C}</div
			></li
		>`}render(){let e=this.summary,t=e?ce(e.state,this.locale):void 0;if(!e||!t)return C;let i=le(this.locale);return this.variant==="notice"?s`<div class="notice" role="status" part="notice"
				>${L("signature","icon")}<p class="text"
					><strong class="label">${t.label}</strong>
					<span class="description">${t.description} ${i.removedOnSave}</span></p
				>${this.noActivate?C:s`<button type="button" class="view" @click=${()=>this.send("activateEvent")}
								>${i.view}</button
							>`}<button
					type="button"
					class="dismiss"
					title=${i.dismiss}
					aria-label=${i.dismiss}
					@click=${()=>this.send("dismissEvent")}
					>${L("close","icon")}</button
				></div
			>`:this.variant==="panel"?s`<section class="panel" part="panel" aria-label=${i.heading}
				><h3 class="heading">${i.heading}</h3
				><p class="state"
					>${L("signature","icon")}<strong class="label">${t.label}</strong></p
				><p class="description">${t.description}</p>${e.signatures.length?s`<ul class="entries"
								>${e.signatures.map(o=>this.entry(o))}</ul
							>`:C}<p class="removed">${i.removedOnSave}</p></section
			>`:this.noActivate?s`<span class="badge" part="badge" title=${t.description}
				>${L("signature","icon")}<span class="hidden-text">${i.heading}: </span
				><span class="label">${t.label}</span></span
			>`:s`<button
			type="button"
			class="badge"
			part="badge"
			title=${t.description}
			aria-label=${`${i.heading}: ${t.label}`}
			@click=${()=>this.send("activateEvent")}
			>${L("signature","icon")}<span class="label">${t.label}</span></button
		>`}},oi=z("office-ui-signature-status",()=>ii),ai=`:host {
	display: block;
	flex: none;
}
:host([hidden]) {
	display: none !important;
}
svg {
	flex: none;
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
.icon {
	color: var(--office-notice-accent);
}
.bar {
	box-sizing: border-box;
	display: flex;
	align-items: center;
	gap: var(--office-space-3);
	padding: var(--office-space-1-5) var(--office-space-4);
	border-bottom: var(--office-border-width) solid var(--office-notice-border);
	background: var(--office-notice-background);
	color: var(--office-notice-foreground);
	font: var(--office-font-size-sm)/1.4 var(--office-font);
}
:host([data-kind='risk']) .bar {
	border-bottom-color: color-mix(in srgb, var(--office-danger) 40%, transparent);
	background: color-mix(in srgb, var(--office-danger) 12%, var(--office-background));
	color: var(--office-foreground);
}
:host([data-kind='risk']) .icon {
	color: var(--office-danger);
}
.text {
	flex: 1 1 auto;
	min-width: 0;
	margin: 0;
	display: flex;
	flex-wrap: wrap;
	column-gap: var(--office-space-3);
}
button {
	box-sizing: border-box;
	flex: none;
	min-height: var(--office-control-height);
	padding: var(--office-space-1) var(--office-space-3);
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	color: inherit;
	font: inherit;
	font-weight: 500;
	cursor: pointer;
	touch-action: manipulation;
}
button.action {
	border-color: color-mix(in srgb, var(--office-notice-accent) 50%, transparent);
	background: var(--office-background);
	color: var(--office-foreground);
}
button.close {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	padding: var(--office-space-1);
	min-width: var(--office-control-height);
}
button:hover {
	background: color-mix(in srgb, var(--office-notice-accent) 15%, transparent);
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
/* A phone: the message and the close button on the first row, the actions on a row of their own. */
@media (max-width: 36rem) {
	.bar {
		flex-wrap: wrap;
		row-gap: var(--office-space-2);
	}
	.text {
		flex: 1 1
			calc(
				100% - var(--office-icon-size-md) - var(--office-target-size-touch) - 2 *
					var(--office-space-3)
			);
	}
	button.close {
		order: 1;
	}
	::slotted(*),
	button.action {
		order: 2;
	}
}
@media (pointer: coarse) {
	button {
		min-height: var(--office-target-size-touch);
		min-width: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	.bar {
		border-bottom-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	.icon {
		color: CanvasText;
	}
	button {
		border-color: ButtonText;
		color: ButtonText;
		background: ButtonFace;
	}
	button:focus-visible {
		outline-color: Highlight;
	}
}
`,ri=class extends A{static requestEvent="office-message-bar-request";static testIdPrefix="office-message-bar";static styles=S(ai);model={kind:"info",title:"",message:""};get state(){return this.model}set state(e){this.model=e,this.requestUpdate("state")}send(e){this.fire(this.constructor.requestEvent,e)}willUpdate(){let{testIdPrefix:e}=this.constructor;this.setAttribute("data-testid",`${e}-bar`),this.setAttribute("data-kind",this.model.kind)}render(){let{testIdPrefix:e}=this.constructor,t=this.model;return s`
			<div class="bar" role="status" part="bar">
				${L(t.kind==="info"?"help":"shield","icon")}
				<p class="text"
					>${t.title?s`<strong>${t.title}</strong>`:""}<span>${t.message}</span></p
				><slot></slot>
				${t.actionLabel?s`<button
								type="button"
								class="action"
								data-testid="${e}-action"
								@click=${()=>this.send({id:"action"})}
								>${t.actionLabel}</button
							>`:""}
				<button
					type="button"
					class="close"
					data-testid="${e}-close"
					aria-label=${t.closeLabel??"Close"}
					title=${t.closeLabel??"Close"}
					@click=${()=>this.send({id:"close"})}
					>${L("close","close-icon")}</button
				>
			</div>
		`}},si=z("office-ui-message-bar",()=>ri),ni=`:host {
	display: block;
}
label {
	display: flex;
	align-items: center;
	gap: var(--office-space-1);
	min-height: var(--office-ribbon-row-height);
	padding: 0 var(--office-space-1);
	color: var(--office-foreground);
	font: inherit;
	font-size: var(--office-font-size-sm);
	white-space: nowrap;
	cursor: pointer;
}
:host([disabled]) label {
	color: var(--office-muted-foreground);
	cursor: not-allowed;
}

@media (pointer: coarse), (max-width: 767px) {
	label {
		min-height: var(--office-target-size-touch);
		font-size: var(--office-font-size-sm);
	}
}
`,li=class extends A{static requestEvent="office-toggle";static idAttribute="command";static detailKey="command";static checkboxTag="office-ui-checkbox";static styles=S(ni);static properties={label:{type:String},checked:$,disabled:$};static get observedAttributes(){return[...super.observedAttributes,"title","aria-description"]}constructor(){super(),this.label="",this.checked=!1,this.disabled=!1}attributeChangedCallback(e,t,i){super.attributeChangedCallback(e,t,i),(e==="title"||e==="aria-description")&&this.requestUpdate()}onLabelClick(e){e.preventDefault();let t=this.renderRoot.querySelector('[part="checkbox"]');e.target!==t&&t?.click()}onChange(e){e.stopPropagation();let t=e.target,i=t.checked;t.checked=h(this.checked);let{requestEvent:o,idAttribute:a,detailKey:r}=this.constructor,n=this.getAttribute(a);!h(this.disabled)&&n&&this.fire(o,{[r]:n,checked:i})}render(){let e=this.constructor.checkboxTag,t=G(e);return Y`
			<label @click=${this.onLabelClick}>
				<${t}
					part="checkbox"
					aria-label=${this.label}
					aria-description=${this.getAttribute("aria-description")??C}
					title=${this.getAttribute("title")??this.label}
					?checked=${h(this.checked)}
					?disabled=${h(this.disabled)}
					@input=${i=>i.stopPropagation()}
					@change=${this.onChange}
				></${t}
				>${this.label}</label
			>
		`}},ci=z("office-ui-ribbon-toggle",()=>li,[de]),di=`/* Tokens: --office-field-*. */
:host {
	display: flex;
	align-items: center;
	gap: var(--office-space-2);
	box-sizing: border-box;
	width: 100%;
	height: var(--office-field-height-lg);
	padding: 0 var(--office-space-3);
	border: var(--office-border-width) solid var(--office-field-border);
	border-radius: var(--office-field-radius);
	background: var(--office-field-background);
	color: var(--office-field-placeholder);
	font: inherit;
}
:host(:focus-within) {
	border-color: var(--office-field-border-focus);
	/* A recoloured hairline border is not an indicator: against the border it replaces it stays
	   under 3:1 (WCAG 1.4.11). The box takes the shared ring, inset so it keeps its footprint. */
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
:host([variant='titlebar']) {
	height: var(--office-field-height);
	gap: var(--office-space-1-5);
	padding-inline: var(--office-space-3-5);
	border-color: var(--office-field-border);
	border-radius: var(--office-radius-md);
	background: var(--office-background);
}
:host([variant='titlebar']:focus-within) {
	border-color: var(--office-field-border-focus);
	color: var(--office-foreground);
}
:host([disabled]) {
	opacity: 0.5;
	cursor: not-allowed;
}
svg {
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	flex: none;
}
:host([variant='titlebar']) svg {
	width: var(--office-icon-size);
	height: var(--office-icon-size);
}
input {
	min-width: 0;
	width: 100%;
	height: 100%;
	flex: 1;
	padding: 0;
	border: 0;
	outline: 0;
	background: transparent;
	color: var(--office-field-foreground);
	font: inherit;
	font-size: var(--office-font-size);
}
:host([variant='titlebar']) input {
	font-size: var(--office-font-size-xs);
	color: var(--office-foreground);
}
input::placeholder {
	color: var(--office-field-placeholder);
	opacity: 0.8;
}
input::-webkit-search-cancel-button {
	display: none;
}

@media (forced-colors: active) {
	:host {
		border-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	:host(:focus-within) {
		outline: var(--office-focus-width) solid Highlight;
		outline-offset: var(--office-focus-offset);
	}
	input {
		color: CanvasText;
	}
}
`,fi=class extends A{static shadowRootOptions={...R.shadowRootOptions,delegatesFocus:!0};static styles=S(di);static properties={value:{type:String},placeholder:{type:String,reflect:!0},disabled:$,variant:{type:String,reflect:!0}};static get observedAttributes(){return[...super.observedAttributes,"aria-label"]}constructor(){super(),this.value="",this.placeholder=null,this.disabled=!1,this.variant=""}attributeChangedCallback(e,t,i){super.attributeChangedCallback(e,t,i),e==="aria-label"&&this.requestUpdate()}get input(){return this.renderRoot.querySelector("input")}focus(e){this.input?.focus(e)}select(){this.input?.select()}onInput(e){e.stopPropagation(),this.value=e.target.value,this.dispatchEvent(new Event("input",{bubbles:!0,composed:!0}))}onChange(e){e.stopPropagation(),this.dispatchEvent(new Event("change",{bubbles:!0,composed:!0}))}render(){return s`
			<svg
				part="icon"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				aria-hidden="true"
			>
				<circle cx="11" cy="11" r="8"></circle>
				<path d="m21 21-4.35-4.35"></path>
			</svg>
			<input
				part="input"
				type="search"
				placeholder=${this.placeholder??""}
				aria-label=${this.getAttribute("aria-label")??this.placeholder??""}
				.value=${this.value}
				?disabled=${h(this.disabled)}
				@input=${this.onInput}
				@change=${this.onChange}
			/>
		`}},Se=z("office-ui-search",()=>fi),hi=`:host {
	position: absolute;
	inset: 0;
	z-index: 30;
	display: none;
	min-width: 0;
	background: var(--office-background);
	color: var(--office-foreground);
	font-family: var(--office-font);
}
:host([open]) {
	display: block;
}
.frame {
	display: flex;
	height: 100%;
	min-width: 0;
}
nav {
	display: flex;
	flex: 0 0 var(--office-backstage-nav-width);
	flex-direction: column;
	padding: var(--office-space-3) 0;
	overflow: auto;
	background: var(--office-backstage-nav-background);
	color: var(--office-backstage-nav-foreground);
}
nav button {
	border: 0;
	border-radius: 0;
	background: transparent;
	color: inherit;
	font: inherit;
	text-align: start;
	cursor: pointer;
}
.back {
	width: var(--office-backstage-back-size);
	min-height: var(--office-backstage-back-size);
	margin: 0 0 var(--office-space-3) var(--office-space-4);
	padding: 0;
	border: calc(var(--office-border-width-thick) * 0.75) solid currentColor;
	border-radius: 50%;
	font-size: var(--office-font-size-xl);
	text-align: center;
}
.item {
	min-height: var(--office-backstage-item-height);
	padding: var(--office-space-1-5) var(--office-space-6);
	font-size: var(--office-font-size-md);
}
.item:hover:enabled,
.item[aria-current='page'] {
	background: var(--office-backstage-item-hover);
}
.item:disabled {
	opacity: 0.55;
	cursor: default;
}
nav button:focus-visible {
	outline: var(--office-focus-width) solid currentColor;
	outline-offset: calc(-1 * var(--office-focus-width));
}
.items {
	display: flex;
	flex-direction: column;
}
.footer {
	display: flex;
	flex-direction: column;
	margin-top: auto;
	padding-top: var(--office-space-4);
}
.body {
	flex: 1;
	min-width: 0;
	overflow: auto;
	padding: var(--office-backstage-padding);
}
@media (max-width: 760px) {
	.frame {
		flex-direction: column;
	}
	nav {
		flex: none;
		flex-direction: row;
		flex-wrap: wrap;
		padding: var(--office-space-1-5);
	}
	.back {
		margin: var(--office-space-1);
	}
	.item {
		min-height: var(--office-target-size-touch);
		padding: var(--office-space-1-5) var(--office-space-3);
	}
	.items,
	.footer {
		flex-direction: row;
		flex-wrap: wrap;
		margin-top: 0;
		padding-top: 0;
	}
	.body {
		padding: var(--office-space-4);
	}
}
@media (forced-colors: active) {
	nav {
		border-inline-end: var(--office-border-width) solid CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	.item:hover:enabled,
	.item[aria-current='page'] {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
	}
}
`,ui=class extends A{static styles=S(hi);static properties={open:$,items:{attribute:!1},label:{type:String},backLabel:{attribute:"back-label",type:String},selected:{type:String,noAccessor:!0}};picked=null;constructor(){super(),this.open=!1,this.items=[],this.label=null,this.backLabel=null,this.addEventListener("keydown",e=>{if(h(this.open)){if(e.key==="Tab")return this.trapTab(e);e.key==="Escape"&&(e.preventDefault(),e.stopPropagation(),this.requestClose("escape"))}})}tabStops(){let e=[...this.renderRoot.querySelectorAll("button:not([disabled])")],t=[...this.children].filter(i=>i instanceof HTMLElement&&!i.hidden).flatMap(i=>[...i.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]).filter(i=>!i.disabled);return[...e,...t].filter(i=>i.getClientRects().length>0)}trapTab(e){let t=this.tabStops();if(t.length===0)return;let i=this.getRootNode(),o=this.shadowRoot?.activeElement??i.activeElement,a=t.findIndex(n=>n===o||n.contains(o)),r=t.length-1;(e.shiftKey?a>0:a<r)||(e.preventDefault(),t[e.shiftKey?r:0]?.focus())}get selected(){return this.picked??""}set selected(e){this.picked=e,this.reflectAttribute("selected",e,{}),this.requestUpdate("selected")}show(e=this.selected||this.items.find(t=>this.page(t.id))?.id||""){this.open=!0,e&&(this.selected=e),this.button(this.selected)?.focus()}close(){h(this.open)&&(this.open=!1,this.fire("office-backstage-close",{reason:"api"}))}page(e){return[...this.children].find(t=>t instanceof HTMLElement&&t.dataset.backstagePage===e)}button(e){return[...this.renderRoot.querySelectorAll("[data-backstage-item]")].find(t=>t.dataset.backstageItem===e)??null}choose(e){this.fire("office-backstage-select",{id:e},!0)&&this.page(e)&&(this.selected=e)}requestClose(e){this.fire("office-backstage-close",{reason:e},!0)&&(this.open=!1)}onNavClick(e){let t=e.target.closest?.("[data-backstage-item]");t&&!t.disabled&&this.choose(t.dataset.backstageItem)}syncPages(){for(let e of this.children)e instanceof HTMLElement&&e.dataset.backstagePage!==void 0&&(e.hidden=e.dataset.backstagePage!==this.selected)}updated(){this.syncPages()}item(e){return s`<button
			type="button"
			class="item"
			data-backstage-item=${e.id}
			title=${x(e.title||void 0)}
			aria-current=${x(e.id===this.selected?"page":void 0)}
			?disabled=${!!e.disabled}
			>${e.label}</button
		>`}render(){let e=this.label??"File",t=this.backLabel??"Back";return s`
			<div class="frame" role="dialog" aria-modal="true" aria-label=${e}>
				<nav part="nav" aria-label=${e} @click=${this.onNavClick}>
					<button
						type="button"
						class="back"
						data-backstage="back"
						aria-label=${t}
						title="${t} (Esc)"
						@click=${()=>this.requestClose("back")}
						>←</button
					>
					<div class="items"
						>${this.items.filter(i=>i.group!=="footer").map(i=>this.item(i))}</div
					>
					<div class="footer"
						>${this.items.filter(i=>i.group==="footer").map(i=>this.item(i))}</div
					>
				</nav>
				<div class="body" part="body"><slot @slotchange=${this.syncPages}></slot></div>
			</div>
		`}},pi=z("office-ui-backstage",()=>ui),bi={signInHeading:"Sign in to {provider}",signInText:"Sign in to open and save your files in {provider}.",signIn:"Sign in",signOut:"Sign out",providers:"Places",recent:"Recent",myFiles:"My files",location:"Location",searchPlaceholder:"Search files",openLink:"Open from a link",openLinkPlaceholder:"Paste a sharing link",openLinkButton:"Open",files:"Files",name:"Name",modified:"Modified",size:"Size",loadMore:"Load more",loading:"Loading",empty:"There are no files here.",emptySearch:"No files match your search.",unsupported:"This file cannot be opened here",opening:"Opening {name}",openingPercent:"Opening {name} ({percent}%)",cancel:"Cancel",folder:"Folder",failed:"Something went wrong."};function re(e,t){return e.replace(/\{(\w+)\}/g,(i,o)=>t[o]??i)}var vi={docx:"W",xlsx:"X",pptx:"P",vsdx:"V"};function gi(e){return e.type==="folder"?"":e.kind?vi[e.kind]:"\u2022"}function mi(e){if(e===void 0)return"";if(e<1024)return`${e} B`;let t=["KB","MB","GB","TB"],i=e/1024,o=0;for(;i>=1024&&o<t.length-1;)i/=1024,o++;return`${i>=10?Math.round(i):Math.round(i*10)/10} ${t[o]}`}function wi(e,t){if(e===void 0)return"";try{return new Intl.DateTimeFormat(t,{dateStyle:"medium"}).format(e)}catch{return new Date(e).toISOString().slice(0,10)}}function te(e,t){return e instanceof Error&&e.message?e.message:t}var yi=`/* Tokens: --office-* (backstage look). */
:host {
	display: block;
	min-width: 0;
	color: var(--office-foreground);
	font-family: var(--office-font);
	font-size: var(--office-font-size-md);
}
h2 {
	margin: 0 0 var(--office-space-3);
	font-size: var(--office-font-size-xl);
	font-weight: var(--office-font-weight-medium);
}
p {
	margin: 0 0 var(--office-space-3);
	color: var(--office-muted-foreground);
}
button {
	min-height: var(--office-control-height-lg);
	padding: 0 var(--office-space-3);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius);
	background: var(--office-background);
	color: inherit;
	font: inherit;
	cursor: pointer;
}
button:hover:enabled {
	background: var(--office-surface);
}
button.primary {
	border-color: var(--office-accent);
	background: var(--office-accent);
	color: var(--office-accent-foreground);
}
button.primary:hover:enabled {
	background: var(--office-accent-hover);
}
button:disabled {
	opacity: 0.55;
	cursor: default;
}
button:focus-visible,
[role='option']:focus-visible,
input:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
.signin {
	max-width: 36em;
	padding: var(--office-space-6) 0;
}
.bar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--office-space-2);
	margin-bottom: var(--office-space-3);
}
.bar .grow {
	flex: 1;
	min-width: 0;
}
.account {
	color: var(--office-muted-foreground);
}
.tabs {
	display: flex;
	flex-wrap: wrap;
	gap: var(--office-space-1);
}
.tabs button {
	border-color: transparent;
	background: transparent;
}
.tabs button[aria-pressed='true'] {
	border-bottom: var(--office-border-width-thick) solid var(--office-accent);
	border-radius: 0;
	font-weight: var(--office-font-weight-bold);
}
office-ui-search {
	flex: 1 1 12em;
	max-width: 24em;
}
.link {
	display: flex;
	gap: var(--office-space-2);
	flex: 1 1 16em;
	max-width: 32em;
}
.link input {
	flex: 1;
	min-width: 0;
	min-height: var(--office-control-height-lg);
	padding: 0 var(--office-space-2);
	border: var(--office-border-width) solid var(--office-field-border);
	border-radius: var(--office-radius);
	background: var(--office-field-background);
	color: inherit;
	font: inherit;
}
nav ol {
	display: flex;
	flex-wrap: wrap;
	gap: var(--office-space-1);
	margin: 0 0 var(--office-space-2);
	padding: 0;
	list-style: none;
}
nav li + li::before {
	content: '/';
	margin-inline-end: var(--office-space-1);
	color: var(--office-muted-foreground);
}
nav button {
	min-height: var(--office-control-height);
	padding: 0 var(--office-space-1);
	border: 0;
	background: transparent;
}
nav button[aria-current='page'] {
	font-weight: var(--office-font-weight-bold);
}
.head,
.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 9em 6em;
	gap: var(--office-space-3);
	align-items: center;
	padding: 0 var(--office-space-3);
}
.head {
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-sm);
	border-bottom: var(--office-border-width) solid var(--office-border);
}
ul {
	margin: 0;
	padding: 0;
	list-style: none;
}
.row {
	min-height: var(--office-target-size);
	border-bottom: var(--office-border-width) solid var(--office-border);
	cursor: pointer;
}
.row:hover,
.row[aria-selected='true'] {
	background: var(--office-surface);
}
.row[aria-disabled='true'] {
	opacity: 0.5;
	cursor: default;
}
.row[aria-busy='true'] {
	background: var(--office-selected);
}
.name {
	display: flex;
	align-items: center;
	gap: var(--office-space-2);
	min-width: 0;
}
.title {
	min-width: 0;
}
.title b {
	display: block;
	overflow: hidden;
	font-weight: var(--office-font-weight-medium);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.title small {
	display: block;
	overflow: hidden;
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-sm);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.icon {
	display: inline-flex;
	flex: none;
	align-items: center;
	justify-content: center;
	width: var(--office-icon-size-lg);
	height: var(--office-icon-size-lg);
	border-radius: var(--office-radius-sm);
	background: var(--office-accent);
	color: var(--office-accent-foreground);
	font-size: var(--office-font-size-xs);
	font-weight: var(--office-font-weight-bold);
}
.icon.docx {
	background: var(--office-word-brand);
	color: var(--office-app-brand-foreground);
}
.icon.xlsx {
	background: var(--office-excel-brand);
	color: var(--office-app-brand-foreground);
}
.icon.pptx {
	background: var(--office-powerpoint-brand);
	color: var(--office-app-brand-foreground);
}
.icon.vsdx {
	background: var(--office-visio-brand);
	color: var(--office-app-brand-foreground);
}
.icon.folder {
	background: var(--office-warning);
	color: var(--office-warning-foreground);
}
.icon.other {
	background: var(--office-muted-foreground);
	color: var(--office-background);
}
.cell {
	overflow: hidden;
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-sm);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.status {
	display: flex;
	align-items: center;
	gap: var(--office-space-3);
	margin-top: var(--office-space-3);
}
.error {
	margin-top: var(--office-space-3);
	padding: var(--office-space-2) var(--office-space-3);
	border: var(--office-border-width) solid var(--office-danger);
	border-radius: var(--office-radius);
	color: var(--office-danger);
}
.error:empty {
	display: none;
}
.empty {
	padding: var(--office-space-6) var(--office-space-3);
	color: var(--office-muted-foreground);
}
.skeleton {
	height: var(--office-target-size);
	margin-top: var(--office-space-1);
	border-radius: var(--office-radius);
	background: var(--office-surface);
	animation: pulse 1.2s ease-in-out infinite;
}
@keyframes pulse {
	50% {
		opacity: 0.5;
	}
}
.more {
	margin-top: var(--office-space-3);
}
@media (max-width: 600px) {
	.head {
		display: none;
	}
	.row {
		grid-template-columns: minmax(0, 1fr) auto;
		min-height: var(--office-target-size-touch);
	}
	.row .size {
		display: none;
	}
	.link input {
		font-size: var(--office-font-size-touch);
	}
}
@media (prefers-reduced-motion: reduce) {
	.skeleton {
		animation: none;
	}
}
@media (forced-colors: active) {
	.row[aria-selected='true'] {
		outline: var(--office-focus-width) solid Highlight;
	}
}

/* See theme.ts. */
@media (forced-colors: active) {
	button.primary,
	.icon {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`;function xi(e,t,i){let{text:o}=e,a=e.accepted(t),r=e.opening===t.id,n=t.type==="file"&&(!a||e.opening!==void 0&&!r),d=e.view==="files"?void 0:t.location;return s`<li
		class="row"
		role="option"
		data-index=${i}
		data-entry=${t.id}
		tabindex=${i===e.focusIndex?0:-1}
		aria-selected=${i===e.focusIndex?"true":"false"}
		aria-disabled=${n?"true":"false"}
		aria-busy=${r?"true":"false"}
		title=${x(t.type==="file"&&!a?o.unsupported:void 0)}
		@click=${()=>e.select(i,t)}
		><span class="name"
			><span
				class="icon ${t.type==="folder"?"folder":t.kind??"other"}"
				aria-hidden="true"
				>${gi(t)}</span
			><span class="title"
				><b>${t.name}</b>${d?s`<small>${d}</small>`:C}</span
			></span
		><span class="cell">${wi(t.modified,e.locale)}</span
		><span class="cell size">${t.type==="folder"?"":mi(t.size)}</span></li
	>`}function ki(e){let{text:t}=e;return e.loading&&e.entries.length===0?s`<div aria-hidden="true"
			><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div
		></div>`:e.entries.length===0&&!e.error?s`<div class="empty">${e.view==="search"?t.emptySearch:t.empty}</div>`:s`
		<div class="head" aria-hidden="true"
			><span>${t.name}</span><span>${t.modified}</span
			><span class="size">${t.size}</span></div
		>
		<ul role="listbox" aria-label=${t.files} @keydown=${e.keydown}
			>${e.entries.map((i,o)=>xi(e,i,o))}</ul
		>
		${e.next?s`<button class="more" type="button" ?disabled=${e.loading} @click=${e.loadMore}
						>${t.loadMore}</button
					>`:C}
	`}function $i(e,t){let{text:i}=e,o={provider:t.label};return s`<div class="signin"
		><h2>${re(i.signInHeading,o)}</h2><p>${re(i.signInText,o)}</p
		><button type="button" class="primary" @click=${e.signIn}>${i.signIn}</button
		><div class="error" role="alert">${e.error}</div></div
	>`}function zi(e,t,i){let{text:o}=e,a=(u,l)=>s`<button
			type="button"
			data-view=${u}
			aria-pressed=${e.view===u?"true":"false"}
			@click=${()=>e.show(u)}
			>${l}</button
		>`,r=e.providers.length>1?s`<div class="tabs" role="group" aria-label=${o.providers}
					>${e.providers.map(u=>s`<button
								type="button"
								data-provider=${u.id}
								aria-pressed=${u===t?"true":"false"}
								@click=${()=>e.choose(u.id)}
								>${u.label}</button
							>`)}</div
				>`:C,n=t.search?s`<office-ui-search
				placeholder=${o.searchPlaceholder}
				.value=${e.query}
				@input=${e.search}
			></office-ui-search>`:C,d=t.signOut?s`<button type="button" data-action="sign-out" @click=${e.signOut}
				>${o.signOut}</button
			>`:C;return s`<div class="bar"
		>${r}<div class="tabs"
			>${t.recent?a("recent",o.recent):C}${a("files",o.myFiles)}</div
		>${n}<span class="grow"></span><span class="account">${i.name}</span> ${d}</div
	>`}function Si(e){let{text:t}=e;return s`<form class="bar link" @submit=${e.openLink}
		><input
			type="text"
			aria-label=${t.openLink}
			placeholder=${t.openLinkPlaceholder}
		/><button type="submit" ?disabled=${e.opening!==void 0}
			>${t.openLinkButton}</button
		></form
	>`}function Ci(e){let{text:t,progress:i}=e;if(!e.opening)return C;let o=e.entries.find(n=>n.id===e.opening)?.name??t.openLink,a=i?.total&&i.total>0?Math.min(100,Math.round(i.loaded/i.total*100)):void 0,r=a===void 0?re(t.opening,{name:o}):re(t.openingPercent,{name:o,percent:String(a)});return s`<div class="status"
		><span role="status" data-progress=${x(a)}>${r}</span
		><button type="button" data-action="cancel" @click=${e.cancel}>${t.cancel}</button></div
	>`}function Ai(e){return s`<nav aria-label=${e.text.location}
		><ol
			>${e.path.map((t,i)=>s`<li
						><button
							type="button"
							data-crumb=${i}
							aria-current=${x(e.view==="files"&&i===e.path.length-1?"page":void 0)}
							@click=${()=>e.enter(i)}
							>${i===0?e.text.myFiles:t.name}</button
						></li
					>`)}</ol
		></nav
	>`}function Ei(e,t,i){return s`<div aria-busy=${e.loading?"true":"false"}
		>${zi(e,t,i)}${t.openLink?Si(e):C}${e.view==="files"?Ai(e):C}${ki(e)}${Ci(e)} <div class="error" role="alert">${e.error}</div></div
	>`}var Ti=["docx","xlsx","pptx","vsdx"],Li="\0link",Oi=class extends A{static styles=S(yi);static properties={providers:{attribute:!1},accept:{attribute:!1},labels:{attribute:!1},searchDelay:{type:Number,attribute:"search-delay"},locale:{type:String},active:{state:!0},view:{state:!0},path:{state:!0},entries:{state:!0},next:{state:!0},loading:{state:!0},error:{state:!0},query:{state:!0},opening:{state:!0},progress:{state:!0},focusIndex:{state:!0}};listAbort;openAbort;searchTimer;accountKey="";subscriptions=[];constructor(){super(),this.providers=[],this.accept=Ti,this.labels={},this.searchDelay=300,this.locale=void 0,this.active=void 0,this.view="files",this.path=[],this.entries=[],this.next=void 0,this.loading=!1,this.error="",this.query="",this.opening=void 0,this.progress=void 0,this.focusIndex=0}get text(){return{...bi,...this.labels}}get provider(){return this.providers.find(e=>e.id===this.active)??this.providers[0]}connectedCallback(){super.connectedCallback(),this.subscribe()}disconnectedCallback(){super.disconnectedCallback(),this.unsubscribe(),this.listAbort?.abort(),this.openAbort?.abort(),clearTimeout(this.searchTimer),this.accountKey=""}willUpdate(e){e.has("providers")&&this.isConnected&&this.subscribe(),(e.has("providers")||e.has("active"))&&this.syncAccount()}subscribe(){this.unsubscribe();for(let e of this.providers)this.subscriptions.push(e.subscribe?.(()=>this.onAccountChange(e))??(()=>{}))}unsubscribe(){for(let e of this.subscriptions)e();this.subscriptions=[]}onAccountChange(e){e===this.provider&&this.syncAccount(),this.requestUpdate()}syncAccount(){let e=this.provider,t=e?`${e.id}\0${e.account()?.name??""}`:"";t!==this.accountKey&&(this.accountKey=t,this.listAbort?.abort(),this.openAbort?.abort(),this.entries=[],this.next=void 0,this.error="",this.query="",this.opening=void 0,this.loading=!1,this.path=[{id:void 0,name:this.text.myFiles}],this.view=e?.recent?"recent":"files",e?.account()&&this.load())}async fetch(e,t,i){let o={signal:t,...i===void 0?{}:{page:i}};return this.view==="recent"?e.recent(o):this.view==="search"?e.search(this.query.trim(),o):e.list(this.path[this.path.length-1]?.id,o)}async load(e=!1){let t=this.provider;if(!t)return;this.listAbort?.abort();let i=new AbortController;this.listAbort=i,this.loading=!0,this.error="",e||(this.entries=[],this.next=void 0,this.focusIndex=0);try{let o=await this.fetch(t,i.signal,e?this.next:void 0);if(i.signal.aborted)return;this.entries=e?[...this.entries,...o.entries]:o.entries,this.next=o.next}catch(o){i.signal.aborted||(this.error=te(o,this.text.failed))}finally{this.listAbort===i&&(this.loading=!1)}}show(e){this.view=e,this.load()}enter(e){let t=this.path.slice(0,e+1);this.path=t,this.show("files")}async signIn(){this.error="";try{await this.provider?.signIn(),this.syncAccount()}catch(e){this.error=te(e,this.text.failed)}this.requestUpdate()}async signOut(){try{await this.provider?.signOut?.(),this.syncAccount()}catch(e){this.error=te(e,this.text.failed)}this.requestUpdate()}onSearchInput(e){this.query=e.target.value,clearTimeout(this.searchTimer),this.searchTimer=setTimeout(()=>{this.query.trim()?this.show("search"):this.view==="search"&&this.show(this.provider?.recent?"recent":"files")},this.searchDelay)}accepted(e){return e.type==="folder"||e.kind!==void 0&&this.accept.includes(e.kind)}activate(e){if(e.type==="folder")return this.path=this.view==="files"?[...this.path,e]:[this.path[0],e],this.show("files");this.opening||!this.accepted(e)||this.run(e.id,t=>this.provider.open(e,t))}async openLink(e){this.opening||!e.trim()||await this.run(Li,t=>this.provider.openLink(e.trim(),t))}async run(e,t){let i=new AbortController;this.openAbort=i,this.opening=e,this.progress=void 0,this.error="";try{let o=await t({signal:i.signal,onProgress:(a,r)=>{i.signal.aborted||(this.progress=r===void 0?{loaded:a}:{loaded:a,total:r})}});if(i.signal.aborted)return;this.fire("office-cloud-file-open",{providerId:this.provider.id,file:o})}catch(o){i.signal.aborted||(this.error=te(o,this.text.failed))}finally{this.openAbort===i&&(this.opening=void 0,this.progress=void 0)}}onKeydown(e){let t=this.entries.length-1,i={ArrowDown:this.focusIndex+1,ArrowUp:this.focusIndex-1,Home:0,End:t};if(e.key in i)e.preventDefault(),this.focusIndex=Math.max(0,Math.min(t,i[e.key])),this.renderRoot.querySelector(`[data-index="${this.focusIndex}"]`)?.focus();else if(e.key==="Enter"||e.key===" "){let o=this.entries[this.focusIndex];if(!o)return;e.preventDefault(),this.activate(o)}}viewModel(){return{text:this.text,providers:this.providers,locale:this.locale,view:this.view,path:this.path,entries:this.entries,next:this.next,loading:this.loading,error:this.error,query:this.query,opening:this.opening,progress:this.progress,focusIndex:this.focusIndex,accepted:e=>this.accepted(e),select:(e,t)=>{this.focusIndex=e,this.activate(t)},show:e=>this.show(e),enter:e=>this.enter(e),loadMore:()=>{this.load(!0)},choose:e=>{this.active=e},signIn:()=>{this.signIn()},signOut:()=>{this.signOut()},search:e=>this.onSearchInput(e),openLink:e=>{e.preventDefault();let t=e.currentTarget.querySelector("input");t&&this.openLink(t.value)},cancel:()=>this.openAbort?.abort(),keydown:e=>this.onKeydown(e)}}render(){let e=this.provider;if(!e)return C;let t=e.account(),i=this.viewModel();return t?Ei(i,e,t):$i(i,e)}},Et=z("office-ui-cloud-files",()=>Oi,[Se]),Di=`:host {
	display: block;
	min-width: 0;
}
.places {
	display: flex;
	flex-wrap: wrap;
	gap: var(--office-space-1);
	margin-bottom: var(--office-space-4);
	border-bottom: var(--office-border-width) solid var(--office-border);
}
.places button {
	position: relative;
	padding: var(--office-space-2) var(--office-space-3);
	border: 0;
	border-radius: var(--office-radius-sm) var(--office-radius-sm) 0 0;
	background: transparent;
	color: var(--office-muted-foreground);
	font: inherit;
	font-size: var(--office-font-size-md);
	font-weight: var(--office-font-weight-medium);
	cursor: pointer;
}
.places button:hover {
	color: var(--office-foreground);
	box-shadow: inset 0 calc(-1 * var(--office-border-width-thick)) 0 var(--office-border);
}
.places button[aria-selected='true'] {
	color: var(--office-foreground);
}
.places button[aria-selected='true']::after {
	position: absolute;
	right: var(--office-space-2);
	bottom: calc(-1 * var(--office-border-width));
	left: var(--office-space-2);
	height: var(--office-border-width-thick);
	border-radius: var(--office-border-width);
	background: var(--office-accent);
	content: '';
}
.places button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
.panel {
	min-width: 0;
}
slot[hidden] {
	display: none;
}
@media (forced-colors: active) {
	.places button[aria-selected='true']::after {
		background: Highlight;
	}
}
`,ut={thisDevice:"This device",places:"Places"},me="device",pt={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1},Pi=class extends A{static styles=S(Di);static properties={providers:{attribute:!1},accept:{attribute:!1},labels:{attribute:!1},locale:{type:String},selected:{type:String}};constructor(){super(),this.providers=[],this.accept=void 0,this.labels={},this.locale=void 0,this.selected=me}get places(){let e=this.labels.thisDevice??ut.thisDevice;return[{id:me,label:e},...this.providers.map(t=>({id:t.id,label:t.label}))]}get place(){return this.places.some(e=>e.id===this.selected)?this.selected:me}choose(e,t=!1){e!==this.place&&(this.selected=e,this.fire("office-open-place-change",{place:e})),t&&this.updateComplete.then(()=>this.renderRoot.querySelector(`[data-place="${CSS.escape(e)}"]`)?.focus())}onKeydown(e){let{places:t}=this,i=t.findIndex(a=>a.id===this.place),o=e.key==="Home"?0:e.key==="End"?t.length-1:e.key in pt?(i+pt[e.key]+t.length)%t.length:-1;o<0||(e.preventDefault(),this.choose(t[o].id,!0))}render(){if(!this.providers.length)return s`<slot></slot>`;let e=this.place,t=this.providers.find(i=>i.id===e);return s`<div
				class="places"
				role="tablist"
				aria-label=${this.labels.places??ut.places}
				@keydown=${this.onKeydown}
				>${this.places.map(i=>s`<button
							type="button"
							role="tab"
							id=${`place-${i.id}`}
							data-place=${i.id}
							aria-selected=${i.id===e?"true":"false"}
							aria-controls="panel"
							tabindex=${i.id===e?0:-1}
							@click=${()=>this.choose(i.id)}
							>${i.label}</button
						>`)}</div
			><div id="panel" class="panel" role="tabpanel" aria-labelledby=${`place-${e}`}
				>${t?s`<office-ui-cloud-files
								.providers=${[t]}
								.accept=${this.accept??["docx","xlsx","pptx","vsdx"]}
								.labels=${this.labels}
								.locale=${this.locale}
							></office-ui-cloud-files>`:C}<slot ?hidden=${t!==void 0}></slot
			></div>`}},qi=z("office-ui-open-places",()=>Pi,[Et]),Mi=`:host {
	display: block;
	min-width: 0;
	color: var(--office-foreground);
}
.heading {
	margin: 0;
	font-size: var(--office-font-size-lg);
	font-weight: var(--office-font-weight-bold);
}
.description {
	margin: var(--office-space-1) 0 var(--office-space-3);
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-md);
}
.services {
	display: grid;
	gap: var(--office-space-2);
	margin: 0;
	padding: 0;
	list-style: none;
}
.service {
	display: flex;
	align-items: center;
	gap: var(--office-space-3);
	padding: var(--office-space-3);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-md);
	background: var(--office-surface);
}
.badge {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex: none;
	width: var(--office-control-height);
	height: var(--office-control-height);
	border-radius: var(--office-radius-sm);
	background: var(--office-accent);
	color: var(--office-accent-foreground);
	font-weight: var(--office-font-weight-bold);
}
.details {
	display: grid;
	flex: 1;
	min-width: 0;
}
.name {
	font-weight: var(--office-font-weight-bold);
}
.account,
.managed {
	overflow: hidden;
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-sm);
	text-overflow: ellipsis;
	white-space: nowrap;
}
.error {
	color: var(--office-danger);
	font-size: var(--office-font-size-sm);
}
button {
	flex: none;
	min-height: var(--office-control-height);
	padding: 0 var(--office-space-3);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-sm);
	background: var(--office-surface);
	color: var(--office-foreground);
	font: inherit;
	cursor: pointer;
}
button.primary {
	border-color: var(--office-accent);
	background: var(--office-accent);
	color: var(--office-accent-foreground);
}
button:hover:not(:disabled) {
	background: var(--office-backstage-item-hover);
}
button.primary:hover:not(:disabled) {
	background: var(--office-accent-hover);
}
button:disabled {
	cursor: default;
	opacity: 0.6;
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
@media (max-width: 30rem) {
	.service {
		flex-wrap: wrap;
	}
}

/* See theme.ts. */
@media (forced-colors: active) {
	.badge,
	button.primary {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`,Ri={heading:"Connected services",description:"Link your storage to open and save files from every app.",notConnected:"Not connected",connect:"Connect",disconnect:"Disconnect",managed:"Managed by your organization",failed:"Could not update {provider}. Try again."},_i=class extends A{static styles=S(Mi);static properties={providers:{attribute:!1},labels:{attribute:!1},headingLevel:{type:Number,attribute:"heading-level"},busy:{state:!0},failed:{state:!0}};subscriptions=[];constructor(){super(),this.providers=[],this.labels={},this.headingLevel=2,this.busy=null,this.failed=null}connectedCallback(){super.connectedCallback(),this.subscribe()}disconnectedCallback(){super.disconnectedCallback(),this.unsubscribe()}willUpdate(e){e.has("providers")&&this.isConnected&&this.subscribe()}label(e,t){let i=this.labels[e]??Ri[e];return t?i.replaceAll("{provider}",t.label):i}subscribe(){this.unsubscribe();for(let e of this.providers)this.subscriptions.push(e.subscribe?.(()=>this.requestUpdate())??(()=>{}))}unsubscribe(){for(let e of this.subscriptions.splice(0))e()}async toggle(e){let t=!e.account();this.busy=e.id,this.failed=null;try{t?await e.signIn():await e.signOut?.(),this.fire("office-connected-service-change",{providerId:e.id,connected:!!e.account()})}catch{this.failed=e.id}finally{this.busy=null,this.requestUpdate()}}row(e){let t=e.account(),i=this.busy===e.id,o=t?e.signOut?this.label("disconnect"):null:this.label("connect");return s`<li class="service" data-provider=${e.id}>
			<span class="badge" aria-hidden="true">${e.label.slice(0,1)}</span>
			<span class="details">
				<span class="name">${e.label}</span>
				<span class="account"
					>${t?`${t.name}${t.email&&t.email!==t.name?` (${t.email})`:""}`:this.label("notConnected")}</span
				>
				${this.failed===e.id?s`<span class="error" role="alert">${this.label("failed",e)}</span>`:C}
			</span>
			${o?s`<button
							type="button"
							class=${t?"secondary":"primary"}
							?disabled=${i}
							aria-busy=${i?"true":"false"}
							aria-label=${`${o} ${e.label}`}
							@click=${()=>{this.toggle(e)}}
						>
							${o}
						</button>`:s`<span class="managed">${this.label("managed")}</span>`}
		</li>`}render(){if(!this.providers.length)return C;let e=Math.min(6,Math.max(1,Math.round(this.headingLevel)||2));return s`<section aria-labelledby="heading">
			<div id="heading" class="heading" role="heading" aria-level=${e}
				>${this.label("heading")}</div
			>
			<p class="description">${this.label("description")}</p>
			<ul class="services">
				${this.providers.map(t=>this.row(t))}
			</ul>
		</section>`}},Ui=z("office-ui-connected-services",()=>_i),N={uploadingStart:"Saving\u2026",uploading:"Saving\u2026 {percent}%",checking:"Checking for changes\u2026",downloading:"Getting the latest version\u2026 {percent}%",downloadingUnknown:"Getting the latest version\u2026",merging:"Combining edits\u2026"},bt=(e,t)=>String(Math.max(0,Math.min(100,Math.round(e/t*100))));function Xr(e,t=i=>i){switch(e.phase){case"uploading":return e.loaded>0&&e.total>0?t(N.uploading).replace("{percent}",bt(e.loaded,e.total)):t(N.uploadingStart);case"checking":return t(N.checking);case"downloading":return e.total?t(N.downloading).replace("{percent}",bt(e.loaded,e.total)):t(N.downloadingUnknown);case"merging":return t(N.merging)}}function Zr(e,t){return!e||e.phase!==t.phase?!0:(t.phase==="uploading"||t.phase==="downloading")&&(e.phase==="uploading"||e.phase==="downloading")&&t.total&&e.total?Math.floor(t.loaded/t.total*10)!==Math.floor(e.loaded/e.total*10):!1}var Ii=`:host {
	--_card: var(--_office-look-cards) var(--office-background);
	display: flex;
	align-items: center;
	gap: var(--office-space-2);
	min-height: var(--office-find-bar-height);
	padding: var(--office-space-1) var(--office-space-2) var(--office-space-1) var(--office-space-3);
	border: var(--_office-look-card-edge, 0);
	border-bottom: var(
		--_office-look-card-edge,
		var(--office-border-width) solid var(--office-border)
	);
	border-radius: var(--_office-look-toolbar-radius, 0);
	margin: var(--_office-look-gap, 0) var(--_office-look-gap, 0) 0;
	box-shadow: var(--_office-look-card-shadow, none);
	background: var(--_card, var(--office-surface));
	color: var(--office-foreground);
	font: var(--office-font-size-sm) var(--office-font);
}
:host(:not([open])) {
	display: none;
}
.find-content {
	flex: 1;
	min-width: 0;
}
.replace-fields {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: var(--office-space-2);
	margin-top: var(--office-space-2);
}
.replace-fields label {
	flex: 0 1 auto;
}
.replace-fields label:first-child {
	flex: 1;
}
.replace-fields textarea {
	min-width: var(--office-find-replace-field-min-width);
	width: 100%;
	box-sizing: border-box;
	min-height: var(--office-input-height);
	padding: var(--office-space-1);
	font: inherit;
	color: inherit;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-sm);
	background: var(--office-background);
}
.replace-fields office-ui-select {
	min-width: var(--office-find-replace-select-min-width);
}
.find-error {
	color: var(--office-danger);
	margin-bottom: 0;
}
[role='search'] {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--office-space-1);
	min-width: 0;
	max-width: var(--office-find-max-width);
}
label {
	display: flex;
	flex: 1;
	align-items: center;
	gap: var(--office-space-1-5);
	min-width: 0;
}
input {
	flex: 1;
	min-width: 0;
	min-height: var(--office-input-height);
	padding: var(--office-space-0) var(--office-space-1-5);
	font: inherit;
	color: inherit;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-sm);
	background: var(--office-background);
}
button {
	min-height: var(--office-input-height);
	padding: var(--office-space-0) var(--office-space-2);
	font: inherit;
	color: inherit;
	cursor: pointer;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-sm);
	background: var(--office-background);
	-webkit-user-select: none;
	user-select: none;
}
button:disabled {
	opacity: 0.5;
	cursor: default;
}
.status {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	color: var(--office-muted-foreground);
}
.close {
	margin-inline-start: auto;
	width: var(--office-target-size);
	padding: 0;
	border-color: transparent;
	background: transparent;
	font-size: var(--office-font-size-xl);
	line-height: 1;
}
input:focus-visible,
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
@media (max-width: 760px) {
	:host {
		flex-wrap: wrap;
	}
	[role='search'] {
		flex-wrap: wrap;
	}
}
`;function Hi(e){return s`<div class="replace-fields">
		<label
			>Replace with
			<textarea
				rows="2"
				aria-label="Replace with"
				spellcheck="false"
				maxlength=${x(e.replacementMaxlength>0?String(e.replacementMaxlength):void 0)}
				.value=${ue(e.replacement)}
				?disabled=${e.disabled}
				@input=${t=>e.options({replacement:t.target.value})}
			></textarea>
		</label>
		<label
			>Search in
			<office-ui-select
				aria-label="Search scope"
				.value=${e.scope}
				.options=${e.scopeOptions}
				?disabled=${e.disabled}
				@change=${t=>e.options({scope:t.currentTarget.value})}
			></office-ui-select
		></label>
		<label class="match-case"
			><office-ui-checkbox
				aria-label="Match case"
				.checked=${e.matchCase}
				?disabled=${e.disabled||e.matchCaseDisabled}
				@change=${t=>e.options({matchCase:t.currentTarget.checked})}
			></office-ui-checkbox
			>Match case</label
		>
		<button
			type="button"
			data-action="replace"
			?disabled=${e.disabled||e.replaceDisabled}
			@click=${()=>e.replace("current")}
			>Replace</button
		>
		<button
			type="button"
			data-action="replace-all"
			?disabled=${e.disabled||e.replaceAllDisabled}
			@click=${()=>e.replace("all")}
			>Replace All</button
		>
	</div>`}var Fi=class extends A{static shadowRootOptions={...R.shadowRootOptions,delegatesFocus:!0};static styles=S(Ii);static properties={open:$,disabled:$,navigationDisabled:{attribute:"navigation-disabled",...$},label:{type:String},inputLabel:{attribute:"input-label",type:String},placeholder:{type:String},maxlength:{type:String},previousLabel:{attribute:"previous-label",type:String},nextLabel:{attribute:"next-label",type:String},closeLabel:{attribute:"close-label",type:String},value:{attribute:!1},status:{attribute:!1},statusTitle:{attribute:!1},replaceMode:{attribute:"replace-mode",...$},replacement:{attribute:!1},replacementMaxlength:{attribute:"replacement-maxlength",type:Number},scope:{attribute:!1},scopeOptions:{attribute:!1},matchCase:{attribute:"match-case",...$},matchCaseDisabled:{attribute:"match-case-disabled",...$},replaceDisabled:{attribute:"replace-disabled",...$},replaceAllDisabled:{attribute:"replace-all-disabled",...$},error:{attribute:!1}};constructor(){super(),this.open=!1,this.disabled=!1,this.navigationDisabled=!1,this.label=null,this.inputLabel=null,this.placeholder=null,this.maxlength=null,this.previousLabel=null,this.nextLabel=null,this.closeLabel=null,this.value="",this.status="",this.statusTitle="",this.replaceMode=!1,this.replacement="",this.replacementMaxlength=0,this.scope="",this.scopeOptions=[],this.matchCase=!0,this.matchCaseDisabled=!1,this.replaceDisabled=!1,this.replaceAllDisabled=!1,this.error="",this.addEventListener("keydown",e=>{e.key==="Escape"&&!e.defaultPrevented&&this.onKey(e)})}get input(){return this.renderRoot.querySelector("input")}show(){this.open=!0,this.input?.focus(),this.input?.select()}close(){h(this.open)&&(this.open=!1,this.fire("office-find-close",{}))}step(e){h(this.navigationDisabled)||this.fire("office-find-step",{direction:e})}onInput(e){this.value=e.target.value,this.fire("office-find-input",{query:this.value})}onKey(e){e.isComposing||(e.key==="Enter"?(e.preventDefault(),this.step(e.shiftKey?"previous":"next")):e.key==="Escape"&&(e.preventDefault(),e.stopPropagation(),this.value?(this.value="",this.fire("office-find-input",{query:""}),h(this.replaceMode)||this.input?.focus()):this.close()))}replaceOptions(e){h(this.disabled)||(e.replacement!==void 0&&(this.replacement=e.replacement),e.scope!==void 0&&(this.scope=e.scope),e.matchCase!==void 0&&!h(this.matchCaseDisabled)&&(this.matchCase=e.matchCase),this.fire("office-find-options",{replacement:this.replacement,scope:this.scope,matchCase:this.matchCase}))}render(){let e=Number(this.maxlength),t=h(this.disabled),i=h(this.navigationDisabled)||t,o=this.closeLabel??"Close Find";return s`
			<div class="find-content">
				<div role="search" aria-label=${this.label??"Find"}>
					<label>
						Find
						<input
							type="search"
							autocomplete="off"
							spellcheck="false"
							aria-describedby="status"
							aria-label=${this.inputLabel??"Find"}
							placeholder=${this.placeholder??""}
							maxlength=${x(Number.isInteger(e)&&e>0?String(e):void 0)}
							.value=${ue(this.value)}
							?disabled=${t}
							@input=${this.onInput}
							@keydown=${this.onKey}
						/>
					</label>
					<button
						type="button"
						data-action="previous"
						aria-label=${this.previousLabel??"Previous result"}
						?disabled=${i}
						@click=${()=>this.step("previous")}
						>Previous</button
					>
					<button
						type="button"
						data-action="next"
						aria-label=${this.nextLabel??"Next result"}
						?disabled=${i}
						@click=${()=>this.step("next")}
						>Next</button
					>
					<span
						id="status"
						class="status"
						role="status"
						aria-live="polite"
						aria-atomic="true"
						title=${this.statusTitle}
						>${this.status}</span
					>
				</div>
				${h(this.replaceMode)?Hi({replacement:this.replacement,replacementMaxlength:this.replacementMaxlength,scope:this.scope,scopeOptions:this.scopeOptions,matchCase:this.matchCase,matchCaseDisabled:h(this.matchCaseDisabled),disabled:t,replaceDisabled:h(this.replaceDisabled),replaceAllDisabled:h(this.replaceAllDisabled),options:a=>this.replaceOptions(a),replace:a=>{!t&&!h(a==="current"?this.replaceDisabled:this.replaceAllDisabled)&&this.fire("office-find-replace",{mode:a})}}):null}
				${this.error?s`<p class="find-error" role="alert">${this.error}</p>`:null}
			</div>
			<button
				type="button"
				class="close"
				data-action="close"
				aria-label=${o}
				title="${o} (Esc)"
				@click=${this.close}
				>×</button
			>
		`}},Ni=z("office-ui-find-bar",()=>Fi),Bi=`:host {
	display: block;
	max-width: var(--office-print-preview-width);
	font: var(--office-font-size-sm) var(--office-font);
	color: var(--office-foreground);
}
.sheet {
	padding: var(--office-space-3);
	border: var(--office-border-width) solid var(--office-border);
	background: var(--office-paper);
	box-shadow: var(--office-shadow-sm);
}
.sheet > * {
	display: block;
	width: 100%;
	height: auto;
}
.empty {
	color: var(--office-muted-foreground);
}
.nav {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: var(--office-space-2);
	margin-top: var(--office-space-2);
	-webkit-user-select: none;
	user-select: none;
}
.nav[hidden] {
	display: none;
}
button {
	min-width: var(--office-target-size);
	min-height: var(--office-target-size);
	font: inherit;
	color: inherit;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-sm);
	background: var(--office-background);
	cursor: pointer;
}
button:disabled {
	opacity: 0.5;
	cursor: default;
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
`,Ki=class extends A{static styles=S(Bi);static properties={label:{type:String},emptyLabel:{attribute:"empty-label",type:String}};list=[];current=0;clone;constructor(){super(),this.label=null,this.emptyLabel=null}get pages(){return this.list}set pages(e){this.list=e,this.current=Math.min(this.current,Math.max(0,e.length-1)),this.requestUpdate("pages")}get index(){return this.current}set index(e){let t=Math.max(0,Math.min(this.list.length-1,Math.trunc(e)||0));t!==this.current&&(this.current=t,this.requestUpdate("index"))}go(e){let t=this.current;this.index=e,this.current!==t&&this.fire("office-print-preview-page",{index:this.current})}willUpdate(e){if(!e.has("pages")&&!e.has("index")&&this.clone!==void 0)return;let t=this.list[this.current];if(!t){this.clone=void 0;return}let i=this.ownerDocument.importNode(t,!0);i instanceof Element&&(i.removeAttribute("style"),i.removeAttribute("tabindex"),i.querySelectorAll("[tabindex]").forEach(o=>o.removeAttribute("tabindex"))),this.clone=i}render(){let e=this.list.length,t=this.label??"Print preview";return s`
			<div
				class="sheet"
				role="img"
				aria-label=${e>1?`${t}, page ${this.current+1} of ${e}`:t}
				>${this.clone??s`<p class="empty">${this.emptyLabel??"Nothing to print."}</p>`}</div
			>
			<div class="nav" ?hidden=${e<2}>
				<button
					type="button"
					aria-label="Previous page"
					?disabled=${this.current===0}
					@click=${()=>this.go(this.current-1)}
					>‹</button
				>
				<span>${this.current+1} of ${e}</span>
				<button
					type="button"
					aria-label="Next page"
					?disabled=${this.current>=e-1}
					@click=${()=>this.go(this.current+1)}
					>›</button
				>
			</div>
		`}},ji=z("office-ui-print-preview",()=>Ki),Wi="(max-height: 500px)";function Vi(e,t){return t??e}var Gi=class{controller;ribbon;load;constructor(e,t=()=>import("./5RN3PHXQ.js")){this.ribbon=e,this.load=t}ensure(){if(this.controller||!this.ribbon.hasAttribute("overflow-label"))return;let e=this.controller=new AbortController,{signal:t}=e;this.load().then(({wireRibbonTabCue:i})=>{t.aborted||t.addEventListener("abort",i(this.ribbon),{once:!0})},()=>{this.controller===e&&(this.controller=void 0)})}stop(){this.controller?.abort(),this.controller=void 0}};function Yi(e){return e.map(t=>({id:t.id,label:t.label,contextual:t.contextual===!0,...t.keytip?{keytip:t.keytip}:{},...t.title?{title:t.title}:{}}))}function Xi(e){return e.map(t=>{let i=t.dataset.ribbonTab;return t.setAttribute("role","tabpanel"),t.setAttribute("aria-label",t.dataset.label??i),{id:i,label:t.dataset.label??i,contextual:t.dataset.contextual!==void 0,...t.dataset.tabKeytip?{keytip:t.dataset.tabKeytip,...t.id?{keytipPanel:t.id}:{}}:{}}})}function Zi(e,t,i){if(i==="Home")return e[0];if(i==="End")return e.at(-1);let o={ArrowRight:1,ArrowLeft:-1}[i];return o?e[(t+o+e.length)%e.length]:void 0}function Qi(e){let t=e?.parentElement;if(!e||!t||t.scrollWidth<=t.clientWidth)return;let i=e.getBoundingClientRect(),o=t.getBoundingClientRect();i.left<o.left?t.scrollLeft-=o.left-i.left:i.right>o.right&&(t.scrollLeft+=i.right-o.right)}var Ji=`:host {
	display: block;
	min-width: 0;
}
.head {
	display: flex;
	align-items: stretch;
	min-width: 0;
	border-bottom: var(--office-border-width) solid var(--office-border);
}
.file {
	flex: none;
	min-height: var(--office-ribbon-tab-height);
	margin: 0 var(--office-space-1) 0 0;
	padding: var(--office-space-1-5) var(--office-space-4);
	border: 0;
	border-radius: 0;
	background: var(--office-accent);
	color: var(--office-accent-foreground);
	font: inherit;
	font-size: var(--office-font-size);
	cursor: pointer;
}
.file:hover {
	background: var(--office-accent-hover);
}
.file[hidden] {
	display: none;
}
[role='tablist'] {
	display: flex;
	flex: 0 1 auto;
	align-items: stretch;
	min-width: 0;
	overflow-x: auto;
	scrollbar-width: none;
	scroll-snap-type: x proximity;
	scroll-padding-inline: var(--office-space-4);
	overscroll-behavior-x: contain;
	-webkit-overflow-scrolling: touch;
}
[role='tablist']::-webkit-scrollbar {
	display: none;
}
[role='tab'] {
	scroll-snap-align: start;
	position: relative;
	flex: none;
	min-height: var(--office-ribbon-tab-height);
	padding: var(--office-space-1-5) var(--office-space-3);
	border: 0;
	border-radius: 0;
	background: transparent;
	color: var(--office-muted-foreground);
	font: inherit;
	font-size: var(--office-font-size);
	cursor: pointer;
}
[role='tab']:hover {
	color: var(--office-foreground);
	background: var(--office-surface);
}
/*
 * When the tabs do not fit (a phone, or a host's add-in tabs) the strip scrolls: the edge with more
 * tabs fades out and the chevron in the end slot pages through them (ribbon-tab-cue.ts sets the
 * attributes). A tab under the fade stays focusable; the arrow keys scroll it into view. The fade is
 * as wide as the chevron (a target); a mask reads only alpha, so its opaque stop is plain black.
 */
:host([data-tabs-end]) [role='tablist'] {
	mask-image: linear-gradient(to right, black calc(100% - var(--office-target-size)), transparent);
}
:host([data-tabs-start]) [role='tablist'] {
	mask-image: linear-gradient(to left, black calc(100% - var(--office-target-size)), transparent);
}
:host([data-tabs-start][data-tabs-end]) [role='tablist'] {
	mask-image: linear-gradient(
		to right,
		transparent,
		black var(--office-target-size),
		black calc(100% - var(--office-target-size)),
		transparent
	);
}
[role='tab'][aria-selected='true'] {
	color: var(--office-accent-ink);
}
[role='tab'][aria-selected='true']::after {
	content: '';
	position: absolute;
	inset: auto 0 0;
	height: var(--office-tab-indicator-width);
	background: var(--office-accent);
}
[role='tab'][data-contextual],
[role='tab'][data-contextual][aria-selected='true'] {
	color: var(--office-ribbon-contextual);
}
[role='tab'][data-contextual][aria-selected='true']::after {
	background: var(--office-ribbon-contextual);
}
[role='tab']:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
/* The File tab is filled with the accent, and \`--office-ring\` is a shade of the accent: the ring
   was drawn in the colour it sat on, so focus showed nothing at all. */
.file:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring-on-accent);
	outline-offset: calc(-1 * var(--office-focus-width));
}
slot[name='end'] {
	display: flex;
	flex: none;
}
::slotted(.tab-scroll-more) {
	flex: none;
	align-self: center;
	inline-size: var(--office-target-size);
	block-size: var(--office-target-size);
	margin-inline: var(--office-space-1);
	padding: 0;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius);
	background: var(--office-background);
	color: var(--office-foreground);
	font: inherit;
	font-size: var(--office-font-size-lg);
	cursor: pointer;
}
::slotted(.tab-scroll-more[hidden]) {
	display: none;
}
::slotted(.tab-scroll-more:focus-visible) {
	outline: var(--office-focus-width) solid var(--office-ring);
}
::slotted([slot='search']) {
	align-self: center;
}
/* The auto start margin keeps the actions, and the collapse button after them, at the right end of
   the tab row even while the slot is empty. */
slot[name='actions'] {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--office-space-1);
	margin-inline: auto var(--office-space-1);
}

.collapse {
	flex: none;
	align-self: center;
	width: var(--office-target-size);
	height: var(--office-target-size);
	margin-inline: 0 var(--office-space-1);
	padding: 0;
	border: 0;
	border-radius: var(--office-radius-sm);
	background: none;
	color: var(--office-muted-foreground);
	cursor: pointer;
}
.collapse[hidden] {
	display: none;
}
.collapse:hover {
	background: var(--office-surface);
}
.collapse:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
}
.collapse .glyph {
	width: var(--office-icon-size);
	height: var(--office-icon-size);
	fill: none;
	stroke: currentColor;
	stroke-width: 1.5;
	transform: rotate(90deg);
}
.collapse[aria-pressed='true'] .glyph {
	transform: rotate(-90deg);
}
:host([collapsed][peek]) {
	position: relative;
}
:host([collapsed][peek]) ::slotted([data-ribbon-tab]:not([hidden])) {
	position: absolute;
	inset: 100% 0 auto;
	z-index: 60;
	border-bottom: var(--office-border-width) solid var(--office-border);
	background: var(--office-background);
	border-radius: 0 0 var(--_office-look-toolbar-radius, 0) var(--_office-look-toolbar-radius, 0);
	box-shadow: var(--office-shadow);
}

@media (max-width: 760px), (pointer: coarse) {
	.file,
	[role='tab'] {
		min-height: var(--office-target-size-touch);
	}
	[role='tab'] {
		min-width: var(--office-target-size-touch);
	}
}
@media (pointer: coarse) {
	.collapse {
		width: var(--office-target-size-touch);
		height: var(--office-target-size-touch);
	}
}
@media (max-width: 760px), (pointer: coarse) {
	.file {
		min-width: var(--office-ribbon-file-min-width);
	}
}
/* A phone portrait row cannot hold the tabs and the actions: the tabs keep the first row (File, a
   scrolling tab strip and its chevron) and the actions wrap under them. The strip has no basis, so
   the chevron never wraps onto a row of its own; the zero-height break ends the first row. */
@media (max-width: 520px) {
	.head {
		flex-wrap: wrap;
	}
	.head::after {
		content: '';
		order: 1;
		flex-basis: 100%;
	}
	[role='tablist'] {
		flex: 1 1 0;
	}
	slot[name='actions'] {
		order: 2;
	}
	.collapse {
		order: 3;
	}
}
@media (forced-colors: active) {
	.file {
		border: var(--office-border-width) solid ButtonText;
	}
	[role='tab'][aria-selected='true'],
	[role='tab'][data-contextual][aria-selected='true'] {
		color: CanvasText;
	}
	[role='tab'][aria-selected='true']::after,
	[role='tab'][data-contextual][aria-selected='true']::after {
		background: Highlight;
	}
}

/* See theme.ts. */
@media (forced-colors: active) {
	.file,
	.file:hover {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
	.file:focus-visible {
		outline-color: HighlightText;
	}
}
`,eo=class extends A{static styles=S(Ji);static properties={selected:{type:String,noAccessor:!0},label:{type:String},fileLabel:{attribute:"file-label",type:String},noFile:{attribute:"no-file",...$},fileExpanded:{attribute:"file-expanded",type:String},fileKeytip:{attribute:"file-keytip",type:String},collapsible:$,collapsed:$,peek:$,collapseLabel:{attribute:"collapse-label",type:String},items:{attribute:!1},tabs:{state:!0}};tabCue=new Gi(this);chosen=null;constructor(){super(),this.label=null,this.fileLabel=null,this.noFile=!1,this.fileExpanded=null,this.fileKeytip=null,this.collapsible=!1,this.collapsed=!1,this.peek=!1,this.collapseLabel=null,this.items=null,this.tabs=[]}get selected(){if(this.items)return this.items.some(t=>t.id===this.chosen)?this.chosen??"":"";let e=this.shown();return e.find(t=>t.dataset.ribbonTab===this.chosen)?.dataset.ribbonTab??e[0]?.dataset.ribbonTab??""}set selected(e){this.chosen=e,this.reflectAttribute("selected",e,{}),this.requestUpdate("selected")}focusFile(){let e=this.fileButton();e?e.focus():this.focusTab()}focusTab(){this.renderRoot.querySelector('[role="tab"][aria-selected="true"]')?.focus()}tabButton(e){return this.renderRoot.querySelector(`[role="tab"][data-tab="${CSS.escape(e)}"]`)}fileButton(){return this.noFile?null:this.renderRoot.querySelector(".file")}setTabHidden(e,t,i){let o=this.panels().find(r=>r.dataset.ribbonTab===e);if(!o)return;let a=new Set((o.dataset.tabHiddenBy??"").split(" ").filter(Boolean));i?a.add(t):a.delete(t),a.size?o.dataset.tabHiddenBy=[...a].join(" "):delete o.dataset.tabHiddenBy,o.toggleAttribute("data-tab-hidden",a.size>0)}panels(){return[...this.children].filter(e=>e instanceof HTMLElement&&!!e.dataset.ribbonTab)}shown(){return this.panels().filter(e=>e.dataset.tabHidden===void 0)}build(){this.tabs=this.items?Yi(this.items):Xi(this.shown())}userCollapsed;shortQuery;applyAuto=()=>{if(!this.collapsible)return;let e=Vi(this.shortQuery?.matches??!1,this.userCollapsed);e!==this.collapsed&&(this.collapsed=e,this.peek=!1)};setCollapsed(e){this.userCollapsed=e,e!==this.collapsed&&(this.collapsed=e,this.peek=!1,this.fire("office-ribbon-collapse",{collapsed:e}))}onOutside=e=>{e.composedPath().includes(this)||(this.peek=!1)};onTabDoubleClick(e){this.collapsible&&e.target.closest?.('[role="tab"]')&&this.setCollapsed(!this.collapsed)}onPanelClick(e){if(!this.collapsed||!this.peek)return;let t=e.target.closest?.("button");t&&!t.hasAttribute("aria-haspopup")&&!t.closest('[role="tablist"]')&&(this.peek=!1)}willUpdate(e){if(e.has("items")&&this.build(),e.has("collapsible")&&this.applyAuto(),e.has("peek")){let t=this.ownerDocument;this.peek?t.addEventListener("pointerdown",this.onOutside,!0):t.removeEventListener("pointerdown",this.onOutside,!0)}}choose(e){this.collapsible&&this.collapsed&&(this.peek=!0),!(e===this.selected&&!this.items)&&this.fire("office-ribbon-select",{tab:e},!0)&&(this.selected=e)}onTabClick(e){let t=e.target.closest?.('[role="tab"]');t&&this.choose(t.dataset.tab)}onHostKey=e=>{this.collapsible&&e.key==="F1"&&e.ctrlKey?(e.preventDefault(),this.setCollapsed(!this.collapsed)):e.key==="Escape"&&this.peek&&(this.peek=!1)};onKey(e){let t=[...this.renderRoot.querySelectorAll('[role="tab"]')],i=e.target.closest?.('[role="tab"]'),o=i?t.indexOf(i):t.findIndex(n=>n.dataset.tab===this.selected),a=Zi(t,o,e.key);if(!a)return;e.preventDefault();let r=a.dataset.tab;this.items?.some(n=>n.id===r&&n.activateOnFocus===!1)||this.choose(r),this.items?a.focus():this.focusTab()}watcher;connectedCallback(){this.build(),super.connectedCallback(),this.addEventListener("keydown",this.onHostKey),this.shortQuery=this.ownerDocument.defaultView?.matchMedia?.(Wi),this.shortQuery?.addEventListener("change",this.applyAuto),this.tabCue.ensure(),this.applyAuto();let e=this.ownerDocument.defaultView?.MutationObserver;this.watcher=e?new e(()=>this.build()):void 0,this.watcher?.observe(this,{attributes:!0,subtree:!0,attributeFilter:["data-tab-hidden","data-label"]})}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener("keydown",this.onHostKey),this.watcher?.disconnect(),this.tabCue.stop(),this.shortQuery?.removeEventListener("change",this.applyAuto),this.ownerDocument.removeEventListener("pointerdown",this.onOutside,!0),this.watcher=void 0}revealed;updated(){let e=this.selected;this.isConnected&&this.tabCue.ensure();let t=this.collapsed&&!this.peek;if(!this.items)for(let i of this.panels())i.hidden=t||i.dataset.ribbonTab!==e;this.revealed?.selected===e&&this.revealed.tabs===this.tabs||(this.revealed={selected:e,tabs:this.tabs},Qi(this.tabButton(e)))}render(){let e=this.selected;return s`
			<div class="head" part="head">
				<slot name="quick-access"></slot>
				<button
					class="file"
					part="file"
					type="button"
					aria-haspopup="dialog"
					aria-expanded=${String(this.fileExpanded==="true")}
					data-keytip=${x(this.noFile?void 0:this.fileKeytip??void 0)}
					?hidden=${h(this.noFile)}
					@click=${()=>this.fire("office-ribbon-file",{})}
					>${this.fileLabel??"File"}</button
				>
				<div
					role="tablist"
					part="tabs"
					aria-label=${this.label??"Ribbon"}
					@click=${this.onTabClick}
					@keydown=${this.onKey}
					@dblclick=${this.onTabDoubleClick}
				>
					${this.tabs.map(t=>s`<button
								type="button"
								role="tab"
								id="tab-${t.id}"
								data-tab=${t.id}
								data-contextual=${x(t.contextual?"":void 0)}
								data-keytip=${x(t.keytip)}
								data-keytip-panel=${x(t.keytipPanel)}
								title=${x(t.title)}
								aria-selected=${String(t.id===e)}
								tabindex=${t.id===e?0:-1}
								>${t.label}</button
							>`)}
				</div>
				<slot name="search"></slot>
				<slot name="end"></slot>
				<slot name="actions" part="actions"></slot>
				<button
					class="collapse"
					part="collapse"
					type="button"
					aria-pressed=${String(this.collapsed)}
					aria-label=${this.collapseLabel??"Collapse the ribbon"}
					title=${this.collapseLabel??"Collapse the ribbon"}
					?hidden=${!this.collapsible}
					@click=${()=>this.setCollapsed(!this.collapsed)}
				>
					${L("chevronLeft","glyph")}
				</button>
			</div>
			<slot @slotchange=${this.build} @click=${this.onPanelClick}></slot>
		`}},to=z("office-ui-ribbon",()=>eo),io=`:host {
	display: inline-flex;
	flex: none;
	align-items: center;
	gap: var(--office-space-1-5);
	padding-inline-start: var(--office-space-2);
	color: var(--office-foreground);
	font: inherit;
	font-size: var(--office-font-size);
}
[hidden] {
	display: none !important;
}
.glyph {
	flex: none;
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
.glyph:not([data-painted]) {
	display: none;
}
.mode {
	position: relative;
	display: inline-flex;
	align-items: center;
	height: var(--office-control-height-md);
}
.mode > .glyph {
	position: absolute;
	inset-inline-start: var(--office-space-2);
	pointer-events: none;
}
.mode-select {
	height: var(--office-control-height-md);
	padding: 0 var(--office-space-1-5) 0 calc(var(--office-space-2) * 2 + var(--office-icon-size-md));
	border: var(--office-border-width) solid var(--office-field-border);
	border-radius: var(--office-radius-sm);
	background: var(--office-background);
	color: var(--office-foreground);
	font: inherit;
	cursor: pointer;
}
button {
	position: relative;
	display: inline-flex;
	align-items: center;
	gap: var(--office-space-1-5);
	height: var(--office-control-height-md);
	padding: 0 var(--office-space-2-5);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-sm);
	background: transparent;
	color: var(--office-foreground);
	font: inherit;
	white-space: nowrap;
	cursor: pointer;
}
.comments:hover {
	background: var(--office-surface);
}
.comments[aria-pressed='true'] {
	background: var(--office-selected);
}
.badge {
	min-width: var(--office-space-4);
	padding: 0 var(--office-space-1);
	border-radius: var(--office-radius-full);
	background: var(--office-accent);
	color: var(--office-accent-foreground);
	font-size: var(--office-font-size-2xs);
	line-height: var(--office-space-4);
	text-align: center;
}
.share {
	padding: 0 var(--office-space-3);
	border-color: var(--office-accent);
	background: var(--office-accent);
	color: var(--office-accent-foreground);
}
.share:hover,
.share[aria-pressed='true'] {
	/* Darkened here rather than read from --office-accent-hover, which resolves where the theme
	   is installed and so would miss a product's own accent. */
	filter: brightness(0.88);
}
.mode-select:focus-visible,
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
/* Narrow windows keep the icons and drop the labels, as Office's simplified layout does. */
@media (max-width: 900px) {
	.label {
		display: none;
	}
	button {
		padding: 0 var(--office-space-1-5);
	}
}

/* Forced colours: selected, current and pressed states keep a system highlight. */
@media (forced-colors: active) {
	.comments[aria-pressed='true'] {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}

/* See theme.ts. */
@media (forced-colors: active) {
	.badge,
	.share {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`,oo=class extends A{static modeEvent="office-ribbon-mode";static commentsEvent="office-ribbon-comments";static shareEvent="office-ribbon-share";static styles=S(io);static properties={modes:{attribute:!1},mode:{type:String},modeLabel:{attribute:"mode-label",type:String},commentsLabel:{attribute:"comments-label",type:String},commentsTitle:{attribute:"comments-title",type:String},commentsPressed:{attribute:"comments-pressed",...$},commentsCount:{attribute:"comments-count",type:Number},noComments:{attribute:"no-comments",...$},shareLabel:{attribute:"share-label",type:String},shareTitle:{attribute:"share-title",type:String},sharePressed:{attribute:"share-pressed",...$},noShare:{attribute:"no-share",...$}};constructor(){super(),this.modes=[],this.mode="",this.modeLabel="Editing mode",this.commentsLabel="Comments",this.commentsTitle=null,this.commentsPressed=!1,this.commentsCount=0,this.noComments=!1,this.shareLabel="Share",this.shareTitle=null,this.sharePressed=!1,this.noShare=!1}control(e){return this.renderRoot.querySelector(`[part="${e}"]`)}onMode(e){e.stopPropagation();let t=e.target,i=t.value;t.value=this.mode,i!==this.mode&&this.fire(this.events().modeEvent,{mode:i})}events(){return this.constructor}updated(){let e=this.control("mode-select");e&&e.value!==this.mode&&(e.value=this.mode)}render(){let e=this.modes??[],t=Number(this.commentsCount)||0,i=this.commentsTitle??this.commentsLabel,o=this.shareTitle??this.shareLabel;return s`<label class="mode" part="mode" ?hidden=${e.length===0}>${L("pencil","glyph")}<select class="mode-select" part="mode-select" aria-label=${this.modeLabel} title=${this.modeLabel} @change=${this.onMode}>${e.map(a=>s`<option value=${a.value} ?selected=${a.value===this.mode}>${a.label}</option>`)}</select></label><button class="comments" part="comments" type="button" aria-label=${this.commentsLabel} title=${t>0?`${i} (${t})`:i} aria-pressed=${String(h(this.commentsPressed))} ?hidden=${h(this.noComments)} @click=${()=>this.fire(this.events().commentsEvent,{})}>${L("message","glyph")}<span class="label">${this.commentsLabel}</span>${t>0?s`<span class="badge" aria-hidden="true">${t}</span>`:""}</button><button class="share" part="share" type="button" aria-label=${this.shareLabel} title=${o} aria-pressed=${String(h(this.sharePressed))} ?hidden=${h(this.noShare)} @click=${()=>this.fire(this.events().shareEvent,{})}>${L("share","glyph")}<span class="label">${this.shareLabel}</span></button>`}},ao=z("office-ui-ribbon-actions",()=>oo),ro=`:host {
	display: inline-flex;
	vertical-align: middle;
}
button {
	box-sizing: border-box;
	position: relative;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: var(--office-space-1-5);
	min-width: var(--office-target-size);
	min-height: var(--office-target-size);
	padding: 0 var(--office-space-2);
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	color: var(--office-foreground);
	font: inherit;
	font-size: var(--office-font-size-sm);
	cursor: pointer;
	white-space: nowrap;
}
:host([variant='stacked']) button {
	flex-direction: column;
	padding: var(--office-space-1) var(--office-space-2);
}
button:hover:not(:disabled) {
	background: var(--office-surface);
}
button:active:not(:disabled) {
	background: var(--office-selected);
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
button[aria-pressed='true'],
button[aria-expanded='true'] {
	border-color: var(--office-accent);
	background: var(--office-surface);
}
:host([active]) button {
	background: var(--office-command-active);
	color: var(--office-accent-ink);
}
button:disabled {
	opacity: 0.5;
	cursor: not-allowed;
}
img.glyph,
svg {
	width: var(--office-icon-size-ml);
	height: var(--office-icon-size-ml);
	flex: none;
	color: var(--office-command-icon-color);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
img.glyph {
	object-fit: contain;
}
svg.glyph:not([data-painted]) {
	display: none;
}
.label[hidden],
.caret[hidden],
.badge[hidden] {
	display: none;
}
/* Office trails a menu chevron after the last line of the label. */
.caret {
	display: inline-block;
	width: var(--office-icon-size-xs);
	height: var(--office-icon-size-xs);
	margin-inline-start: var(--office-space-0);
	vertical-align: middle;
	color: var(--office-muted-foreground);
}
.badge {
	position: absolute;
	top: 0;
	inset-inline-end: 0;
	padding: 0 var(--office-space-0);
	border-radius: var(--office-radius-full);
	background: var(--office-accent);
	color: var(--office-accent-foreground);
	font-size: var(--office-font-size-3xs);
}

/* Large ribbon command: a big glyph above a two-line label. */
:host([size='large']) button {
	flex-direction: column;
	justify-content: flex-start;
	gap: var(--office-space-0);
	min-width: var(--office-command-large-min-width);
	max-width: var(--office-command-large-max-width);
	height: var(--office-command-large-height);
	padding: var(--office-space-0) var(--office-space-1);
	border: 0;
	white-space: normal;
	text-align: center;
	line-height: var(--office-line-height-tight);
}
:host([size='large']) .glyph {
	width: var(--office-command-large-icon);
	height: var(--office-command-large-icon);
}

/* Small ribbon command: icon and label in one row. */
:host([size='small']) button {
	justify-content: flex-start;
	min-width: 0;
	height: var(--office-control-height);
	min-height: var(--office-control-height);
	padding: 0 var(--office-space-1-5);
	border: 0;
	text-align: start;
}
:host([size='small']) .glyph {
	width: var(--office-command-small-icon);
	height: var(--office-command-small-icon);
}

/* Tall, label-less tool tiles (pens, erasers). */
:host([icon-only][tall]) button {
	min-width: var(--office-command-tall-min-width);
	height: var(--office-command-tall-height);
	padding: var(--office-space-1);
}
:host([icon-only][tall]) svg.glyph {
	width: var(--office-command-tall-icon);
	height: var(--office-command-tall-icon);
}
:host([icon-only][tall][active]) button {
	box-shadow: inset 0 0 0 var(--office-border-width) var(--office-accent);
}

@media (pointer: coarse), (max-width: 767px) {
	:host([size='small']) button {
		min-height: var(--office-target-size-touch);
	}
	:host([icon-only]) button {
		min-width: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	button {
		border-color: ButtonText;
		color: ButtonText;
		background: ButtonFace;
	}
	img.glyph,
	svg {
		color: ButtonText;
	}
	button:disabled {
		color: GrayText;
		border-color: GrayText;
	}
	button[aria-pressed='true'],
	button[aria-expanded='true'],
	:host([active]) button,
	:host([icon-only][tall][active]) button {
		/* No text backplate: it would paint Canvas behind the HighlightText label. */
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
		box-shadow: none;
	}
	button[aria-pressed='true'] svg,
	button[aria-expanded='true'] svg,
	:host([active]) button img.glyph,
	:host([active]) button svg {
		forced-color-adjust: none;
		color: HighlightText;
	}
}

/* See theme.ts. */
@media (forced-colors: active) {
	.badge {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`,so=e=>e===void 0?void 0:String(e),no=class extends A{static requestEvent="office-command";static idAttribute="command";static detailKey="command";static shadowRootOptions={...R.shadowRootOptions,delegatesFocus:!0};static styles=S(ro);static properties={disabled:$,pressed:Fe};static watched=["label","icon","icon-image","command","badge","caret","keyshortcuts","size","variant","active","tall","icon-only","expanded","title","aria-description"];constructor(){super(),this.disabled=!1}iconName(){return this.getAttribute("icon")}tooltip(e,t){return this.getAttribute("title")??(t?e:"")}showsCaret(){let e=this.getAttribute("caret");return e!==null&&e!=="false"}onKeydown(e){(e.key===" "||e.key==="Enter")&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.stopPropagation()}onClick(){let{requestEvent:e,idAttribute:t,detailKey:i}=this.constructor,o=this.getAttribute(t);!h(this.disabled)&&o&&this.fire(e,{[i]:o})}render(){let e=this.getAttribute("label")??"",t=this.getAttribute("icon-image"),i=t&&t.length<=2*1024*1024&&/^data:image\/png;base64,[a-z0-9+/]+={0,2}$/i.test(t)?t:void 0,o=this.hasAttribute("icon-only"),a=this.getAttribute("badge")??"",r=this.getAttribute("expanded"),n=this.tooltip(e,o);return s`<button
			part="button"
			type="button"
			?disabled=${h(this.disabled)}
			title=${n||C}
			aria-label=${x(o&&e?e:void 0)}
			aria-description=${this.getAttribute("aria-description")??C}
			aria-keyshortcuts=${x(this.getAttribute("keyshortcuts")||void 0)}
			aria-pressed=${x(so(this.pressed))}
			aria-expanded=${x(r===null?void 0:String(r!=="false"))}
			@click=${this.onClick}
			@keydown=${this.onKeydown}
			>${i?s`<img class="glyph" src=${i} alt="" />`:L(this.iconName())}<span
				class="label"
				?hidden=${o}
				>${e}${L("chevronDown","caret",!this.showsCaret())}</span
			><span class="badge" aria-hidden="true" ?hidden=${!a}>${a}</span></button
		>`}},Tt=z("office-ui-button",()=>no),lo=`:host {
	display: inline-flex;
	flex: none;
	align-self: stretch;
}
.group {
	position: relative;
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	justify-content: space-between;
	min-height: var(--office-ribbon-group-height);
	padding: var(--office-ribbon-group-padding);
}
/* Office draws a hairline between groups; a product may stop it short of the top and bottom. */
.group::after {
	content: '';
	position: absolute;
	top: var(--office-ribbon-separator-inset);
	bottom: var(--office-ribbon-separator-inset);
	inset-inline-end: 0;
	width: var(--office-border-width);
	background: var(--office-ribbon-separator);
}
:host(:last-child) .group::after {
	content: none;
}
.row {
	display: flex;
	align-items: flex-start;
	gap: var(--office-space-1);
	flex: 1;
}
/* One-line groups centre their commands on the whole group box. */
:host([data-compact-row]) .row {
	align-items: center;
}
/* Several small drop-down galleries stack in columns of three. A grid, not a wrapping flex column:
   Safari and Firefox size a column-wrap flex container as one column wide, so the later columns
   spilled over the next group there. */
:host([data-stack]) .row {
	display: grid;
	grid-auto-flow: column;
	grid-template-rows: repeat(3, max-content);
	grid-auto-columns: max-content;
	align-content: start;
	justify-content: start;
	max-height: var(--office-ribbon-stack-max-height);
	gap: var(--office-space-0);
}
/* An inline gallery with several small drop-downs beside it: three rows, the gallery spans them. */
:host([data-stack-beside]) .row {
	display: grid;
	grid-auto-flow: column;
	grid-template-rows: repeat(3, auto);
	align-items: center;
	gap: var(--office-space-0) var(--office-space-1);
}
:host([data-stack-beside]) ::slotted([data-stack-span]) {
	grid-row: 1 / span 3;
}
/* Small commands three to a column (PowerPoint's Arrange group). A product sets \`data-stack-small\`
   and flattens the wrappers around its buttons; the group's own measuring never touches it. */
:host([data-stack-small]:not([data-collapsed])) .row {
	display: grid;
	grid-auto-flow: column;
	grid-template-rows: repeat(3, minmax(var(--office-control-height), auto));
	grid-auto-columns: max-content;
	align-items: center;
	align-content: center;
	justify-items: start;
	gap: var(--office-border-width) var(--office-space-0);
}
::slotted(*) {
	flex-shrink: 0;
}
.foot {
	position: relative;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: var(--office-ribbon-caption-padding);
}
.caption {
	color: var(--office-muted-foreground);
	font-size: var(--office-ribbon-caption-size);
	line-height: var(--office-ribbon-caption-line-height);
	text-align: center;
	white-space: nowrap;
}
.launcher {
	position: absolute;
	inset-inline-end: var(--office-launcher-inset-end);
	bottom: var(--office-launcher-inset-bottom);
	display: inline-grid;
	place-items: center;
	width: var(--office-launcher-width);
	height: var(--office-launcher-height);
	padding: 0;
	border: 0;
	border-radius: var(--office-radius-xs);
	background: transparent;
	color: var(--office-muted-foreground);
	cursor: pointer;
}
.launcher:hover:not(:disabled) {
	background: var(--office-surface);
	color: var(--office-foreground);
}
.launcher:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
}
.launcher:disabled {
	opacity: 0.45;
	cursor: not-allowed;
}
.launcher[hidden] {
	display: none;
}
.launcher svg {
	width: var(--office-icon-size-xs);
	height: var(--office-icon-size-xs);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}

/* Collapsed (narrow window): the group is one button; its commands open in a popup. */
.face {
	display: none;
}
:host([data-collapsed]) .face {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: flex-start;
	gap: var(--office-space-0);
	min-width: var(--office-collapsed-group-min-width);
	min-height: var(--office-command-large-height);
	padding: var(--office-space-0) var(--office-space-1-5);
	border: 0;
	border-radius: var(--office-radius);
	background: transparent;
	color: var(--office-foreground);
	font: inherit;
	font-size: var(--office-font-size-sm);
	cursor: pointer;
}
.face > span {
	min-inline-size: min-content;
	max-inline-size: var(--office-collapsed-group-label-max);
	line-height: 1.15;
	white-space: normal;
	text-wrap: balance;
	overflow-wrap: normal;
	word-break: keep-all;
}
:host([data-collapsed]) .face:hover,
:host([data-open]) .face {
	background: var(--office-selected);
}
.face:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
.face svg {
	flex: none;
	width: var(--office-command-large-icon);
	height: var(--office-command-large-icon);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
	color: var(--office-command-icon-color);
}
.face svg.chev {
	width: var(--office-icon-size-xs);
	height: var(--office-icon-size-xs);
	color: currentColor;
}
:host([data-collapsed]) .foot,
:host([data-collapsed]) .row {
	display: none;
}
:host([data-collapsed][data-open]) .row {
	display: flex;
	flex-wrap: wrap;
	position: fixed;
	/* In the top layer (see updated()) the UA's popover inset and margin would centre it. */
	inset: auto;
	margin: 0;
	overflow: visible;
	top: var(--office-ribbon-collapse-y);
	left: var(--office-ribbon-collapse-x);
	z-index: var(--office-z-popover);
	box-sizing: border-box;
	max-width: calc(100vw - 2 * var(--office-space-2));
	padding: var(--office-space-2);
	background: var(--office-popover);
	color: var(--office-popover-foreground);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--_office-look-menu-radius, var(--office-radius-md));
	box-shadow: var(--_office-look-menu-shadow, var(--office-shadow));
}

@media (forced-colors: active) {
	.group::after {
		background: CanvasText;
	}
	.caption,
	.launcher {
		color: CanvasText;
	}
	:host([data-collapsed][data-open]) .row {
		border-color: CanvasText;
	}
}
`,co=e=>e.split(/(?<=\/)/u).map((t,i)=>i?s`<wbr />${t}`:t);function fo(e,t,i){let o=e.ownerDocument.defaultView?.getComputedStyle(e).getPropertyValue(t).trim(),a=o?.endsWith("px")?parseFloat(o):NaN;return Number.isFinite(a)?a:i}var ho=class extends A{static launcherEvent="office-command";static collapseEvent="office-ribbon-collapse-toggle";static styles=S(lo);static watched=["label","launcher","launcher-label","launcher-disabled","icon","data-open"];observer;launcherDetail(){let e=this.getAttribute("launcher");return e?{command:e}:null}iconName(){return this.getAttribute("icon")??"grid"}connectedCallback(){super.connectedCallback(),this.observe()}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect()}observe(){if(this.observer?.disconnect(),!this.isConnected)return;let e=this.ownerDocument.defaultView?.ResizeObserver;e&&(this.observer??=new e(()=>this.measure()));let t=this.renderRoot.querySelector("slot");for(let i of t?.assignedElements()??[])this.observer?.observe(i);this.measure()}measure(){let e=[...this.children],t=e.filter(r=>{let n=r.matches('[mode="dropdown"]')?r:r.querySelector('[mode="dropdown"]');return n!==null&&!n.hasAttribute("data-command-large")});this.toggleAttribute("data-stack",t.length>1&&t.length===e.length);let i=e.filter(r=>r.matches('[mode="inline"]')||r.querySelector('[mode="inline"]')!==null),o=i.length>0&&t.length>1&&t.length+i.length===e.length;this.toggleAttribute("data-stack-beside",o);for(let r of e)r.toggleAttribute("data-stack-span",o&&i.includes(r));let a=Math.max(0,...e.map(r=>r.getBoundingClientRect().height));a>0&&this.toggleAttribute("data-compact-row",a<=fo(this,"--office-ribbon-compact-row-max",36))}onLauncher(){if(this.hasAttribute("launcher-disabled"))return;let e=this.launcherDetail();e&&this.fire(this.constructor.launcherEvent,e)}onFace(){this.fire(this.constructor.collapseEvent,void 0)}updated(){let e=this.renderRoot.querySelector(".row");if(!e||typeof e.showPopover!="function")return;let t=this.hasAttribute("data-open")&&this.hasAttribute("data-collapsed");t&&!e.matches(":popover-open")?(e.popover="manual",e.showPopover()):!t&&e.hasAttribute("popover")&&(e.matches(":popover-open")&&e.hidePopover(),e.removeAttribute("popover"))}willUpdate(){this.setAttribute("role","group"),this.setAttribute("aria-label",this.getAttribute("label")??"")}render(){let e=this.getAttribute("label")??"",t=this.getAttribute("launcher-label")??`${e} options`;return s`
			<div class="group">
				<button
					class="face"
					type="button"
					aria-haspopup="true"
					aria-label=${e}
					aria-expanded=${String(this.hasAttribute("data-open"))}
					title=${e}
					@click=${this.onFace}
					>${L(this.iconName(),"face-icon")}<span>${co(e)}</span>${L("chevronDown","chev")}</button
				>
				<div class="row">
					<slot @slotchange=${this.observe}></slot>
				</div>
				<div class="foot">
					<span class="caption">${e}</span>
					<button
						class="launcher"
						type="button"
						aria-label=${t}
						title=${t}
						?hidden=${!this.hasAttribute("launcher")}
						?disabled=${this.hasAttribute("launcher-disabled")}
						@click=${this.onLauncher}
						>${L("launcher","launcher-icon")}</button
					>
				</div>
			</div>
		`}},Lt=z("office-ui-ribbon-group",()=>ho),uo=`/* Fill the ribbon row as a group does, so a group's caption keeps its place inside a section. */
:host {
	display: inline-flex;
	align-self: stretch;
	align-items: stretch;
}
::slotted(*) {
	flex: none;
}
`,po={display:"flex",flexDirection:"column",gap:P("--office-space-0")};function vt(e,t,i){i===void 0?e.removeAttribute(t):e.setAttribute(t,String(i))}function bo(e,t,i){e.setAttribute(i,t.id),e.setAttribute("label",t.label),e.setAttribute("title",t.title??t.label),e.setAttribute("icon",t.icon),t.badge?e.setAttribute("badge",String(t.badge)):e.removeAttribute("badge"),t.size&&e.setAttribute("size",t.size);for(let o of["disabled","active","compact","hidden","caret"])e.toggleAttribute(o,t[o]===!0);vt(e,"pressed",t.pressed),vt(e,"expanded",t.expanded)}var vo=class extends A{static styles=S(uo);static groupTag="office-ui-ribbon-group";static commandTag="office-ui-button";static groupIdAttribute="data-ribbon-group";static commandIdAttribute="command";#i=[];#e=new Map;#t=new Map;render(){return s`<slot></slot>`}get groups(){return this.#i}set groups(e){this.#i=e??[],this.#o()}connectedCallback(){super.connectedCallback(),this.#o()}#o(){let e=this.constructor,t=this.ownerDocument,i=this.#i,o=new Set(i.map(r=>r.id)),a=new Set(i.flatMap(r=>r.commands.map(n=>n.id)));for(let[r,n]of this.#t)a.has(r)||(n.remove(),this.#t.delete(r));for(let[r,n]of this.#e)o.has(r)||(n.el.remove(),this.#e.delete(r));for(let[r,n]of i.entries()){let d=this.#e.get(n.id);d||(d={el:t.createElement(e.groupTag),columns:new Map},this.#e.set(n.id,d)),d.el.setAttribute(e.groupIdAttribute,n.id),d.el.setAttribute("label",n.label),this.children[r]!==d.el&&this.insertBefore(d.el,this.children[r]??null);let u=new Map;for(let l of n.commands){let c=d.el;if(l.column!==void 0){let v=d.columns.get(l.column);v||(v=t.createElement("div"),Object.assign(v.style,po),d.columns.set(l.column,v),d.el.append(v)),c=v}let f=this.#t.get(l.id);f||(f=t.createElement(e.commandTag),this.#t.set(l.id,f)),bo(f,l,e.commandIdAttribute);let b=u.get(c)??0;c.children[b]!==f&&c.insertBefore(f,c.children[b]??null),u.set(c,b+1)}}}},go=z("office-ui-ribbon-section",()=>vo,[Lt,Tt]),mo=`:host {
	display: block;
	position: relative;
	box-sizing: border-box;
	background: var(--office-background);
	color: var(--office-muted-foreground);
	overflow: hidden;
	font-size: var(--office-font-size-3xs);
	font-family: var(--office-font);
}
:host(:not([orientation='vertical'])) {
	height: var(--office-ruler-size);
	border-bottom: var(--office-border-width) solid var(--office-border);
}
:host([orientation='vertical']) {
	width: var(--office-ruler-size);
	border-inline-end: var(--office-border-width) solid var(--office-border);
}
canvas {
	position: relative;
	display: block;
	width: 100%;
	height: 100%;
}
.margin {
	position: absolute;
	top: 0;
	bottom: 0;
	background: var(--office-selected);
}
:host([orientation='vertical']) .margin {
	top: auto;
	bottom: auto;
	left: 0;
	right: 0;
}
.marker {
	position: absolute;
	z-index: 1;
	width: 0;
	height: 0;
	margin-left: calc(var(--office-space-1) * -1);
	border-right: var(--office-space-1) solid transparent;
	border-left: var(--office-space-1) solid transparent;
	cursor: ew-resize;
	touch-action: none;
	pointer-events: auto;
}
.marker::after {
	content: '';
	position: absolute;
	inset: calc(var(--office-space-1-5) * -1);
	margin-left: calc(var(--office-space-1) * -1);
}
.marker.top {
	top: var(--office-space-px);
	border-top: var(--office-space-1-5) solid var(--office-accent);
}
.marker.bottom {
	bottom: var(--office-space-px);
	border-bottom: var(--office-space-1-5) solid var(--office-accent);
}
:host([orientation='vertical']) .marker {
	margin-top: calc(var(--office-space-1) * -1);
	margin-left: 0;
	border: 0;
	border-top: var(--office-space-1) solid transparent;
	border-bottom: var(--office-space-1) solid transparent;
	cursor: ns-resize;
}
:host([orientation='vertical']) .marker.top {
	top: auto;
	left: var(--office-space-px);
	border-left: var(--office-space-1-5) solid var(--office-accent);
}
:host([orientation='vertical']) .marker.bottom {
	right: var(--office-space-px);
	bottom: auto;
	border-right: var(--office-space-1-5) solid var(--office-accent);
}
`;function wo(e){return e>=192?16:e>=96?8:e>=48?4:2}var yo=class extends A{static styles=S(mo);static properties={orientation:{type:String,reflect:!0},origin:{type:Number},scale:{type:Number},direction:{type:String},density:{type:Number},extent:{type:Number},marginStart:{type:Number},marginEnd:{type:Number},zoom:{type:Number},labelsWithinMargins:{type:Boolean},label:{type:String},markers:{attribute:!1}};frame=0;zoomApplied=!1;observer;constructor(){super(),this.orientation="",this.origin=0,this.scale=96,this.direction="",this.density=1,this.extent=0,this.marginStart=0,this.marginEnd=0,this.zoom=1,this.labelsWithinMargins=!1,this.label="",this.markers=[]}connectedCallback(){super.connectedCallback();let e=this.ownerDocument.defaultView?.ResizeObserver;this.observer=e?new e(()=>this.schedule()):void 0,this.observer?.observe(this),this.schedule()}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),this.frame&&this.ownerDocument.defaultView?.cancelAnimationFrame?.(this.frame),this.frame=0}schedule(){if(this.frame||!this.isConnected)return;let e=this.ownerDocument.defaultView;this.frame=e?.requestAnimationFrame?.(()=>this.draw())??0,this.frame||this.draw()}willUpdate(){this.label?(this.removeAttribute("aria-hidden"),this.setAttribute("role","img"),this.setAttribute("aria-label",this.label)):(this.setAttribute("aria-hidden","true"),this.getAttribute("role")==="img"&&this.removeAttribute("role"),this.removeAttribute("aria-label"))}updated(){this.extent>0&&this.style.setProperty(this.orientation==="vertical"?"height":"width",`${this.extent}px`),this.zoom!==1&&this.zoom>0?(this.style.setProperty("zoom",String(this.zoom)),this.zoomApplied=!0):this.zoomApplied&&(this.style.removeProperty("zoom"),this.zoomApplied=!1),this.schedule()}get zoomFactor(){return this.zoom>0?this.zoom:1}pointerPosition(e){let t=this.getBoundingClientRect();return(this.orientation==="vertical"?e.clientY-t.top:e.clientX-t.left)/this.zoomFactor}emit(e,t){this.dispatchEvent(new CustomEvent(e,{detail:t,bubbles:!0,composed:!0}))}dragMarker(e,t){if(e.button!==0)return;e.preventDefault();let i=e.currentTarget;i.setPointerCapture?.(e.pointerId);let o=r=>this.emit("ruler-marker-move",{name:t,position:this.pointerPosition(r)}),a=r=>{i.removeEventListener("pointermove",o),i.removeEventListener("pointerup",a),i.removeEventListener("pointercancel",a),this.emit(r.type==="pointerup"?"ruler-marker-commit":"ruler-marker-cancel",{name:t,position:this.pointerPosition(r)})};i.addEventListener("pointermove",o),i.addEventListener("pointerup",a),i.addEventListener("pointercancel",a)}draw(){this.frame=0;let e=this.renderRoot.querySelector("canvas");if(!e)return;let t=this.ownerDocument.defaultView,i=this.orientation==="vertical",o=this.direction==="reverse",a=this.getBoundingClientRect(),r=(i?this.offsetHeight:this.offsetWidth)||(i?a.height:a.width),n=(i?this.offsetWidth||a.width:this.offsetHeight||a.height)||parseFloat(B["--office-ruler-size"]),d=(t?.devicePixelRatio??1)*this.zoomFactor;e.width=Math.max(1,Math.round((i?n:r)*d)),e.height=Math.max(1,Math.round((i?r:n)*d));let u=e.getContext?.("2d");if(!u||!r)return;u.scale(d,d);let l=t?.getComputedStyle(this),c=l?.color||B["--office-muted-foreground"];u.strokeStyle=c,u.fillStyle=c,u.lineWidth=1,u.font=`${l?.fontSize||B["--office-font-size-3xs"]} ${l?.fontFamily||B["--office-font"]}`;let f=Number.isFinite(this.origin)?this.origin:0,b=Math.max(1,Number.isFinite(this.scale)?this.scale:96),v=this.density>0&&this.density<=1?this.density:1,w=Math.max(1,Math.round(wo(b)*v)),m=b/w,O=o?-1:1,p=(0-f)/(O*m),k=(r-f)/(O*m),E=Math.floor(Math.min(p,k))-1,y=Math.ceil(Math.max(p,k))+1;u.beginPath();for(let g=E;g<=y;g++){let T=Math.round(f+O*g*m)+.5,D=g%w===0?n:g%(w/2)===0?n*.5:n*.3;if(i?(u.moveTo(n,T),u.lineTo(n-D,T)):(u.moveTo(T,n),u.lineTo(T,n-D)),g%w!==0||this.labelsWithinMargins&&(g<0||T<this.marginStart||T>r-this.marginEnd))continue;let M=String(g/w);i?(u.save(),u.translate(9,T-2),u.rotate(-Math.PI/2),u.fillText(M,0,0),u.restore()):u.fillText(M,T+2,9)}u.stroke()}render(){let e=this.orientation==="vertical",t=(i,o)=>o>0?s`<div
						class="margin"
						data-margin=${i}
						style="${i==="start"?e?"top":"left":e?"bottom":"right"}:0;${e?"height":"width"}:${o}px"
					></div>`:C;return s`${t("start",this.marginStart)}${t("end",this.marginEnd)}<canvas
			></canvas>${this.markers.map(i=>s`<div
						class="marker ${i.edge==="top"?"top":"bottom"}"
						data-marker=${i.name}
						style="${e?"top":"left"}:${i.position}px"
						aria-label=${i.label??C}
						@pointerdown=${o=>this.dragMarker(o,i.name)}
					></div>`)}`}},xo=z("office-ui-ruler",()=>yo),se={displayName:"",avatarColor:"#6366f1"},we=["#6366f1","#c2431f","#0891b2","#16a34a","#ca8a04","#db2777","#64748b"],Ce="ooxml-office-profile",ko=/^#[0-9a-f]{6}$/i;function Ae(e){let t=e&&typeof e=="object"?e:{},i=typeof t.displayName=="string"?t.displayName.trim().slice(0,64):"",o=typeof t.avatarColor=="string"&&ko.test(t.avatarColor)?t.avatarColor:se.avatarColor,a=typeof t.initial=="string"&&t.initial.trim()?t.initial.trim().slice(0,2):void 0;return{displayName:i,avatarColor:o,...a?{initial:a}:{}}}function gt(e){return(e.initial??ee(e.displayName)).toUpperCase()}var Ee=()=>{try{return typeof localStorage>"u"?void 0:localStorage}catch{return}};function Qr(e=Ee(),t=Ce){try{let i=e?.getItem(t);return i?Ae(JSON.parse(i)):{...se}}catch{return{...se}}}function Jr(e,t=Ee(),i=Ce){try{t?.setItem(i,JSON.stringify(Ae(e)))}catch{}}function es(e=Ee(),t=Ce){try{e?.removeItem(t)}catch{}}var $o=`:host {
	display: block;
	font-family: var(--office-font);
	font-size: var(--office-font-size);
}
h2 {
	margin: 0 0 var(--office-space-3);
	font-size: var(--office-font-size-lg);
	font-weight: 600;
}
.who {
	display: flex;
	align-items: center;
	gap: var(--office-space-3);
	margin-bottom: var(--office-space-3);
}
.avatar {
	display: grid;
	place-items: center;
	width: var(--office-avatar-size);
	height: var(--office-avatar-size);
	border-radius: 50%;
	color: var(--office-accent-foreground);
	font-weight: var(--office-font-weight-bold);
	font-size: var(--office-font-size-xl);
	flex: none;
}
.name {
	font-size: var(--office-font-size-md);
	font-weight: 600;
}
.note {
	margin: var(--office-space-0) 0 0;
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-sm);
}
label {
	display: grid;
	gap: var(--office-space-1);
	max-width: var(--office-account-field-width);
	margin-bottom: var(--office-space-3);
}
input {
	min-height: var(--office-field-height);
	box-sizing: border-box;
	padding: var(--office-space-0) var(--office-space-1-5);
	font: inherit;
	color: inherit;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-sm);
	background: var(--office-background);
}
.swatches {
	display: flex;
	flex-wrap: wrap;
	gap: var(--office-space-1-5);
	margin: var(--office-space-1) 0 var(--office-space-3);
}
.swatches button {
	width: var(--office-target-size);
	height: var(--office-target-size);
	padding: 0;
	border: var(--office-border-width-thick) solid transparent;
	border-radius: 50%;
	cursor: pointer;
}
.swatches button[aria-checked='true'] {
	border-color: var(--office-foreground);
	box-shadow: inset 0 0 0 var(--office-border-width-thick) var(--office-background);
}
.swatches button:focus-visible,
input:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
@media (forced-colors: active) {
	.swatches button {
		forced-color-adjust: none;
	}
}

/* Forced colours: selected, current and pressed states keep a system highlight. */
@media (forced-colors: active) {
	.swatches button[aria-checked='true'] {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
img.avatar {
	object-fit: cover;
}
.actions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--office-space-3);
	margin-bottom: var(--office-space-3);
}
.actions button {
	min-height: var(--office-field-height);
	font: inherit;
}
`,mt=e=>{try{return e&&new URL(e).protocol==="https:"?new URL(e).href:void 0}catch{return}},zo=class extends A{static styles=S($o);current={...se};static properties={hostProfile:{attribute:!1},hostLabels:{attribute:!1}};constructor(){super(),this.hostProfile=void 0,this.hostLabels={heading:"Account",manage:"Manage Account",signOut:"Sign Out"}}renderHost(e){let t=mt(e.avatarUrl),i=mt(e.manageUrl),o=this.hostLabels;return s`
			<h2>${o.heading}</h2>
			<div class="who" part="host-profile">
				${t?s`<img class="avatar" alt="" src=${t} referrerpolicy="no-referrer" />`:s`<div
								class="avatar"
								aria-hidden="true"
								style="background:${this.current.avatarColor}"
								>${gt({...this.current,displayName:e.name})}</div
							>`}
				<div>
					<div class="name">${e.name}</div>
					${e.email?s`<p class="note">${e.email}</p>`:""}
					${e.organization?s`<p class="note">${e.organization}</p>`:""}
				</div>
			</div>
			<div class="actions">
				${i?s`<a href=${i} target="_blank" rel="noopener noreferrer">${o.manage}</a>`:""}
				${e.canSignOut?s`<button type="button" @click=${()=>this.fire("office-account-sign-out",{})}
								>${o.signOut}</button
							>`:""}
			</div>
			<slot name="sign-in"></slot>
			<slot></slot>
		`}get profile(){return{...this.current}}set profile(e){this.current=Ae(e),this.requestUpdate("profile")}change(e){this.profile=e,this.fire("office-profile-change",{profile:this.profile})}onSwatchKey(e){let t={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];if(!t)return;e.preventDefault();let i=we,o=Math.max(0,i.indexOf(this.current.avatarColor)),a=i[(o+t+i.length)%i.length];this.change({...this.current,avatarColor:a}),this.renderRoot.querySelector(`[data-color="${a}"]`)?.focus()}render(){if(this.hostProfile)return this.renderHost(this.hostProfile);let{displayName:e,avatarColor:t}=this.current,i=we.includes(t);return s`
			<h2>User Information</h2>
			<div class="who">
				<div class="avatar" aria-hidden="true" style="background:${t}"
					>${gt(this.current)}</div
				>
				<div>
					<div class="name">${e||"No display name"}</div>
					<p class="note">Stored on this device only. Never sent anywhere.</p>
				</div>
			</div>
			<label>
				Display name
				<input
					type="text"
					maxlength="64"
					autocomplete="name"
					.value=${e}
					@change=${o=>this.change({...this.current,displayName:o.target.value.trim()})}
				/>
			</label>
			<div id="color-label">Avatar colour</div>
			<div
				class="swatches"
				role="radiogroup"
				aria-labelledby="color-label"
				@keydown=${this.onSwatchKey}
			>
				${we.map((o,a)=>{let r=o===t;return s`<button
						type="button"
						role="radio"
						aria-label=${o}
						aria-checked=${String(r)}
						tabindex=${r||!i&&a===0?0:-1}
						data-color=${o}
						style="background:${o}"
						@click=${()=>this.change({...this.current,avatarColor:o})}
					></button>`})}
			</div>
			<slot name="sign-in"></slot>
			<slot></slot>
		`}},So=z("office-ui-account",()=>zo),Co=`:host {
	display: inline-flex;
	width: 1em;
	height: 1em;
}
svg {
	width: 1em;
	height: 1em;
	fill: none;
	stroke: currentColor;
	stroke-width: 1.5;
	stroke-linecap: round;
	stroke-linejoin: round;
}
`,Ao=class extends A{static styles=S(Co);static properties={name:{type:String},label:{type:String}};constructor(){super(),this.name="",this.label=""}willUpdate(){this.label?(this.setAttribute("role","img"),this.setAttribute("aria-label",this.label),this.removeAttribute("aria-hidden")):(this.removeAttribute("role"),this.removeAttribute("aria-label"),this.setAttribute("aria-hidden","true"))}render(){return L(this.name,"icon")}},Eo=z("office-ui-icon",()=>Ao),To=`:host {
	display: inline-flex;
	align-items: center;
	min-width: 0;
	font-family: var(--office-font);
}
.field {
	display: flex;
	align-items: center;
	gap: var(--office-space-1-5);
	width: 100%;
	min-width: 0;
	height: var(--office-target-size);
	padding: 0 var(--office-space-2);
	box-sizing: border-box;
	border: var(--office-border-width) solid var(--office-field-border);
	border-radius: var(--office-radius);
	color: var(--office-muted-foreground);
}
.field:hover,
.field:focus-within {
	background: var(--office-background);
}
.field:focus-within {
	border-color: var(--office-field-border-focus);
	/* A hairline border's new colour never reaches 3:1 against the colour it replaces
	   (WCAG 1.4.11), so the box carries the shared ring. Inset: the field fills its own box. */
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
input {
	flex: 1;
	min-width: 0;
	border: 0;
	outline: 0;
	background: transparent;
	color: var(--office-foreground);
	font: inherit;
	font-size: var(--office-font-size);
}
svg {
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	flex: none;
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
ul {
	position: fixed;
	inset: auto;
	margin: 0;
	padding: var(--office-space-1);
	min-width: var(--office-search-popup-min-width);
	max-height: var(--office-search-popup-max-height);
	overflow: auto;
	box-sizing: border-box;
	list-style: none;
	background: var(--office-background);
	color: var(--office-foreground);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--_office-look-menu-radius, var(--office-radius));
	box-shadow: var(--_office-look-menu-shadow, var(--office-shadow));
	font-size: var(--office-font-size-sm);
}
ul[hidden] {
	display: none;
}
li {
	display: flex;
	flex-direction: column;
	justify-content: center;
	min-height: var(--office-target-size);
	padding: var(--office-space-0) var(--office-space-2-5);
	border-radius: var(--office-radius-sm);
	cursor: pointer;
}
li[data-active] {
	background: var(--office-surface);
}
li[aria-disabled='true'] {
	cursor: not-allowed;
	color: var(--office-muted-foreground);
}
li small {
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-xs);
}
li.empty {
	cursor: default;
	color: var(--office-muted-foreground);
}

@media (forced-colors: active) {
	.field,
	ul {
		border-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	li[data-active] {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
	}
}
`,Lo=0,Oo=class extends A{static shadowRootOptions={...R.shadowRootOptions,delegatesFocus:!0};static styles=S(To);static properties={placeholder:{type:String},label:{type:String},limit:{type:String},found:{state:!0},active:{state:!0},isOpen:{state:!0}};items=[];uid=`office-command-search-${++Lo}`;constructor(){super(),this.placeholder=null,this.label=null,this.limit=null,this.found=[],this.active=-1,this.isOpen=!1}get commands(){return this.items.map(e=>({...e}))}set commands(e){this.items=(Array.isArray(e)?e:[]).filter(t=>t&&typeof t.id=="string").map(t=>({...t,label:String(t.label??"")})),this.isOpen&&this.search()}disconnectedCallback(){super.disconnectedCallback(),this.hide()}get input(){return this.renderRoot.querySelector("input")}get list(){return this.renderRoot.querySelector("ul")}search(){let e=(this.input?.value??"").trim().toLowerCase();if(!e)return this.hide();let t=Math.max(1,Number(this.limit)||8),i=o=>(o.disabled?2:0)+(o.label.toLowerCase().startsWith(e)?0:1);this.found=this.items.map((o,a)=>({item:o,order:a})).filter(({item:o})=>`${o.label} ${o.keywords??""} ${o.description??""}`.toLowerCase().includes(e)).sort((o,a)=>i(o.item)-i(a.item)||o.order-a.order).map(({item:o})=>o).slice(0,t),this.active=this.found.findIndex(o=>!o.disabled),this.isOpen=!0}hide(){this.isOpen=!1}move(e){let t=this.found.map((o,a)=>o.disabled?-1:a).filter(o=>o>=0);if(!t.length)return;let i=t.indexOf(this.active);this.active=t[(i+e+t.length)%t.length]}choose(e){let t=this.found[e];!t||t.disabled||(this.input&&(this.input.value=""),this.hide(),this.fire("office-command",{command:t.id}))}onKey(e){e.key==="ArrowDown"||e.key==="ArrowUp"?(e.preventDefault(),this.isOpen?this.move(e.key==="ArrowDown"?1:-1):this.search()):e.key==="Enter"?(e.preventDefault(),this.choose(this.active)):e.key==="Escape"&&(e.preventDefault(),e.stopPropagation(),this.isOpen?this.hide():this.input&&(this.input.value=""))}updated(e){let t=this.list;if(!(!t||!e.has("isOpen"))){if(this.isOpen){let i=this.input?.getBoundingClientRect();i&&(t.style.left=`${Math.round(i.left)}px`,t.style.top=`${Math.round(i.bottom+4)}px`),t.hasAttribute("popover")&&!t.matches(":popover-open")&&t.showPopover?.()}else if(t.hasAttribute("popover"))try{t.hidePopover?.()}catch{}}}optionTemplates(){return this.found.length?this.found.map((e,t)=>{let i=e.disabled?e.title??"Not available":e.description;return s`<li
				id="${this.uid}-${t}"
				data-index=${t}
				role="option"
				aria-selected=${String(t===this.active)}
				aria-disabled=${x(e.disabled?"true":void 0)}
				?data-active=${t===this.active}
				><span>${e.label}</span>${i?s`<small>${i}</small>`:""}</li
			>`}):s`<li class="empty" role="option" aria-disabled="true">No matching commands</li>`}render(){let e=this.placeholder??"Tell me what you want to do",t=typeof HTMLElement.prototype.showPopover=="function",i=this.isOpen&&this.found.length&&this.active>=0?`${this.uid}-${this.active}`:void 0;return s`
			<div class="field">
				${L("search","icon")}
				<input
					type="search"
					autocomplete="off"
					spellcheck="false"
					role="combobox"
					aria-autocomplete="list"
					aria-expanded=${String(this.isOpen)}
					aria-controls="${this.uid}-list"
					aria-label=${this.label??e}
					aria-activedescendant=${x(i)}
					placeholder=${e}
					@input=${this.search}
					@keydown=${this.onKey}
					@blur=${this.hide}
				/>
			</div>
			<ul
				id="${this.uid}-list"
				role="listbox"
				popover=${x(t?"manual":void 0)}
				?hidden=${!t&&!this.isOpen}
				@pointerdown=${o=>o.preventDefault()}
				@click=${o=>{let a=o.target.closest("li[data-index]");a&&this.choose(Number(a.dataset.index))}}
				>${this.isOpen?this.optionTemplates():""}</ul
			>
		`}},Do=z("office-ui-command-search",()=>Oo),Po=`:host {
	display: contents;
}
:host([data-controlled]) {
	display: block;
	position: fixed;
	z-index: var(--office-z-popover);
	color: var(--office-popover-foreground);
	font: var(--office-font-size-sm) / var(--office-line-height) var(--office-font);
}
:host([data-controlled][hidden]) {
	display: none;
}

/* Children mode: a popover panel around the slotted menu items. */
.panel {
	position: fixed;
	inset: auto;
	margin: 0;
	min-width: var(--office-context-menu-min-width);
	padding: var(--office-space-1);
	box-sizing: border-box;
	background: var(--office-background);
	color: var(--office-foreground);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--_office-look-menu-radius, var(--office-radius));
	box-shadow: var(--_office-look-menu-shadow, var(--office-shadow));
	font-family: var(--office-font);
}
.panel[hidden] {
	display: none;
}

/* Controlled mode: the host is the fixed box; rows are drawn here from \`state\`. */
.menu {
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	min-width: var(--office-menu-min-width);
	max-height: calc(100vh - 2 * var(--office-space-2));
	overflow-y: auto;
	padding: var(--office-space-1-5) 0;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--_office-look-menu-radius, var(--office-radius-md));
	background: var(--office-popover);
	color: inherit;
	box-shadow: var(--_office-look-menu-shadow, var(--office-shadow-lg));
	-webkit-user-select: none;
	user-select: none;
}
.menu:focus {
	outline: none;
}
.item {
	box-sizing: border-box;
	display: flex;
	align-items: center;
	gap: var(--office-space-1-5);
	width: 100%;
	min-height: var(--office-field-height);
	padding: var(--office-space-1-5) var(--office-space-3);
	border: 0;
	background: transparent;
	color: inherit;
	font: inherit;
	text-align: start;
	white-space: nowrap;
	cursor: pointer;
}
.item:hover:not(:disabled),
.item:focus:not(:disabled) {
	background: var(--office-selected);
	outline: none;
}
.item:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
.item:disabled {
	opacity: 0.45;
	cursor: default;
}
.item.danger {
	color: var(--office-danger);
}
.item svg {
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	flex: none;
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
.check {
	flex: none;
	width: var(--office-icon-size);
	text-align: center;
}
.shortcut {
	margin-inline-start: auto;
	padding-inline-start: var(--office-space-4);
	color: var(--office-muted-foreground);
}
.separator {
	height: var(--office-border-width);
	margin: var(--office-space-1) 0;
	background: var(--office-border);
}
.heading {
	padding: var(--office-space-1-5) var(--office-space-3) var(--office-space-0);
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-2xs);
	font-weight: var(--office-font-weight-bold);
	letter-spacing: 0.06em;
	text-transform: uppercase;
}

@media (pointer: coarse) {
	.item {
		min-height: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	.panel,
	.menu {
		border-color: CanvasText;
		background: Canvas;
		color: CanvasText;
		box-shadow: none;
	}
	.item,
	.item.danger {
		color: CanvasText;
	}
	.item:disabled {
		color: GrayText;
		opacity: 1;
	}
	.item:hover:not(:disabled),
	.item:focus:not(:disabled) {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
	}
	.separator {
		background: CanvasText;
	}
	.heading {
		color: CanvasText;
	}
}
`,qo="office-ui-menu-item:not([disabled]):not([hidden])",Mo=700,W=new WeakMap,Ro=(e,t)=>JSON.stringify(e)!==JSON.stringify(t),_o=class extends A{static requestEvent="office-menu-request";static closeEvent="office-menu-close";static markerPattern=/^data-[a-z0-9-]+$/;static styles=S(Po);static properties={label:{type:String},open:{attribute:"data-open",...$}};model=Ze;controlled=!1;returnFocus=null;outside;active=-1;focused=!1;query="";queryTimer;markers=[];listening=!1;opener=null;constructor(){super(),this.label=null,this.open=!1,this.addEventListener("office-command",()=>this.close())}get panel(){return this.renderRoot.querySelector(".panel")}get rows(){return[...this.renderRoot.querySelectorAll(".item")]}config(){return this.constructor}connectedCallback(){let e=this.hasUpdated;this.controlled&&(this.opener=this.deepActive()),super.connectedCallback(),this.controlled&&e&&this.settle()}disconnectedCallback(){if(super.disconnectedCallback(),this.close(),!this.controlled)return;this.stopListening(),clearTimeout(this.queryTimer),this.focused=!1;let e=this.opener;this.opener=null;let t=this.ownerDocument.activeElement;e?.isConnected&&(!t||t===this.ownerDocument.body)&&e.focus({preventScroll:!0})}typeAhead(e,t,i){return this.query+=i,clearTimeout(this.queryTimer),this.queryTimer=setTimeout(()=>this.query="",Mo),Qe(e,t,this.query)}isTypeAhead(e){return e.key.length===1&&e.key!==" "&&!e.ctrlKey&&!e.metaKey&&!e.altKey}items(){return[...this.querySelectorAll(qo)]}openAt(e,t,i=this.deepActive()){let o=this.ownerDocument,a=this.panel;if(!a)return;this.returnFocus=i,a.hasAttribute("popover")?this.open||a.showPopover?.():(this.outside??=u=>{u.composedPath().includes(this)||this.close()},o.addEventListener("pointerdown",this.outside,!0)),this.open=!0;let r=o.defaultView,{left:n,top:d}=fe({x:e,y:t,width:a.offsetWidth,height:a.offsetHeight,viewportWidth:r?.innerWidth??e,viewportHeight:r?.innerHeight??t,margin:4});a.style.left=`${Math.round(n)}px`,a.style.top=`${Math.round(d)}px`,this.items()[0]?.focus()}close(){if(!this.open)return;let e=this.panel;if(e?.hasAttribute("popover"))try{e.hidePopover?.()}catch{}this.closed(!0)}closed(e){this.open&&(this.open=!1,this.outside&&this.ownerDocument.removeEventListener("pointerdown",this.outside,!0),e&&this.returnFocus?.focus?.(),this.returnFocus=null)}onChildKey(e){let t=this.items(),i=t.findIndex(a=>a===e.target||a.contains(e.target)),o=a=>{e.preventDefault(),t[(a+t.length)%t.length]?.focus()};if(e.key==="ArrowDown")o(i+1);else if(e.key==="ArrowUp")o(i-1);else if(e.key==="Home")o(0);else if(e.key==="End")o(t.length-1);else if(e.key==="Escape"||e.key==="Tab")e.key==="Escape"&&e.preventDefault(),this.close();else if(this.isTypeAhead(e)){let a=t.map(n=>({label:n.getAttribute("label")??n.textContent??""})),r=this.typeAhead(a,i,e.key);r>=0&&o(r)}}get state(){return this.model}set state(e){let t=this.model;this.model=e,this.controlled||(this.controlled=!0,this.toggleAttribute("data-controlled",!0),this.isConnected&&(this.opener=this.deepActive())),Ro(e,t)&&this.requestUpdate("state",t)}deepActive(){let e=this.ownerDocument.activeElement;for(;e?.shadowRoot?.activeElement;)e=e.shadowRoot.activeElement;return e instanceof HTMLElement&&e!==this.ownerDocument.body?e:null}willUpdate(e){if(this.controlled&&e.has("state")){let{items:t,markers:i,zIndex:o}=this.model;this.toggleAttribute("hidden",t.length===0),this.applyMarkers(i??[]),this.hostWrite(()=>{o!==void 0?this.style.zIndex=String(o):this.style.removeProperty("z-index")});let a=t[this.active];this.active=a&&!a.disabled?this.active:I(t,-1,1)}}updated(e){this.controlled&&e.has("state")&&this.settle()}settle(){let{items:e,autoFocus:t}=this.model;if(e.length===0){this.stopListening(),this.focused=!1;return}this.isConnected&&(this.place(),this.listen(),!this.focused&&t!==!1?(this.focused=!0,this.focusRow(I(e,-1,1))):this.focused&&this.active>=0&&this.rows[this.active]?.focus({preventScroll:!0}))}applyMarkers(e){for(let i of this.markers)this.removeAttribute(i);let t=this.config().markerPattern;this.markers=e.filter(i=>t.test(i));for(let i of this.markers)this.setAttribute(i,"true")}place(){let e=this.ownerDocument.defaultView;this.style.left=`${this.model.x}px`,this.style.top=`${this.model.y}px`;let t=this.getBoundingClientRect(),{left:i,top:o}=fe({x:this.model.x,y:this.model.y,width:t.width,height:t.height,viewportWidth:e?.innerWidth??t.right,viewportHeight:e?.innerHeight??t.bottom});this.style.left=`${i}px`,this.style.top=`${o}px`}focusRow(e){if(e<0)return;this.active=e;let t=this.rows;t.forEach((i,o)=>i.tabIndex=o===e?0:-1),t[e]?.focus({preventScroll:!0})}onRowKey(e){let t=this.model.items,i=-2;e.key==="ArrowDown"?i=I(t,this.active,1):e.key==="ArrowUp"?i=I(t,this.active,-1):e.key==="Home"?i=I(t,-1,1):e.key==="End"?i=I(t,t.length,-1):this.isTypeAhead(e)&&(i=this.typeAhead(t,this.active,e.key)),i!==-2&&(e.preventDefault(),this.focusRow(i))}onRowOver(e){let t=e.target?.closest("button"),i=t?this.rows.indexOf(t):-1;i>=0&&!t?.disabled&&i!==this.active&&this.focusRow(i)}dismiss(e){this.fire(this.config().closeEvent,{reason:e})}onDocumentKey=e=>{W.get(this.ownerDocument)?.at(-1)===this&&(e.key==="Escape"?(e.preventDefault(),e.stopPropagation(),this.dismiss("escape")):e.key==="Tab"&&this.dismiss("tab"))};onDocumentPointer=e=>{e.composedPath().includes(this)||this.dismiss("outside")};listen(){if(this.listening)return;this.listening=!0;let e=this.ownerDocument;W.set(e,[...W.get(e)??[],this]),e.addEventListener("keydown",this.onDocumentKey,!0),e.addEventListener("pointerdown",this.onDocumentPointer,!0)}stopListening(){if(!this.listening)return;this.listening=!1;let e=this.ownerDocument;W.set(e,(W.get(e)??[]).filter(t=>t!==this)),e.removeEventListener("keydown",this.onDocumentKey,!0),e.removeEventListener("pointerdown",this.onDocumentPointer,!0)}row(e,t){let i=e.checked!==void 0;return s`<button
			type="button"
			class=${e.danger?"item danger":"item"}
			data-item-id=${e.id}
			title=${x(e.title)}
			aria-keyshortcuts=${x(e.shortcut)}
			role=${i?"menuitemcheckbox":"menuitem"}
			aria-checked=${x(i?String(e.checked):void 0)}
			aria-disabled=${x(e.disabled?"true":void 0)}
			tabindex=${t===this.active?0:-1}
			?disabled=${!!e.disabled}
			@click=${()=>this.fire(this.config().requestEvent,{id:e.id})}
			>${i?s`<span class="check" aria-hidden="true">${e.checked?"\u2713":""}</span>`:""}${e.icon?L(e.icon,"icon"):""}${e.label}${e.shortcut?s`<span class="shortcut" aria-hidden="true">${e.shortcut}</span>`:""}</button
		>`}rowTemplates(){let e=[],t,i=()=>{t&&(e.push(s`<div role="group" aria-label=${t.heading}>
					<div class="heading" aria-hidden="true">${t.heading}</div>${t.rows}</div
				>`),t=void 0)};return this.model.items.forEach((o,a)=>{(o.separatorBefore||o.heading)&&i(),o.separatorBefore&&e.push(s`<div class="separator" role="separator"></div>`),o.heading&&(t={heading:o.heading,rows:[]}),(t?t.rows:e).push(this.row(o,a))}),i(),e}render(){if(this.controlled)return s`
				<div
					class="menu"
					role="menu"
					aria-orientation="vertical"
					aria-label=${this.model.label}
					tabindex="-1"
					?hidden=${this.model.items.length===0}
					@keydown=${this.onRowKey}
					@pointerover=${this.onRowOver}
					@contextmenu=${t=>t.preventDefault()}
					>${this.rowTemplates()}</div
				>
			`;let e=typeof HTMLElement.prototype.showPopover=="function";return s`
			<div
				class="panel"
				role="menu"
				aria-label=${this.label??"Context menu"}
				popover=${x(e?"auto":void 0)}
				?hidden=${!e&&!h(this.open)}
				@toggle=${t=>t.newState==="closed"&&this.closed(!1)}
				@keydown=${this.onChildKey}
			>
				<slot></slot>
			</div>
		`}},Uo=z("office-ui-context-menu",()=>_o),Io=`:host {
	display: block;
	height: var(--office-border-width);
	margin: var(--office-space-1) var(--office-space-1-5);
	background: var(--office-border);
}

@media (forced-colors: active) {
	:host {
		background: CanvasText;
	}
}
`,Ho=class extends A{static styles=S(Io);willUpdate(){this.setAttribute("role","separator")}},Fo=z("office-ui-menu-separator",()=>Ho);function No(e,t,i){let o=String(e.draft[t.key]??"").split(",").filter(Boolean),a=new Map(t.choices.map(f=>[f.value,f.label])),r=o.filter(f=>a.has(f)),n=t.choices.filter(f=>!o.includes(f.value)),d=f=>e.set(t.key,f.join(",")),u=f=>{if(!(f.currentTarget instanceof HTMLButtonElement))return;let b=f.currentTarget.parentElement?.querySelector("select");!b?.value||!a.has(b.value)||o.includes(b.value)||(d([...o,b.value]),b.disabled?b.closest(".ordered-list")?.querySelector("li:last-child button")?.focus():b.focus())},l=(f,b,v)=>{if(!v||!(f.currentTarget instanceof HTMLButtonElement))return;let w=f.currentTarget;d(o.map(m=>m===b?v:m===v?b:m)),w.focus()},c=(f,b)=>{if(!(f.currentTarget instanceof HTMLButtonElement))return;let v=f.currentTarget.closest(".ordered-list");d(o.filter(w=>w!==b)),v?.querySelector("select")?.focus()};return s`<div class="ordered-list" data-key=${t.key}>
		${r.length?s`<ol role="list" aria-label=${t.label}>
						${U(r,f=>f,(f,b)=>{let v=a.get(f)??f,w=m=>Ue(m,{command:v});return s`<li>
									<span>${v}</span>
									<button
										type="button"
										aria-label=${w(t.moveUpLabel)}
										title=${w(t.moveUpLabel)}
										?disabled=${i}
										aria-disabled=${b===0?"true":"false"}
										@click=${m=>l(m,f,r[b-1])}
										>↑</button
									>
									<button
										type="button"
										aria-label=${w(t.moveDownLabel)}
										title=${w(t.moveDownLabel)}
										?disabled=${i}
										aria-disabled=${b===r.length-1?"true":"false"}
										@click=${m=>l(m,f,r[b+1])}
										>↓</button
									>
									<button
										type="button"
										aria-label=${w(t.removeLabel)}
										title=${w(t.removeLabel)}
										?disabled=${i}
										@click=${m=>c(m,f)}
										>×</button
									>
								</li>`})}
					</ol>`:s`<p class="desc">${t.emptyLabel}</p>`}
		<div class="row ordered-list-add">
			<label class="label" for=${`choices-${t.key}`}>${t.availableLabel}</label>
			<select id=${`choices-${t.key}`} ?disabled=${i||!n.length}>
				${U(n,f=>f.value,f=>s`<option value=${f.value}>${f.label}</option>`)}
			</select>
			<button type="button" ?disabled=${i||!n.length} @click=${u}
				>${t.addLabel}</button
			>
		</div>
	</div>`}function Bo(e,t,i){let o=Number(e);return Number.isFinite(o)&&e.trim()!==""?Math.min(i,Math.max(t,o)):void 0}function Ko(e,t){let{draft:i}=e,o=i[t.key],a=!!(t.disabled||t.enabledBy&&i[t.enabledBy]!==!0);if(t.kind==="ordered-list")return No(e,t,a);let r=t.info?s`<span class="info" title=${t.info} role="img" aria-label=${t.info}>i</span>`:"",n=s`<span class="label">${t.label}${r}</span>`,d;if(t.kind==="toggle")d=s`${n}<input
				type="checkbox"
				.checked=${o===!0}
				?disabled=${a}
				@change=${u=>e.set(t.key,u.target.checked)}
			/>`;else if(t.kind==="select"){let u=String(o??t.choices[0]?.value??"");d=s`${n}<select
				aria-label=${t.label}
				?disabled=${a}
				@change=${l=>e.set(t.key,l.target.value)}
			>
				${t.choices.map(l=>s`<option value=${l.value} .selected=${l.value===u}
							>${l.label}</option
						>`)}
			</select>`}else t.kind==="number"?d=s`${n}<span class="number"
				><input
					type="number"
					min=${t.min}
					max=${t.max}
					step=${x(t.step?String(t.step):void 0)}
					aria-label=${t.label}
					.value=${o===void 0?"":String(o)}
					?disabled=${a}
					@change=${u=>{let l=u.target,c=Bo(l.value,t.min,t.max);c===void 0?l.value=String(i[t.key]??""):(l.value=String(c),e.set(t.key,c))}}
				/>${t.unit?s`<span class="unit">${t.unit}</span>`:""}</span
			>`:d=s`${n}<input
				type="text"
				maxlength=${x(t.maxLength?String(t.maxLength):void 0)}
				aria-label=${t.label}
				.value=${o===void 0?"":String(o)}
				?disabled=${a}
				@input=${u=>e.set(t.key,u.target.value)}
			/>`;return s`<label
		class="row${t.indent?" indent":""}"
		data-key=${t.key}
		?data-disabled=${a}
		title=${x(t.disabled)}
		>${d}</label
	>`}var jo=`:host {
	display: contents;
}
office-ui-dialog {
	--office-dialog-width: var(--office-options-width);
	--office-dialog-max-width: var(--office-options-width);
	--office-dialog-max-height: 88vh;
}
.custom {
	max-height: calc(88vh - var(--office-options-chrome-height));
	overflow: auto;
	font-size: var(--office-font-size-sm);
}
.layout {
	display: grid;
	grid-template-columns: var(--office-options-nav-width) minmax(0, 1fr);
	height: var(--office-options-height);
	max-height: calc(88vh - var(--office-options-chrome-height));
	margin: calc(-1 * var(--office-space-4));
	font-size: var(--office-font-size-sm);
}
nav {
	display: flex;
	flex-direction: column;
	gap: var(--office-space-0);
	padding: var(--office-space-2);
	border-inline-end: var(--office-border-width) solid var(--office-border);
	overflow: auto;
}
nav button {
	padding: var(--office-space-2) var(--office-space-2-5);
	border: 0;
	border-radius: var(--office-radius);
	background: transparent;
	color: inherit;
	font: inherit;
	text-align: start;
	white-space: nowrap;
	cursor: pointer;
}
nav button:hover {
	background: var(--office-selected);
}
nav button[aria-selected='true'] {
	background: color-mix(in srgb, var(--office-accent) 14%, transparent);
	color: var(--office-accent-ink);
	font-weight: 600;
}
nav button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
[role='tabpanel'] {
	min-width: 0;
	padding: var(--office-space-3-5) var(--office-space-5);
	overflow: auto;
}
.lead {
	margin: 0 0 var(--office-space-3);
	font-weight: 600;
}
.unavailable {
	margin: 0 0 var(--office-space-3);
	color: var(--office-muted-foreground);
}
section {
	margin: 0 0 var(--office-space-4);
}
h3 {
	margin: 0 0 var(--office-space-1);
	padding-bottom: var(--office-space-0);
	border-bottom: var(--office-border-width) solid var(--office-border);
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-2xs);
	font-weight: 700;
	letter-spacing: 0.04em;
	text-transform: uppercase;
}
.desc {
	margin: 0 0 var(--office-space-2);
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-xs);
}
.row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--office-space-3);
	min-height: var(--office-options-row-height);
	padding: var(--office-space-0) 0;
	cursor: pointer;
}
.row.indent {
	padding-inline-start: var(--office-space-6);
}
.row[data-disabled] {
	color: var(--office-muted-foreground);
	cursor: default;
}
.label {
	display: inline-flex;
	align-items: center;
	gap: var(--office-space-1);
	min-width: 0;
}
input[type='text'],
input[type='number'],
select {
	box-sizing: border-box;
	max-width: 55%;
	padding: var(--office-space-1) var(--office-space-1-5);
	border: var(--office-border-width) solid var(--office-field-border);
	border-radius: var(--office-field-radius);
	background: var(--office-field-background);
	color: var(--office-field-foreground);
	font: inherit;
}
input[type='text']:focus-visible,
input[type='number']:focus-visible,
select:focus-visible {
	border-color: var(--office-field-border-focus);
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
input[type='text'] {
	width: var(--office-options-text-width);
}
input[type='number'] {
	width: var(--office-options-number-width);
	text-align: end;
}
input:disabled,
select:disabled {
	opacity: 0.55;
}
input[type='checkbox'] {
	flex: none;
	width: var(--office-options-check-size);
	height: var(--office-options-check-size);
	margin: 0;
	appearance: none;
	display: inline-grid;
	place-content: center;
	box-sizing: border-box;
	border: var(--office-border-width) solid var(--office-checkbox-border);
	border-radius: var(--office-checkbox-radius);
	background: var(--office-checkbox-background);
	cursor: inherit;
}
input[type='checkbox']:checked {
	border-color: var(--office-checkbox-accent);
	background: var(--office-checkbox-accent);
}
input[type='checkbox']:checked::after {
	content: '';
	width: calc(var(--office-options-check-size) * 0.7);
	height: calc(var(--office-options-check-size) * 0.7);
	background: var(--office-checkbox-accent-foreground);
	clip-path: polygon(14% 52%, 0 66%, 38% 100%, 100% 22%, 86% 8%, 38% 72%);
}
input[type='checkbox']:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
@media (forced-colors: active) {
	input[type='checkbox']:checked {
		background: Highlight;
	}
	input[type='checkbox']:checked::after {
		background: HighlightText;
	}
}
.number {
	display: inline-flex;
	align-items: center;
	gap: var(--office-space-1-5);
}
.unit {
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-xs);
}
.info {
	display: inline-grid;
	place-items: center;
	flex: none;
	width: var(--office-info-size);
	height: var(--office-info-size);
	border: var(--office-border-width) solid currentColor;
	border-radius: 50%;
	font-size: var(--office-font-size-3xs);
	font-style: normal;
	color: var(--office-accent-ink);
	opacity: 0.75;
	cursor: help;
}
.actions {
	display: flex;
	flex: 1;
	justify-content: flex-end;
	gap: var(--office-space-2);
}
.actions button,
.ordered-list button,
.section-action {
	min-width: var(--office-dialog-button-min-width);
	min-height: var(--office-control-height-md);
	padding: 0 var(--office-space-3);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius);
	background: var(--office-surface);
	color: inherit;
	font: inherit;
	font-size: var(--office-font-size-sm);
	cursor: pointer;
}
.actions button:hover,
.section-action:hover,
.ordered-list button:hover:not(:disabled, [aria-disabled='true']) {
	background: var(--office-selected);
}
.ordered-list ol {
	margin: var(--office-space-2) 0 0;
	padding: 0;
	list-style: none;
}
.ordered-list li {
	display: flex;
	align-items: center;
	gap: var(--office-space-1);
	padding: var(--office-space-0) 0;
}
.ordered-list li span,
.ordered-list-add label {
	flex: 1;
}
.ordered-list-add {
	flex-wrap: wrap;
	cursor: auto;
}
.ordered-list li button {
	min-width: var(--office-control-height-md);
	padding: 0 var(--office-space-1);
}
.ordered-list button:is(:disabled, [aria-disabled='true']) {
	opacity: 0.55;
	cursor: default;
}
.ordered-list button:focus-visible,
.section-action:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
.actions .primary {
	border-color: var(--office-accent);
	background: var(--office-accent);
	color: var(--office-accent-foreground);
}
.actions .primary:hover {
	background: var(--office-accent);
	filter: brightness(1.08);
}
@media (max-width: 767px) {
	.layout {
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto minmax(0, 1fr);
	}
	nav {
		flex-direction: row;
		border-inline-end: 0;
		border-bottom: var(--office-border-width) solid var(--office-border);
	}
	nav button,
	.actions button,
	.ordered-list button,
	.section-action {
		min-height: var(--office-target-size-touch);
	}
	.ordered-list li button {
		min-width: var(--office-target-size-touch);
	}
	.row {
		min-height: var(--office-target-size-touch);
	}
	input[type='text'],
	input[type='number'],
	select {
		min-height: var(--office-target-size-touch);
	}
	.actions {
		flex-wrap: wrap;
	}
}
@media (forced-colors: active) {
	nav button[aria-selected='true'] {
		outline: var(--office-border-width) solid Highlight;
	}
}

/* See theme.ts. */
@media (forced-colors: active) {
	.actions .primary {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`,Wo={ok:"OK",cancel:"Cancel",reset:"Reset all options",categories:"Categories",close:"Close"},Vo=class extends A{static styles=S(jo);static properties={open:$,live:$,customBody:{...$,attribute:"custom-body"},heading:{type:String},categories:{attribute:!1},defaults:{attribute:!1},labels:{attribute:!1},active:{state:!0}};committed={};draftValues={};constructor(){super(),this.open=!1,this.live=!1,this.customBody=!1,this.heading=null,this.categories=[],this.defaults=null,this.labels={},this.active=""}get draft(){return this.draftValues}get values(){return{...this.committed}}set values(e){this.committed={...e},(!h(this.open)||h(this.live))&&(this.draftValues={...e}),this.requestUpdate("values")}get category(){return this.active}set category(e){this.categories.some(t=>t.id===e)&&(this.active=e)}show(){this.open=!0}close(){let e=h(this.open);this.open=!1,e&&this.fire("office-options-cancel",{})}commit(){let e=Object.keys(this.draftValues).filter(t=>this.draftValues[t]!==this.committed[t]);this.committed={...this.draftValues},this.fire("office-options-change",{values:{...this.committed},changed:e}),this.open=!1}resetAll(){if(h(this.live)){this.fire("office-options-reset",{});return}this.draftValues={...this.draftValues,...this.defaults},this.requestUpdate()}onPaneKey(e){if(e.key!=="Tab")return;let t=e.composedPath()[0];t instanceof Node&&!this.renderRoot.contains(t)&&e.stopPropagation()}onNavKey(e){let t=[...this.renderRoot.querySelectorAll('nav [role="tab"]')],i=t.findIndex(r=>r.getAttribute("aria-selected")==="true"),o={ArrowDown:1,ArrowRight:1,ArrowUp:-1,ArrowLeft:-1}[e.key],a=e.key==="Home"?t[0]:e.key==="End"?t.at(-1):o?t[(i+o+t.length)%t.length]:void 0;a&&(e.preventDefault(),this.category=a.dataset.category,this.renderRoot.querySelector('nav [aria-selected="true"]')?.focus())}syncColorScheme(){let e=this.ownerDocument.createElement("span");e.style.cssText="display:none;background-color:var(--office-background)",this.renderRoot.append(e);let t=/\d+(\.\d+)?/g,i="";try{i=getComputedStyle(e).backgroundColor}catch{}if(e.remove(),!i)return;let[o=255,a=255,r=255]=(i.match(t)??[]).slice(0,3).map(Number);this.style.colorScheme=.2126*o+.7152*a+.0722*r<128?"dark":"light"}updated(e){e.has("open")&&h(this.open)&&this.syncColorScheme(),e.has("active")&&this.active&&this.fire("office-options-category",{id:this.active})}willUpdate(e){this.categories.some(t=>t.id===this.active)||(this.active=this.categories[0]?.id??""),e.has("open")&&h(this.open)&&(this.draftValues={...this.committed})}set(e,t){this.draftValues[e]=t,h(this.live)&&(this.committed[e]=t),this.fire("office-option-input",{key:e,value:t}),this.requestUpdate()}pane(e){return e?s`
			${e.description?s`<p class="lead">${e.description}</p>`:""}
			${e.disabled?s`<p class="unavailable">${e.disabled}</p>`:""}
			${e.sections.map(t=>s`<section>
						<h3>${t.title}</h3>
						${t.description?s`<p class="desc">${t.description}</p>`:""}
						${t.controls.map(i=>Ko(this,i))}
						${t.action?s`<button
										type="button"
										class="section-action"
										aria-haspopup="dialog"
										@click=${()=>t.action?.run()}
										>${t.action.label}</button
									>`:""}
						${t.slot?s`<slot name=${t.slot}></slot>`:""}
					</section>`)}
			${e.custom?s`<slot name="pane-${e.id}"></slot>`:""}
		`:""}render(){let e=this.categories.find(i=>i.id===this.active),t={...Wo,...this.labels};return s`
			<office-ui-dialog
				heading=${this.heading??"Options"}
				close-label=${t.close}
				?open=${h(this.open)}
				@office-dialog-close=${i=>{i.defaultPrevented||(h(this.live)?this.commit():this.close())}}
			>
				${h(this.customBody)?s`<div class="custom" @keydown=${this.onPaneKey}><slot name="body"></slot></div>`:this.layout(e,t)}
			</office-ui-dialog>
		`}layout(e,t){return s`
			<div class="layout">
				<nav
					role="tablist"
					aria-orientation="vertical"
					aria-label=${t.categories}
					@keydown=${this.onNavKey}
				>
					${this.categories.map(i=>s`<button
								type="button"
								role="tab"
								id="tab-${i.id}"
								data-category=${i.id}
								aria-controls="pane"
								aria-selected=${String(i.id===this.active)}
								tabindex=${i.id===this.active?0:-1}
								@click=${()=>this.category=i.id}
								>${i.label}</button
							>`)}
				</nav>
				<div
					role="tabpanel"
					id="pane"
					@keydown=${this.onPaneKey}
					aria-labelledby=${x(e?`tab-${e.id}`:void 0)}
					>${this.pane(e)}</div
				>
			</div>
			<div slot="footer" class="actions">
				${this.defaults?s`<button type="button" class="reset" data-action="reset" @click=${this.resetAll}>
								${t.reset}
							</button>`:""}
				<button type="button" data-action="cancel" @click=${this.close}>${t.cancel}</button>
				<button type="button" class="primary" data-action="ok" @click=${this.commit}>
					${t.ok}
				</button>
			</div>
		`}},Go=z("office-ui-options-dialog",()=>Vo,[j]),Yo=`:host {
	display: inline-flex;
	flex-direction: column;
	align-items: flex-start;
	justify-content: flex-start;
	gap: var(--office-space-px);
	align-self: stretch;
}
:host([orientation='horizontal']) {
	flex-direction: row;
	align-items: center;
	gap: var(--office-space-0);
	align-self: auto;
}
::slotted(*) {
	flex-shrink: 0;
}
`,Xo=class extends A{static styles=S(Yo);render(){return s`<slot></slot>`}},Zo=z("office-ui-ribbon-stack",()=>Xo),Qo=`:host {
	display: flex;
	flex-wrap: wrap;
	align-items: stretch;
	gap: var(--office-space-0);
	padding: var(--office-space-0) var(--office-space-1);
	background: var(--office-surface);
	border-bottom: var(--office-border-width) solid var(--office-border);
}

@media (forced-colors: active) {
	:host {
		border-bottom-color: CanvasText;
		background: Canvas;
	}
}
`,Jo="office-ui-button, office-ui-menu-button, office-ui-select, office-ui-checkbox, office-ui-switch",ea=class extends A{static styles=S(Qo);constructor(){super(),this.addEventListener("keydown",e=>this.onKey(e))}items(){return[...this.querySelectorAll(Jo)].filter(e=>!e.hasAttribute("disabled"))}onKey(e){let t=this.getAttribute("aria-orientation")==="vertical",i=t?"ArrowDown":"ArrowRight";if(![i,t?"ArrowUp":"ArrowLeft","Home","End"].includes(e.key))return;let o=this.items(),a=o.findIndex(n=>n===e.target||n.contains(e.target));if(a<0||o.length===0)return;e.preventDefault();let r=e.key==="Home"?0:e.key==="End"?o.length-1:(a+(e.key===i?1:-1)+o.length)%o.length;o[r]?.focus()}willUpdate(){this.setAttribute("role","toolbar")}render(){return s`<slot></slot>`}},ta=z("office-ui-toolbar",()=>ea),ia=["value","disabled","label","selected","hidden","data-display-label","data-description","style"];function oa(e){return e.map(t=>{let i=t.parentElement,o=i?.localName==="optgroup"?i:null;return{value:t.value,label:t.label||t.textContent?.trim()||"",disabled:t.disabled||!!o?.disabled,hidden:!!t.hidden||!!o?.hidden,group:o?.label??"",...t.dataset.displayLabel?{displayLabel:t.dataset.displayLabel}:{},...t.dataset.description?{description:t.dataset.description}:{},...t.style.fontFamily?{fontFamily:t.style.fontFamily}:{}}})}function ie(e,t,i){let o=e.ownerDocument.defaultView?.getComputedStyle(e).getPropertyValue(t).trim(),a=o?.endsWith("px")?parseFloat(o):NaN;return Number.isFinite(a)?a:i}function aa(e,t,i){let o=e.ownerDocument.defaultView,a=t.getBoundingClientRect(),r=ie(i,"--office-space-2",8),n=ie(i,"--office-space-1",4),d=Math.max(0,o.innerWidth-r*2),u=Math.max(0,o.innerHeight-a.bottom-n-r),l=Math.max(0,a.top-n-r);e.style.minWidth=`${Math.min(a.width,d)}px`,e.style.maxWidth=`${d}px`;let c=i.getAttribute("data-font-picker")==="family"?ie(i,"--office-font-picker-max-height",320):ie(i,"--office-select-max-height",240);e.style.maxHeight=`${c}px`;let f=e.getBoundingClientRect().height,b=u<f&&l>u;e.style.maxHeight=`${Math.min(c,b?l:u)}px`;let{height:v,width:w}=e.getBoundingClientRect();e.style.top=`${Math.max(r,b?a.top-n-v:a.bottom+n)}px`,e.style.left=`${Math.max(r,Math.min(a.left,o.innerWidth-w-r))}px`}function ye(e,t,i){for(let o=0;o<e.length;o++)if(t=(t+i+e.length)%e.length,!e[t].disabled&&!e[t].hidden)return t;return t}var ra=8;function sa(e,t,i){let o=n=>!e[n]?.disabled&&!e[n]?.hidden,a=e.length-1,r=Math.max(0,Math.min(a,Math.max(t,0)+i*ra));for(let n=r;n>=0&&n<=a;n-=i)if(o(n))return n;return t}var na=`/*
 * \`variant="ribbon-font"\` and \`variant="ribbon-icon"\` are the compact ribbon combo and icon
 * picker; \`data-font-picker="family"\` widens and lengthens the popup. Moved from pptx-viewer
 * (\`select-styles.ts\`, \`select-ribbon-styles.ts\`) and expressed in tokens.
 */
:host {
	display: inline-block;
	box-sizing: border-box;
	min-width: 0;
	max-width: 100%;
	color: var(--office-foreground);
	font: inherit;
	font-size: var(--office-font-size-sm);
	vertical-align: middle;
}
:host([disabled]) {
	opacity: 0.5;
	cursor: not-allowed;
}
button {
	box-sizing: border-box;
	width: 100%;
	min-height: var(--office-field-height);
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--office-space-2-5);
	padding: var(--office-space-1) var(--office-space-1-5);
	border: var(--office-border-width) solid var(--office-field-border);
	border-radius: var(--office-field-radius);
	background: var(--office-select-background);
	color: inherit;
	font: inherit;
	font-size: inherit;
	text-align: start;
	cursor: pointer;
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
button:disabled {
	cursor: not-allowed;
}
.value {
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.chevron svg {
	display: none;
}
.chevron {
	flex: none;
	width: var(--office-chevron-size);
	height: var(--office-chevron-size);
	margin: 0 var(--office-space-0) var(--office-space-0) 0;
	border-right: calc(var(--office-border-width) * 1.5) solid currentColor;
	border-bottom: calc(var(--office-border-width) * 1.5) solid currentColor;
	transform: rotate(45deg);
}
:host([open]) .chevron {
	margin: var(--office-space-0) var(--office-space-0) 0 0;
	transform: rotate(225deg);
}

.menu {
	box-sizing: border-box;
	position: fixed;
	margin: 0;
	padding: var(--office-space-1);
	min-width: var(--office-select-menu-min-width);
	max-height: min(var(--office-select-max-height), 50vh);
	overflow: auto;
	border: var(--office-border-width) solid var(--office-field-border);
	border-radius: var(--_office-look-menu-radius, var(--office-field-radius));
	background: var(--office-popover);
	color: var(--office-popover-foreground);
	box-shadow: var(--_office-look-menu-shadow, var(--office-shadow));
	font: inherit;
	font-size: inherit;
}
.menu:not(:popover-open):not([data-fallback-open]) {
	display: none;
}
.option {
	display: block;
	box-sizing: border-box;
	width: 100%;
	padding: var(--office-space-1-5) var(--office-space-2);
	border-radius: var(--office-radius-sm);
	cursor: pointer;
	white-space: nowrap;
}
.group {
	padding: var(--office-space-1-5) var(--office-space-2) var(--office-space-0);
	color: var(--office-muted-foreground);
	font-size: 0.9em;
	font-weight: var(--office-font-weight-bold);
}
.option:not([aria-disabled='true']):hover,
.option[data-active]:not([aria-selected='true']) {
	background: var(--office-select-option-active);
}
.option[aria-selected='true'] {
	background: var(--office-accent);
	color: var(--office-accent-foreground);
}
.option[aria-selected='true']:hover {
	filter: brightness(1.08);
}
.option[aria-disabled='true'] {
	opacity: 0.45;
	cursor: not-allowed;
}
.description {
	flex: none;
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-2xs);
}

/* Ribbon variants */
:host([variant^='ribbon-'][disabled]) {
	opacity: 0.4;
}
:host([variant^='ribbon-']) button {
	height: var(--office-ribbon-combo-height);
	min-height: var(--office-ribbon-combo-height);
	padding: var(--office-space-1) var(--office-space-2);
	gap: var(--office-space-1);
	border: var(--office-border-width) solid
		color-mix(in oklab, var(--office-border) 60%, transparent);
	border-radius: var(--office-radius-sm);
	font-size: var(--office-font-size-sm);
	background: color-mix(in oklab, var(--office-background) 60%, transparent);
	color: var(--office-foreground);
}
:host([variant^='ribbon-']) .value {
	flex: 1;
	min-width: 0;
}
:host([variant^='ribbon-']) .chevron {
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	margin: 0;
	border: 0;
	transform: none;
}
:host([variant^='ribbon-']) .chevron svg {
	display: block;
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
}
:host([variant='ribbon-font']) .chevron {
	color: var(--office-muted-foreground);
}
:host([variant='ribbon-font'][data-font-picker='size']) button {
	padding-inline: var(--office-space-1-5);
}
:host([variant='ribbon-icon']) button {
	width: var(--office-ribbon-icon-select-width);
	gap: var(--office-space-1-5);
	padding: var(--office-space-1-5) var(--office-space-2-5);
	border: 0;
	background: var(--office-surface);
	justify-content: center;
}
:host([variant='ribbon-icon']) :is(.value, .chevron) {
	display: none;
}
::slotted(svg[slot='icon']) {
	display: block;
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	flex: none;
}
:host([variant^='ribbon-']) button:hover:not(:disabled) {
	background: var(--office-selected);
}
:host([variant^='ribbon-']) .menu {
	width: var(--office-select-ribbon-menu-width);
	padding: var(--office-space-1) 0;
	border-radius: var(--_office-look-menu-radius, var(--office-radius-lg));
	font-size: var(--office-font-size-sm);
}
:host([data-font-picker='family']) .menu {
	width: var(--office-font-picker-width);
}
:host([variant^='ribbon-']) .option {
	display: flex;
	justify-content: space-between;
	gap: var(--office-space-3);
	padding: var(--office-space-1-5) var(--office-space-3);
	border-radius: 0;
}
:host([variant^='ribbon-']) .option[aria-selected='true'] {
	background: transparent;
	color: var(--office-foreground);
}
:host([variant^='ribbon-']) .option:hover,
:host([variant^='ribbon-']) .option[data-active] {
	background: var(--office-surface);
	filter: none;
}
:host([variant^='ribbon-']) .group {
	padding: var(--office-space-2) var(--office-space-3) var(--office-space-1);
	text-transform: uppercase;
	letter-spacing: 0.02em;
	font-size: var(--office-font-size-2xs);
}

@media (pointer: coarse), (max-width: 767px) {
	button,
	:host([variant^='ribbon-']) button {
		min-height: var(--office-target-size-touch);
	}
	:host([variant^='ribbon-']) button {
		height: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	button,
	.menu {
		border-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	.option[aria-selected='true'],
	.option[data-active],
	.option:not([aria-disabled='true']):hover,
	:host([variant^='ribbon-']) .option[aria-selected='true'],
	:host([variant^='ribbon-']) .option[data-active],
	:host([variant^='ribbon-']) .option:hover {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
	}
}
`,la=0,ca=class extends A{static formAssociated=!0;static shadowRootOptions={...R.shadowRootOptions,delegatesFocus:!0};static styles=S(na);static properties={value:{type:String,reflect:!0,noAccessor:!0},disabled:$,open:$,active:{state:!0},choices:{state:!0},opened:{state:!0}};static watched=["aria-label","aria-description","variant","data-font-picker","commit-on-reselect","data-mixed"];internals;observer;menuId=`office-ui-select-options-${++la}`;requested=null;picking=!1;data=[];refreshFrame=0;search="";searchTimer=0;defaultValue="";constructor(){super(),this.disabled=!1,this.open=!1,this.active=-1,this.choices=[],this.opened=!1;try{this.internals=this.attachInternals()}catch{this.internals=void 0}let e=this.ownerDocument.defaultView?.MutationObserver;this.observer=e?new e(()=>{let t=this.ownerDocument.defaultView;this.refreshFrame||!t||(this.refreshFrame=t.requestAnimationFrame(()=>{this.refreshFrame=0,this.refresh()}))}):void 0}get options(){let e=[...this.querySelectorAll("option")];return e.length?e:this.data}set options(e){this.data=[...e],this.refresh()}get mixed(){return!this.picking&&this.hasAttribute("data-mixed")}get value(){if(this.mixed)return"";let e=this.requested,t=this.choices.length?this.choices:this.collect();return e!==null&&this.getAttribute("variant")==="ribbon-font"||e!==null&&(!t.length||t.some(i=>i.value===e))?e:[...this.querySelectorAll("option")].find(i=>i.selected)?.value??t.find(i=>!i.disabled&&!i.hidden)?.value??t[0]?.value??e??""}set value(e){this.requested=String(e??""),this.requestUpdate("value",void 0)}get selectedIndex(){return this.mixed?-1:this.options.findIndex(e=>e.value===this.value)}set selectedIndex(e){this.value=this.options[e]?.value??""}get menu(){return this.renderRoot.querySelector(".menu")}get trigger(){return this.renderRoot.querySelector("button")}focus(e){this.trigger?.focus(e)}formResetCallback(){this.value=this.defaultValue}formDisabledCallback(e){this.disabled=e}connectedCallback(){this.defaultValue=this.getAttribute("value")??"",this.observer?.observe(this,{childList:!0,subtree:!0,attributes:!0,characterData:!0,attributeFilter:ia}),this.choices=this.collect(),super.connectedCallback()}disconnectedCallback(){super.disconnectedCallback(),this.open=!1,this.closePopup();let e=this.ownerDocument.defaultView;e?.clearTimeout(this.searchTimer),this.searchTimer=0,this.search="",this.observer?.disconnect(),this.refreshFrame&&e?.cancelAnimationFrame(this.refreshFrame),this.refreshFrame=0}collect(){let e=[...this.querySelectorAll("option")];return e.length?oa(e):this.data.map(t=>({value:t.value,label:t.label,disabled:t.disabled===!0,hidden:!1,group:""}))}refresh(){this.choices=this.collect(),this.requestUpdate()}isSelected(e){return!this.mixed&&e.value===this.value}isUsable(e){return!!e&&!e.disabled&&!e.hidden}show(){if(this.choices=this.collect(),h(this.disabled)||this.open||!this.choices.some(t=>this.isUsable(t)))return;let e=this.choices.findIndex(t=>this.isSelected(t)&&this.isUsable(t));this.active=e>=0?e:this.choices.findIndex(t=>this.isUsable(t)),this.opened=!0,this.open=!0}close(){this.open=!1}openPopup(){let e=this.menu;if(!e)return;typeof e.showPopover=="function"&&e.showPopover(),this.position();let t=this.ownerDocument.defaultView;this.ownerDocument.addEventListener("pointerdown",this.onOutside,!0),t?.addEventListener("resize",this.position),t?.addEventListener("scroll",this.onScroll,!0)}closePopup(){let e=this.ownerDocument.defaultView;e?.clearTimeout(this.searchTimer),this.search="";try{this.menu?.matches(":popover-open")&&this.menu.hidePopover()}catch{}this.ownerDocument.removeEventListener("pointerdown",this.onOutside,!0),e?.removeEventListener("resize",this.position),e?.removeEventListener("scroll",this.onScroll,!0)}onOutside=e=>{e.composedPath().includes(this)||this.close()};onScroll=e=>{let{menu:t,trigger:i}=this;if(!this.open||!t||!i)return;let o=e.target;if(!(o===this||o instanceof Node&&(o===t||t.contains(o)))){if(o instanceof Element&&fa(o,this)){let a=i.getBoundingClientRect(),r=o.getBoundingClientRect();if(a.top<r.top-1||a.bottom>r.bottom+1){this.close();return}}this.position()}};position=()=>{let{menu:e,trigger:t}=this;this.open&&e&&t&&aa(e,t,this)};move(e){this.open||this.show(),this.open&&(this.active=ye(this.choices,this.active,e))}commit(e){let t=this.choices[e];if(!t||!this.isUsable(t))return;let i=!this.isSelected(t);this.value=t.value,this.close(),this.trigger?.focus(),(i||this.hasAttribute("commit-on-reselect"))&&(this.picking=!0,this.dispatchEvent(new Event("input",{bubbles:!0,composed:!0})),this.dispatchEvent(new Event("change",{bubbles:!0,composed:!0})),this.picking=!1)}onKeyDown(e){if(h(this.disabled))return;let t=()=>{e.preventDefault(),e.stopPropagation()};e.key==="ArrowDown"||e.key==="ArrowUp"?(t(),this.move(e.key==="ArrowDown"?1:-1)):e.key==="Home"||e.key==="End"?(t(),this.show(),this.active=e.key==="Home"?ye(this.choices,-1,1):ye(this.choices,0,-1)):e.key==="PageUp"||e.key==="PageDown"?(t(),this.show(),this.active=sa(this.choices,this.active,e.key==="PageDown"?1:-1)):e.key==="Enter"||e.key===" "?(t(),this.open?this.commit(this.active):this.show()):e.key==="Escape"&&this.open?(t(),this.close(),this.trigger?.focus()):e.key==="Tab"?this.close():e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.stopPropagation(),this.typeAhead(e.key))}typeAhead(e){let t=this.ownerDocument.defaultView;this.search+=e.toLocaleLowerCase(),t?.clearTimeout(this.searchTimer),this.searchTimer=t?.setTimeout(()=>{this.search=""},700)??0,this.show();let i=this.choices.findIndex(o=>this.isUsable(o)&&o.label.toLocaleLowerCase().startsWith(this.search));i>=0&&(this.active=i)}willUpdate(){this.choices=this.collect(),this.requested===null&&this.choices.length&&(this.requested=this.value,this.requestUpdate("value",void 0)),this.internals?.setFormValue?.(h(this.disabled)?null:this.value),h(this.disabled)&&this.open&&(this.open=!1)}updated(e){e.has("open")&&(this.open?this.openPopup():e.get("open")!==void 0&&this.closePopup()),this.open&&(this.position(),this.menu?.querySelector("[data-active]")?.scrollIntoView?.({block:"nearest"}))}optionTemplates(){let e="";return this.choices.map((t,i)=>{if(t.hidden)return"";let o=t.group&&t.group!==e?s`<div class="group" role="presentation">${t.group}</div>`:"";e=t.group;let a=t.displayLabel??t.label,r=t.description?s`<span class="description">${t.description}</span>`:"";return s`${o}<div
					class="option"
					role="option"
					id="${this.menuId}-${i}"
					data-index=${i}
					?data-active=${this.open&&i===this.active}
					aria-selected=${String(this.isSelected(t))}
					aria-disabled=${String(t.disabled)}
					style=${st({"font-family":t.fontFamily})}
					>${a}${r}</div
				>`})}render(){let e=this.value,t=this.choices.find(r=>this.isSelected(r)),i=this.getAttribute("aria-label"),o=h(this.open),a=typeof HTMLElement.prototype.showPopover=="function";return s`
			<button
				part="trigger"
				type="button"
				role="combobox"
				aria-haspopup="listbox"
				aria-expanded=${String(o)}
				aria-controls=${this.menuId}
				aria-label=${x(i??void 0)}
				aria-description=${x(this.getAttribute("aria-description")??void 0)}
				aria-activedescendant=${x(o&&this.active>=0?`${this.menuId}-${this.active}`:void 0)}
				?disabled=${h(this.disabled)}
				@click=${()=>this.open?this.close():this.show()}
				@keydown=${this.onKeyDown}
			>
				<slot name="icon"></slot>
				<span class="value" part="value">${t?.displayLabel??t?.label??e}</span>
				<span class="chevron" part="indicator" aria-hidden="true">
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="m6 9 6 6 6-6"></path>
					</svg>
				</span>
			</button>
			<div
				class="menu"
				id=${this.menuId}
				role="listbox"
				popover="manual"
				part="popup"
				?data-fallback-open=${o&&!a}
				@pointerdown=${r=>{r.target.closest("[data-index]")&&r.preventDefault()}}
				@click=${r=>{let n=r.target.closest("[data-index]");n&&this.commit(Number(n.dataset.index))}}
			>
				${this.querySelector('[slot="custom"]')?s`<slot name="custom"></slot>`:""}
				${this.opened?rt(e,this.optionTemplates()):""}
			</div>
		`}},da=z("office-ui-select",()=>ca);function fa(e,t){for(let i=t;i;){if(i===e)return!0;i=i instanceof ShadowRoot?i.host:i.parentNode}return!1}var ha=`:host {
	display: flex;
	align-items: center;
	gap: var(--office-space-3);
	min-height: var(--office-status-bar-height);
	padding: 0 var(--office-space-2);
	font-size: var(--office-font-size-xs);
	background: var(--_office-look-clear, var(--office-surface));
	color: var(--office-foreground);
	border-top: var(--office-border-width) solid var(--_office-look-clear, var(--office-border));
	font-family: var(--office-font);
}
::slotted([slot='end']) {
	margin-inline-start: auto;
}
.bar {
	display: contents;
}
[hidden] {
	display: none !important;
}
:host([data-controlled]) {
	display: block;
	flex: none;
	padding: 0;
	gap: 0;
}
:host([data-controlled]) .bar {
	box-sizing: border-box;
	display: flex;
	align-items: center;
	gap: var(--office-space-1);
	width: 100%;
	min-height: var(--office-status-bar-height);
	padding: var(--office-space-0) var(--_office-look-bar-inset, var(--office-space-2));
	color: var(--office-muted-foreground);
}
:host([data-controlled]) ::slotted([slot='end']) {
	margin-inline-start: 0;
}
.items {
	display: flex;
	flex: 0 1 auto;
	align-items: center;
	min-width: 0;
	overflow: hidden;
}
.item {
	flex: 0 1 auto;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
/* The page counter is the one text that stays whole. */
.item[aria-live] {
	flex: none;
}
.item + .item::before {
	content: '';
	display: inline-block;
	width: var(--office-border-width);
	height: var(--office-space-3);
	margin: 0 var(--office-space-2);
	vertical-align: middle;
	background: var(--office-border);
	opacity: var(--office-status-bar-separator-opacity);
}
.item.sr,
.item.sr::before {
	position: absolute;
	width: var(--office-space-px);
	height: var(--office-space-px);
	margin: calc(-1 * var(--office-space-px));
	padding: 0;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
	border: 0;
}
.item.sr::before {
	display: none;
}
.item.saving {
	color: var(--office-warning);
}
.item.error {
	color: var(--office-danger);
}
.spacer {
	flex: 1;
}
.toggles,
.group {
	display: flex;
	align-items: center;
	gap: var(--office-space-0);
}
/* The cards look (look.ts) turns the view switcher and the zoom into pills. */
.group {
	border-radius: var(--_office-look-pill, 0);
	background: var(--_office-look-pill-track, transparent);
}
.group button {
	border-radius: var(--_office-look-pill, var(--office-radius-sm));
}
.sep {
	flex: none;
	width: var(--office-border-width);
	height: var(--office-space-3);
	margin: 0 var(--office-space-0);
	background: var(--office-border);
	opacity: var(--office-status-bar-separator-opacity);
}
.bar button {
	box-sizing: border-box;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: var(--office-space-1);
	min-width: var(--office-control-height-xs);
	min-height: var(--office-control-height-xs);
	padding: var(--office-space-1);
	border: 0;
	border-radius: var(--office-radius-sm);
	background: transparent;
	color: inherit;
	font: inherit;
	cursor: pointer;
	touch-action: manipulation;
}
.bar .text-action {
	display: inline-block;
	padding-inline: 0 var(--office-space-1);
}
.bar .text-action:focus-visible {
	outline-offset: calc(-1 * var(--office-focus-width));
}
.bar button:hover {
	background: var(--office-selected);
	color: var(--office-foreground);
}
.bar button[aria-pressed='true'] {
	color: var(--office-accent-ink);
}
.bar button:active {
	opacity: 0.8;
}
.bar button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
.bar svg {
	flex: none;
	width: var(--office-icon-size);
	height: var(--office-icon-size);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
.toggle svg,
.zoom-step svg {
	width: var(--office-icon-size-sm);
	height: var(--office-icon-size-sm);
}
.zoom-fit {
	min-width: var(--office-zoom-value-width);
	font-variant-numeric: tabular-nums;
}
@media (max-width: 767px) {
	.narrow-hide,
	.toggle .label {
		display: none !important;
	}
}
@media (pointer: coarse) {
	.bar button {
		min-width: var(--office-touch-target, 44px);
		min-height: var(--office-touch-target, 44px);
	}
}
@media (forced-colors: active) {
	:host {
		background: Canvas;
		color: CanvasText;
		border-top-color: CanvasText;
	}
	.bar button {
		color: ButtonText;
	}
	.bar button:hover {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
	}
	.bar button[aria-pressed='true'] {
		border: var(--office-border-width) solid Highlight;
	}
	.bar button:focus-visible {
		outline-color: Highlight;
	}
	.sep,
	.item + .item::before {
		background: CanvasText;
	}
}
`,Ot=e=>`${Math.round(e)}%`,ua=(e,t)=>`${Ot(e)}, ${t}`,pa=class extends A{static activateEvent="office-status-activate";static styles=S(ha);static properties={label:{type:String},hasCollaboration:{state:!0}};model;constructor(){super(),this.label=null,this.hasCollaboration=!1}get state(){return this.model}set state(e){this.model=e??void 0,this.toggleAttribute("data-controlled",this.model!==void 0),this.requestUpdate("state")}activate(e){this.fire(this.constructor.activateEvent,{id:e})}onKeydown(e){let{key:t,ctrlKey:i,metaKey:o,altKey:a}=e;(t===" "||t==="Enter")&&!i&&!o&&!a&&e.stopPropagation()}willUpdate(){this.setAttribute("role","group"),this.hasAttribute("aria-label")||this.setAttribute("aria-label",this.label??"Status")}button(e,t){return s`<button
			type="button"
			class=${e}
			data-id=${t.id}
			title=${t.label}
			aria-label=${t.label}
			aria-pressed=${x(t.pressed===void 0?void 0:String(t.pressed))}
			?hidden=${t.hidden===!0}
			?disabled=${t.disabled===!0}
			@click=${()=>this.activate(t.id)}
			@keydown=${this.onKeydown}
			>${L(t.icon,"icon")}${t.text?s`<span class="label">${t.text}</span>`:""}</button
		>`}zoomStep(e,t,i){return s`<button
			type="button"
			class="zoom-step"
			data-id=${e}
			title=${t}
			aria-label=${t}
			@click=${()=>this.activate(e)}
			@keydown=${this.onKeydown}
			>${L(i,"icon")}</button
		>`}render(){let e=this.model,t=e?.items??[],i=e?.toggles??[],o=e?.views||[],a=e?.zoom,r=o.every(c=>c.hidden===!0),n=i.every(c=>c.hidden===!0),d=!a||a.hidden===!0,u=a?Ot(a.percent):"",l=a?ua(a.percent,a.fitLabel):"";return s`
			<div class="bar" part="bar">
				<span class="items" ?hidden=${t.length===0}>
					${U(t,c=>c.id,c=>c.action?s`<button
										type="button"
										class="item text-action"
										data-item=${c.id}
										title=${x(c.title)}
										@click=${()=>this.activate(c.id)}
										@keydown=${this.onKeydown}
										>${c.text}</button
									>`:s`<span
										class="item${c.tone==="saving"?" saving":""}${c.tone==="error"?" error":""}${c.narrowHide?" narrow-hide":""}${c.srOnly?" sr":""}"
										data-item=${c.id}
										title=${x(c.title)}
										aria-live=${x(c.live?"polite":void 0)}
										>${c.text}</span
									>`)}
				</span>
				<slot></slot>
				<span class="spacer" ?hidden=${!e}></span>
				<slot name="summary"></slot>
				<span class="toggles" ?hidden=${n}>
					${U(i,c=>c.id,c=>this.button("toggle",c))}
				</span>
				<i class="sep tight" aria-hidden="true" ?hidden=${r||n}></i>
				<div class="group views" part="views" ?hidden=${r}>
					${U(o,c=>c.id,c=>this.button("view",c))}
				</div>
				<i class="sep tight" aria-hidden="true" ?hidden=${!this.hasCollaboration}></i>
				<slot
					name="collaboration"
					@slotchange=${c=>this.hasCollaboration=c.target.assignedNodes().length>0}
				></slot>
				<slot name="end"></slot>
				<i class="sep tight" aria-hidden="true" ?hidden=${d}></i>
				<div class="group zoom" part="zoom" ?hidden=${d}>
					${this.zoomStep("zoomOut",a?.outLabel??"",a?.outIcon??"minus")}
					<button
						type="button"
						class="zoom-fit"
						data-id="zoomFit"
						title=${a?.fitLabel??""}
						aria-label=${l}
						@click=${()=>this.activate("zoomFit")}
						@keydown=${this.onKeydown}
						>${u}</button
					>${this.zoomStep("zoomIn",a?.inLabel??"",a?.inIcon??"plus")}</div
				>
			</div>
		`}},ba=z("office-ui-status-bar",()=>pa),va=`:host {
	display: inline-flex;
	align-items: center;
	gap: var(--office-space-1);
	white-space: nowrap;
}
.label {
	color: var(--office-muted-foreground);
}
button {
	all: unset;
	display: inline-flex;
	gap: var(--office-space-1);
	align-items: center;
	cursor: pointer;
	padding: 0 var(--office-space-1);
	min-height: var(--office-target-size);
	border-radius: var(--office-radius-sm);
}
button:hover {
	background: var(--office-background);
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
}
@media (forced-colors: active) {
	.label {
		color: GrayText;
	}
	button:focus-visible {
		outline-color: Highlight;
	}
}
span.wrap {
	display: inline-flex;
	gap: var(--office-space-1);
}
`,ga=class extends A{static shadowRootOptions={...R.shadowRootOptions,delegatesFocus:!0};static styles=S(va);static properties={label:{type:String},value:{type:String,reflect:!0},interactive:$};constructor(){super(),this.label="",this.value="",this.interactive=!1}render(){let e=s`${this.label?s`<span class="label">${this.label}</span>`:""}<span
				class="value"
				>${this.value}</span
			>`;return this.interactive?s`<button
					type="button"
					class="wrap"
					@click=${()=>this.fire("office-status-activate",{id:this.getAttribute("id")??""})}
					>${e}</button
				>`:s`<span class="wrap">${e}</span>`}},ma=z("office-ui-status-item",()=>ga),wa=`:host {
	position: relative;
	display: flex;
	align-items: stretch;
	min-width: 0;
	min-height: var(--office-tab-height);
	gap: var(--office-space-0);
	padding: 0 var(--office-space-1-5);
	background: var(--office-surface);
	color: var(--office-muted-foreground);
	border-top: var(--office-border-width) solid var(--office-border);
	font-size: var(--office-font-size-sm);
	font-family: var(--office-font);
}
.step {
	flex: none;
	display: inline-grid;
	place-items: center;
	width: var(--office-target-size);
	min-height: var(--office-target-size);
	padding: 0;
	border: 0;
	background: transparent;
	color: inherit;
	cursor: pointer;
}
.step:disabled {
	opacity: 0.4;
	cursor: default;
}
.add {
	font-size: var(--office-font-size-xl);
	line-height: 1;
}
.add[hidden] {
	display: none;
}
.list {
	display: flex;
	align-items: stretch;
	min-width: 0;
	overflow-x: auto;
	scrollbar-width: thin;
}
.tab {
	flex: none;
	max-width: var(--office-tab-max-width);
	min-height: var(--office-target-size);
	margin-top: calc(-1 * var(--office-space-px));
	padding: var(--office-space-0) var(--office-space-3-5);
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
	border: var(--office-border-width) solid transparent;
	border-top: 0;
	border-radius: 0 0 var(--office-radius) var(--office-radius);
	background: transparent;
	color: inherit;
	font: inherit;
	cursor: pointer;
}
.tab:hover {
	color: var(--office-foreground);
}
.tab[aria-selected='true'] {
	border-color: var(--office-border);
	background: var(--office-background);
	color: var(--office-accent-ink);
	font-weight: 600;
	box-shadow: inset 0 var(--office-border-width-thick) 0 var(--office-accent);
}
:host([plain]) .tab[aria-selected='true'] {
	border-color: transparent;
	background: transparent;
	box-shadow: none;
}
::slotted([slot='after-tabs']) {
	align-self: center;
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
svg {
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
@media (forced-colors: active) {
	:host {
		border-top-color: CanvasText;
	}
	.tab[aria-selected='true'],
	:host([plain]) .tab[aria-selected='true'] {
		background: Highlight;
		color: HighlightText;
		forced-color-adjust: none;
	}
}

:host([reorderable]) .tab {
	touch-action: none;
}
.tab.dragging {
	opacity: 0.6;
}
.marker {
	position: absolute;
	top: var(--office-space-1);
	bottom: var(--office-space-1);
	width: var(--office-border-width-thick);
	margin-left: calc(-0.5 * var(--office-border-width-thick));
	background: var(--office-accent);
	pointer-events: none;
}
`;function ya(e,t){for(let i=0;i<e.length;i++){let o=e[i].getBoundingClientRect();if(t<o.left+o.width/2)return i}return e.length}function xa(e,t){return t>e?t-1:t}function ka(e){let{area:t}=e,i=t.ownerDocument,o,a,r=v=>v.stopPropagation(),n=()=>{t.addEventListener("click",r,{capture:!0,once:!0}),setTimeout(()=>t.removeEventListener("click",r,!0),0)},d=()=>{a?.remove(),a=void 0,o?.tab.classList.remove(e.draggingClass),o=void 0,i.removeEventListener("keydown",u,!0)},u=v=>{v.key!=="Escape"||!o||(v.preventDefault(),v.stopPropagation(),o.dragging&&n(),d())},l=v=>{if(v.button!==0)return;let w=v.target.closest?.(e.tabSelector);!w||!e.canDrag(w)||(o={tab:w,x:v.clientX,pointer:v.pointerId,dragging:!1,slot:-1},i.addEventListener("keydown",u,!0))},c=v=>{if(!o||v.pointerId!==o.pointer)return;if(!o.dragging){if(Math.abs(v.clientX-o.x)<5)return;o.dragging=!0,o.tab.classList.add(e.draggingClass);try{t.setPointerCapture?.(v.pointerId)}catch{}}let w=e.tabs(),[m,O]=e.limit?.(o.tab)??[0,w.length];o.slot=Math.max(m,Math.min(O,ya(w,v.clientX))),a??=i.createElement("div"),a.className=e.markerClass,a.setAttribute("aria-hidden","true");let p=e.markerBox.getBoundingClientRect(),k=(w[o.slot]??w[w.length-1])?.getBoundingClientRect(),E=k?o.slot<w.length?k.left:k.right:0;a.style.left=`${E-p.left+e.markerBox.scrollLeft}px`,e.markerParent.append(a)},f=v=>{if(!o||v.pointerId!==o.pointer)return;let{dragging:w,tab:m,slot:O}=o;d(),!(!w||O<0)&&(n(),e.drop(m,O))},b=v=>{o&&v.pointerId===o.pointer&&d()};return t.addEventListener("pointerdown",l),t.addEventListener("pointermove",c),t.addEventListener("pointerup",f),t.addEventListener("pointercancel",b),()=>{d(),t.removeEventListener("pointerdown",l),t.removeEventListener("pointermove",c),t.removeEventListener("pointerup",f),t.removeEventListener("pointercancel",b)}}var wt={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1},$a=class extends A{static styles=S(wa);static properties={selected:{type:String,noAccessor:!0},label:{type:String},previousLabel:{attribute:"previous-label",type:String},nextLabel:{attribute:"next-label",type:String},addLabel:{attribute:"add-label",type:String},addTitle:{attribute:"add-title",type:String},addDisabled:{attribute:"add-disabled",...$},disabled:$,reorderable:$,horizontalKeysOnly:{attribute:"horizontal-keys-only",...$}};disposeDrag;items=[];picked=null;constructor(){super(),this.label=null,this.previousLabel=null,this.nextLabel=null,this.addLabel=null,this.addTitle=null,this.addDisabled=!1,this.disabled=!1,this.reorderable=!1,this.horizontalKeysOnly=!1}get tabs(){return this.items.map(e=>({...e}))}set tabs(e){let t=this.items;this.items=(Array.isArray(e)?e:[]).filter(i=>i&&typeof i.id=="string").map(i=>({id:i.id,label:String(i.label??""),...i.title===void 0?{}:{title:String(i.title)},...i.group===void 0?{}:{group:String(i.group)}})),this.requestUpdate("tabs",t)}get selected(){return this.picked??""}set selected(e){let t=this.selected;this.picked=e===null?null:String(e),this.reflectAttribute("selected",this.picked,{}),this.requestUpdate("selected",t)}index(){return this.items.findIndex(e=>e.id===this.selected)}move(e,t){let i=this.items[Math.max(0,Math.min(this.items.length-1,this.index()+e))];i&&this.choose(i.id,t)}choose(e,t){h(this.disabled)||(e!==this.selected&&this.fire("office-tab-select",{id:e},!0)&&(this.selected=e),t&&[...this.renderRoot.querySelectorAll(".tab")].find(i=>i.dataset.id===this.selected)?.focus())}onListClick(e){let t=e.target.closest(".tab");t?.dataset.id!==void 0&&this.choose(t.dataset.id,!1)}onKey(e){if(!(h(this.horizontalKeysOnly)&&(e.key==="ArrowUp"||e.key==="ArrowDown")))if(e.key==="Home"||e.key==="End"){e.preventDefault();let t=e.key==="Home"?this.items[0]:this.items[this.items.length-1];t&&this.choose(t.id,!0)}else wt[e.key]!==void 0&&(e.preventDefault(),this.move(wt[e.key],!0))}connectedCallback(){super.connectedCallback(),this.hasUpdated&&this.wireDrag()}disconnectedCallback(){this.disposeDrag?.(),this.disposeDrag=void 0,super.disconnectedCallback()}wireDrag(){let e=this.renderRoot.querySelector(".list");if(!e||this.disposeDrag)return;let t=()=>[...e.querySelectorAll(".tab")],i=o=>this.items.find(a=>a.id===o.dataset.id)?.group;this.disposeDrag=ka({area:e,tabs:t,tabSelector:".tab",canDrag:o=>h(this.reorderable)&&!h(this.disabled)&&!!o.dataset.id,draggingClass:"dragging",markerClass:"marker",markerParent:this.renderRoot,markerBox:this,limit:o=>{let a=i(o),r=t().filter(d=>i(d)===a),n=t().indexOf(r[0]);return[n,n+r.length]},drop:(o,a)=>{let r=t().indexOf(o),n=xa(r,a);r>=0&&n!==r&&this.fire("office-tab-reorder",{id:o.dataset.id,index:n})}})}firstUpdated(e){this.wireDrag()}updated(e){!e.has("selected")&&!e.has("tabs")||this.renderRoot.querySelector('.tab[aria-selected="true"]')?.scrollIntoView?.({block:"nearest",inline:"nearest"})}render(){let e=h(this.disabled),t=this.index(),i=this.previousLabel||"Previous",o=this.nextLabel||"Next";return s`
			<button
				type="button"
				class="step"
				aria-label=${i}
				title=${i}
				?disabled=${e||t<=0}
				@click=${()=>this.move(-1,!1)}
				>${L("chevronLeft","icon")}</button
			>
			<button
				type="button"
				class="step"
				aria-label=${o}
				title=${o}
				?disabled=${e||t<0||t>=this.items.length-1}
				@click=${()=>this.move(1,!1)}
				>${L("chevronRight","icon")}</button
			>
			<div
				class="list"
				role="tablist"
				aria-label=${this.label??"Tabs"}
				@click=${this.onListClick}
				@keydown=${this.onKey}
			>
				${this.items.map((a,r)=>{let n=a.id===this.selected;return s`<button
						type="button"
						class="tab"
						role="tab"
						data-id=${a.id}
						title=${a.title??a.label}
						aria-selected=${String(n)}
						tabindex=${n||t<0&&r===0?0:-1}
						?disabled=${e}
						>${a.label}</button
					>`})}
			</div>
			<slot name="after-tabs"></slot>
			<button
				type="button"
				class="step add"
				aria-label=${this.addLabel??"Add"}
				title=${this.addTitle??this.addLabel??""}
				?hidden=${!this.addLabel}
				?disabled=${e||h(this.addDisabled)}
				@click=${()=>!h(this.addDisabled)&&this.fire("office-command",{command:"tab-add"})}
				>+</button
			>
		`}},za=z("office-ui-tab-strip",()=>$a),Sa=`:host {
	display: block;
	min-width: 0;
	color: var(--office-foreground);
	font-family: var(--office-font);
	font-size: var(--office-font-size-sm);
	border-bottom: var(--office-border-width) solid var(--office-border);
}
:host([hidden]) {
	display: none;
}
summary {
	display: flex;
	align-items: center;
	gap: var(--office-space-2);
	/* The cards look (look.ts) sets the private properties; the fallbacks are the default look. */
	min-height: var(--_office-look-heading-height, var(--office-target-size));
	padding: var(--office-space-1);
	border-radius: var(--_office-look-control-radius, var(--office-radius-sm));
	font-size: var(--_office-look-heading-size, inherit);
	cursor: pointer;
	list-style: none;
	-webkit-user-select: none;
	user-select: none;
	font-weight: var(--office-font-weight-bold);
}
summary::-webkit-details-marker {
	display: none;
}
summary:hover {
	background: var(--office-surface);
}
summary:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-border-width));
}
.chevron {
	flex: none;
	width: var(--office-icon-size-sm);
	height: var(--office-icon-size-sm);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
	transition: transform 120ms ease;
}
details[open] > summary .chevron {
	transform: rotate(90deg);
}
.label {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.badge {
	flex: none;
	padding: 0 var(--office-space-1);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-sm);
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-xs);
	font-weight: normal;
}
.mixed {
	display: flex;
	flex-direction: column;
	gap: var(--office-space-1);
	margin: 0 0 var(--office-space-2);
	padding: 0;
	list-style: none;
	font-size: var(--office-font-size-xs);
}
.mixed li {
	display: flex;
	align-items: center;
	gap: var(--office-space-2);
}
.mixed button {
	flex: none;
	min-height: var(--office-target-size);
	padding: 0 var(--office-space-2);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-sm);
	background: var(--office-surface);
	color: inherit;
	font: inherit;
	cursor: pointer;
}
.mixed button:hover {
	background: var(--office-accent);
	color: var(--office-accent-foreground);
}
.mixed button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-border-width);
}
.body {
	padding: var(--office-space-1) var(--office-space-1) var(--office-space-3);
}
@media (prefers-reduced-motion: reduce) {
	.chevron {
		transition: none;
	}
}
@media (forced-colors: active) {
	summary:focus-visible {
		outline-color: Highlight;
	}
}

/* See theme.ts. */
@media (forced-colors: active) {
	.mixed button:hover {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`,Ca=class extends A{static toggleEvent="office-section-toggle";static mixedApplyEvent="office-mixed-apply";static styles=S(Sa);static properties={label:{type:String},open:$,mixed:$,mixedLabel:{type:String,attribute:"mixed-label"},mixedHint:{type:String,attribute:"mixed-hint"},mixedFields:{attribute:!1}};constructor(){super(),this.label="",this.open=!1,this.mixed=!1,this.mixedLabel="",this.mixedHint="",this.mixedFields=[]}focus(e){this.shadowRoot?.querySelector("summary")?.focus(e)}onToggle(e){e.preventDefault();let t=!this.open,i=this.constructor.toggleEvent;this.fire(i,{open:t},!0)&&(this.open=t)}renderMixedFields(){if(this.mixedFields.length===0)return C;let e=this.constructor.mixedApplyEvent;return s`<ul class="mixed" part="mixed-fields" aria-label=${this.mixedHint||C}>
			${this.mixedFields.map(t=>s`<li>
						<span class="label">${t.label}</span
						><span class="badge">${this.mixedLabel||"Mixed"}</span>${t.action?s`<button
										type="button"
										title=${this.mixedHint||C}
										aria-label=${`${t.label}: ${t.action}`}
										@click=${()=>this.fire(e,{id:t.id})}
									>
										${t.action}
									</button>`:C}
					</li>`)}
		</ul>`}render(){let e=this.mixed?s`<span class="badge" part="badge">${this.mixedLabel||"Mixed"}</span>`:C;return s`<details ?open=${this.open}
			><summary part="heading" @click=${t=>this.onToggle(t)}
				>${L("chevronRight","chevron",!0)}<span class="label" part="label"
					>${this.label}</span
				>${e}</summary
			><div class="body" part="body">${this.renderMixedFields()}<slot></slot></div
		></details>`}},Aa=z("office-ui-format-section",()=>Ca),ts=8;function Ea(e,t){if(e.match)return e.match(t);let i=t.trim().toLowerCase();return(e.commands??[]).filter(o=>o.label.toLowerCase().includes(i))}var Ta=`:host {
	display: block;
	flex: none;
}
:host([data-empty]) {
	display: none !important;
}
[hidden] {
	display: none !important;
}
.bar {
	box-sizing: border-box;
	display: flex;
	align-items: center;
	gap: var(--office-space-1);
	width: 100%;
	height: var(--office-title-bar-height);
	padding: 0 var(--office-space-2);
	border-bottom: var(--office-border-width) solid
		var(--_office-look-clear, var(--office-title-bar-border));
	background: var(--_office-look-clear, var(--office-title-bar-background));
	color: var(--office-title-bar-foreground);
	font: var(--office-font-size-xs)/var(--office-line-height-tight) var(--office-font);
	-webkit-user-select: none;
	user-select: none;
}
:host([placement='belowRibbon']) .bar {
	height: auto;
	min-height: var(--office-title-bar-below-height);
	padding-block: var(--office-space-0);
}
.mark {
	flex: none;
	display: flex;
	align-items: center;
	justify-content: center;
	width: var(--office-title-bar-mark-size);
	height: var(--office-title-bar-mark-size);
	border-radius: var(--office-radius-sm);
	background: var(--office-title-bar-mark-background);
	color: var(--office-title-bar-mark-foreground);
	font-size: var(--office-font-size-2xs);
	font-weight: var(--office-font-weight-bold);
}
.autosave {
	flex: none;
	display: flex;
	align-items: center;
	gap: var(--office-space-1-5);
	padding: 0 var(--office-space-0) 0 var(--office-space-1-5);
	white-space: nowrap;
}
.label,
.dot,
.status {
	color: var(--office-muted-foreground);
	white-space: nowrap;
}
.sep {
	flex: none;
	width: var(--office-border-width);
	height: var(--office-space-4);
	margin: 0 var(--office-space-1);
	background: var(--office-title-bar-border);
}
.qat {
	display: flex;
	align-items: center;
	gap: var(--office-space-0);
	min-width: 0;
}
.qat button,
.search-toggle,
.results button {
	box-sizing: border-box;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	gap: var(--office-space-1);
	min-width: var(--office-control-height-md);
	min-height: var(--office-control-height-md);
	padding: var(--office-space-1);
	border: 0;
	border-radius: var(--office-radius-sm);
	background: transparent;
	color: var(--office-muted-foreground);
	font: inherit;
	cursor: pointer;
	touch-action: manipulation;
}
.qat button:hover:not(:disabled),
.search-toggle:hover:not(:disabled) {
	background: var(--office-selected);
}
.qat button:active:not(:disabled),
.search-toggle:active:not(:disabled) {
	opacity: 0.7;
}
.qat button:disabled {
	opacity: 0.4;
	cursor: not-allowed;
}
.qat small {
	font-size: var(--office-font-size-xs);
	white-space: nowrap;
}
svg {
	flex: none;
	width: var(--office-icon-size);
	height: var(--office-icon-size);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
.file {
	display: flex;
	align-items: baseline;
	gap: var(--office-space-1-5);
	min-width: 0;
	padding: 0 var(--office-space-1);
	flex: 0 1 auto;
}
/* \`centered\`: the file name sits in the middle of the bar, as in Visio's window title. */
@media (min-width: 761px) {
	:host([centered]) .bar {
		position: relative;
	}
	:host([centered]) .file {
		position: absolute;
		inset-inline-start: 50%;
		transform: translateX(-50%);
	}
	:host([centered][dir='rtl']) .file {
		transform: translateX(50%);
	}
}
.name {
	max-width: var(--office-title-bar-name-max-width);
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: var(--office-title-bar-name-foreground);
	font-size: var(--office-font-size-sm);
	font-weight: var(--office-font-weight-medium);
}
.status.saving {
	color: var(--office-warning);
}
.status.error {
	color: var(--office-danger);
}
.search {
	position: relative;
	flex: 1;
	display: flex;
	justify-content: center;
	min-width: 0;
	padding: 0 var(--office-space-2);
}
.box {
	position: relative;
	width: 100%;
	max-width: var(--office-title-bar-search-max-width);
	min-width: 0;
}
.box > [part='search'] {
	width: 100%;
}
.results {
	position: absolute;
	z-index: var(--office-z-popover);
	top: calc(100% + var(--office-space-1));
	right: 0;
	left: 0;
	max-height: var(--office-title-bar-results-max-height);
	overflow-y: auto;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--_office-look-menu-radius, var(--office-radius-lg));
	background: var(--office-popover);
	color: var(--office-popover-foreground);
	box-shadow: var(--_office-look-menu-shadow, var(--office-shadow-lg));
}
.heading {
	padding: var(--office-space-1-5) var(--office-space-3);
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-2xs);
	font-weight: var(--office-font-weight-bold);
	letter-spacing: 0.05em;
	text-transform: uppercase;
}
.empty {
	padding: var(--office-space-2) var(--office-space-3);
	color: var(--office-muted-foreground);
}
.results button {
	display: flex;
	width: 100%;
	justify-content: flex-start;
	gap: var(--office-space-2);
	padding: var(--office-space-1-5) var(--office-space-3);
	border-radius: 0;
	color: inherit;
	text-align: start;
}
.results button:hover,
.results button[aria-selected='true'] {
	background: var(--office-title-bar-result-selected);
}
.results .cat {
	margin-inline-start: auto;
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-2xs);
	text-transform: capitalize;
}
.results .content {
	border-top: var(--office-border-width) solid var(--office-border);
}
.end {
	flex: none;
	/* Without a search box nothing else pushes the account to the far edge. */
	margin-inline-start: auto;
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: var(--office-space-1);
}
.sr {
	position: absolute;
	width: var(--office-space-px);
	height: var(--office-space-px);
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
@media (max-width: 767px), (max-width: 1023px) and (max-height: 520px) {
	:host(:not([placement='belowRibbon'], [mobile-quick-access])) {
		display: none !important;
	}
	:host([mobile-quick-access]) .bar > :not(.mark, .qat, .file) {
		display: none;
	}
	:host([mobile-quick-access]) .file {
		flex: 1;
	}
	:host([mobile-quick-access][centered]) .file {
		position: static;
		transform: none;
	}
	:host([mobile-quick-access]) .status {
		overflow: hidden;
		text-overflow: ellipsis;
	}
}
/* Keep room for the document at the short viewports used for reflow. */
@media (max-width: 1023px) and (max-height: 280px) {
	:host([mobile-quick-access]:not([placement='belowRibbon'])) {
		display: none !important;
	}
}
@media (max-width: 1100px) {
	.qat small {
		display: none;
	}
	.name {
		max-width: var(--office-title-bar-name-max-width-narrow);
	}
}
@media (pointer: coarse) {
	.qat button,
	.search-toggle,
	.results button {
		min-width: var(--office-target-size-touch);
		min-height: var(--office-target-size-touch);
	}
	.bar {
		height: auto;
		min-height: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	.bar {
		border-bottom-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	.mark {
		border: var(--office-border-width) solid CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	.label,
	.dot,
	.status,
	.name,
	.qat button,
	.search-toggle,
	.results button {
		color: CanvasText;
	}
	.sep {
		background: CanvasText;
	}
	.qat button:hover:not(:disabled),
	.search-toggle:hover:not(:disabled),
	.results button:hover,
	.results button[aria-selected='true'] {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
	}
	.qat button:disabled {
		color: GrayText;
		opacity: 1;
	}
	.results {
		border-color: CanvasText;
		background: Canvas;
	}
	button:focus-visible {
		outline-color: Highlight;
	}
}
`,yt={fileName:""},La=class extends A{static autosaveEvent="office-autosave-toggle";static commandEvent="office-command";static searchEvent="office-command-search";static switchTag="office-ui-switch";static searchTag="office-ui-search";static styles=S(Ta);static properties={placement:{type:String,noAccessor:!0},stop:{state:!0},found:{state:!0},active:{state:!0},resultsOpen:{state:!0},searchExpanded:{state:!0},live:{state:!0}};model=yt;wasCollapsed=!1;constructor(){super(),this.stop="",this.found=[],this.active=0,this.resultsOpen=!1,this.searchExpanded=!1,this.live=""}get state(){return this.model}set state(e){this.model=e??yt,this.requestUpdate("state")}get placement(){return this.getAttribute("placement")==="belowRibbon"?"belowRibbon":"titleBar"}set placement(e){this.getAttribute("placement")!==e&&this.setAttribute("placement",e),this.requestUpdate("placement")}get searchField(){return this.ensureRendered(),this.renderRoot.querySelector('[part="search"]')}activate(e){this.fire(this.constructor.commandEvent,{command:e})}rendered(){}enabledButtons(){return[...this.renderRoot.querySelectorAll(".qat button:not(:disabled)")]}onQatFocus(e){let t=e.target.closest("button");t?.dataset.command&&(this.stop=t.dataset.command)}onQatKey(e){if(e.ctrlKey||e.metaKey||e.altKey)return;let t=this.enabledButtons(),i=t.findIndex(r=>r===e.target.closest("button")),o=t.length-1,a={ArrowRight:(i+1)%t.length,ArrowLeft:(i+o)%t.length,Home:0,End:o}[e.key]??-1;a>=0&&i>=0&&(e.preventDefault(),t[a]?.focus()),(a>=0||e.key===" "||e.key==="Enter")&&e.stopPropagation()}quickAccess(){let e=this.model.quickAccess,t=e?.items??[],i=t.filter(a=>a.disabled!==!0),o=i.find(a=>a.id===this.stop)??i[0];return s`<div
			class="qat"
			role="toolbar"
			part="quick-access"
			aria-label=${e?.label??""}
			?hidden=${t.length===0}
			@focusin=${this.onQatFocus}
			@keydown=${this.onQatKey}
		>
			${U(t,a=>a.id,a=>s`<button
						type="button"
						data-command=${a.id}
						aria-label=${a.label}
						title=${x(a.title)}
						tabindex=${a===o?0:-1}
						?disabled=${a.disabled===!0}
						@click=${()=>this.activate(a.id)}
						>${L(a.icon,"icon")}${e?.showLabels===!0?s`<small>${a.label}</small>`:""}</button
					>`)}
		</div>`}get query(){return this.searchField?.value??""}openResults(){let e=this.model.search,t=this.query;if(!e||!t.trim())return this.closeResults();this.found=[...Ea(e,t)].slice(0,8),this.active=Math.min(this.active,Math.max(this.found.length-1,0)),this.resultsOpen=!0,this.live=this.found.length>0?e.heading:e.empty}closeResults(){this.resultsOpen=!1,this.live="",this.found=[]}expandSearch(){this.searchExpanded=!0,this.isUpdatePending&&this.performUpdate(),this.searchField?.focus()}onSearchFocus(){this.model.search?.collapsed&&!this.searchExpanded&&(this.searchExpanded=!0),this.openResults()}commit(e){let t=this.query;this.searchField.value="",this.closeResults(),this.model.search?.collapsed&&(this.searchExpanded=!1),this.fire(this.constructor.searchEvent,e?{query:t,command:e.id}:{query:t})}onSearchKey(e){let{key:t,ctrlKey:i,metaKey:o}=e,a=this.searchField;t==="Enter"&&a.value.trim()?this.commit(this.found[this.active]):t==="Escape"&&a.value?(a.value="",this.closeResults()):t==="Escape"&&this.model.search?.collapsed&&this.searchExpanded?(this.searchExpanded=!1,this.isUpdatePending&&this.performUpdate(),this.renderRoot.querySelector(".search-toggle")?.focus()):(t==="ArrowDown"||t==="ArrowUp")&&this.found.length>0&&(e.preventDefault(),this.active=(this.active+(t==="ArrowDown"?1:this.found.length-1))%this.found.length),!i&&!o&&e.stopPropagation()}onSearchBlur(e){let t=e.relatedTarget,i=this.renderRoot.querySelector(".box");(!t||!i?.contains(t))&&(this.closeResults(),this.model.search?.collapsed&&(this.searchExpanded=!1))}results(e){if(!e||!this.resultsOpen)return s`<div class="results" role="listbox" hidden></div>
				<div class="sr" role="status"></div>`;let t=this.query,i=(o,a)=>{o.preventDefault(),a()};return s`
			<div class="results" role="listbox" ?hidden=${!this.resultsOpen}>
				${this.found.length>0?s`<div class="heading">${e.heading}</div> ${this.found.map((o,a)=>s`<button
											type="button"
											role="option"
											tabindex="-1"
											aria-selected=${String(a===this.active)}
											@mousedown=${r=>i(r,()=>this.commit(o))}
											@mouseenter=${()=>this.active=a}
											><span>${o.label}</span
											><span class="cat">${o.category??""}</span></button
										>`)}`:s`<div class="empty">${e.empty}</div>`}
				${e.content?s`<button
								type="button"
								class="content"
								tabindex="-1"
								@mousedown=${o=>i(o,()=>this.commit())}
								>${L(e.contentIcon??"search","icon")}<span
									>${e.content(t)}</span
								></button
							>`:""}
			</div>
			<div class="sr" role="status">${this.live}</div>
		`}searchBox(){let e=this.model.search,t=!!e?.collapsed&&!this.searchExpanded,i=G(this.constructor.searchTag);return s`<span class="search" ?hidden=${!e}>
			<button
				type="button"
				class="search-toggle"
				part="search-toggle"
				aria-label=${e?.label??""}
				title=${e?.label??""}
				aria-expanded=${String(!t)}
				?hidden=${!e||!t}
				@click=${this.expandSearch}
				>${L(e?.contentIcon??"search","icon")}</button
			>
			<div class="box" ?hidden=${!e||t} @focusout=${this.onSearchBlur}>
				${Y`<${i}
					variant="titlebar"
					part="search"
					placeholder=${x(e?.placeholder)}
					aria-label=${x(e?.label)}
					@input=${()=>{this.active=0,this.openResults()}}
					@focusin=${this.onSearchFocus}
					@keydown=${this.onSearchKey}
				></${i}>`}
				${this.results(e)}
			</div>
		</span>`}autosave(){let e=this.model.autosave,t=G(this.constructor.switchTag);return s`<span class="autosave" ?hidden=${!e}>
				<span class="label">${e?.label??""}</span>
				${Y`<${t}
					class="switch"
					part="autosave-switch"
					aria-label=${e?.toggleLabel??""}
					title=${e?e.title??e.toggleLabel:""}
					.checked=${e?.enabled===!0}
					?disabled=${e?.available===!1}
					@change=${i=>{this.fire(this.constructor.autosaveEvent,null),i.target.checked=this.model.autosave?.enabled===!0}}
				></${t}>`}
				<span class="label">${e?.stateLabel??""}</span>
			</span>
			<i class="sep" aria-hidden="true" ?hidden=${!e}></i>`}willUpdate(e){let t=this.model.quickAccess?.items??[];this.toggleAttribute("data-empty",this.placement==="belowRibbon"&&t.length===0);let i=!!this.model.search?.collapsed;i!==this.wasCollapsed&&(this.wasCollapsed=i,this.searchExpanded=!1),e.has("state")&&this.resultsOpen&&this.openResults()}updated(){this.rendered()}render(){let e=this.model,t=this.placement==="belowRibbon",i=e.quickAccess?.items??[];return t?s`<div class="bar" part="bar">${this.quickAccess()}</div>`:s`
			<div class="bar" part="bar">
				<span class="mark" aria-hidden="true" ?hidden=${!e.appMark}
					>${e.appMark??""}</span
				>
				${this.autosave()} ${this.quickAccess()}
				<i class="sep" aria-hidden="true" ?hidden=${i.length===0}></i>
				<span class="file">
					<span class="name" part="file-name">${e.fileName}</span>
					<span class="dot" aria-hidden="true" ?hidden=${!e.status}>•</span>
					<span
						class="status${e.tone==="saving"?" saving":""}${e.tone==="error"?" error":""}"
						?hidden=${!e.status}
						>${e.status??""}</span
					>
				</span>
				${this.searchBox()}
				<div class="end">
					<slot name="actions"></slot>
					<slot name="collaboration"></slot>
					<slot name="account"></slot>
				</div>
			</div>
		`}},Oa=z("office-ui-title-bar",()=>La,[Se,ge]),Da=`:host {
	display: inline-flex;
	align-items: center;
	gap: var(--office-space-0);
	font-size: var(--office-font-size-xs);
	color: var(--office-foreground);
	font-family: var(--office-font);
}
button {
	box-sizing: border-box;
	display: inline-grid;
	place-items: center;
	min-width: var(--office-target-size);
	min-height: var(--office-target-size);
	padding: 0;
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	color: inherit;
	font: inherit;
	font-size: var(--office-font-size-lg);
	line-height: 1;
	cursor: pointer;
}
button:hover:not(:disabled) {
	background: var(--office-background);
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
button:disabled {
	opacity: 0.5;
	cursor: not-allowed;
}
input {
	width: var(--office-zoom-slider-width);
	min-width: var(--office-zoom-slider-min-width);
	margin: 0 var(--office-space-0);
}
output {
	min-width: var(--office-zoom-value-width);
	text-align: center;
	font-variant-numeric: tabular-nums;
}
svg {
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
:host(:not([fit])) .fit {
	display: none;
}

@media (pointer: coarse), (max-width: 767px) {
	input {
		flex: 1;
	}
}
@media (forced-colors: active) {
	button {
		color: ButtonText;
	}
	button:disabled {
		color: GrayText;
	}
}
`,xt=(e,t,i)=>Math.min(i,Math.max(t,Math.round(e))),oe=(e,t)=>Number.isFinite(e)?e:t,Pa=class extends A{static styles=S(Da,Ye);static properties={value:{type:Number,reflect:!0,noAccessor:!0},min:{type:Number},max:{type:Number},step:{type:Number},disabled:$,fit:{type:String,reflect:!0},label:{type:String},outLabel:{type:String,attribute:"out-label"},inLabel:{type:String,attribute:"in-label"},sliderLabel:{type:String,attribute:"slider-label"}};requested=100;constructor(){super(),this.min=10,this.max=400,this.step=10,this.disabled=!1,this.fit=null,this.label=null,this.outLabel=null,this.inLabel=null,this.sliderLabel=null}get value(){return xt(this.requested,this.low,this.high)}set value(e){let t=this.value;this.requested=oe(Number(e),100),this.requestUpdate("value",t)}get low(){return oe(this.min,10)}get high(){return Math.max(this.low,oe(this.max,400))}stepBy(e){let t=Math.max(1,oe(this.step,10)),i=this.value,o=e>0?Math.floor(i/t)*t+t:Math.ceil(i/t)*t-t;this.commit(o,"change")}commit(e,t){if(h(this.disabled))return;let i=xt(e,this.low,this.high);i===this.value&&t==="change"||(this.value=i,this.dispatchEvent(new Event("input",{bubbles:!0,composed:!0})),t==="change"&&this.dispatchEvent(new Event("change",{bubbles:!0,composed:!0})))}willUpdate(){this.setAttribute("role","group"),this.setAttribute("aria-label",this.label??"Zoom")}render(){let{value:e}=this,t=h(this.disabled),i=this.fit||"Fit",o=this.outLabel||"Zoom out",a=this.inLabel||"Zoom in";return s`
			<button
				type="button"
				aria-label=${o}
				title=${o}
				?disabled=${t||e<=this.low}
				@click=${()=>this.stepBy(-1)}
				>−</button
			>
			${Xe({label:this.sliderLabel||"Zoom",value:e,valueText:`${e}%`,min:this.low,max:this.high,disabled:t,onInput:r=>this.commit(r,"input"),onChange:()=>this.dispatchEvent(new Event("change",{bubbles:!0,composed:!0}))})}
			<button
				type="button"
				aria-label=${a}
				title=${a}
				?disabled=${t||e>=this.high}
				@click=${()=>this.stepBy(1)}
				>+</button
			>
			<output>${e}%</output>
			<button
				class="fit"
				type="button"
				aria-label=${i}
				title=${i}
				?disabled=${t}
				@click=${()=>this.fire("office-command",{command:"zoom-fit"})}
				>${L("fitPage","fit-icon")}</button
			>
		`}},qa=z("office-ui-zoom-slider",()=>Pa),Ma=`/* Tokens: --office-field-*, --office-border, --office-selected. */
:host {
	display: grid;
	gap: var(--office-space-2);
	color: var(--office-foreground);
	font: inherit;
}
.grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(2.5em, 1fr));
	gap: var(--office-space-0);
	max-height: 15em;
	overflow: auto;
}
.symbol {
	min-width: 2.5em;
	height: 2.5em;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-sm);
	background: var(--office-field-background);
	color: var(--office-field-foreground);
	font-size: var(--office-font-size-lg);
	cursor: pointer;
}
.symbol:hover:not(:disabled),
.symbol:focus-visible {
	background: var(--office-selected);
	border-color: var(--office-field-border-focus);
}
.code {
	display: flex;
	align-items: end;
	gap: var(--office-space-2);
}
label {
	display: grid;
	gap: var(--office-space-1);
	font-size: var(--office-font-size-sm);
}
select,
input {
	width: fit-content;
	max-width: 100%;
	height: var(--office-field-height);
	padding: 0 var(--office-space-2);
	border: var(--office-border-width) solid var(--office-field-border);
	border-radius: var(--office-field-radius);
	background: var(--office-field-background);
	color: var(--office-field-foreground);
	font: inherit;
}
input {
	width: 9ch;
}
select:focus,
input:focus {
	border-color: var(--office-field-border-focus);
	outline: none;
}
.preview {
	min-width: 2.5em;
	height: var(--office-field-height);
	font-size: var(--office-font-size-lg);
	line-height: var(--office-field-height);
	text-align: center;
}
.insert {
	height: var(--office-field-height);
	padding: 0 var(--office-space-3);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius);
	background: var(--office-field-background);
	color: var(--office-field-foreground);
	font: inherit;
	cursor: pointer;
}
button:disabled,
select:disabled,
input:disabled {
	opacity: 0.5;
	cursor: default;
}
`,Ra=["\xA9","\xAE","\u2122","\xA7","\xB6","\u2020","\u2021","\u2022","\u2026","\u2013","\xB0","\xB1","\xD7","\xF7","\u2260","\u2264","\u2265","\u2248","\u221E","\u221A","\u2211","\u03C0","\u03A9","\xB5","\u20AC","\xA3","\xA5","\xA2","\u2190","\u2192","\u2191","\u2193","\u2194","\u21D2","\u2713","\u2717","\u2605","\u2606","\u25CF","\u25CB","\u25A0","\u25A1","\u25B2","\u25BC","\u25C6","\u2665","\u263A","\xBD"],xe=e=>`U+${e.codePointAt(0).toString(16).toUpperCase().padStart(4,"0")}`,_a=class extends A{static styles=S(Ma);static properties={symbols:{attribute:!1},label:{type:String},fontLabel:{type:String},disabled:$,code:{state:!0},font:{state:!0}};constructor(){super(),this.symbols=Ra,this.label=null,this.fontLabel=null,this.disabled=!1,this.code="",this.font=""}pick(e){h(this.disabled)||K(this,"office-symbol-pick",{symbol:e,code:xe(e)})}onCode(e){e.stopPropagation(),this.code=e.target.value}insertCode(){let e=V(this.code);e&&this.pick(e)}willUpdate(){this.setAttribute("role","group"),this.setAttribute("aria-label",this.label??"Symbols")}render(){let e=h(this.disabled),t=V(this.code),i=this.font?Re(this.font):this.symbols??[];return s`<select
				aria-label=${this.fontLabel??"Font"}
				?disabled=${e}
				@change=${o=>{o.target instanceof HTMLSelectElement&&(this.font=o.target.value)}}
			>
				<option value="">Unicode</option>
				${Me.map(o=>s`<option value=${o}>${o}</option>`)} </select
			><div class="grid" part="grid"
				>${i.map(o=>s`<button
							type="button"
							class="symbol"
							title=${`${o} ${xe(o)}`}
							aria-label=${`${o} ${xe(o)}`}
							?disabled=${e}
							@click=${()=>this.pick(o)}
							>${o}</button
						>`)}</div
			><div class="code" part="code"
				><label
					>Character code<input
						type="text"
						spellcheck="false"
						maxlength="8"
						placeholder="00A9"
						.value=${this.code}
						?disabled=${e}
						@input=${this.onCode}
						@keydown=${o=>{o.key==="Enter"&&(o.preventDefault(),this.insertCode())}} /></label
				><span class="preview" aria-live="polite">${t??""}</span
				><button
					type="button"
					class="insert"
					?disabled=${e||!t}
					@click=${()=>this.insertCode()}
					>Insert</button
				></div
			>`}},Dt=z("office-ui-symbol-picker",()=>_a);function is(e,t){let i=e.ownerDocument,o=i.defaultView?.customElements;j(o),Dt(o);let a=i.createElement("office-ui-dialog");a.heading=t.heading,a.closeLabel=t.close;let r=i.createElement("office-ui-symbol-picker");return r.label=t.heading,r.fontLabel=t.font??null,a.append(r),new Promise(n=>{r.addEventListener("office-symbol-pick",d=>{n(d.detail.symbol),a.close()}),a.addEventListener("office-dialog-close",()=>{n(void 0),queueMicrotask(()=>a.remove())}),e.append(a),a.show()})}var Ua=`/* Tokens: --office-space-*, --office-color-swatch-gap, --office-border, --office-selected,
   --office-field-border-focus. */
:host {
	display: block;
	color: var(--office-foreground);
	font: var(--office-font-size-sm) / var(--office-line-height-tight) var(--office-font);
}
:host([hidden]) {
	display: none;
}
.grid {
	box-sizing: border-box;
	display: grid;
	gap: var(--office-space-1);
	padding: var(--office-space-1);
	width: max-content;
	/* In a pane narrower than the grid, the swatches shrink instead of overflowing it. */
	max-width: 100%;
}
.heading {
	padding: var(--office-space-0) var(--office-space-1);
	background: var(--office-selected);
	color: var(--office-foreground);
	font-weight: var(--office-font-weight-bold);
}
.cells {
	display: grid;
	grid-template-columns: repeat(var(--_columns, 10), minmax(0, var(--office-space-4)));
	gap: var(--office-color-swatch-gap);
}
/* The five variant rows sit flush under one another, as in Office. */
.variants {
	display: grid;
	gap: 0;
}
.swatch {
	box-sizing: border-box;
	width: 100%;
	aspect-ratio: 1;
	padding: 0;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: 0;
	background: var(--swatch);
	cursor: pointer;
}
.swatch:hover:not(:disabled),
.swatch:focus-visible,
.swatch[aria-checked='true'] {
	outline: var(--office-space-0) solid var(--office-field-border-focus);
	outline-offset: var(--office-space-px);
	position: relative;
	z-index: 1;
}
.command {
	box-sizing: border-box;
	display: flex;
	align-items: center;
	width: 100%;
	min-height: var(--office-control-height-md);
	padding: 0 var(--office-space-2);
	border: 0;
	border-radius: var(--office-radius-sm);
	background: transparent;
	color: inherit;
	font: inherit;
	text-align: start;
	cursor: pointer;
}
.command:hover:not(:disabled),
.command:focus-visible,
.command[aria-checked='true'] {
	background: var(--office-selected);
	outline: none;
}
button:disabled {
	opacity: 0.4;
	cursor: not-allowed;
}
@media (forced-colors: active) {
	.swatch {
		forced-color-adjust: none;
		border-color: CanvasText;
	}
	.swatch:focus-visible,
	.swatch[aria-checked='true'] {
		outline-color: Highlight;
	}
}
`,ke=10,Ia=class extends A{static styles=S(Ua);static properties={themeColors:{attribute:!1},themeNames:{attribute:!1},palette:{attribute:!1},selectedTheme:{attribute:!1},variantLabel:{attribute:!1},extraColors:{attribute:!1},standardColors:{attribute:!1},recentColors:{attribute:!1},recentLabel:{attribute:!1},value:{type:String},label:{type:String},noneLabel:{attribute:"none-label",type:String},automaticLabel:{attribute:"automatic-label",type:String},moreLabel:{attribute:"more-label",type:String},themeHeading:{attribute:"theme-heading",type:String},standardHeading:{attribute:"standard-heading",type:String},recentHeading:{attribute:"recent-heading",type:String},disabled:$};constructor(){super(),this.themeColors=null,this.themeNames=null,this.variantLabel=null,this.palette=null,this.selectedTheme=null,this.extraColors=[],this.standardColors=ve,this.recentColors=[],this.recentLabel=null,this.value=null,this.label=null,this.noneLabel=null,this.automaticLabel=null,this.moreLabel=null,this.themeHeading="Theme Colors",this.standardHeading="Standard Colors",this.recentHeading="Recent Colors",this.disabled=!1}focus(e){let t=this.items();(t.find(i=>i.getAttribute("aria-checked")==="true")??t[0])?.focus(e)}items(){return[...this.renderRoot.querySelectorAll("button:not(:disabled)")]}pick(e,t,i,o={}){h(this.disabled)||K(this,"office-color-pick",{color:e,source:t,label:i,...o})}more(){h(this.disabled)||K(this,"office-color-more",{})}onKey(e){let t=this.items(),i=t.indexOf(e.target);if(i<0)return;let o=l=>({row:Number(l.dataset.row),column:Number(l.dataset.column)}),a=o(t[i]),r=l=>t.filter(c=>o(c).row===l),n=[...new Set(t.map(l=>o(l).row))],d=l=>{let c=n[n.indexOf(a.row)+l];if(c!==void 0)return r(c).reduce((f,b)=>Math.abs(o(b).column-a.column)<Math.abs(o(f).column-a.column)?b:f)},u=e.key==="ArrowRight"?t[i+1]:e.key==="ArrowLeft"?t[i-1]:e.key==="ArrowDown"?d(1):e.key==="ArrowUp"?d(-1):e.key==="Home"?t[0]:e.key==="End"?t.at(-1):void 0;["ArrowRight","ArrowLeft","ArrowDown","ArrowUp","Home","End"].includes(e.key)&&(!u&&(e.key==="ArrowDown"||e.key==="ArrowUp")||(e.preventDefault(),e.stopPropagation(),u?.focus()))}willUpdate(){this.setAttribute("role","group"),this.setAttribute("aria-label",this.label??"Colors")}render(){let e=h(this.disabled),t=this.value?H(this.value)??this.value:null,i=this.selectedTheme,o=(p,k,E)=>i?k==="theme"&&E===i.column&&p.variant?.kind===i.variant?.kind&&p.variant?.percent===i.variant?.percent:t===p.hex,a=0,r=(p,k,E,y)=>s`<button
				type="button"
				class="command"
				data-command=${k}
				data-row=${a++}
				data-column="0"
				role=${E===void 0?"button":"menuitemradio"}
				aria-checked=${E===void 0?C:String(E)}
				?disabled=${e}
				@click=${y}
				>${p}</button
			>`,n=(p,k,E)=>s`<button
				type="button"
				class="swatch"
				role="menuitemradio"
				data-color=${p.hex}
				data-source=${k}
				data-row=${a}
				data-column=${E}
				title=${p.label}
				aria-label=${p.label}
				aria-checked=${String(o(p,k,E))}
				style=${`--swatch:${H(p.hex)??"transparent"}`}
				?disabled=${e}
				@click=${()=>this.pick(p.hex,k,p.label,k==="theme"?{theme:{column:E,...p.variant?{variant:p.variant}:{}}}:k==="extra"?{index:E}:{})}
			></button>`,d=(p,k,E=ke)=>{let y=s`<div class="cells" data-cells=${k} style=${`--_columns:${E}`}
				>${p.map((g,T)=>g?n(g,k,T):s`<span></span>`)}</div
			>`;return a++,y},u=this.palette??nt(this.themeColors??void 0,this.themeNames??void 0),l=(this.extraColors??[]).slice(0,ke),c=this.palette?null:this.variantLabel,f=this.standardColors??ve,b=p=>u.map(k=>{let E=k.variants[p];return E&&c?{...E,label:c(k.name,E.variant)}:E}),v=(this.recentColors??[]).map(p=>H(p)).filter(p=>!!p).slice(0,ke).map(p=>{let k=p.toUpperCase();return{hex:p,label:this.recentLabel?.(k)??k}}),w=this.automaticLabel,m=this.noneLabel,O=this.moreLabel;return s`<div class="grid" part="grid" @keydown=${this.onKey}
			>${w?r(w,"automatic",t==="automatic",()=>this.pick("automatic","automatic",w)):C}${m?r(m,"none",t==="none",()=>this.pick("none","none",m)):C}
			${u.length?s`<div class="heading">${this.themeHeading}</div>
							${d(u.map(p=>p.base),"theme",u.length)}
							<div class="variants"
								>${[0,1,2,3,4].map(p=>d(b(p),"theme",u.length))}</div
							>`:C}
			${l.length?d(l,"extra"):C}
			${f.length?s`<div class="heading">${this.standardHeading}</div> ${d(f,"standard")}`:C}
			${v.length?s`<div class="heading">${this.recentHeading}</div> ${d(v,"recent")}`:C}
			${O?r(O,"more",void 0,()=>this.more()):C}</div
		>`}},Ha=z("office-ui-color-grid",()=>Ia),Fa=`/* Tokens: --office-space-*, --office-border, --office-field-*, --office-foreground. */
:host {
	display: block;
	color: var(--office-foreground);
	font: var(--office-font-size-sm) / var(--office-line-height-tight) var(--office-font);
}
:host([hidden]) {
	display: none;
}
.custom {
	display: flex;
	flex-wrap: wrap;
	gap: var(--office-space-4);
	align-items: flex-start;
}
.picker {
	display: flex;
	gap: var(--office-space-3);
}
/* Hue runs across; saturation falls to grey at the bottom, as in Office. */
.square {
	position: relative;
	width: calc(var(--office-space-4) * 13);
	height: calc(var(--office-space-4) * 10);
	border: var(--office-border-width) solid var(--office-border);
	background:
		linear-gradient(to top, hsl(0 0% 50%), hsl(0 0% 50% / 0)),
		linear-gradient(
			to right,
			hsl(0 100% 50%),
			hsl(60 100% 50%),
			hsl(120 100% 50%),
			hsl(180 100% 50%),
			hsl(240 100% 50%),
			hsl(300 100% 50%),
			hsl(360 100% 50%)
		);
	cursor: crosshair;
	touch-action: none;
}
:host(:dir(rtl)) .square {
	background:
		linear-gradient(to top, hsl(0 0% 50%), hsl(0 0% 50% / 0)),
		linear-gradient(
			to left,
			hsl(0 100% 50%),
			hsl(60 100% 50%),
			hsl(120 100% 50%),
			hsl(180 100% 50%),
			hsl(240 100% 50%),
			hsl(300 100% 50%),
			hsl(360 100% 50%)
		);
}
.cross {
	position: absolute;
	box-sizing: border-box;
	width: var(--office-space-3);
	height: var(--office-space-3);
	margin: calc(var(--office-space-3) / -2);
	border: var(--office-space-0) solid var(--office-foreground);
	border-radius: 50%;
	box-shadow: 0 0 0 var(--office-space-px) var(--office-surface);
	pointer-events: none;
}
.slider {
	position: relative;
	width: var(--office-space-4);
	height: calc(var(--office-space-4) * 10);
	border: var(--office-border-width) solid var(--office-border);
	background: linear-gradient(to top, hsl(0 0% 0%), var(--_pure), hsl(0 0% 100%));
	cursor: ns-resize;
	touch-action: none;
}
.thumb {
	position: absolute;
	inset-inline: calc(var(--office-space-1) * -1);
	height: var(--office-space-1);
	margin-top: calc(var(--office-space-1) / -2);
	border: var(--office-border-width) solid var(--office-foreground);
	background: var(--office-surface);
	pointer-events: none;
}
.square:focus-visible,
.slider:focus-visible {
	outline: var(--office-space-0) solid var(--office-field-border-focus);
	outline-offset: var(--office-space-0);
}
.fields {
	display: grid;
	grid-template-columns: auto auto;
	gap: var(--office-space-1) var(--office-space-3);
	align-content: start;
}
label {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--office-space-2);
}
.hex,
.preview {
	grid-column: 1 / -1;
}
input {
	box-sizing: border-box;
	width: calc(var(--office-space-4) * 4);
	min-height: var(--office-control-height-md);
	padding: 0 var(--office-space-1);
	border: var(--office-border-width) solid var(--office-field-border);
	border-radius: var(--office-radius-sm);
	background: var(--office-field-background);
	color: inherit;
	font: inherit;
}
.hex input {
	width: calc(var(--office-space-4) * 6);
}
input:focus-visible {
	outline: none;
	border-color: var(--office-field-border-focus);
}
input[aria-invalid='true'] {
	border-color: var(--office-danger);
}
.preview {
	display: grid;
	grid-template-columns: auto 1fr;
	align-items: center;
	gap: 0 var(--office-space-2);
	margin-top: var(--office-space-2);
}
.swatch {
	grid-column: 2;
	height: var(--office-space-5);
	border: var(--office-border-width) solid var(--office-border);
	background: var(--_swatch);
}
.swatch[data-preview='current'] {
	border-top: 0;
}
.preview span:first-child {
	grid-row: 1;
}
.preview span:last-child {
	grid-row: 2;
	grid-column: 1;
}
[aria-disabled='true'],
input:disabled {
	opacity: 0.4;
	cursor: not-allowed;
}
@media (forced-colors: active) {
	.square,
	.slider,
	.swatch {
		forced-color-adjust: none;
		border-color: CanvasText;
	}
}
`,q=255,Na=[["red","Red"],["green","Green"],["blue","Blue"],["hue","Hue"],["sat","Sat"],["lum","Lum"]],_=(e,t=1)=>Math.min(t,Math.max(0,e)),Ba=class extends A{static styles=S(Fa);static properties={value:{type:String,noAccessor:!0},current:{type:String},label:{type:String},disabled:$,hsl:{state:!0},typed:{state:!0},bad:{state:!0}};constructor(){super(),this.current=null,this.label=null,this.disabled=!1,this.hsl={h:0,s:0,l:0},this.typed=null,this.bad=null}get value(){let{r:e,g:t,b:i}=be(this.hsl.h,this.hsl.s,this.hsl.l);return`#${Z(e)}${Z(t)}${Z(i)}`.toLowerCase()}set value(e){let t=H(e??"");if(!t||t===this.value)return;let i=pe(t);this.hsl=Q(i.r,i.g,i.b),this.typed=null,this.bad=null}set(e){h(this.disabled)||(this.hsl={...this.hsl,...e},this.typed=null,this.bad=null,K(this,"office-color-change",{color:this.value}))}fromSquare(e){let t=e.currentTarget.getBoundingClientRect();!t.width||!t.height||this.set({h:_((e.clientX-t.left)/t.width)*359.999,s:1-_((e.clientY-t.top)/t.height)})}fromSlider(e){let t=e.currentTarget.getBoundingClientRect();t.height&&this.set({l:1-_((e.clientY-t.top)/t.height)})}drag(e){return t=>{if(h(this.disabled)||t.button>0)return;let i=t.currentTarget;i.setPointerCapture?.(t.pointerId),i.focus(),e.call(this,t);let o=r=>e.call(this,r),a=()=>{i.removeEventListener("pointermove",o),i.removeEventListener("pointerup",a),i.removeEventListener("pointercancel",a)};i.addEventListener("pointermove",o),i.addEventListener("pointerup",a),i.addEventListener("pointercancel",a)}}squareKey(e){let t=e.shiftKey?10:1,{h:i,s:o}=this.hsl,a=e.key==="ArrowRight"?{h:_(i+t*(360/q),359.999)}:e.key==="ArrowLeft"?{h:_(i-t*(360/q),359.999)}:e.key==="ArrowUp"?{s:_(o+t/q)}:e.key==="ArrowDown"?{s:_(o-t/q)}:e.key==="Home"?{h:0}:e.key==="End"?{h:359.999}:void 0;a&&(e.preventDefault(),e.stopPropagation(),this.set(a))}sliderKey(e){let t=(e.shiftKey?10:1)/q,{l:i}=this.hsl,o=e.key==="ArrowUp"||e.key==="ArrowRight"?_(i+t):e.key==="ArrowDown"||e.key==="ArrowLeft"?_(i-t):e.key==="Home"?0:e.key==="End"?1:void 0;o!==void 0&&(e.preventDefault(),e.stopPropagation(),this.set({l:o}))}channels(){let{r:e,g:t,b:i}=be(this.hsl.h,this.hsl.s,this.hsl.l);return{red:e,green:t,blue:i,hue:Math.round(this.hsl.h/360*q),sat:Math.round(this.hsl.s*q),lum:Math.round(this.hsl.l*q)}}onChannel(e,t){let i=t.target,o=Number(i.value);if(h(this.disabled))return;if(i.value.trim()===""||!Number.isInteger(o)||o<0||o>q){this.bad=e;return}if(e==="hue")return this.set({h:Math.min(359.999,o/q*360)});if(e==="sat")return this.set({s:o/q});if(e==="lum")return this.set({l:o/q});let a={...this.channels(),[e]:o},r=Q(a.red,a.green,a.blue);this.set(r.s===0?{...r,h:this.hsl.h}:r)}onHex(e){if(h(this.disabled))return;let t=e.target.value,i=/^#?[0-9a-f]{6}$/i.test(t.trim())?H(t):void 0;if(!i){this.typed=t;return}let o=pe(i);this.set(Q(o.r,o.g,o.b))}get valid(){return this.typed===null&&this.bad===null}willUpdate(){this.setAttribute("role","group"),this.setAttribute("aria-label",this.label??"Custom color")}render(){let e=h(this.disabled),{h:t,s:i,l:o}=this.hsl,a=this.channels(),r=this.value,n=H(this.current??"");return s`<div class="custom" part="custom">
			<div class="picker">
				<div
					class="square"
					role="slider"
					tabindex=${e?-1:0}
					aria-label="Hue and saturation"
					aria-valuemin="0"
					aria-valuemax=${q}
					aria-valuenow=${a.hue}
					aria-valuetext=${`Hue ${a.hue}, saturation ${a.sat}`}
					aria-disabled=${String(e)}
					@pointerdown=${this.drag(this.fromSquare)}
					@keydown=${this.squareKey}
					><span
						class="cross"
						style=${`inset-inline-start:${t/360*100}%;top:${(1-i)*100}%`}
					></span
				></div>
				<div
					class="slider"
					role="slider"
					tabindex=${e?-1:0}
					aria-label="Luminance"
					aria-orientation="vertical"
					aria-valuemin="0"
					aria-valuemax=${q}
					aria-valuenow=${a.lum}
					aria-disabled=${String(e)}
					style=${`--_pure:hsl(${t} ${i*100}% 50%)`}
					@pointerdown=${this.drag(this.fromSlider)}
					@keydown=${this.sliderKey}
					><span class="thumb" style=${`top:${(1-o)*100}%`}></span
				></div>
			</div>
			<div class="fields">
				<label class="hex"
					><span>Hex</span
					><input
						type="text"
						maxlength="7"
						spellcheck="false"
						data-color-field="hex"
						placeholder="#RRGGBB"
						aria-invalid=${String(this.typed!==null)}
						.value=${this.typed??r.toUpperCase()}
						?disabled=${e}
						@input=${this.onHex}
				/></label>
				${Na.map(([d,u])=>s`<label
							><span>${u}</span
							><input
								type="number"
								min="0"
								max=${q}
								step="1"
								data-color-field=${d}
								aria-invalid=${String(this.bad===d)}
								.value=${String(a[d])}
								?disabled=${e}
								@input=${l=>this.onChannel(d,l)}
						/></label>`)}
				<div class="preview" aria-hidden="true">
					<span>New</span>
					<span class="swatch" data-preview="new" style=${`--_swatch:${r}`}></span>
					<span
						class="swatch"
						data-preview="current"
						style=${`--_swatch:${n??"transparent"}`}
					></span>
					<span>Current</span>
				</div>
			</div>
		</div>`}},Ka=z("office-ui-color-custom",()=>Ba),ja=`:host {
	display: none;
	position: fixed;
	inset: 0;
	/* Above popovers and the File backstage the job is started from. */
	z-index: calc(var(--office-z-popover) + 100);
	align-items: center;
	justify-content: center;
}
:host([open]) {
	display: flex;
}
.backdrop {
	position: absolute;
	inset: 0;
	background: var(--office-overlay);
}
.box {
	position: relative;
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	gap: var(--office-space-3);
	width: min(calc(100vw - 2 * var(--office-space-4)), 24rem);
	padding: var(--office-space-5);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-lg);
	background: var(--office-popover);
	color: var(--office-popover-foreground);
	box-shadow: var(--office-shadow-lg);
	font-family: var(--office-font);
}
h2 {
	margin: 0;
	font-size: var(--office-font-size);
	font-weight: 600;
}
.track {
	height: var(--office-space-2-5);
	overflow: hidden;
	border-radius: var(--office-radius-full);
	background: var(--office-selected);
}
.fill {
	height: 100%;
	border-radius: inherit;
	background: var(--office-accent);
	transition: width 300ms ease-out;
}
.row {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--office-space-2);
	font-size: var(--office-font-size-xs);
	color: var(--office-muted-foreground);
}
.percent {
	font-variant-numeric: tabular-nums;
}
.actions {
	display: flex;
	justify-content: flex-end;
}
button {
	box-sizing: border-box;
	min-height: var(--office-control-height-lg);
	padding: var(--office-space-1-5) var(--office-space-3-5);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-md);
	background: var(--office-surface);
	color: var(--office-foreground);
	font: 500 var(--office-font-size) / 1.2 var(--office-font);
	cursor: pointer;
}
button:hover {
	background: var(--office-selected);
}
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
@media (prefers-reduced-motion: reduce) {
	.fill {
		transition: none;
	}
}
@media (pointer: coarse) {
	button {
		min-height: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	.fill {
		background: Highlight;
	}
	.track {
		border: var(--office-border-width) solid CanvasText;
	}
}
`;function Wa(e){return Number.isFinite(e)?Math.min(100,Math.max(0,Math.round(e))):0}var Va=class extends A{static cancelEvent="office-progress-cancel";static testIdPrefix="office-progress";static styles=S(ja);model={open:!1,title:"",progress:0,status:""};wasOpen=!1;returnFocus=null;constructor(){super(),this.addEventListener("keydown",e=>this.onKey(e)),this.addEventListener("mousedown",e=>this.onPress(e))}get state(){return this.model}set state(e){this.model=e,this.requestUpdate("state")}get cancelButton(){return this.renderRoot.querySelector("button")}onKey(e){this.model.open&&(e.key==="Tab"||e.key==="Escape")&&(e.preventDefault(),e.stopPropagation(),this.cancelButton?.focus())}onPress(e){if(!this.model.open)return;let t=this.cancelButton;t&&e.composedPath().includes(t)||e.preventDefault()}cancel(){this.fire(this.constructor.cancelEvent,{})}willUpdate(){this.toggleAttribute("open",this.model.open)}updated(e){let t=this.model.open;if(t&&!this.wasOpen){let i=X(this.ownerDocument);this.returnFocus=i&&i!==this.ownerDocument.body?i:null,this.cancelButton?.focus()}else if(!t&&this.wasOpen){let i=this.returnFocus;this.returnFocus=null,i?.focus?.()}this.wasOpen=t}render(){let{testIdPrefix:e}=this.constructor,t=this.model;if(!t.open)return s``;let i=Wa(t.progress);return s`
			<div class="backdrop"></div>
			<div
				class="box"
				role="dialog"
				aria-modal="true"
				aria-labelledby="title"
				aria-describedby="status"
				data-testid="${e}-dialog"
			>
				<h2 id="title">${t.title}</h2>
				<div
					class="track"
					role="progressbar"
					aria-labelledby="title"
					aria-valuemin="0"
					aria-valuemax="100"
					aria-valuenow=${i}
					data-testid="${e}-bar"
				>
					<div class="fill" style="width:${i}%"></div>
				</div>
				<div class="row">
					<span id="status" aria-live="polite">${t.status}</span>
					<span class="percent" aria-hidden="true">${i}%</span>
				</div>
				<div class="actions">
					<button type="button" data-testid="${e}-cancel" @click=${()=>this.cancel()}
						>${t.cancelLabel??"Cancel"}</button
					>
				</div>
			</div>
		`}},Ga=z("office-ui-progress-dialog",()=>Va),Ya=`:host {
	display: contents;
}
:host([hidden]) {
	display: none !important;
}
.body {
	display: flex;
	flex-direction: column;
	gap: var(--office-space-3);
	width: min(calc(100vw - 4 * var(--office-space-4)), 28rem);
	font-family: var(--office-font);
	font-size: var(--office-font-size);
	color: var(--office-popover-foreground);
}
p {
	margin: 0;
}
.description {
	color: var(--office-foreground);
}
.hint {
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-sm);
}
.error {
	color: var(--office-danger);
	font-size: var(--office-font-size-sm);
}
.tabs {
	display: flex;
	gap: var(--office-space-1);
	border-bottom: var(--office-border-width) solid var(--office-border);
}
.tab {
	min-width: 0;
	min-height: var(--office-control-height);
	margin-bottom: calc(-1 * var(--office-border-width));
	padding: var(--office-space-1) var(--office-space-3);
	border: 0;
	border-bottom: var(--office-border-width-thick) solid transparent;
	border-radius: 0;
	background: none;
	color: var(--office-muted-foreground);
}
.tab[aria-selected='true'] {
	border-bottom-color: var(--office-accent);
	color: var(--office-foreground);
	font-weight: 600;
}
.field {
	display: flex;
	flex-direction: column;
	gap: var(--office-space-1);
}
input {
	box-sizing: border-box;
	width: 100%;
	min-height: var(--office-control-height-lg);
	padding: var(--office-space-1) var(--office-space-2);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-md);
	background: var(--office-background);
	color: var(--office-foreground);
	font: inherit;
}
input:focus-visible,
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
.copy-row {
	display: flex;
	gap: var(--office-space-2);
}
.copy-row input {
	flex: 1;
	min-width: 0;
}
.status {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: var(--office-space-2);
}
.dot {
	width: 0.625rem;
	height: 0.625rem;
	border-radius: 50%;
	background: var(--office-muted-foreground);
}
.status[data-status='connected'] .dot {
	background: var(--office-accent);
}
.status[data-status='connecting'] .dot,
.status[data-status='disconnected'] .dot {
	background: var(--office-warning);
}
.status[data-status='error'] .dot {
	background: var(--office-danger);
}
.count {
	margin-inline-start: auto;
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-sm);
}
.details {
	display: grid;
	grid-template-columns: auto 1fr;
	gap: var(--office-space-1) var(--office-space-3);
	margin: 0;
	font-size: var(--office-font-size-sm);
}
.details dt {
	color: var(--office-muted-foreground);
}
.details dd {
	margin: 0;
	overflow-wrap: anywhere;
}
.people {
	display: flex;
	flex-direction: column;
	gap: var(--office-space-1);
}
.people ul {
	display: flex;
	flex-direction: column;
	gap: var(--office-space-1);
	max-height: 12rem;
	margin: 0;
	padding: 0;
	overflow: auto;
	list-style: none;
}
.people li {
	display: flex;
	align-items: center;
	gap: var(--office-space-2);
}
.avatar {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	flex: none;
	width: 1.75rem;
	height: 1.75rem;
	border-radius: 50%;
	background: var(--share-person);
	color: var(--office-app-brand-foreground);
	font-size: var(--office-font-size-xs);
	font-weight: 600;
}
.you {
	color: var(--office-muted-foreground);
}
.actions {
	display: flex;
	flex-wrap: wrap;
	justify-content: flex-end;
	gap: var(--office-space-2);
}
button {
	box-sizing: border-box;
	min-width: var(--office-dialog-button-min-width);
	min-height: var(--office-control-height-lg);
	padding: var(--office-space-1-5) var(--office-space-3-5);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-md);
	background: var(--office-surface);
	color: var(--office-foreground);
	font: 500 var(--office-font-size) / 1.2 var(--office-font);
	cursor: pointer;
	touch-action: manipulation;
}
button:hover {
	background: var(--office-selected);
}
button:disabled {
	opacity: 0.5;
	cursor: default;
}
button.primary {
	border-color: var(--office-accent);
	background: var(--office-accent);
	color: var(--office-accent-foreground);
}
button.danger {
	border-color: var(--office-danger);
	background: var(--office-danger);
	color: var(--office-danger-foreground);
}
button.primary:hover:not(:disabled),
button.danger:hover {
	opacity: 0.9;
}
.copy {
	min-width: 0;
}
@media (pointer: coarse), (max-width: 767px) {
	button {
		min-height: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	.avatar,
	.dot {
		forced-color-adjust: none;
	}
	button,
	button.primary,
	button.danger {
		border-color: ButtonText;
		background: ButtonFace;
		color: ButtonText;
	}
	.tab[aria-selected='true'] {
		border-bottom-color: Highlight;
	}
}
`,Xa=class extends A{static startEvent="office-share-start";static stopEvent="office-share-stop";static closeEvent="office-share-close";static styles=S(Ya);static properties={open:$,state:{attribute:!1},defaults:{attribute:!1},invitation:{type:String},location:{attribute:!1},labels:{attribute:!1},error:{type:String},note:{type:String},noServer:{attribute:"no-server",...$},roomPrefix:{attribute:"room-prefix",type:String},view:{state:!0},fields:{state:!0},joinText:{state:!0},copied:{state:!0}};sessionServer=null;wasOpen=!1;constructor(){super(),this.open=!1,this.state=ne,this.defaults={},this.invitation="",this.location=null,this.labels={},this.error="",this.note="",this.noServer=!1,this.roomPrefix="room",this.view="create",this.fields={roomId:"",userName:"",serverUrl:""},this.joinText="",this.copied=!1}get text(){return{...Ie.en,...this.labels}}willUpdate(){if(this.open&&!this.wasOpen){let e=this.defaults??{};this.fields={roomId:e.roomId||Le(this.roomPrefix||"room"),userName:e.userName??"",serverUrl:e.serverUrl??""},this.joinText=this.invitation,this.view=this.invitation?"join":"create",this.copied=!1}this.wasOpen=this.open,this.state?.active||(this.sessionServer=null)}formOptions(){return this.view==="join"?qe({invitation:this.joinText,userName:this.fields.userName,serverUrl:this.fields.serverUrl}):Pe(this.fields)}invitationLink(){let e=this.state?.roomId;if(!this.state?.active||!e)return"";let t=this.sessionServer??this.defaults?.serverUrl??"",i=this.location??this.ownerDocument.defaultView?.location;return De({roomId:e,serverUrl:t},i?{origin:i.origin,pathname:i.pathname}:void 0)}submit(e){e.preventDefault();let t=this.formOptions();t&&(this.sessionServer=t.serverUrl??"",this.fire(this.constructor.startEvent,{options:t}))}close(){this.open=!1,this.fire(this.constructor.closeEvent,{})}async copy(){let e=this.invitationLink();try{await this.ownerDocument.defaultView?.navigator.clipboard.writeText(e),this.copied=!0}catch{this.renderRoot.querySelector(".link input")?.select()}}edit(e,t){this.fields={...this.fields,[e]:t.target.value}}status(){return He(this.state??ne,this.text)}field(e,t,i=""){return s`<label class="field"
			><span>${e}</span
			><input
				type="text"
				data-key=${t}
				autocomplete="off"
				spellcheck="false"
				maxlength=${t==="roomId"?128:256}
				placeholder=${i}
				.value=${this.fields[t]}
				@input=${o=>this.edit(t,o)}
		/></label>`}renderForm(){let e=this.text,t=this.fields.roomId.trim(),i=this.view==="create"&&t.length>0&&!Te(t),o=this.view==="join"&&Oe(this.joinText).kind==="missing-secret",a=this.formOptions()!==null,r=(n,d)=>s`<button
				type="button"
				role="tab"
				class="tab"
				data-view=${n}
				aria-selected=${String(this.view===n)}
				@click=${()=>this.view=n}
				>${d}</button
			>`;return s`<form class="body" @submit=${n=>this.submit(n)}>
			<p class="description">${e.description}</p>
			<div class="tabs" role="tablist">${r("create",e.createTab)}${r("join",e.joinTab)}</div>
			${this.view==="join"?s`<label class="field"
							><span>${e.invitation}</span
							><input
								type="text"
								data-key="invitation"
								autocomplete="off"
								spellcheck="false"
								placeholder=${e.invitationPlaceholder}
								.value=${this.joinText}
								@input=${n=>this.joinText=n.target.value}
						/></label>`:this.field(e.roomName,"roomId")}${i?s`<p class="error" role="alert">${e.invalidRoom}</p>`:C}${o?s`<p class="error" role="alert">${e.missingKey}</p>`:C}
			${this.field(e.yourName,"userName")}
			${this.noServer?C:s`${this.field(e.serverUrl,"serverUrl",e.serverPlaceholder)}<p class="hint"
								>${e.serverHint}</p
							>`}
			${this.error?s`<p class="error" role="alert">${this.error}</p>`:C}
			${this.note?s`<p class="hint">${this.note}</p>`:C}
			<div class="actions">
				<button type="button" class="cancel" @click=${()=>this.close()}>${e.cancel}</button
				><button type="submit" class="primary" data-share="start" ?disabled=${!a}
					>${this.view==="join"?e.join:e.start}</button
				>
			</div>
		</form>`}renderActive(){let e=this.text,t=this.state,i=t.people??[],o=this.sessionServer??this.defaults?.serverUrl??"";return s`<div class="body">
			<p class="status" role="status" data-status=${t.status}
				><span class="dot" aria-hidden="true"></span>${this.status()}<span class="count"
					>${e.peopleCount.replace("{count}",String(i.length))}</span
				></p
			>
			<div class="link field">
				<span>${e.link}</span>
				<div class="copy-row">
					<input type="text" readonly aria-label=${e.link} .value=${this.invitationLink()} /><button
						type="button"
						class="copy"
						@click=${()=>{this.copy()}}
						>${this.copied?e.copied:e.copy}</button
					>
				</div>
				<p class="hint">${e.linkHint}</p>
			</div>
			<dl class="details">
				<dt>${e.session}</dt>
				<dd><code>${t.roomId??""}</code></dd>
				<dt>${e.server}</dt>
				<dd>${o?s`<code>${o}</code>`:e.noServer}</dd>
			</dl>
			<div class="people">
				<span class="people-label">${e.people}</span>
				<ul aria-label=${e.people}>
					${i.map(a=>s`<li
								><span
									class="avatar"
									aria-hidden="true"
									style=${`--share-person:${a.color||"var(--office-accent)"}`}
									>${ee(a.name)}</span
								><span class="name">${a.name}</span
								>${a.self?s`<span class="you">${e.you}</span>`:C}</li
							>`)}
				</ul>
			</div>
			${this.error?s`<p class="error" role="alert">${this.error}</p>`:C}
			${this.note?s`<p class="hint">${this.note}</p>`:C}
			<div class="actions">
				<button
					type="button"
					class="danger"
					data-share="stop"
					@click=${()=>this.fire(this.constructor.stopEvent,{})}
					>${e.stop}</button
				><button type="button" class="primary" @click=${()=>this.close()}>${e.close}</button>
			</div>
		</div>`}render(){j(this.ownerDocument.defaultView?.customElements);let e=this.text,t=!!this.state?.active;return s`<office-ui-dialog
			?open=${this.open}
			heading=${t?e.activeTitle:e.title}
			close-label=${e.close}
			@office-dialog-close=${i=>{i.stopPropagation(),this.close()}}
			>${t?this.renderActive():this.renderForm()}</office-ui-dialog
		>`}},Za=z("office-ui-share-dialog",()=>Xa),Qa={proofing:{id:"proofing",label:"Proofing",description:"Change how {product} corrects and formats your text.",reason:"Not available yet. Needs rich text formatting."},language:{id:"language",label:"Language",description:"Set the Office Language Preferences.",reason:"Not available yet. The display language is fixed."},accessibility:{id:"accessibility",label:"Accessibility",description:"Make {product} easier to work with.",reason:"Not available yet. There are no accessibility settings to change."},advanced:{id:"advanced",label:"Advanced",description:"Advanced options for working with {product}.",reason:"Not available yet. The editing behaviour is fixed."},ribbon:{id:"ribbon",label:"Customize Ribbon",description:"Customize the Ribbon and keyboard shortcuts.",reason:"Not available yet. The ribbon layout is fixed."}};function kt(e,t){return e.t(t).replace("{product}",e.product)}function os(e,t,i={}){let o=Qa[t];return{id:o.id,label:e.t(o.label),description:kt(e,i.description??o.description),sections:[],disabled:kt(e,i.reason??o.reason)}}function as(e,t,i){return{...t,disabled:e.t(i)}}function rs(e,t={}){let{t:i}=e;return{id:"ui",title:i("User Interface options"),controls:[{kind:"toggle",key:"miniToolbar",label:i("Show Mini Toolbar on selection"),disabled:i("Not available yet. Needs rich text formatting.")},{kind:"toggle",key:"livePreview",label:t.livePreview??i("Enable Live Preview"),...!t.livePreview&&{disabled:i("Not available yet. Styles are applied on click; hover previews are not drawn yet.")}},{kind:"select",key:"screenTips",label:i("ScreenTip style"),choices:[{value:"descriptions",label:i("Show feature descriptions in ScreenTips")}],disabled:i("Not available yet. ScreenTips always describe the command.")}]}}function ss(e,t,i){return{id:"personalize",title:e.t("Personalize your copy of Microsoft Office"),...i?{description:i}:{},controls:t}}function ns(e){let{t}=e;return{ok:t("OK"),cancel:t("Cancel"),reset:t("Reset all options"),categories:t("Categories"),close:t("Close")}}var Ja="position:fixed;inset:auto;margin:0;padding:0;border:0;background:transparent;overflow:visible;pointer-events:none",er=`position:fixed;transform:translate(-50%,-30%);min-width:${P("--office-icon-size")};padding:${P("--office-space-px")} ${P("--office-space-1")};border:${P("--office-border-width")} solid ${P("--office-keytip-border")};border-radius:${P("--office-radius-xs")};background:${P("--office-keytip-background")};color:${P("--office-keytip-foreground")};font:${P("--office-font-weight-bold")} ${P("--office-font-size-xs")}/${P("--office-icon-size")} ${P("--office-font")};text-align:center;box-shadow:${P("--office-shadow-sm")}`,$t=e=>e.hasAttribute("disabled")||e.getAttribute("aria-disabled")==="true"||e.matches("office-ui-menu-button[command][main-disabled]")&&!!e.getAttribute("command"),tr=e=>{let t=e.getBoundingClientRect();return t.width>0&&t.height>0};function Pt(e){let t=[...e.querySelectorAll("[data-keytip]")];for(let i of e.querySelectorAll("*")){let o=i.shadowRoot;if(!o)continue;let a=Pt(o);if(a.length){for(let r of a)qt.set(r,i);t.push(...a)}}return t}var qt=new WeakMap;function ir(e){(e.shadowRoot?.querySelector(".main, button")??e).click()}function ls(e){let t=(e instanceof ShadowRoot?e.host:e).ownerDocument,i=t.defaultView,o=t.createElement("div");o.setAttribute("aria-hidden","true"),o.style.cssText=Ja;let a=typeof o.showPopover=="function";a?o.setAttribute("popover","manual"):o.hidden=!0,e.append(o);let r=[],n="",d=!1,u=y=>Pt(y??e).filter(g=>((qt.get(g)??g.parentElement)?.closest("[data-keytip-level]")??null)===y&&tr(g)),l=()=>u(r.at(-1)??null),c=()=>{E.active&&o.replaceChildren(...l().map(y=>{let g=y.getBoundingClientRect(),T=t.createElement("span");return T.textContent=y.dataset.keytip,T.style.cssText=`${er};left:${Math.round(g.left+g.width/2)}px;top:${Math.round(g.bottom-4)}px;opacity:${$t(y)||n&&!y.dataset.keytip.startsWith(n)?"0.45":"1"}`,T}))},f=()=>{a&&!o.matches(":popover-open")?o.showPopover?.():o.hidden=!1,c()},b=()=>{if(r=[],n="",a)try{o.hidePopover?.()}catch{}else o.hidden=!0;o.replaceChildren(),E.active=!1},v=()=>{r=[],n="",E.active=!0,f()},w=y=>{if(n="",$t(y))return c();let g=y.dataset.keytipPanel;ir(y);let T=g?[...e.querySelectorAll("[data-keytip-level]")].find(D=>D.id===g)??null:null;T?(r.push(T),i?.requestAnimationFrame?i.requestAnimationFrame(c):c()):b()},m=y=>{let g=y;if(g.key==="Alt"){d=!g.ctrlKey&&!g.metaKey&&!g.shiftKey;return}if(d=!1,!E.active)return;if(g.key==="Escape"){g.preventDefault(),g.stopPropagation(),n="",r.length?(r.pop(),c()):b();return}if(g.key.length!==1||g.ctrlKey||g.metaKey)return b();g.preventDefault(),g.stopPropagation(),n+=g.key.toUpperCase();let T=l().filter(M=>M.dataset.keytip.toUpperCase().startsWith(n)),D=T.find(M=>M.dataset.keytip.toUpperCase()===n);D?w(D):T.length||(n=""),c()},O=y=>{let g=y;g.key!=="Alt"||!d||(d=!1,g.preventDefault(),E.active?b():v())},p=()=>{E.active&&b()},k=e;k.addEventListener("keydown",m,!0),k.addEventListener("keyup",O,!0),k.addEventListener("pointerdown",p,!0),i?.addEventListener("blur",p);let E={active:!1,start(){E.active||v()},stop(){b()},dispose(){b(),k.removeEventListener("keydown",m,!0),k.removeEventListener("keyup",O,!0),k.removeEventListener("pointerdown",p,!0),i?.removeEventListener("blur",p),o.remove()}};return E}var $e=(e,t)=>e.some(i=>i.startsWith(t)||t.startsWith(i));function cs(e,t){let i=[];for(let o of e)o.key&&!$e(i,o.key)?i.push(o.key):o.key="";for(let o of e.filter(a=>!a.key)){let a=t(o).toUpperCase().replace(/[^A-Z0-9]/g,"")||"ZZ",r="";for(let n=0;n<a.length&&!r;n++)for(let d=n+1;d<a.length&&!r;d++){let u=a[n]+a[d];$e(i,u)||(r=u)}for(let n=10;!r;n++)$e(i,String(n))||(r=String(n));i.push(r),o.key=r}}function ds(e,t,i,o){let a=e.ownerDocument,r=t.map(l=>{let c=a.createElement("span");c.className=o,c.textContent=l.key,c.setAttribute("aria-hidden","true");let f=l.element.getBoundingClientRect();return c.style.position="fixed",c.style.left=`${f.left+f.width/2}px`,c.style.top=`${f.bottom-10}px`,e.append(c),{node:c,target:l}}),n="",d=()=>{for(let{node:l}of r)l.remove();e.removeEventListener("keydown",u,!0),e.removeEventListener("pointerdown",d,!0),i()};function u(l){if(l.key==="Alt"||l.key==="Shift")return;if(l.preventDefault(),l.stopPropagation(),l.key==="Escape"||l.ctrlKey||l.metaKey)return d();n+=l.key.toUpperCase();let c=r.filter(({target:b})=>b.key.startsWith(n));if(!c.length)return d();for(let{node:b,target:v}of r)b.hidden=!v.key.startsWith(n);let f=c.find(({target:b})=>b.key===n);f&&(d(),f.target.activate())}return e.addEventListener("keydown",u,!0),e.addEventListener("pointerdown",d,!0),d}var or=`/* In the top layer the panel is a popover: drop the UA's centring inset, margin and colour. */
.ribbon-popover.ribbon-overflow-panel:where([popover]) {
	inset: auto;
	margin: 0;
	color: inherit;
}
.ribbon-popover.ribbon-overflow-panel {
	box-sizing: border-box;
	display: flex;
	max-width: calc(100vw - 12px);
	overflow-x: auto;
	overscroll-behavior-x: contain;
	scrollbar-width: thin;
}

.ribbon-scroll-more {
	position: sticky;
	right: 0;
	z-index: 2;
	flex: none;
	align-self: center;
	margin-left: auto;
	width: 28px;
	height: 40px;
	padding: 0;
	border: 1px solid var(--office-border, #c8c6c4);
	border-radius: 4px;
	background: var(--office-background, #fff);
	color: var(--office-foreground, #201f1e);
	font-size: 20px;
	line-height: 1;
	cursor: pointer;
}
/* A fade into the chevron: content scrolling under it dims out instead of being cut off by the box. */
.ribbon-scroll-more::before {
	content: '';
	position: absolute;
	top: -1px;
	right: calc(100% + 1px);
	bottom: -1px;
	width: 32px;
	background: linear-gradient(to right, transparent, var(--office-background, #fff));
	pointer-events: none;
}

@media (pointer: coarse) {
	.ribbon-scroll-more {
		width: var(--office-target-size-touch, 44px);
		height: var(--office-target-size-touch, 44px);
	}
	/* The ribbon grows to fit 44px targets instead of clipping them. */
	.ribbon-panel {
		height: auto !important;
		min-height: 104px;
		-webkit-overflow-scrolling: touch;
	}
	.ribbon-panel .ribbon-group button,
	.ribbon-panel .ribbon-group select,
	.ribbon-panel .ribbon-group input,
	.ribbon-panel .ribbon-group .ribbon-overflow-button {
		min-width: var(--office-target-size-touch, 44px);
		min-height: var(--office-target-size-touch, 44px);
	}
}
`,zt="office-ui-ribbon-touch-style",St="ribbon-scroll-more";function Mt(e){let t=e.getRootNode(),i=e.ownerDocument??e,o=t instanceof ShadowRoot?t:i.head;if(!o||o.querySelector(`#${zt}`))return;let a=i.createElement("style");a.id=zt,a.textContent=or,o.append(a)}function ze(e,t="More"){if(e.querySelector(`:scope > .${St}`)?.remove(),e.hidden||e.scrollWidth<=e.clientWidth+1)return;Mt(e);let i=e.ownerDocument,o=typeof t=="function"?t(e):t,a=i.createElement("button");a.type="button",a.className=St,a.setAttribute("aria-label",o),a.title=o,a.textContent="\u203A",a.addEventListener("mousedown",r=>r.preventDefault()),a.addEventListener("click",()=>{let r=e.scrollWidth-e.clientWidth-2,n=e.scrollLeft>=r?0:e.scrollLeft+e.clientWidth*.8;e.scrollTo({left:n,behavior:"smooth"})}),e.append(a)}function fs(e){let t,i;function o(l){let c=l.ownerDocument,f=c.createElement("button");f.type="button",f.className="ribbon-overflow-button ribbon-large",f.setAttribute("aria-haspopup","true");let b=e.groupIcons[l.dataset.label??""]??e.fallbackIcon;return f.append(e.icon(c,b,28),c.createElement("span"),e.icon(c,"caret",12)),f.addEventListener("mousedown",v=>v.preventDefault()),f.addEventListener("click",()=>a(l,f)),f}function a(l,c){let f=c.getAttribute("aria-expanded")==="true";if(t?.(),f)return;let b=l.closest(e.ribbon);if(!b)return;let v=l.ownerDocument,w=v.createElement("div");w.className="ribbon-popover ribbon-overflow-panel";let m=v.createElement("div");m.className=`${l.className} ribbon-overflow-content`,m.dataset.label=l.dataset.label??"",m.dataset.caption=l.dataset.caption??"",m.setAttribute("role","group"),m.setAttribute("aria-label",l.getAttribute("aria-label")??""),e.naturalWidth&&(m.style.width=`${l.dataset.natural??200}px`);let O=[...l.children].filter(T=>T!==c);m.append(...O),w.append(m),b.append(w),e.naturalWidth&&r(m),Je(w),tt(w,c.getBoundingClientRect()),ze(w,e.moreLabel),c.setAttribute("aria-expanded","true");let p=X(v);(!p||p===v.body)&&c.focus({preventScroll:!0}),i=w;let k=T=>{let D=T.composedPath();!D.some(M=>M instanceof HTMLElement&&M.classList.contains("ribbon-popover"))&&!D.includes(c)&&t?.()},E=()=>[w.getRootNode(),v].some(T=>[...T.querySelectorAll(".ribbon-popover")].some(D=>D!==w&&!D.hidden)),y=T=>{T.key==="Escape"&&(E()||T.composedPath().some(D=>D!==w&&D instanceof Element&&D.matches(".ribbon-popover"))||(T.preventDefault(),T.stopPropagation(),t?.(),c.focus()))};w.addEventListener("click",T=>{let D=T.target.closest(e.command),M=D?.getAttribute("aria-haspopup");D&&(!M||M==="false")&&setTimeout(()=>t?.(),0)});let g=()=>t?.();v.addEventListener("pointerdown",k,!0),v.addEventListener("keydown",y,!0),v.defaultView?.addEventListener("resize",g),t=()=>{v.removeEventListener("pointerdown",k,!0),v.removeEventListener("keydown",y,!0),v.defaultView?.removeEventListener("resize",g);let T=X(v),D=he(T??void 0,w);l.prepend(...O),et(w),w.remove(),D&&c.focus({preventScroll:!0}),c.removeAttribute("aria-expanded"),t=i=void 0}}function r(l){l.scrollWidth>l.clientWidth&&(l.style.width=`${l.scrollWidth}px`);let c=(l.ownerDocument.defaultView?.innerWidth??1024)-32;for(;l.scrollHeight>l.clientHeight+1;){let f=l.offsetWidth;if(f>=c||(l.style.width=`${Math.min(c,f+24)}px`,l.offsetWidth<=f))break}}function n(l){let c=l.ownerDocument.createElement("span");c.className="ribbon-caption-sizer",l.append(c);for(let f of l.querySelectorAll(":scope > .ribbon-group")){c.textContent=f.dataset.caption??"";let b=f.querySelector(":scope > .ribbon-launcher")?32:12;f.style.minWidth=`${Math.ceil(c.offsetWidth)+b}px`}c.remove()}function d(l){if(l.hidden||!l.clientWidth||(Mt(l),l.querySelector(":scope > .ribbon-scroll-more")?.remove(),t&&l.dataset.fittedWidth===String(l.clientWidth)))return;l.dataset.fittedWidth=String(l.clientWidth),t?.(),e.reserveCaptions&&n(l);for(let m of l.querySelectorAll(".ribbon-group[data-collapsed]"))m.removeAttribute("data-collapsed");let c=[...l.querySelectorAll(":scope > .ribbon-group")].filter(m=>m.offsetWidth>0);if(e.naturalWidth)for(let m of c)m.dataset.natural=String(Math.ceil(m.offsetWidth));let f=[...c].reverse(),b=e.groupPriority,v=e.preferExpanded,w=m=>(v?.(m,l)?1e6:0)+(b?.(m)??0);(b||v)&&f.sort((m,O)=>w(m)-w(O));for(let m of f){if(l.scrollWidth<=l.clientWidth)break;let O=m.offsetWidth,p=m.querySelector(":scope > .ribbon-overflow-button");p||(p=o(m),m.append(p));let k=m.dataset.caption??m.dataset.label??"",E=p.querySelector("span");e.setCaption?e.setCaption(E,k):E.textContent=k,p.setAttribute("aria-label",k),p.title=k,m.setAttribute("data-collapsed",""),m.offsetWidth>=O&&m.removeAttribute("data-collapsed")}if(l.scrollWidth<=l.clientWidth){let m=b?[...c].sort((p,k)=>b(k)-b(p)):c,O=-1/0;for(let p of m){if(!p.hasAttribute("data-collapsed"))continue;let k=b?.(p)??0;k<O||(p.removeAttribute("data-collapsed"),!(l.scrollWidth<=l.clientWidth)&&(p.setAttribute("data-collapsed",""),b&&(O=k)))}}ze(l,e.moreLabel)}let u=l=>l.querySelectorAll(".ribbon-panel");return{fitPanel:d,attach(l){if(typeof ResizeObserver>"u")return()=>{};let c=new ResizeObserver(p=>{for(let k of p)d(k.target)}),f=0,b=new MutationObserver(()=>{f||(f=requestAnimationFrame(()=>{f=0,v(),b.takeRecords()}))}),v=()=>{for(let p of u(l)){if(p.hidden||p.querySelector('[aria-expanded="true"].ribbon-overflow-button'))continue;let k=p.querySelector(":scope > .ribbon-scroll-more"),E=p.scrollWidth-(k?.offsetWidth??0)>p.clientWidth,y=p.querySelector(":scope > .ribbon-group:not([data-collapsed])");E&&y&&d(p)}},w=new WeakSet,m=()=>{for(let p of u(l))w.has(p)||(w.add(p),c.observe(p),b.observe(p,{childList:!0,subtree:!0}))};m();let O=new MutationObserver(m);return O.observe(l,{childList:!0}),()=>{O.disconnect(),c.disconnect(),b.disconnect(),f&&cancelAnimationFrame(f)}},refit(l){for(let c of u(l))d(c)},close:l=>{(!l||he(i,l))&&t?.()}}}var F="office-ui-ribbon-group",Ct="office-ribbon-collapse-toggle",ae=e=>[...e.children].filter(t=>t instanceof HTMLElement&&!!t.dataset.ribbonTab),ar=e=>[...e.querySelectorAll(F)].filter(t=>t.parentElement?.closest(F)===null&&t.getBoundingClientRect().width>0),Rt=e=>e.shadowRoot?.querySelector(".face")??null;function At(e,t={}){for(let r of e.querySelectorAll(`${F}[data-collapsed]`))r.removeAttribute("data-open"),r.removeAttribute("data-collapsed");e.querySelector(":scope > .ribbon-scroll-more")?.remove();let i=e.ownerDocument.defaultView?.innerWidth??Number.POSITIVE_INFINITY;if(e.hidden||i<(t.minWidth??0))return[];let o=()=>e.scrollWidth-e.clientWidth>1,a=[];if(!o())return a;for(let r of ar(e).reverse()){let n=r.getAttribute("icon")??t.icon?.(r);if(n&&r.setAttribute("icon",n),r.setAttribute("data-collapsed",""),a.push(r.getAttribute("label")??""),!o())break}return ze(e,t.moreLabel),a}function rr(e){let t=Rt(e);if(!t)return;let i=t.getBoundingClientRect(),o=e.ownerDocument.defaultView?.innerWidth??1024;e.style.setProperty("--office-ribbon-collapse-y",`${Math.round(i.bottom+2)}px`),e.style.setProperty("--office-ribbon-collapse-x",`${Math.round(i.left)}px`);let a=e.shadowRoot?.querySelector(".row")?.getBoundingClientRect(),r=Math.max(4,Math.min(i.left,o-(a?.width??0)-8));e.style.setProperty("--office-ribbon-collapse-x",`${Math.round(r)}px`)}function hs(e,t={}){let i=e.ownerDocument,o=i.defaultView,a=0,r=-1,n=()=>e.querySelector(`${F}[data-open]`),d=()=>{for(let y of e.querySelectorAll(`${F}[data-open]`))y.removeAttribute("data-open")},u=()=>ae(e).find(y=>!y.hidden),l=()=>{let y=u();for(let g of ae(e))g!==y&&At(g,t);r=y?.clientWidth??-1,y&&At(y,t)},c=y=>{!y&&n()&&r===u()?.clientWidth||a||!o||(a=o.requestAnimationFrame(()=>{a=0,l(),f()}))},f=()=>{},b=y=>{let g=y.composedPath().find(D=>D instanceof HTMLElement&&D.localName===F);if(!g?.hasAttribute("data-collapsed"))return;let T=g.hasAttribute("data-open");d(),!T&&(g.setAttribute("data-open",""),rr(g))},v=y=>[...y.querySelectorAll("*")].some(g=>g.localName.startsWith("office-ui-")&&g.open===!0),w=y=>{let g=n();g&&!y.composedPath().includes(g)&&!v(g)&&d()},m=y=>{let g=n();y.key!=="Escape"||!g||v(g)||y.composedPath().some(T=>T.localName==="office-ui-dialog")||(y.stopPropagation(),d(),Rt(g)?.focus())},O=y=>{let g=n();g&&y.composedPath().includes(g)&&queueMicrotask(d)},p=()=>c(!0),k=o&&"ResizeObserver"in o?new o.ResizeObserver(()=>c(!1)):void 0,E=o&&"MutationObserver"in o?new o.MutationObserver(()=>c(!0)):void 0;return k?.observe(e),f=()=>{E?.disconnect(),E?.observe(e,{childList:!0});for(let y of ae(e))E?.observe(y,{attributes:!0,attributeFilter:["hidden"]})},f(),e.addEventListener(Ct,b),e.addEventListener("office-command",O,!0),e.addEventListener("change",O,!0),e.addEventListener("office-ribbon-select",p),i.addEventListener("pointerdown",w,!0),i.addEventListener("keydown",m,!0),c(!0),{refit:l,close:d,destroy(){a&&o?.cancelAnimationFrame(a),a=0,k?.disconnect(),E?.disconnect(),e.removeEventListener(Ct,b),e.removeEventListener("office-command",O,!0),e.removeEventListener("change",O,!0),e.removeEventListener("office-ribbon-select",p),i.removeEventListener("pointerdown",w,!0),i.removeEventListener("keydown",m,!0);for(let y of ae(e))for(let g of y.querySelectorAll(`${F}[data-collapsed]`))g.removeAttribute("data-open"),g.removeAttribute("data-collapsed")}}}var sr=[Eo,Tt,de,ge,da,Lt,Zo,dt,Fo,ht,Uo,Do,ta,j,ba,ma,qa,za,ot,Aa,Go,So,to,ao,Ni,xo,pi,ji,Ge,Se,ci,it,Wt,Qt,oi,si,Yt,Oa,go,je,Ne,Dt,Ha,Ka,We,Ga,at,Za,Et,qi,Ui];function us(e){for(let t of sr)t(e)}export{ge as a,dt as b,ht as c,gr as d,Kt as e,Wt as f,Yt as g,Qt as h,ii as i,oi as j,si as k,ci as l,Se as m,pi as n,bi as o,Oi as p,Et as q,ut as r,me as s,Pi as t,qi as u,Ri as v,_i as w,Ui as x,N as y,Xr as z,Zr as A,Ni as B,ji as C,to as D,ao as E,Tt as F,Lt as G,go as H,wo as I,xo as J,se as K,we as L,Ce as M,Ae as N,gt as O,Qr as P,Jr as Q,es as R,So as S,Eo as T,Do as U,Uo as V,Fo as W,Bo as X,Go as Y,Zo as Z,ta as _,da as $,ua as aa,ba,ma as ca,ka as da,za as ea,Ca as fa,Aa as ga,ts as ha,Oa as ia,qa as ja,Ra as ka,Dt as la,is as ma,Ha as na,Ka as oa,Ga as pa,Xa as qa,Za as ra,kt as sa,os as ta,as as ua,rs as va,ss as wa,ns as xa,ls as ya,cs as za,ds as Aa,fs as Ba,At as Ca,hs as Da,sr as Ea,us as Fa};
