import{a as $}from"./7L5AR4WC.js";import{a as G}from"./LV6QG6B3.js";import{a as D,e as E,i as C}from"./FBGSPIGU.js";import{b as N,c as O,g as q,h as j,k as L,p as R,q as P}from"./WVZLFQ37.js";import{b as c,f as v}from"./CAEKGVM4.js";import{za as S}from"./GJGE3JQX.js";var u=e=>String(Math.round(e*100)/100),p=(e,t,i,a,o,r=1.5)=>`<rect x="${u(e)}" y="${u(t)}" width="${u(i)}" height="${u(a)}" rx="${r}" fill="${o}"/>`,h=(e,t,i,a,o=1)=>`<circle cx="${u(e)}" cy="${u(t)}" r="${u(i)}" fill="${a}" fill-opacity="${o}"/>`,x=(e,t)=>`<polygon points="${e.map(([i,a])=>`${u(i)},${u(a)}`).join(" ")}" fill="${t}"/>`,F=(e,t,i,a,o)=>`<path d="M${u(e)} ${u(t)}L${u(i)} ${u(a)}" stroke="${o}" stroke-width="1" fill="none"/>`,I={list:(e,t,i)=>[0,1,2].map(a=>p(6,5+a*(i-10)*.36,t-12,(i-10)*.26,e)).join(""),process:(e,t,i)=>[0,1,2].map(a=>p(4+a*((t-8)/3),i*.3,(t-8)/3-4,i*.4,e)).join(""),cycle:(e,t,i)=>[[t/2,8],[t-14,i/2],[t/2,i-8],[14,i/2]].map(([a,o])=>h(a,o,5,e)).join(""),hierarchy:(e,t)=>p(t/2-9,4,18,8,e)+F(t/2,12,t/2,18,e)+F(14,18,t-14,18,e)+p(6,19,18,8,e)+p(t-24,19,18,8,e),relationship:(e,t,i)=>h(t*.32,i/2,9,e)+h(t*.68,i/2,9,e)+F(t*.32+9,i/2,t*.68-9,i/2,"#FFFFFF"),matrix:(e,t)=>[0,1,2,3].map(i=>p(10+i%2*((t-20)/2),5+Math.floor(i/2)*14,(t-20)/2-3,11,e)).join(""),pyramid:(e,t,i)=>x([[t/2,4],[t/2+6,13],[t/2-6,13]],e)+x([[t/2-7,15],[t/2+7,15],[t/2+13,24],[t/2-13,24]],e)+x([[t/2-14,26],[t/2+14,26],[t/2+20,i-4],[t/2-20,i-4]],e),funnel:(e,t)=>[0,1,2].map(i=>{let a=20-i*6;return x([[t/2-a,5+i*9],[t/2+a,5+i*9],[t/2+a-4,12+i*9],[t/2-a+4,12+i*9]],e)}).join(""),target:(e,t,i)=>h(t/2,i/2,14,e,.35)+h(t/2,i/2,9,e,.6)+h(t/2,i/2,4,e),gear:(e,t,i)=>h(t*.38,i*.55,9,e)+h(t*.38,i*.55,3,"#FFFFFF")+h(t*.66,i*.36,6,e)+h(t*.66,i*.36,2,"#FFFFFF"),venn:(e,t,i)=>h(t*.38,i*.42,10,e,.55)+h(t*.62,i*.42,10,e,.55)+h(t*.5,i*.64,10,e,.55),timeline:(e,t,i)=>F(5,i/2,t-5,i/2,e)+[0,1,2].map(a=>h(12+a*((t-24)/2),i/2,3.5,e)).join("")+[0,1,2].map(a=>p(7+a*((t-24)/2),a%2?i/2+6:5,10,7,e)).join(""),chevron:(e,t,i)=>[0,1,2].map(a=>{let o=4+a*((t-8)/3),r=(t-8)/3;return x([[o,i*.3],[o+r-5,i*.3],[o+r,i/2],[o+r-5,i*.7],[o,i*.7],[o+5,i/2]],e)}).join(""),bending:(e,t,i)=>p(5,5,14,9,e)+p(t/2-7,5,14,9,e)+p(t-19,5,14,9,e)+p(t-19,i-14,14,9,e)+p(t/2-7,i-14,14,9,e)};function Z(e,t,i){let a=$(t,"#4472C4"),o=(Object.hasOwn(I,e)?I[e]:void 0)??I.process,r=p(0,0,i.width,i.height,"#FFFFFF",0);return S(i.width,i.height,"",r+o(a,i.width,i.height))}var ee=`:host {
	display: grid;
	grid-template-columns: minmax(
			calc(var(--office-space-6) * 5),
			calc(var(--office-space-4) * 10)
		) minmax(0, 1fr) minmax(calc(var(--office-space-4) * 10), calc(var(--office-space-5) * 11));
	gap: var(--office-space-3);
	min-height: calc(var(--office-space-5) * 14);
	font-family: var(--office-font);
	font-size: var(--office-font-size);
	color: var(--office-foreground);
}
[hidden] {
	display: none !important;
}
.categories {
	display: flex;
	flex-direction: column;
	gap: var(--office-space-1);
	padding-right: var(--office-space-2);
	border-right: var(--office-border-width) solid var(--office-border);
}
.category {
	min-height: var(--office-control-height-md);
	padding: var(--office-space-1) var(--office-space-2);
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	color: inherit;
	font: inherit;
	text-align: left;
	cursor: pointer;
}
.category:hover {
	background: var(--office-surface);
}
.category[aria-pressed='true'] {
	background: var(--office-selected);
	border-color: var(--office-accent);
}
.layouts {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	align-content: start;
	gap: var(--office-space-2);
	max-height: calc(var(--office-space-6) * 15);
	overflow-y: auto;
	padding: var(--office-space-1);
}
.layout {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: var(--office-space-1);
	padding: var(--office-space-2);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius);
	background: var(--office-background);
	color: inherit;
	font: inherit;
	cursor: pointer;
}
.layout:hover {
	background: var(--office-surface);
}
.layout[aria-selected='true'] {
	border-color: var(--office-accent);
	background: var(--office-selected);
}
.tile {
	display: flex;
	align-items: center;
	justify-content: center;
	width: calc(var(--office-space-4) * 4);
	height: calc(var(--office-space-5) * 2);
	overflow: hidden;
	pointer-events: none;
}
.tile > * {
	max-width: 100%;
	max-height: 100%;
}
.name {
	font-size: var(--office-font-size-2xs);
	line-height: 1.2;
	text-align: center;
}
.details {
	display: flex;
	flex-direction: column;
	gap: var(--office-space-2);
	min-width: 0;
}
.preview {
	display: flex;
	align-items: center;
	justify-content: center;
	aspect-ratio: 200 / 125;
	overflow: hidden;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius);
	background: var(--office-background);
}
.preview > * {
	max-width: 100%;
	max-height: 100%;
}
.title {
	margin: 0;
	font-size: var(--office-font-size);
	font-weight: 600;
}
.description {
	margin: 0;
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-sm);
}
.items {
	display: flex;
	flex-direction: column;
	gap: var(--office-space-1);
}
.items > span {
	font-size: var(--office-font-size-sm);
	color: var(--office-muted-foreground);
}
textarea {
	box-sizing: border-box;
	width: 100%;
	padding: var(--office-space-1) var(--office-space-2);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius);
	background: var(--office-background);
	color: inherit;
	font: inherit;
	resize: vertical;
}
button:focus-visible,
textarea:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: 0;
}
@media (max-width: 40em) {
	:host {
		grid-template-columns: minmax(0, 1fr);
	}
	.categories {
		flex-direction: row;
		flex-wrap: wrap;
		padding-right: 0;
		border-right: 0;
	}
}
@media (forced-colors: active) {
	.category[aria-pressed='true'],
	.layout[aria-selected='true'] {
		border-color: Highlight;
		outline: var(--office-focus-width) solid Highlight;
	}
}
`,B={categories:"SmartArt categories",layouts:"SmartArt layouts",items:"Items (one per line)"},W={width:64,height:40},H={width:200,height:125},V=3,te=(e,t)=>e.length===t.length&&e.every((i,a)=>i===t[a]),ie=class extends C{static styles=E(ee);static properties={itemsEditor:{type:Boolean,attribute:"items-editor"},accent:{type:String}};categoryList=[];layoutList=[];text=B;draw;shown="";choice={layout:"",items:[]};previews=new Map;late;lateDraws=new Map;live;constructor(){super(),this.itemsEditor=!1,this.accent=null}get categories(){return this.categoryList}set categories(e){this.categoryList=e,e.some(t=>t.id===this.shown)||this.showCategory(e[0]?.id),this.requestUpdate("categories")}get layouts(){return this.layoutList}set layouts(e){this.layoutList=e,this.previews.clear(),this.lateDraws.clear(),e.some(t=>t.id===this.choice.layout)||this.showCategory(this.shown),this.requestUpdate("layouts")}get labels(){return this.text}set labels(e){this.text={...B,...e},this.requestUpdate("labels")}get drawPreview(){return this.draw}set drawPreview(e){this.draw=e,this.previews.clear(),this.requestUpdate("drawPreview")}get drawLatePreview(){return this.late}set drawLatePreview(e){this.late=e,e&&!this.live&&import("./GCNYLDEA.js").then(t=>{this.live??=new t.LiveTiles(()=>this.requestUpdate()),this.requestUpdate()},()=>{}),this.lateDraws.clear(),this.previews.clear(),this.requestUpdate("drawLatePreview")}get category(){return this.shown}set category(e){this.showCategory(e),this.requestUpdate("category")}get value(){let e=this.choice.items.map(t=>t.trim()).filter(Boolean);return{layout:this.choice.layout,items:e}}set value(e){this.choice={layout:e.layout,items:[...e.items]};let t=this.layoutList.find(i=>i.id===e.layout);t&&(this.shown=t.category),this.requestUpdate("value")}showCategory(e){if(this.shown=e??"",this.layoutList.find(i=>i.id===this.choice.layout)?.category===this.shown)return;let t=this.layoutList.find(i=>i.category===this.shown);this.choice={layout:t?.id??"",items:[...t?.defaultItems??[]]}}pick(e){let t=this.layoutList.find(a=>a.id===this.choice.layout),i=t&&!te(this.choice.items,t.defaultItems??[]);this.choice={layout:e.id,items:i?this.choice.items:[...e.defaultItems??[]]},this.requestUpdate("value"),this.fire("office-smartart-change",this.value)}chooseCategory(e){let t=this.choice.layout;this.showCategory(e),this.requestUpdate("category"),this.choice.layout!==t&&this.fire("office-smartart-change",this.value)}visible(){return this.layoutList.filter(e=>e.category===this.shown)}onTileKey(e,t){let i=this.visible(),a={ArrowRight:1,ArrowLeft:-1,ArrowDown:V,ArrowUp:-V},o;if(e.key in a)o=Math.min(i.length-1,Math.max(0,t+a[e.key]));else if(e.key==="Home")o=0;else if(e.key==="End")o=i.length-1;else if(e.key==="Enter"){e.preventDefault(),this.fire("office-smartart-activate",this.value);return}let r=o===void 0?void 0:i[o];r&&(e.preventDefault(),this.pick(r),[...this.renderRoot.querySelectorAll("[data-layout]")].find(s=>s.dataset.layout===r.id)?.focus())}lateDraw(e,t){let i=this.late;if(!i)return;let a=`${t?"t":"p"}:${e.id}`,o=this.lateDraws.get(a);if(o)return o;let r=()=>i(e,t?W:H);return this.lateDraws.set(a,r),r}updated(){if(!this.live)return;let e=[],t=(o,r,s)=>{let l=this.lateDraw(r,s);o&&l&&e.push({element:o,draw:l})},i=this.layoutList.find(o=>o.id===this.choice.layout);i&&t(this.renderRoot.querySelector(".preview"),i,!1);let a=this.renderRoot.querySelectorAll("[data-layout]");this.visible().forEach((o,r)=>t(a[r]??null,o,!0)),this.isConnected&&this.live?.show(e)}connectedCallback(){super.connectedCallback(),this.requestUpdate()}disconnectedCallback(){super.disconnectedCallback(),this.live?.stop()}preview(e,t){let i=this.live?.svg(this.lateDraw(e,t)),a=`${i?"late-":""}${t?"t":"p"}:${e.id}`;if(this.previews.has(a))return this.previews.get(a)??null;let o=t?W:H,r;try{r=i??this.draw?.(e,o,t)}catch{r=void 0}let s=r??Z(e.family??e.category,this.accent??void 0,o),l=typeof s=="string"?G(this.ownerDocument,s):s;return this.previews.set(a,l),l}render(){let e=this.text,t=this.visible(),i=this.layoutList.find(r=>r.id===this.choice.layout),a=this.categoryList.find(r=>r.id===this.shown),o=t.some(r=>r.id===this.choice.layout)?this.choice.layout:t[0]?.id;return c`<nav class="categories" aria-label=${e.categories}
				>${this.categoryList.map(r=>c`<button
							type="button"
							class="category"
							data-category=${r.id}
							aria-pressed=${r.id===this.shown?"true":"false"}
							@click=${()=>this.chooseCategory(r.id)}
							>${r.label}</button
						>`)}</nav
			><div class="layouts" role="listbox" aria-label=${e.layouts}
				>${t.map((r,s)=>c`<button
							type="button"
							class="layout"
							role="option"
							data-layout=${r.id}
							title=${r.label}
							aria-selected=${r.id===this.choice.layout?"true":"false"}
							tabindex=${r.id===o?"0":"-1"}
							@click=${()=>this.pick(r)}
							@dblclick=${()=>{this.pick(r),this.fire("office-smartart-activate",this.value)}}
							@keydown=${l=>this.onTileKey(l,s)}
							><span class="tile" aria-hidden="true">${this.preview(r,!0)??v}</span
							><span class="name">${r.label}</span></button
						>`)}</div
			><div class="details" aria-live="polite"
				>${i?c`<div class="preview" aria-hidden="true"
									>${this.preview(i,!1)??v}</div
								><h3 class="title">${i.label}</h3
								>${a?.description?c`<p class="description">${a.description}</p>`:v}`:v}${this.itemsEditor?c`<label class="items"
								><span>${e.items}</span
								><textarea
									data-key="items"
									rows="5"
									aria-label=${e.items}
									.value=${this.choice.items.join(`
`)}
									@input=${r=>{let s=r.target.value;this.choice={...this.choice,items:s.split(`
`)},this.fire("office-smartart-change",this.value)}}
								></textarea>
							</label>`:v}</div
			>`}},$e=D("office-ui-smartart-picker",()=>ie),ae=`:host {
	display: flex;
	flex-direction: column;
	min-width: calc(var(--office-space-6) * 8);
	border: var(--_office-look-card-edge, var(--office-border-width) solid var(--office-border));
	border-radius: var(--_office-look-surface-radius, var(--office-radius));
	overflow: var(--_office-look-clip, visible);
	background: var(--office-background);
	color: var(--office-foreground);
	font-family: var(--office-font);
	font-size: var(--office-font-size);
	box-shadow: var(--_office-look-card-shadow, var(--office-shadow));
}
[hidden] {
	display: none !important;
}
.header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--office-space-2);
	padding: var(--office-space-1) var(--office-space-2);
	border-bottom: var(--office-border-width) solid var(--office-border);
	background: var(--office-surface);
}
.title {
	font-weight: var(--office-font-weight-bold);
}
.close {
	min-width: var(--office-control-height-xs);
	min-height: var(--office-control-height-xs);
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	color: inherit;
	font: inherit;
	cursor: pointer;
}
.close:hover {
	background: var(--office-surface);
}
.close:focus-visible,
.append:focus-visible,
.tool:focus-visible,
input:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-width) * -1);
}
.outline {
	margin: 0;
	padding: var(--office-space-2);
	list-style: none;
	overflow-y: auto;
	max-height: calc(var(--office-space-6) * 10);
}
.line {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--office-space-2);
	padding-inline-start: calc(var(--level, 0) * var(--office-space-5));
}
.bullet {
	flex: none;
	width: calc(var(--office-space-1) * 1.5);
	height: calc(var(--office-space-1) * 1.5);
	border-radius: var(--office-radius-full);
	background: var(--office-foreground);
}
input {
	flex: 1;
	min-width: 0;
	min-height: var(--office-control-height-xs);
	padding: 0 var(--office-space-1);
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	color: inherit;
	font: inherit;
}
input:hover {
	border-color: var(--office-border);
}
.line[aria-selected='true'] input {
	background: var(--office-selected);
}
input::placeholder {
	color: var(--office-muted-foreground);
}
.empty {
	margin: 0;
	padding: var(--office-space-3);
	color: var(--office-muted-foreground);
}
.marker {
	flex: none;
	min-width: var(--office-space-3);
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-xs);
	text-align: center;
}
.append,
.tool {
	min-height: var(--office-control-height-xs);
	padding: 0 var(--office-space-1);
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	color: inherit;
	font: inherit;
	cursor: pointer;
}
.append {
	margin-inline-start: auto;
	border-color: var(--office-border);
}
.append:hover:not(:disabled),
.tool:hover:not(:disabled) {
	background: var(--office-background);
	border-color: var(--office-border);
}
.append:disabled,
.tool:disabled,
input:disabled {
	opacity: 0.45;
	cursor: not-allowed;
}
.tools,
.styles {
	display: flex;
	flex: none;
	align-items: center;
	gap: var(--office-space-1);
}
.styles {
	flex-basis: 100%;
	padding-inline-start: var(--office-space-5);
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-xs);
}
.swatch {
	display: inline-flex;
	align-items: center;
	gap: var(--office-space-1);
}
.swatch input {
	flex: none;
	width: var(--office-space-5);
	min-height: 0;
	height: var(--office-space-4);
	padding: 0;
	border-color: var(--office-border);
	cursor: pointer;
}
.toggle.bold {
	font-weight: var(--office-font-weight-bold);
}
.toggle.italic {
	font-style: italic;
}
.toggle[aria-pressed='true'] {
	border-color: var(--office-accent);
	background: var(--office-selected);
}
.note {
	margin: 0;
	padding: 0 var(--office-space-2) var(--office-space-2);
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-xs);
}

/* Forced colours: selected, current and pressed states keep a system highlight. */
@media (forced-colors: active) {
	.line[aria-selected='true'] input,
	.toggle[aria-pressed='true'] {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`,re="#4472c4",oe="#ffffff";function se(e,t,i,a,o){let r=e.canRemove!==!1,s=(l,n,d,f,b,m=n)=>c`<button
			type="button"
			class=${`tool ${l}`}
			aria-label=${`${n}: ${t}`}
			title=${m}
			?disabled=${a||f}
			@click=${b}
			>${d}</button
		>`;return c`<span class="tools"
		>${s("move-up",i.moveUp,"\u2191",e.canMoveUp===!1,()=>o("office-smartart-node-move",{id:e.id,direction:-1}))}${s("move-down",i.moveDown,"\u2193",e.canMoveDown===!1,()=>o("office-smartart-node-move",{id:e.id,direction:1}))}${e.canAddChild===!1?v:s("add-child",i.addChild,"+",!1,()=>o("office-smartart-node-add-child",{id:e.id}))}${s("remove",i.remove,"\xD7",!r,()=>o("office-smartart-node-remove",{id:e.id}),r?i.remove:i.removeUnavailable)}</span
	>`}function le(e,t,i,a,o){let r=e.style??{},s=d=>o("office-smartart-node-style",{id:e.id,style:d}),l=(d,f,b,m)=>c`<label class=${`swatch ${d}`}
			><span>${f}</span
			><input
				type="color"
				aria-label=${`${f}: ${t}`}
				.value=${b}
				?disabled=${a}
				@change=${A=>s({[m]:A.target.value})}
		/></label>`,n=(d,f,b,m)=>c`<button
			type="button"
			class=${`tool toggle ${d}`}
			aria-label=${`${f}: ${t}`}
			aria-pressed=${r[m]?"true":"false"}
			title=${f}
			?disabled=${a}
			@click=${()=>s({[m]:!r[m]})}
			>${b}</button
		>`;return c`<span class="styles" role="group" aria-label=${t}
		>${l("fill",i.fill,r.fillColor??e.inheritedFillColor??re,"fillColor")}${l("font",i.fontColor,r.fontColor??oe,"fontColor")}${n("bold",i.bold,"B","bold")}${n("italic",i.italic,"I","italic")}</span
	>`}var K={title:"Type your text here",placeholder:"[Text]",close:"Close",outline:"SmartArt text",empty:"This diagram has no shapes with text.",add:"Add shape",moveUp:"Move up",moveDown:"Move down",addChild:"Add sub-item",remove:"Remove",removeUnavailable:"The layout needs this shape",fill:"Fill",fontColor:"Text",bold:"Bold",italic:"Italic"},ne=class extends C{static styles=E(ae);static properties={closable:{type:Boolean},selected:{type:String},disabled:{type:Boolean},tools:{type:Boolean},appendDisabled:{type:Boolean,attribute:"append-disabled"}};list=[];text=K;hints=[];focusPending=!1;focusWithin=!1;constructor(){super(),this.closable=!1,this.selected=null,this.disabled=!1,this.tools=!1,this.appendDisabled=!1,this.addEventListener("focusin",()=>this.focusWithin=!0),this.addEventListener("focusout",()=>this.focusWithin=!1)}get notes(){return this.hints}set notes(e){this.hints=e,this.requestUpdate("notes")}get nodes(){return this.list}set nodes(e){this.list=e,this.requestUpdate("nodes")}get labels(){return this.text}set labels(e){this.text={...K,...e},this.requestUpdate("labels")}focusSelected(){let e=this.inputs();(e.find(t=>t.dataset.node===this.selected)??e[0])?.focus()}inputs(){return[...this.renderRoot.querySelectorAll("input[data-node]")]}onKey(e,t,i){let a=e.target;if(this.disabled)return;let o=r=>{e.preventDefault(),this.focusPending=!0,this.fire(r,{id:t.id})};if(e.key==="Enter")o("office-smartart-node-add");else if(e.key==="Tab")o(e.shiftKey?"office-smartart-node-promote":"office-smartart-node-demote");else if((e.key==="Backspace"||e.key==="Delete")&&a.value===""&&t.canRemove!==!1)o("office-smartart-node-remove");else if(e.key==="ArrowUp"||e.key==="ArrowDown"){let r=this.inputs()[i+(e.key==="ArrowUp"?-1:1)];if(!r)return;e.preventDefault(),r.focus()}}updated(e){let t=new Map(this.list.map(i=>[i.id,i]));for(let i of this.inputs()){let a=t.get(i.dataset.node??"")?.text??"";i.value!==a&&(i.value=a)}(this.focusPending||this.focusWithin)&&(e.has("selected")||e.has("nodes"))&&(this.focusPending=!1,this.inputs().find(i=>i.dataset.node===this.selected)?.focus())}render(){let e=this.text,t=(i,a)=>this.fire(i,a);return c`<div class="header"
				><span class="title">${e.title}</span>${this.tools?c`<button
								type="button"
								class="append"
								?disabled=${this.disabled||this.appendDisabled}
								@click=${()=>this.fire("office-smartart-node-append",{})}
								>${e.add}</button
							>`:v}${this.closable?c`<button
								type="button"
								class="close"
								aria-label=${e.close}
								title=${e.close}
								@click=${()=>this.fire("office-smartart-text-pane-close",{})}
								>×</button
							>`:v}</div
			>${this.list.length===0?c`<p class="empty">${e.empty}</p>`:c`<ul class="outline" role="tree" aria-label=${e.outline}
							>${this.list.map((i,a)=>{let o=i.label??(i.text||e.placeholder);return c`<li
									class="line"
									role="treeitem"
									aria-level=${String(i.level+1)}
									aria-selected=${i.id===this.selected?"true":"false"}
									style="--level: ${i.level}"
									>${i.marker===void 0?c`<span class="bullet" aria-hidden="true"></span>`:c`<span class="marker" aria-hidden="true">${i.marker}</span>`}<input
										type="text"
										data-node=${i.id}
										data-testid="smartart-node-text"
										placeholder=${e.placeholder}
										aria-label=${o}
										?disabled=${this.disabled}
										@focus=${()=>{this.selected!==i.id&&(this.selected=i.id,this.fire("office-smartart-node-select",{id:i.id}))}}
										@input=${r=>this.fire("office-smartart-text-change",{id:i.id,text:r.target.value})}
										@keydown=${r=>this.onKey(r,i,a)}
									/>${this.tools?[se(i,o,e,this.disabled,t),le(i,o,e,this.disabled,t)]:v}</li
								>`})}</ul
						>`}${this.hints.map(i=>c`<p class="note" role="note">${i}</p>`)}`}},ce=D("office-ui-smartart-text-pane",()=>ne),k={dk1:"#000000",lt1:"#FFFFFF",dk2:"#44546A",lt2:"#E7E6E6",accent1:"#4472C4",accent2:"#ED7D31",accent3:"#A5A5A5",accent4:"#FFC000",accent5:"#5B9BD5",accent6:"#70AD47"},g=e=>String(Math.round(e*100)/100);function T(e){let t=e.replace("#",""),i=t.length===3?[...t].map(o=>o+o).join(""):t.slice(0,6),a=Number.parseInt(i,16);return Number.isNaN(a)?[68,114,196]:[a>>16,a>>8&255,a&255]}var z=e=>`#${e.map(t=>Math.round(Math.min(255,Math.max(0,t))).toString(16).padStart(2,"0")).join("")}`;function de(e,t=0){let i=T(e);return z(i.map(a=>t<0?a*(1+t):a+(255-a)*t))}function fe(e,t,i){let[a,o]=[T(e),T(t)];return z(a.map((r,s)=>r+((o[s]??r)-r)*i))}var U=(e,t)=>$(e[t]??k[t],k.accent1);function he(e,t,i=3){let{fills:a,tones:o,mode:r}=e.preview,s=a.map((l,n)=>de(U(t,l),o?.[n]));return s.length?Array.from({length:Math.max(1,i)},(l,n)=>{if(r==="span"&&s.length>1){let d=(i>1?n/(i-1):0)*(s.length-1),f=Math.floor(d);return fe(s[f],s[Math.min(f+1,s.length-1)],d-f)}return r==="cycle"?s[n%s.length]:s[Math.min(n,s.length-1)]}):[U(t,"accent1")]}function Y(e,t,i){let a=`sad-${e}`.replace(/[^\w-]/gu,"_"),o=4,r=4,s=(i.width-o*2-r*2)/3,l=i.height*.46,n=(i.height-l)/2,d="",f="";if(t.effect>0){let y=Math.min(t.effect,3);d+=`<filter id="${a}-s" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="${g(.5*y)}" stdDeviation="${g(.4*y)}" flood-color="#000000" flood-opacity="${g(.15+.1*y)}"/></filter>`,f=` filter="url(#${a}-s)"`}t.bevel&&(d+=`<linearGradient id="${a}-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.45"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.2"/></linearGradient>`);let b=[0,1,2].map(y=>{let Q=o+y*(s+r),X=$(t.fills[y%t.fills.length],k.accent1),M=`x="${g(Q)}" y="${g(n)}" width="${g(s)}" height="${g(l)}" rx="${g(Math.min(s,l)*.12)}"`,_=`<rect ${M} fill="${X}" fill-opacity="${g(t.opacity)}" stroke="${$(t.line,"#FFFFFF")}" stroke-width="${g(t.lineWidth)}"${f}/>`;return t.bevel?`${_}<rect ${M} fill="url(#${a}-b)"/>`:_}),m=t.spatial?`<g transform="translate(0 ${g(i.height*.08)}) skewY(-6)">${b.join("")}</g>`:b.join(""),A=`<rect x="0" y="0" width="${i.width}" height="${i.height}" fill="#FFFFFF"/>`;return S(i.width,i.height,d,A+m)}function pe(e,t,i){let a=U(t,e.preview.line),o=e.preview.line!=="lt1";return Y(e.id,{fills:he(e,t),line:a,lineWidth:o?1.5:.75,opacity:e.preview.transparent?.6:1,effect:0,bevel:!1,spatial:!1},i)}function ue(e,t,i){let{line:a,effect:o,bevel:r,camera:s}=e.preview;return Y(e.id,{fills:[$(t,k.accent1)],line:"#FFFFFF",lineWidth:a>=3?1.75:a>0?.75:0,opacity:1,effect:o,bevel:r===!0,spatial:s!==void 0},i)}var w={width:56,height:36},J=e=>e;function we(e,t,i=J){let a=L("colors",t);return{id:"smartArtColors",label:i("Change Colors"),sections:q.map(o=>({title:i(o.title),columns:5,tileWidth:w.width,tileHeight:w.height,items:N.filter(r=>r.category===o.id).map(r=>({id:r.id,label:i(r.name),applied:r.id===a,preview:pe(r,e,w)}))}))}}function xe(e,t,i=J){let a=L("style",t);return{id:"smartArtStyles",label:i("SmartArt Styles"),sections:j.map(o=>({title:i(o.title),columns:5,tileWidth:w.width,tileHeight:w.height,items:O.filter(r=>r.category===o.id).map(r=>({id:r.id,label:i(r.name),applied:r.id===a,preview:ue(r,e,w)}))}))}}var Fe=class{constructor(e,t,i,a){this.host=t;let o=e.defaultView?.customElements;ce(o),a&&o?.upgrade(a),this.pane=a??e.createElement("office-ui-smartart-text-pane"),this.pane.className=i,this.pane.closable=!0,this.pane.hidden=!0,this.pane.addEventListener("office-smartart-text-change",s=>{let{id:l,text:n}=s.detail;t.setText(l,n)});let r=(s,l)=>this.pane.addEventListener(s,n=>{let{id:d}=n.detail;this.current=d,this.apply(l(d))});r("office-smartart-node-add",s=>({kind:"add",position:"after",nodeId:s})),r("office-smartart-node-promote",s=>({kind:"promote",nodeId:s})),r("office-smartart-node-demote",s=>({kind:"demote",nodeId:s})),this.pane.addEventListener("office-smartart-node-remove",s=>{let{id:l}=s.detail,n=this.pane.nodes,d=n.findIndex(f=>f.id===l);this.current=n[d-1]?.id??n[d+1]?.id??null,this.apply({kind:"remove",nodeId:l})}),this.pane.addEventListener("office-smartart-node-select",s=>{this.current=s.detail.id}),this.pane.addEventListener("office-smartart-text-pane-close",()=>this.setOpen(!1))}host;pane;paneOpen=!1;current=null;get open(){return this.paneOpen}setOpen(e){this.paneOpen!==e&&(this.paneOpen=e,this.sync(),this.host.toggled(e),e&&this.pane.focusSelected())}select(e){this.current=e,this.sync()}currentNode(){let e=this.host.nodes();if(e)return this.current&&e.some(t=>t.id===this.current)?this.current:e.at(-1)?.id}runCommand(e){if(!this.host.nodes())return!1;let t=R(e,this.currentNode());return t?(this.apply(t),!0):!1}apply(e){let t=this.host.edit(e);t&&(this.current=t),this.sync()}sync(){let e=this.host.nodes();if(this.pane.hidden=!this.paneOpen||!e,!e)return;this.pane.nodes=P(e);let t=this.currentNode()??null;this.pane.selected!==t&&(this.pane.selected=t)}setLabels(e){this.pane.labels={title:e("Type your text here"),placeholder:e("[Text]"),close:e("Close"),outline:e("SmartArt text"),empty:e("This diagram has no shapes with text.")}}reset(){this.current=null,this.paneOpen=!1,this.sync()}};export{$e as a,we as b,xe as c,Fe as d};
