import{a as z,b as E,c as T,d as $}from"./ZUBRQBCL.js";import{a as l}from"./YZQ7MSXH.js";import{a as x}from"./BNNNULPK.js";import"./RPR7ZH5A.js";import"./Q6VGMOLT.js";import{a as k,e as g,i as y}from"./FBGSPIGU.js";import"./252U5K2W.js";import{b,f as w}from"./CAEKGVM4.js";import"./HZBD6R7C.js";import"./VRD5PWJR.js";var A=class{constructor(e,t){this.host=e,this.update=t}host;update;value=320;min=180;max=640;#e;layout(){let e=this.host.parentElement?.clientWidth;e&&(this.max=Math.min(640,e-Math.min(320,Math.floor(e/2))),this.min=Math.min(180,this.max)),this.resize(this.value)}resize(e){this.value=Math.min(this.max,Math.max(this.min,Math.round(e))),this.host.style.setProperty("--add-in-pane-width",`${this.value}px`),this.update()}direction(){return this.host.ownerDocument.defaultView?.getComputedStyle(this.host).direction==="rtl"?1:-1}key=e=>{let t=this.direction(),r=e.key==="Home"?this.min:e.key==="End"?this.max:e.key==="ArrowLeft"?this.value-16*t:e.key==="ArrowRight"?this.value+16*t:void 0;r!==void 0&&(e.preventDefault(),e.stopPropagation(),this.resize(r))};press=e=>{e.button!==0||!(e.currentTarget instanceof HTMLElement)||(e.currentTarget.focus(),e.currentTarget.setPointerCapture(e.pointerId),this.#e={width:this.value,start:e.clientX,direction:this.direction()})};move=e=>{let t=this.#e;t&&this.resize(t.width+(e.clientX-t.start)*t.direction)};release=()=>{this.#e=void 0}},M=`:host {
	display: flex;
	order: 2;
	flex: 0 0 var(--add-in-pane-width, 320px);
	min-inline-size: 0;
	min-block-size: 0;
	box-sizing: border-box;
	overflow: var(--_office-look-clip, visible);
	border: var(--_office-look-card-edge, 0);
	border-radius: var(--_office-look-surface-radius, 0);
	box-shadow: var(--_office-look-card-shadow, none);
}
.resize {
	flex: 0 0 8px;
	border-inline-end: 1px solid var(--office-border);
	cursor: col-resize;
	touch-action: none;
	background: var(--office-background);
}
.resize:hover,
.resize:focus-visible {
	background: var(--office-accent);
}
.resize:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
office-ui-task-pane {
	flex: 1;
}
office-ui-task-pane::part(body) {
	display: flex;
	flex-direction: column;
	padding: 0;
}
[role='status'] {
	padding-inline: var(--office-space-3);
}
iframe {
	flex: 1;
	width: 100%;
	min-height: 0;
	border: 0;
}
`,_=class extends y{static styles=g(M);#e;#o;#t="";#r=new A(this,()=>this.requestUpdate());#a;#i;show(e){this.#e=e;let t=this.ownerDocument.defaultView;if(!t)return;let r=this.parentElement;r&&t.ResizeObserver&&(this.#a=new t.ResizeObserver(()=>this.#r.layout()),this.#a.observe(r)),this.#r.layout();let i=this.ownerDocument.createElement("iframe");i.title=e.name,i.setAttribute("sandbox","allow-scripts"),i.setAttribute("allow","camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'; payment 'none'; usb 'none'"),i.referrerPolicy="no-referrer",i.setAttribute("credentialless",""),i.hidden=!0;let s,h=!1,u=0,f=0,d=()=>t.removeEventListener("message",p),m=t.setTimeout(()=>{d(),i.remove(),this.#t=e.t("The add-in did not connect to this editor."),this.requestUpdate()},1e4),p=a=>{if(!e.active()||!$(a,i.contentWindow)||(s=a.ports[0],!s))return;d(),t.clearTimeout(m);let n=s;n.onmessage=q=>{let o=E(q.data);if(!o||o.id<=f||!this.isConnected)return;f=o.id;let c;try{c=e.active()?++u<=256?T(o,e.permissions,e.selection):{error:"This task pane reached its request limit. Reopen it to continue."}:{error:"This add-in no longer has permission to run."}}catch{c={error:"The editor could not handle this selection request."}}n.postMessage({id:o.id,...c}),u>256&&n.close()},n.postMessage({kind:"ready",host:z[e.product],hasSelection:!!e.selection}),i.hidden=!1,this.#t="",this.requestUpdate()},v=()=>{e.active()||(this.remove(),e.restoreFocus())};for(let a of e.scopes)a.addEventListener(l,v);this.#i=()=>{d();for(let a of e.scopes)a.removeEventListener(l,v);t.clearTimeout(m),s?.close(),i.remove()},i.addEventListener("load",()=>{h&&(this.#i?.(),this.#i=void 0,this.#t=e.t("The add-in navigated away and was disconnected."),this.requestUpdate()),h=!0}),t.addEventListener("message",p),this.#t=e.t("Loading add-ins\u2026"),i.src=e.url.href,this.#o=i,this.requestUpdate()}connectedCallback(){super.connectedCallback(),this.#e&&!this.#i&&this.remove()}disconnectedCallback(){this.#a?.disconnect(),this.#i?.(),this.#i=void 0,super.disconnectedCallback()}render(){let e=this.#e;if(!e)return w;let t=()=>{this.remove(),e.restoreFocus()},r=this.#r;return b`<div
				class="resize"
				role="separator"
				tabindex="0"
				aria-label=${e.t("Resize add-in pane")}
				aria-controls="add-in-content"
				aria-orientation="vertical"
				aria-valuemin=${r.min}
				aria-valuemax=${r.max}
				aria-valuenow=${r.value}
				@keydown=${r.key}
				@pointerdown=${r.press}
				@pointermove=${r.move}
				@lostpointercapture=${r.release}
			></div
			><office-ui-task-pane
				id="add-in-content"
				.label=${e.name}
				.closeLabel=${e.t("Close")}
				@office-pane-close=${t}
			>
				<p role="status" ?hidden=${!this.#t}>${this.#t}</p>
				${this.#o}
			</office-ui-task-pane>`}},I=k("office-ui-add-in-pane",()=>_,[x]);function S(e,t){I(e.ownerDocument.defaultView?.customElements),e.querySelector("office-ui-add-in-pane")?.remove();let r=e.querySelector('[data-office-add-in-dock], [data-pptx-chrome="body"]')??e,i=e.ownerDocument.createElement("office-ui-add-in-pane");!("show"in i)||typeof i.show!="function"||(i.dataset.addInId=t.id,r.append(i),i.show(t),i.shadowRoot?.querySelector("office-ui-task-pane")?.focusHeading())}export{S as openAddInPane};
