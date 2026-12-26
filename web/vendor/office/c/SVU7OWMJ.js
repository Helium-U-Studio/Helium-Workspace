import{a as Ce,b as $e}from"./2CTWE2E7.js";import{c as xe,f as ee}from"./ZNWIQ2GJ.js";import{b as ye}from"./MD42NJFT.js";import{e as P}from"./TOB5ETDG.js";import{e as Q,h as x,i as T,k as we,l as C}from"./MLWO3X3A.js";import{g as w,h as Z,i as m}from"./HM6NIBJZ.js";import{Jb as he,Kb as J,wb as fe,zb as Y}from"./MINJNXL6.js";import{a as ve,b as me}from"./N5SNRTWR.js";import{a as E}from"./6HHLV4FI.js";import{a as ge}from"./BX7G5MD2.js";import{o as X,q as R,r as ke}from"./VOP7JMGX.js";import{b as u,f as g,i as be}from"./CAEKGVM4.js";import{b as pe}from"./WENDPTJH.js";var s=(e,t)=>({key:`chartFormat.${e}`,fallback:t}),d=(e,t,i,o)=>({value:e,label:s(t,i),...o}),se=e=>Math.round(e??0);function $(e,t="#000000"){return e&&/^#?[0-9a-f]{6}$/iu.test(e)?`#${e.replace(/^#/u,"").toUpperCase()}`:t}var Je=(e,t)=>e.replace(/\{\{(\w+)\}\}/gu,(i,o)=>String(t?.[o]??""));function Xe(e,t){let i=Object.entries(e.paramTexts??{}).map(([a,n])=>[a,Xe(n,t)]),o=e.params||i.length>0?{...e.params,...Object.fromEntries(i)}:void 0,r=t(e.key,o,e.fallback);return Je(r&&r!==e.key?r:e.fallback,o)}var Ze=["circle","relaxedInset","cross","coolSlant","angle","softRound","convex","slope","divot","riblet","hardEdge","artDeco"],Qe=["warmMatte","matte","plastic","metal","dkEdge","softEdge","flat","softmetal","clear","powder","translucentPowder"],et=[["threePt","Three Point"],["balanced","Balanced"],["soft","Soft"],["harsh","Harsh"],["flood","Flood"],["contrasting","Contrasting"],["flat","Flat"],["twoPt","Two Point"],["brightRoom","Bright Room"]],tt=()=>[{value:"none",label:s("marker.none","None")},...Ze.map(e=>({value:e,label:s(`bevel.${e}`,e)}))],q=(e,t,i,o)=>({id:e,kind:"number",label:s(t,i),value:Math.round(o*100)/100,min:0,max:1584,step:.5,unit:"pt"});function Ae(e,t){let i=[{id:`threeD.bevel${e}`,kind:"select",label:e==="Top"?s("bevelTop","Top bevel"):s("bevelBottom","Bottom bevel"),value:t?.type??"none",choices:tt()}];return t&&i.push(q(`threeD.bevel${e}Width`,"width","Width",t.width),q(`threeD.bevel${e}Height`,"height","Height",t.height)),i}function it(e){return{id:"threeD",title:s("section.threeD","3-D Format"),fields:[...Ae("Top",e.bevelTop),...Ae("Bottom",e.bevelBottom),{id:"threeD.depthColor",kind:"color",label:s("depthColor","Depth color"),value:$(e.depth?.color)},q("threeD.depthSize","depthSize","Depth size",e.depth?.size??0),{id:"threeD.contourColor",kind:"color",label:s("contourColor","Contour color"),value:$(e.contour?.color)},q("threeD.contourSize","contourSize","Contour size",e.contour?.size??0),{id:"threeD.material",kind:"select",label:s("material","Material"),value:e.material??"warmMatte",choices:Qe.map(t=>({value:t,label:s(`material.${t}`,t)}))},{id:"threeD.lighting",kind:"select",label:s("lighting","Lighting"),value:e.lighting??"threePt",choices:et.map(([t,i])=>({value:t,label:s(`lighting.${t}`,i)}))}],note:s("threeDSaveNote","3-D settings are saved for Office; this preview does not reproduce every 3-D effect.")}}var oo={color:"#000000",transparency:60,blur:4,distance:3,angle:45},ro={color:"#4472C4",transparency:60,radius:5},B=(e,t,i,o,r,a,n=1)=>({id:e,kind:"number",label:s(t,i),value:Math.round(o*100)/100,min:0,max:r,step:n,unit:a});function Ne(e,t){let i={id:`${e}shadow`,title:s("section.shadow","Shadow"),fields:[{id:`${e}shadow.enabled`,kind:"checkbox",label:s("shadow.enabled","Outer shadow"),value:!!t}]};return t&&i.fields.push({id:`${e}shadow.color`,kind:"color",label:s("color","Color"),value:$(t.color)},B(`${e}shadow.transparency`,"transparency","Transparency",t.transparency??0,100,"%"),B(`${e}shadow.blur`,"blur","Blur",t.blur,100,"pt",.5),B(`${e}shadow.angle`,"angle","Angle",t.angle,359,"\xB0"),B(`${e}shadow.distance`,"distance","Distance",t.distance,200,"pt",.5)),i}function Ue(e,t){let i={id:`${e}glow`,title:s("section.glow","Glow"),fields:[{id:`${e}glow.enabled`,kind:"checkbox",label:s("glow.enabled","Glow"),value:!!t}]};return t&&i.fields.push({id:`${e}glow.color`,kind:"color",label:s("color","Color"),value:$(t.color)},B(`${e}glow.radius`,"size","Size",t.radius,150,"pt",.5),B(`${e}glow.transparency`,"transparency","Transparency",t.transparency??0,100,"%")),i}function ot(e){let t=e.effects??{};return[Ne("",t.shadow),Ue("",t.glow),{id:"softEdges",title:s("section.softEdges","Soft Edges"),fields:[B("softEdge.size","size","Size",t.softEdge??0,100,"pt",.5)]},...e.support.threeD&&e.threeD?[it(e.threeD)]:[]]}function D(e){if(Array.isArray(e))return!0;if(typeof e!="object"||e===null)return!1;let t=Object.getPrototypeOf(e);return t===Object.prototype||t===null}function S(e,t){return D(e)?e[t]:void 0}function j(e,t){return D(e)&&Object.hasOwn(e,t)}function oe(e,t,i,o,r,a){if(!(t===o&&Object.is(e,i))){if(e===void 0&&D(i)){a.created.push(r);for(let n of Object.keys(i))oe(void 0,!1,S(i,n),!0,[...r,n],a);return}if(D(e)&&D(i)&&Array.isArray(e)===Array.isArray(i)){let n=new Set([...Object.keys(e),...Object.keys(i)]);for(let l of n)oe(S(e,l),j(e,l),S(i,l),j(i,l),[...r,l],a);return}a.changed.push(r)}}var rt=(e,t)=>e.every((i,o)=>t[o]===i);function at(e,t,i){let o={changed:[],created:[]};for(let[r,a]of Object.entries(i))oe(S(t,r),j(t,r),a,!0,[r],o);for(let r of o.created){let a=`created:${JSON.stringify(r)}`;e.has(a)||e.set(a,{path:r,present:!1,value:void 0,created:!0})}for(let r of o.changed){if([...e.values()].some(l=>!l.created&&rt(l.path,r)))continue;let a=t;for(let l of r.slice(0,-1))a=S(a,l);let n=r[r.length-1];e.set(JSON.stringify(r),{path:r,present:j(a,n),value:S(a,n)})}}function re(e,t,i){let[o,...r]=t,a=Array.isArray(e)?[...e]:{...D(e)?e:{}},n=a;return r.length>0?n[o]=re(n[o],r,i):i.present?n[o]=i.value:Array.isArray(a)?n[o]=void 0:delete n[o],a}function st(e){return D(e)&&Object.keys(e).length===0}function Ee(e,t){let i={},o=n=>Object.hasOwn(i,n)?i[n]:S(e,n),r=[...t];for(let n of r.filter(l=>!l.created)){let[l,...c]=n.path;l!==void 0&&(i[l]=c.length===0?n.present?n.value:void 0:re(o(l),c,n))}let a=r.filter(n=>n.created).sort((n,l)=>l.path.length-n.path.length);for(let n of a){let[l,...c]=n.path;if(l===void 0)continue;let f=o(l);for(let b of c)f=S(f,b);st(f)&&(i[l]=c.length===0?void 0:re(o(l),c,n))}return i}function I(e){return e.trim().toLowerCase()}function ao(e){let t,i=a=>t&&t.key===a.key&&(a.value===t.last||t.colors.has(I(a.color)))?t:void 0,o=a=>{let n=t;if(t=void 0,!n||a&&n.key===a.key)return!1;let l=n.leaves.size>0?e.lookup(n.key):void 0;return l!==void 0&&e.preview(Ee(l,n.leaves.values()),n.key),!0},r=(a,n)=>{let l=e.read(),c=l?i(l):void 0;if(!c&&(o(l)||!n)||!l)return;t=void 0;let f=l.value;if(c&&c.leaves.size>0){let z=Ee(l.value,c.leaves.values());e.preview(z,c.key),f={...l.value,...z}}let b=c?c.start:l.color,h=I(a)!==I(b)||n&&e.mixed?.()===!0;(h||n)&&e.remember(a);let A=h?e.patch(f,a):void 0;A&&e.commit(A,l.key,a)};return{input(a){let n=e.read(),l=n?i(n):void 0;if(l||o(n),!n)return;l??={key:n.key,start:n.color,colors:new Set([I(n.color)]),leaves:new Map,last:n.value},t=l,l.last=n.value,l.colors.add(I(a));let c=e.patch(n.value,a);c&&(at(l.leaves,n.value,c),e.preview(c,l.key))},change:a=>r(a,!0),blur(a){t&&r(a,!1)}}}function He(){return typeof document>"u"?void 0:document.fonts}function nt(e,t=He()){if(!t)return!1;try{let i=e.replace(/\\/g,"\\\\").replace(/"/g,'\\"');return t.check(`12px "${i}"`)}catch{return!1}}async function so(e,t=He()){if(!t)return new Set;try{return await t.ready,new Set(e.filter(i=>nt(i,t)))}catch{return new Set}}var lt=`/* Tokens: --office-field-*. */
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
`,ct=class extends C{static shadowRootOptions={...be.shadowRootOptions,delegatesFocus:!0};static styles=x(lt);static properties={value:{type:String},placeholder:{type:String,reflect:!0},disabled:T,variant:{type:String,reflect:!0}};static get observedAttributes(){return[...super.observedAttributes,"aria-label"]}constructor(){super(),this.value="",this.placeholder=null,this.disabled=!1,this.variant=""}attributeChangedCallback(e,t,i){super.attributeChangedCallback(e,t,i),e==="aria-label"&&this.requestUpdate()}get input(){return this.renderRoot.querySelector("input")}focus(e){this.input?.focus(e)}select(){this.input?.select()}onInput(e){e.stopPropagation(),this.value=e.target.value,this.dispatchEvent(new Event("input",{bubbles:!0,composed:!0}))}onChange(e){e.stopPropagation(),this.dispatchEvent(new Event("change",{bubbles:!0,composed:!0}))}render(){return u`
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
				?disabled=${m(this.disabled)}
				@input=${this.onInput}
				@change=${this.onChange}
			/>
		`}},dt=w("office-ui-search",()=>ct),ut={signInHeading:"Sign in to {provider}",signInText:"Sign in to open and save your files in {provider}.",signIn:"Sign in",signOut:"Sign out",providers:"Places",recent:"Recent",myFiles:"My files",location:"Location",searchPlaceholder:"Search files",openLink:"Open from a link",openLinkPlaceholder:"Paste a sharing link",openLinkButton:"Open",files:"Files",name:"Name",modified:"Modified",size:"Size",loadMore:"Load more",loading:"Loading",empty:"There are no files here.",emptySearch:"No files match your search.",unsupported:"This file cannot be opened here",opening:"Opening {name}",openingPercent:"Opening {name} ({percent}%)",cancel:"Cancel",folder:"Folder",failed:"Something went wrong."};function K(e,t){return e.replace(/\{(\w+)\}/g,(i,o)=>t[o]??i)}var ft={docx:"W",xlsx:"X",pptx:"P",vsdx:"V"};function ht(e){return e.type==="folder"?"":e.kind?ft[e.kind]:"\u2022"}function pt(e){if(e===void 0)return"";if(e<1024)return`${e} B`;let t=["KB","MB","GB","TB"],i=e/1024,o=0;for(;i>=1024&&o<t.length-1;)i/=1024,o++;return`${i>=10?Math.round(i):Math.round(i*10)/10} ${t[o]}`}function bt(e,t){if(e===void 0)return"";try{return new Intl.DateTimeFormat(t,{dateStyle:"medium"}).format(e)}catch{return new Date(e).toISOString().slice(0,10)}}function N(e,t){return e instanceof Error&&e.message?e.message:t}var gt=`/* Tokens: --office-* (backstage look). */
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
`;function vt(e,t,i){let{text:o}=e,r=e.accepted(t),a=e.opening===t.id,n=t.type==="file"&&(!r||e.opening!==void 0&&!a),l=e.view==="files"?void 0:t.location;return u`<li
		class="row"
		role="option"
		data-index=${i}
		data-entry=${t.id}
		tabindex=${i===e.focusIndex?0:-1}
		aria-selected=${i===e.focusIndex?"true":"false"}
		aria-disabled=${n?"true":"false"}
		aria-busy=${a?"true":"false"}
		title=${E(t.type==="file"&&!r?o.unsupported:void 0)}
		@click=${()=>e.select(i,t)}
		><span class="name"
			><span
				class="icon ${t.type==="folder"?"folder":t.kind??"other"}"
				aria-hidden="true"
				>${ht(t)}</span
			><span class="title"
				><b>${t.name}</b>${l?u`<small>${l}</small>`:g}</span
			></span
		><span class="cell">${bt(t.modified,e.locale)}</span
		><span class="cell size">${t.type==="folder"?"":pt(t.size)}</span></li
	>`}function mt(e){let{text:t}=e;return e.loading&&e.entries.length===0?u`<div aria-hidden="true"
			><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div
		></div>`:e.entries.length===0&&!e.error?u`<div class="empty">${e.view==="search"?t.emptySearch:t.empty}</div>`:u`
		<div class="head" aria-hidden="true"
			><span>${t.name}</span><span>${t.modified}</span
			><span class="size">${t.size}</span></div
		>
		<ul role="listbox" aria-label=${t.files} @keydown=${e.keydown}
			>${e.entries.map((i,o)=>vt(e,i,o))}</ul
		>
		${e.next?u`<button class="more" type="button" ?disabled=${e.loading} @click=${e.loadMore}
						>${t.loadMore}</button
					>`:g}
	`}function kt(e,t){let{text:i}=e,o={provider:t.label};return u`<div class="signin"
		><h2>${K(i.signInHeading,o)}</h2><p>${K(i.signInText,o)}</p
		><button type="button" class="primary" @click=${e.signIn}>${i.signIn}</button
		><div class="error" role="alert">${e.error}</div></div
	>`}function yt(e,t,i){let{text:o}=e,r=(c,f)=>u`<button
			type="button"
			data-view=${c}
			aria-pressed=${e.view===c?"true":"false"}
			@click=${()=>e.show(c)}
			>${f}</button
		>`,a=e.providers.length>1?u`<div class="tabs" role="group" aria-label=${o.providers}
					>${e.providers.map(c=>u`<button
								type="button"
								data-provider=${c.id}
								aria-pressed=${c===t?"true":"false"}
								@click=${()=>e.choose(c.id)}
								>${c.label}</button
							>`)}</div
				>`:g,n=t.search?u`<office-ui-search
				placeholder=${o.searchPlaceholder}
				.value=${e.query}
				@input=${e.search}
			></office-ui-search>`:g,l=t.signOut?u`<button type="button" data-action="sign-out" @click=${e.signOut}
				>${o.signOut}</button
			>`:g;return u`<div class="bar"
		>${a}<div class="tabs"
			>${t.recent?r("recent",o.recent):g}${r("files",o.myFiles)}</div
		>${n}<span class="grow"></span><span class="account">${i.name}</span> ${l}</div
	>`}function wt(e){let{text:t}=e;return u`<form class="bar link" @submit=${e.openLink}
		><input
			type="text"
			aria-label=${t.openLink}
			placeholder=${t.openLinkPlaceholder}
		/><button type="submit" ?disabled=${e.opening!==void 0}
			>${t.openLinkButton}</button
		></form
	>`}function xt(e){let{text:t,progress:i}=e;if(!e.opening)return g;let o=e.entries.find(n=>n.id===e.opening)?.name??t.openLink,r=i?.total&&i.total>0?Math.min(100,Math.round(i.loaded/i.total*100)):void 0,a=r===void 0?K(t.opening,{name:o}):K(t.openingPercent,{name:o,percent:String(r)});return u`<div class="status"
		><span role="status" data-progress=${E(r)}>${a}</span
		><button type="button" data-action="cancel" @click=${e.cancel}>${t.cancel}</button></div
	>`}function Ct(e){return u`<nav aria-label=${e.text.location}
		><ol
			>${e.path.map((t,i)=>u`<li
						><button
							type="button"
							data-crumb=${i}
							aria-current=${E(e.view==="files"&&i===e.path.length-1?"page":void 0)}
							@click=${()=>e.enter(i)}
							>${i===0?e.text.myFiles:t.name}</button
						></li
					>`)}</ol
		></nav
	>`}function $t(e,t,i){return u`<div aria-busy=${e.loading?"true":"false"}
		>${yt(e,t,i)}${t.openLink?wt(e):g}${e.view==="files"?Ct(e):g}${mt(e)}${xt(e)} <div class="error" role="alert">${e.error}</div></div
	>`}var At=["docx","xlsx","pptx","vsdx"],Et="\0link",Tt=class extends C{static styles=x(gt);static properties={providers:{attribute:!1},accept:{attribute:!1},labels:{attribute:!1},searchDelay:{type:Number,attribute:"search-delay"},locale:{type:String},active:{state:!0},view:{state:!0},path:{state:!0},entries:{state:!0},next:{state:!0},loading:{state:!0},error:{state:!0},query:{state:!0},opening:{state:!0},progress:{state:!0},focusIndex:{state:!0}};listAbort;openAbort;searchTimer;accountKey="";subscriptions=[];constructor(){super(),this.providers=[],this.accept=At,this.labels={},this.searchDelay=300,this.locale=void 0,this.active=void 0,this.view="files",this.path=[],this.entries=[],this.next=void 0,this.loading=!1,this.error="",this.query="",this.opening=void 0,this.progress=void 0,this.focusIndex=0}get text(){return{...ut,...this.labels}}get provider(){return this.providers.find(e=>e.id===this.active)??this.providers[0]}connectedCallback(){super.connectedCallback(),this.subscribe()}disconnectedCallback(){super.disconnectedCallback(),this.unsubscribe(),this.listAbort?.abort(),this.openAbort?.abort(),clearTimeout(this.searchTimer),this.accountKey=""}willUpdate(e){e.has("providers")&&this.isConnected&&this.subscribe(),(e.has("providers")||e.has("active"))&&this.syncAccount()}subscribe(){this.unsubscribe();for(let e of this.providers)this.subscriptions.push(e.subscribe?.(()=>this.onAccountChange(e))??(()=>{}))}unsubscribe(){for(let e of this.subscriptions)e();this.subscriptions=[]}onAccountChange(e){e===this.provider&&this.syncAccount(),this.requestUpdate()}syncAccount(){let e=this.provider,t=e?`${e.id}\0${e.account()?.name??""}`:"";t!==this.accountKey&&(this.accountKey=t,this.listAbort?.abort(),this.openAbort?.abort(),this.entries=[],this.next=void 0,this.error="",this.query="",this.opening=void 0,this.loading=!1,this.path=[{id:void 0,name:this.text.myFiles}],this.view=e?.recent?"recent":"files",e?.account()&&this.load())}async fetch(e,t,i){let o={signal:t,...i===void 0?{}:{page:i}};return this.view==="recent"?e.recent(o):this.view==="search"?e.search(this.query.trim(),o):e.list(this.path[this.path.length-1]?.id,o)}async load(e=!1){let t=this.provider;if(!t)return;this.listAbort?.abort();let i=new AbortController;this.listAbort=i,this.loading=!0,this.error="",e||(this.entries=[],this.next=void 0,this.focusIndex=0);try{let o=await this.fetch(t,i.signal,e?this.next:void 0);if(i.signal.aborted)return;this.entries=e?[...this.entries,...o.entries]:o.entries,this.next=o.next}catch(o){i.signal.aborted||(this.error=N(o,this.text.failed))}finally{this.listAbort===i&&(this.loading=!1)}}show(e){this.view=e,this.load()}enter(e){let t=this.path.slice(0,e+1);this.path=t,this.show("files")}async signIn(){this.error="";try{await this.provider?.signIn(),this.syncAccount()}catch(e){this.error=N(e,this.text.failed)}this.requestUpdate()}async signOut(){try{await this.provider?.signOut?.(),this.syncAccount()}catch(e){this.error=N(e,this.text.failed)}this.requestUpdate()}onSearchInput(e){this.query=e.target.value,clearTimeout(this.searchTimer),this.searchTimer=setTimeout(()=>{this.query.trim()?this.show("search"):this.view==="search"&&this.show(this.provider?.recent?"recent":"files")},this.searchDelay)}accepted(e){return e.type==="folder"||e.kind!==void 0&&this.accept.includes(e.kind)}activate(e){if(e.type==="folder")return this.path=this.view==="files"?[...this.path,e]:[this.path[0],e],this.show("files");this.opening||!this.accepted(e)||this.run(e.id,t=>this.provider.open(e,t))}async openLink(e){this.opening||!e.trim()||await this.run(Et,t=>this.provider.openLink(e.trim(),t))}async run(e,t){let i=new AbortController;this.openAbort=i,this.opening=e,this.progress=void 0,this.error="";try{let o=await t({signal:i.signal,onProgress:(r,a)=>{i.signal.aborted||(this.progress=a===void 0?{loaded:r}:{loaded:r,total:a})}});if(i.signal.aborted)return;this.fire("office-cloud-file-open",{providerId:this.provider.id,file:o})}catch(o){i.signal.aborted||(this.error=N(o,this.text.failed))}finally{this.openAbort===i&&(this.opening=void 0,this.progress=void 0)}}onKeydown(e){let t=this.entries.length-1,i={ArrowDown:this.focusIndex+1,ArrowUp:this.focusIndex-1,Home:0,End:t};if(e.key in i)e.preventDefault(),this.focusIndex=Math.max(0,Math.min(t,i[e.key])),this.renderRoot.querySelector(`[data-index="${this.focusIndex}"]`)?.focus();else if(e.key==="Enter"||e.key===" "){let o=this.entries[this.focusIndex];if(!o)return;e.preventDefault(),this.activate(o)}}viewModel(){return{text:this.text,providers:this.providers,locale:this.locale,view:this.view,path:this.path,entries:this.entries,next:this.next,loading:this.loading,error:this.error,query:this.query,opening:this.opening,progress:this.progress,focusIndex:this.focusIndex,accepted:e=>this.accepted(e),select:(e,t)=>{this.focusIndex=e,this.activate(t)},show:e=>this.show(e),enter:e=>this.enter(e),loadMore:()=>{this.load(!0)},choose:e=>{this.active=e},signIn:()=>{this.signIn()},signOut:()=>{this.signOut()},search:e=>this.onSearchInput(e),openLink:e=>{e.preventDefault();let t=e.currentTarget.querySelector("input");t&&this.openLink(t.value)},cancel:()=>this.openAbort?.abort(),keydown:e=>this.onKeydown(e)}}render(){let e=this.provider;if(!e)return g;let t=e.account(),i=this.viewModel();return t?$t(i,e,t):kt(i,e)}},St=w("office-ui-cloud-files",()=>Tt,[dt]),Bt=`:host {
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
`,Te={thisDevice:"This device",places:"Places"},te="device",Se={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1},Dt=class extends C{static styles=x(Bt);static properties={providers:{attribute:!1},accept:{attribute:!1},labels:{attribute:!1},locale:{type:String},selected:{type:String}};constructor(){super(),this.providers=[],this.accept=void 0,this.labels={},this.locale=void 0,this.selected=te}get places(){let e=this.labels.thisDevice??Te.thisDevice;return[{id:te,label:e},...this.providers.map(t=>({id:t.id,label:t.label}))]}get place(){return this.places.some(e=>e.id===this.selected)?this.selected:te}choose(e,t=!1){e!==this.place&&(this.selected=e,this.fire("office-open-place-change",{place:e})),t&&this.updateComplete.then(()=>this.renderRoot.querySelector(`[data-place="${CSS.escape(e)}"]`)?.focus())}onKeydown(e){let{places:t}=this,i=t.findIndex(r=>r.id===this.place),o=e.key==="Home"?0:e.key==="End"?t.length-1:e.key in Se?(i+Se[e.key]+t.length)%t.length:-1;o<0||(e.preventDefault(),this.choose(t[o].id,!0))}render(){if(!this.providers.length)return u`<slot></slot>`;let e=this.place,t=this.providers.find(i=>i.id===e);return u`<div
				class="places"
				role="tablist"
				aria-label=${this.labels.places??Te.places}
				@keydown=${this.onKeydown}
				>${this.places.map(i=>u`<button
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
				>${t?u`<office-ui-cloud-files
								.providers=${[t]}
								.accept=${this.accept??["docx","xlsx","pptx","vsdx"]}
								.labels=${this.labels}
								.locale=${this.locale}
							></office-ui-cloud-files>`:g}<slot ?hidden=${t!==void 0}></slot
			></div>`}},no=w("office-ui-open-places",()=>Dt,[St]),Ft=`:host {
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
`,Ot={heading:"Connected services",description:"Link your storage to open and save files from every app.",notConnected:"Not connected",connect:"Connect",disconnect:"Disconnect",managed:"Managed by your organization",failed:"Could not update {provider}. Try again."},Lt=class extends C{static styles=x(Ft);static properties={providers:{attribute:!1},labels:{attribute:!1},headingLevel:{type:Number,attribute:"heading-level"},busy:{state:!0},failed:{state:!0}};subscriptions=[];constructor(){super(),this.providers=[],this.labels={},this.headingLevel=2,this.busy=null,this.failed=null}connectedCallback(){super.connectedCallback(),this.subscribe()}disconnectedCallback(){super.disconnectedCallback(),this.unsubscribe()}willUpdate(e){e.has("providers")&&this.isConnected&&this.subscribe()}label(e,t){let i=this.labels[e]??Ot[e];return t?i.replaceAll("{provider}",t.label):i}subscribe(){this.unsubscribe();for(let e of this.providers)this.subscriptions.push(e.subscribe?.(()=>this.requestUpdate())??(()=>{}))}unsubscribe(){for(let e of this.subscriptions.splice(0))e()}async toggle(e){let t=!e.account();this.busy=e.id,this.failed=null;try{t?await e.signIn():await e.signOut?.(),this.fire("office-connected-service-change",{providerId:e.id,connected:!!e.account()})}catch{this.failed=e.id}finally{this.busy=null,this.requestUpdate()}}row(e){let t=e.account(),i=this.busy===e.id,o=t?e.signOut?this.label("disconnect"):null:this.label("connect");return u`<li class="service" data-provider=${e.id}>
			<span class="badge" aria-hidden="true">${e.label.slice(0,1)}</span>
			<span class="details">
				<span class="name">${e.label}</span>
				<span class="account"
					>${t?`${t.name}${t.email&&t.email!==t.name?` (${t.email})`:""}`:this.label("notConnected")}</span
				>
				${this.failed===e.id?u`<span class="error" role="alert">${this.label("failed",e)}</span>`:g}
			</span>
			${o?u`<button
							type="button"
							class=${t?"secondary":"primary"}
							?disabled=${i}
							aria-busy=${i?"true":"false"}
							aria-label=${`${o} ${e.label}`}
							@click=${()=>{this.toggle(e)}}
						>
							${o}
						</button>`:u`<span class="managed">${this.label("managed")}</span>`}
		</li>`}render(){if(!this.providers.length)return g;let e=Math.min(6,Math.max(1,Math.round(this.headingLevel)||2));return u`<section aria-labelledby="heading">
			<div id="heading" class="heading" role="heading" aria-level=${e}
				>${this.label("heading")}</div
			>
			<p class="description">${this.label("description")}</p>
			<ul class="services">
				${this.providers.map(t=>this.row(t))}
			</ul>
		</section>`}},lo=w("office-ui-connected-services",()=>Lt),zt=`/* Tokens: --office-space-*, --office-color-swatch-gap, --office-border, --office-selected,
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
`,ie=10,Pt=class extends C{static styles=x(zt);static properties={themeColors:{attribute:!1},themeNames:{attribute:!1},palette:{attribute:!1},selectedTheme:{attribute:!1},variantLabel:{attribute:!1},extraColors:{attribute:!1},standardColors:{attribute:!1},recentColors:{attribute:!1},recentLabel:{attribute:!1},value:{type:String},label:{type:String},noneLabel:{attribute:"none-label",type:String},automaticLabel:{attribute:"automatic-label",type:String},moreLabel:{attribute:"more-label",type:String},themeHeading:{attribute:"theme-heading",type:String},standardHeading:{attribute:"standard-heading",type:String},recentHeading:{attribute:"recent-heading",type:String},disabled:T};constructor(){super(),this.themeColors=null,this.themeNames=null,this.variantLabel=null,this.palette=null,this.selectedTheme=null,this.extraColors=[],this.standardColors=X,this.recentColors=[],this.recentLabel=null,this.value=null,this.label=null,this.noneLabel=null,this.automaticLabel=null,this.moreLabel=null,this.themeHeading="Theme Colors",this.standardHeading="Standard Colors",this.recentHeading="Recent Colors",this.disabled=!1}focus(e){let t=this.items();(t.find(i=>i.getAttribute("aria-checked")==="true")??t[0])?.focus(e)}items(){return[...this.renderRoot.querySelectorAll("button:not(:disabled)")]}pick(e,t,i,o={}){m(this.disabled)||Z(this,"office-color-pick",{color:e,source:t,label:i,...o})}more(){m(this.disabled)||Z(this,"office-color-more",{})}onKey(e){let t=this.items(),i=t.indexOf(e.target);if(i<0)return;let o=f=>({row:Number(f.dataset.row),column:Number(f.dataset.column)}),r=o(t[i]),a=f=>t.filter(b=>o(b).row===f),n=[...new Set(t.map(f=>o(f).row))],l=f=>{let b=n[n.indexOf(r.row)+f];if(b!==void 0)return a(b).reduce((h,A)=>Math.abs(o(A).column-r.column)<Math.abs(o(h).column-r.column)?A:h)},c=e.key==="ArrowRight"?t[i+1]:e.key==="ArrowLeft"?t[i-1]:e.key==="ArrowDown"?l(1):e.key==="ArrowUp"?l(-1):e.key==="Home"?t[0]:e.key==="End"?t.at(-1):void 0;["ArrowRight","ArrowLeft","ArrowDown","ArrowUp","Home","End"].includes(e.key)&&(!c&&(e.key==="ArrowDown"||e.key==="ArrowUp")||(e.preventDefault(),e.stopPropagation(),c?.focus()))}willUpdate(){this.setAttribute("role","group"),this.setAttribute("aria-label",this.label??"Colors")}render(){let e=m(this.disabled),t=this.value?R(this.value)??this.value:null,i=this.selectedTheme,o=(p,k,y)=>i?k==="theme"&&y===i.column&&p.variant?.kind===i.variant?.kind&&p.variant?.percent===i.variant?.percent:t===p.hex,r=0,a=(p,k,y,W)=>u`<button
				type="button"
				class="command"
				data-command=${k}
				data-row=${r++}
				data-column="0"
				role=${y===void 0?"button":"menuitemradio"}
				aria-checked=${y===void 0?g:String(y)}
				?disabled=${e}
				@click=${W}
				>${p}</button
			>`,n=(p,k,y)=>u`<button
				type="button"
				class="swatch"
				role="menuitemradio"
				data-color=${p.hex}
				data-source=${k}
				data-row=${r}
				data-column=${y}
				title=${p.label}
				aria-label=${p.label}
				aria-checked=${String(o(p,k,y))}
				style=${`--swatch:${R(p.hex)??"transparent"}`}
				?disabled=${e}
				@click=${()=>this.pick(p.hex,k,p.label,k==="theme"?{theme:{column:y,...p.variant?{variant:p.variant}:{}}}:k==="extra"?{index:y}:{})}
			></button>`,l=(p,k,y=ie)=>{let W=u`<div class="cells" data-cells=${k} style=${`--_columns:${y}`}
				>${p.map((ue,Ye)=>ue?n(ue,k,Ye):u`<span></span>`)}</div
			>`;return r++,W},c=this.palette??ke(this.themeColors??void 0,this.themeNames??void 0),f=(this.extraColors??[]).slice(0,ie),b=this.palette?null:this.variantLabel,h=this.standardColors??X,A=p=>c.map(k=>{let y=k.variants[p];return y&&b?{...y,label:b(k.name,y.variant)}:y}),z=(this.recentColors??[]).map(p=>R(p)).filter(p=>!!p).slice(0,ie).map(p=>{let k=p.toUpperCase();return{hex:p,label:this.recentLabel?.(k)??k}}),V=this.automaticLabel,G=this.noneLabel,de=this.moreLabel;return u`<div class="grid" part="grid" @keydown=${this.onKey}
			>${V?a(V,"automatic",t==="automatic",()=>this.pick("automatic","automatic",V)):g}${G?a(G,"none",t==="none",()=>this.pick("none","none",G)):g}
			${c.length?u`<div class="heading">${this.themeHeading}</div>
							${l(c.map(p=>p.base),"theme",c.length)}
							<div class="variants"
								>${[0,1,2,3,4].map(p=>l(A(p),"theme",c.length))}</div
							>`:g}
			${f.length?l(f,"extra"):g}
			${h.length?u`<div class="heading">${this.standardHeading}</div> ${l(h,"standard")}`:g}
			${z.length?u`<div class="heading">${this.recentHeading}</div> ${l(z,"recent")}`:g}
			${de?a(de,"more",void 0,()=>this.more()):g}</div
		>`}},co=w("office-ui-color-grid",()=>Pt),It={x:0,y:0,label:"",items:[]};function F(e,t,i){let o=e.length;for(let r=1;r<=o;r+=1){let a=((t+i*r)%o+o)%o;if(!e[a]?.disabled)return a}return-1}function Mt(e,t,i){let o=i.toLowerCase(),r=[...o].every(n=>n===o[0]),a=r?o[0]:o;for(let n=r?1:0;n<=e.length;n+=1){let l=(t+n+e.length)%e.length,c=e[l];if(c&&!c.disabled&&c.label.trim().toLowerCase().startsWith(a??""))return l}return-1}function Be(e){let t=e.margin??8,i=e.viewportWidth-e.width-t,o=e.viewportHeight-e.height-t;return{left:Math.max(t,e.width>0?Math.min(e.x,i):e.x),top:Math.max(t,e.height>0?Math.min(e.y,o):e.y)}}var _t=`:host {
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
`,Rt="office-ui-menu-item:not([disabled]):not([hidden])",Nt=700,M=new WeakMap,Ut=(e,t)=>JSON.stringify(e)!==JSON.stringify(t),Ht=class extends C{static requestEvent="office-menu-request";static closeEvent="office-menu-close";static markerPattern=/^data-[a-z0-9-]+$/;static styles=x(_t);static properties={label:{type:String},open:{attribute:"data-open",...T}};model=It;controlled=!1;returnFocus=null;outside;active=-1;focused=!1;query="";queryTimer;markers=[];listening=!1;opener=null;constructor(){super(),this.label=null,this.open=!1,this.addEventListener("office-command",()=>this.close())}get panel(){return this.renderRoot.querySelector(".panel")}get rows(){return[...this.renderRoot.querySelectorAll(".item")]}config(){return this.constructor}connectedCallback(){let e=this.hasUpdated;this.controlled&&(this.opener=this.deepActive()),super.connectedCallback(),this.controlled&&e&&this.settle()}disconnectedCallback(){if(super.disconnectedCallback(),this.close(),!this.controlled)return;this.stopListening(),clearTimeout(this.queryTimer),this.focused=!1;let e=this.opener;this.opener=null;let t=this.ownerDocument.activeElement;e?.isConnected&&(!t||t===this.ownerDocument.body)&&e.focus({preventScroll:!0})}typeAhead(e,t,i){return this.query+=i,clearTimeout(this.queryTimer),this.queryTimer=setTimeout(()=>this.query="",Nt),Mt(e,t,this.query)}isTypeAhead(e){return e.key.length===1&&e.key!==" "&&!e.ctrlKey&&!e.metaKey&&!e.altKey}items(){return[...this.querySelectorAll(Rt)]}openAt(e,t,i=this.deepActive()){let o=this.ownerDocument,r=this.panel;if(!r)return;this.returnFocus=i,r.hasAttribute("popover")?this.open||r.showPopover?.():(this.outside??=c=>{c.composedPath().includes(this)||this.close()},o.addEventListener("pointerdown",this.outside,!0)),this.open=!0;let a=o.defaultView,{left:n,top:l}=Be({x:e,y:t,width:r.offsetWidth,height:r.offsetHeight,viewportWidth:a?.innerWidth??e,viewportHeight:a?.innerHeight??t,margin:4});r.style.left=`${Math.round(n)}px`,r.style.top=`${Math.round(l)}px`,this.items()[0]?.focus()}close(){if(!this.open)return;let e=this.panel;if(e?.hasAttribute("popover"))try{e.hidePopover?.()}catch{}this.closed(!0)}closed(e){this.open&&(this.open=!1,this.outside&&this.ownerDocument.removeEventListener("pointerdown",this.outside,!0),e&&this.returnFocus?.focus?.(),this.returnFocus=null)}onChildKey(e){let t=this.items(),i=t.findIndex(r=>r===e.target||r.contains(e.target)),o=r=>{e.preventDefault(),t[(r+t.length)%t.length]?.focus()};if(e.key==="ArrowDown")o(i+1);else if(e.key==="ArrowUp")o(i-1);else if(e.key==="Home")o(0);else if(e.key==="End")o(t.length-1);else if(e.key==="Escape"||e.key==="Tab")e.key==="Escape"&&e.preventDefault(),this.close();else if(this.isTypeAhead(e)){let r=t.map(n=>({label:n.getAttribute("label")??n.textContent??""})),a=this.typeAhead(r,i,e.key);a>=0&&o(a)}}get state(){return this.model}set state(e){let t=this.model;this.model=e,this.controlled||(this.controlled=!0,this.toggleAttribute("data-controlled",!0),this.isConnected&&(this.opener=this.deepActive())),Ut(e,t)&&this.requestUpdate("state",t)}deepActive(){let e=this.ownerDocument.activeElement;for(;e?.shadowRoot?.activeElement;)e=e.shadowRoot.activeElement;return e instanceof HTMLElement&&e!==this.ownerDocument.body?e:null}willUpdate(e){if(this.controlled&&e.has("state")){let{items:t,markers:i,zIndex:o}=this.model;this.toggleAttribute("hidden",t.length===0),this.applyMarkers(i??[]),this.hostWrite(()=>{o!==void 0?this.style.zIndex=String(o):this.style.removeProperty("z-index")});let r=t[this.active];this.active=r&&!r.disabled?this.active:F(t,-1,1)}}updated(e){this.controlled&&e.has("state")&&this.settle()}settle(){let{items:e,autoFocus:t}=this.model;if(e.length===0){this.stopListening(),this.focused=!1;return}this.isConnected&&(this.place(),this.listen(),!this.focused&&t!==!1?(this.focused=!0,this.focusRow(F(e,-1,1))):this.focused&&this.active>=0&&this.rows[this.active]?.focus({preventScroll:!0}))}applyMarkers(e){for(let i of this.markers)this.removeAttribute(i);let t=this.config().markerPattern;this.markers=e.filter(i=>t.test(i));for(let i of this.markers)this.setAttribute(i,"true")}place(){let e=this.ownerDocument.defaultView;this.style.left=`${this.model.x}px`,this.style.top=`${this.model.y}px`;let t=this.getBoundingClientRect(),{left:i,top:o}=Be({x:this.model.x,y:this.model.y,width:t.width,height:t.height,viewportWidth:e?.innerWidth??t.right,viewportHeight:e?.innerHeight??t.bottom});this.style.left=`${i}px`,this.style.top=`${o}px`}focusRow(e){if(e<0)return;this.active=e;let t=this.rows;t.forEach((i,o)=>i.tabIndex=o===e?0:-1),t[e]?.focus({preventScroll:!0})}onRowKey(e){let t=this.model.items,i=-2;e.key==="ArrowDown"?i=F(t,this.active,1):e.key==="ArrowUp"?i=F(t,this.active,-1):e.key==="Home"?i=F(t,-1,1):e.key==="End"?i=F(t,t.length,-1):this.isTypeAhead(e)&&(i=this.typeAhead(t,this.active,e.key)),i!==-2&&(e.preventDefault(),this.focusRow(i))}onRowOver(e){let t=e.target?.closest("button"),i=t?this.rows.indexOf(t):-1;i>=0&&!t?.disabled&&i!==this.active&&this.focusRow(i)}dismiss(e){this.fire(this.config().closeEvent,{reason:e})}onDocumentKey=e=>{M.get(this.ownerDocument)?.at(-1)===this&&(e.key==="Escape"?(e.preventDefault(),e.stopPropagation(),this.dismiss("escape")):e.key==="Tab"&&this.dismiss("tab"))};onDocumentPointer=e=>{e.composedPath().includes(this)||this.dismiss("outside")};listen(){if(this.listening)return;this.listening=!0;let e=this.ownerDocument;M.set(e,[...M.get(e)??[],this]),e.addEventListener("keydown",this.onDocumentKey,!0),e.addEventListener("pointerdown",this.onDocumentPointer,!0)}stopListening(){if(!this.listening)return;this.listening=!1;let e=this.ownerDocument;M.set(e,(M.get(e)??[]).filter(t=>t!==this)),e.removeEventListener("keydown",this.onDocumentKey,!0),e.removeEventListener("pointerdown",this.onDocumentPointer,!0)}row(e,t){let i=e.checked!==void 0;return u`<button
			type="button"
			class=${e.danger?"item danger":"item"}
			data-item-id=${e.id}
			title=${E(e.title)}
			aria-keyshortcuts=${E(e.shortcut)}
			role=${i?"menuitemcheckbox":"menuitem"}
			aria-checked=${E(i?String(e.checked):void 0)}
			aria-disabled=${E(e.disabled?"true":void 0)}
			tabindex=${t===this.active?0:-1}
			?disabled=${!!e.disabled}
			@click=${()=>this.fire(this.config().requestEvent,{id:e.id})}
			>${i?u`<span class="check" aria-hidden="true">${e.checked?"\u2713":""}</span>`:""}${e.icon?P(e.icon,"icon"):""}${e.label}${e.shortcut?u`<span class="shortcut" aria-hidden="true">${e.shortcut}</span>`:""}</button
		>`}rowTemplates(){let e=[],t,i=()=>{t&&(e.push(u`<div role="group" aria-label=${t.heading}>
					<div class="heading" aria-hidden="true">${t.heading}</div>${t.rows}</div
				>`),t=void 0)};return this.model.items.forEach((o,r)=>{(o.separatorBefore||o.heading)&&i(),o.separatorBefore&&e.push(u`<div class="separator" role="separator"></div>`),o.heading&&(t={heading:o.heading,rows:[]}),(t?t.rows:e).push(this.row(o,r))}),i(),e}render(){if(this.controlled)return u`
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
			`;let e=typeof HTMLElement.prototype.showPopover=="function";return u`
			<div
				class="panel"
				role="menu"
				aria-label=${this.label??"Context menu"}
				popover=${E(e?"auto":void 0)}
				?hidden=${!e&&!m(this.open)}
				@toggle=${t=>t.newState==="closed"&&this.closed(!1)}
				@keydown=${this.onChildKey}
			>
				<slot></slot>
			</div>
		`}},uo=w("office-ui-context-menu",()=>Ht),qt=`:host {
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
`,jt=class extends C{static requestEvent="office-paste-options-request";static dismissEvent="office-paste-options-dismiss";static testIdPrefix="office-paste-options";static styles=x(qt);model={left:0,top:0,options:[]};get state(){return this.model}set state(e){this.model=e,this.requestUpdate("state")}disarm;dismiss(){this.fire(this.constructor.dismissEvent,void 0)}connectedCallback(){super.connectedCallback();let e=this.ownerDocument.defaultView;if(!e)return;let t=o=>{let r=this.renderRoot.querySelector(".toolbar");r&&o.composedPath().includes(r)&&(!(o instanceof KeyboardEvent)||o.key!=="Escape")||this.dismiss()},i=e.setTimeout(()=>{e.addEventListener("pointerdown",t,!0),e.addEventListener("keydown",t,!0)},0);this.disarm=()=>{e.clearTimeout(i),e.removeEventListener("pointerdown",t,!0),e.removeEventListener("keydown",t,!0)}}disconnectedCallback(){super.disconnectedCallback(),this.disarm?.(),this.disarm=void 0}choose(e){this.fire(this.constructor.requestEvent,{format:e.id}),this.dismiss()}willUpdate(){let{left:e,top:t}=this.model;this.hostWrite(()=>{this.style.left=`calc(${e}px + ${Q("--office-space-1")})`,this.style.top=`calc(${t}px + ${Q("--office-space-1")})`})}render(){return u`
			<div
				class="toolbar"
				role="toolbar"
				tabindex="-1"
				aria-label=${this.model.label??"Paste Options"}
				@mousedown=${e=>e.stopPropagation()}
			>
				${ge(this.model.options,e=>e.id,e=>u`<button
							type="button"
							data-format=${e.id}
							title=${e.label}
							@click=${()=>this.choose(e)}
							>${e.label}</button
						>`)}
			</div>
		`}},fo=w("office-ui-paste-options",()=>jt),Kt=`:host {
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
`;function Vt(e){return Number.isFinite(e)?Math.min(100,Math.max(0,Math.round(e))):0}var Gt=class extends C{static cancelEvent="office-progress-cancel";static testIdPrefix="office-progress";static styles=x(Kt);model={open:!1,title:"",progress:0,status:""};wasOpen=!1;returnFocus=null;constructor(){super(),this.addEventListener("keydown",e=>this.onKey(e)),this.addEventListener("mousedown",e=>this.onPress(e))}get state(){return this.model}set state(e){this.model=e,this.requestUpdate("state")}get cancelButton(){return this.renderRoot.querySelector("button")}onKey(e){this.model.open&&(e.key==="Tab"||e.key==="Escape")&&(e.preventDefault(),e.stopPropagation(),this.cancelButton?.focus())}onPress(e){if(!this.model.open)return;let t=this.cancelButton;t&&e.composedPath().includes(t)||e.preventDefault()}cancel(){this.fire(this.constructor.cancelEvent,{})}willUpdate(){this.toggleAttribute("open",this.model.open)}updated(e){let t=this.model.open;if(t&&!this.wasOpen){let i=ye(this.ownerDocument);this.returnFocus=i&&i!==this.ownerDocument.body?i:null,this.cancelButton?.focus()}else if(!t&&this.wasOpen){let i=this.returnFocus;this.returnFocus=null,i?.focus?.()}this.wasOpen=t}render(){let{testIdPrefix:e}=this.constructor,t=this.model;if(!t.open)return u``;let i=Vt(t.progress);return u`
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
		`}},ho=w("office-ui-progress-dialog",()=>Gt),Wt=`/* Tokens: --office-checkbox-size, --office-radio-dot-size and their -touch variants. */
:host {
	display: inline-grid;
	box-sizing: border-box;
	width: var(--office-checkbox-size);
	height: var(--office-checkbox-size);
	flex: none;
	place-items: center;
	border: var(--office-border-width) solid var(--office-checkbox-border);
	border-radius: 50%;
	background: var(--office-checkbox-background);
	cursor: pointer;
	vertical-align: middle;
}
:host([checked]) {
	border-color: var(--office-checkbox-accent);
}
:host(:focus-visible) {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
:host([disabled]) {
	opacity: 0.5;
	cursor: not-allowed;
}
.dot {
	display: none;
	width: var(--office-radio-dot-size);
	height: var(--office-radio-dot-size);
	border-radius: 50%;
	background: var(--office-checkbox-accent);
}
:host([checked]) .dot {
	display: block;
}

@media (pointer: coarse), (max-width: 767px) {
	:host {
		width: var(--office-checkbox-size-touch);
		height: var(--office-checkbox-size-touch);
	}
	.dot {
		width: var(--office-radio-dot-size-touch);
		height: var(--office-radio-dot-size-touch);
	}
}
@media (forced-colors: active) {
	:host {
		border-color: CanvasText;
		background: Canvas;
		forced-color-adjust: auto;
	}
	:host([checked]) {
		border-color: Highlight;
	}
	.dot {
		background: Highlight;
	}
	:host([disabled]) {
		border-color: GrayText;
	}
	:host([disabled]) .dot {
		background: GrayText;
	}
	:host(:focus-visible) {
		outline-color: Highlight;
	}
}
`;function De(e,t){let i=e.name;return!i||!t?[e]:[...t.querySelectorAll(e.localName)].filter(o=>o.name===i&&o.form===e.form)}function qe(e,t){let i="";for(let o of e.childNodes)o!==t&&(o.nodeType===3?i+=o.textContent??"":o instanceof Element&&!o.localName.includes("-")&&!/^(select|input|textarea)$/u.test(o.localName)&&(i+=qe(o,t)));return i}function Fe(e){let t=e.filter(o=>!m(o.disabled)),i=t.find(o=>m(o.checked))??t[0];for(let o of e)o.tabIndex=o===i?0:-1}var Yt=class extends C{static formAssociated=!0;static styles=x(Wt);static properties={checked:T,disabled:T,value:we,name:{type:String,reflect:!0}};internals;defaultChecked=!1;scope=null;autoNamed=!1;constructor(){super(),this.checked=!1,this.disabled=!1,this.value="on",this.name="";try{this.internals=this.attachInternals()}catch{this.internals=void 0}this.addEventListener("click",e=>{m(this.disabled)?e.preventDefault():this.select(!0)}),this.addEventListener("keydown",e=>this.onKey(e)),this.addEventListener("focus",()=>this.syncName())}get form(){return this.internals?.form??null}connectedCallback(){this.defaultChecked=m(this.checked);let e=this.getRootNode();this.scope=e instanceof Document||e instanceof ShadowRoot?e:null,super.connectedCallback(),this.syncName()}disconnectedCallback(){super.disconnectedCallback(),this.scope&&Fe(De(this,this.scope).filter(e=>e!==this))}formResetCallback(){this.checked=this.defaultChecked}formDisabledCallback(e){this.disabled=e}select(e){m(this.checked)||(this.checked=!0,e&&(this.dispatchEvent(new Event("input",{bubbles:!0,composed:!0})),this.dispatchEvent(new Event("change",{bubbles:!0,composed:!0}))))}syncName(){if(this.hasAttribute("aria-labelledby")||this.hasAttribute("aria-label")&&!this.autoNamed)return;let e=this.closest("label")??this.internals?.labels?.[0],t=e?qe(e,this).replace(/\s+/gu," ").trim():"";t&&(this.autoNamed=!0,this.setAttribute("aria-label",t))}peers(){return De(this,this.scope??this.getRootNode())}onKey(e){if(m(this.disabled)||e.ctrlKey||e.metaKey||e.altKey)return;if(e.key===" "){e.preventDefault(),this.select(!0);return}let t=this.peers().filter(n=>!m(n.disabled)),i=t.indexOf(this),o=t.length-1,r=e.key==="ArrowRight"||e.key==="ArrowDown"?(i+1)%t.length:e.key==="ArrowLeft"||e.key==="ArrowUp"?(i+o)%t.length:e.key==="Home"?0:e.key==="End"?o:-1;if(r<0||i<0)return;e.preventDefault(),e.stopPropagation();let a=t[r];a.select(!0),a.focus()}willUpdate(){let e=m(this.checked),t=m(this.disabled);if(this.setAttribute("role","radio"),this.setAttribute("aria-checked",String(e)),this.setAttribute("aria-disabled",String(t)),this.internals?.setFormValue?.(e&&!t?this.value:null),this.isConnected){if(this.scope=this.getRootNode(),e)for(let i of this.peers())i!==this&&m(i.checked)&&(i.checked=!1);Fe(this.peers())}else this.setAttribute("tabindex",t?"-1":"0")}render(){return u`<span class="dot"></span>`}},po=w("office-ui-radio",()=>Yt),Jt=`:host {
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
`,Xt=class extends C{static requestEvent="office-read-only-request";static testIdPrefix="office-readonly";static styles=x(Jt);model={kind:null,message:""};get state(){return this.model}set state(e){this.model=e,this.requestUpdate("state")}promptWasOpen=!1;send(e){this.fire(this.constructor.requestEvent,e)}get input(){return this.renderRoot.querySelector("input")}onSubmit(e){e.preventDefault(),this.send({id:"submitPassword",password:this.input?.value??""})}willUpdate(){let{testIdPrefix:e}=this.constructor;this.setAttribute("data-testid",`${e}-banner`),this.model.kind?this.setAttribute("data-kind",this.model.kind):this.removeAttribute("data-kind")}updated(e){let t=this.model.passwordPromptOpen===!0;t&&!this.promptWasOpen?this.input?.focus():!t&&this.promptWasOpen&&this.input&&(this.input.value=""),this.promptWasOpen=t}render(){let{testIdPrefix:e}=this.constructor,t=this.model,i=t.labels??{},o=t.passwordPromptOpen===!0,r=t.passwordError??null;return u`
			<div class="banner" role="status" part="banner">
				${P("lock","icon")}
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
						aria-invalid=${String(r!==null)}
						aria-describedby=${E(r?"error":void 0)}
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
						?hidden=${r===null}
						>${r??""}</span
					>
				</form>
			</div>
		`}},bo=w("office-ui-read-only-banner",()=>Xt),Zt=`:host {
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
`,Qt=class extends C{static requestEvent="office-toggle";static idAttribute="command";static detailKey="command";static checkboxTag="office-ui-checkbox";static styles=x(Zt);static properties={label:{type:String},checked:T,disabled:T};static get observedAttributes(){return[...super.observedAttributes,"title","aria-description"]}constructor(){super(),this.label="",this.checked=!1,this.disabled=!1}attributeChangedCallback(e,t,i){super.attributeChangedCallback(e,t,i),(e==="title"||e==="aria-description")&&this.requestUpdate()}onLabelClick(e){e.preventDefault();let t=this.renderRoot.querySelector('[part="checkbox"]');e.target!==t&&t?.click()}onChange(e){e.stopPropagation();let t=e.target,i=t.checked;t.checked=m(this.checked);let{requestEvent:o,idAttribute:r,detailKey:a}=this.constructor,n=this.getAttribute(r);!m(this.disabled)&&n&&this.fire(o,{[a]:n,checked:i})}render(){let e=this.constructor.checkboxTag,t=ve(e);return me`
			<label @click=${this.onLabelClick}>
				<${t}
					part="checkbox"
					aria-label=${this.label}
					aria-description=${this.getAttribute("aria-description")??g}
					title=${this.getAttribute("title")??this.label}
					?checked=${m(this.checked)}
					?disabled=${m(this.disabled)}
					@input=${i=>i.stopPropagation()}
					@change=${this.onChange}
				></${t}
				>${this.label}</label
			>
		`}},go=w("office-ui-ribbon-toggle",()=>Qt,[$e]),ei=`/* Switch metrics are tokens so a host (a title bar) can size it: --office-switch-width, -height,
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
`,ti=class extends Ce{static styles=x(ei);semantics="switch";render(){return u`${this.renderCheck()}<span class="knob" part="knob"></span>`}},vo=w("office-ui-switch",()=>ti),ii=`:host {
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
`,oi=5,ri=class extends C{static requestEvent="office-toasts-request";static testIdPrefix="office-toast";static styles=x(ii);model={toasts:[]};get state(){return this.model}set state(e){this.model=e,this.requestUpdate("state")}willUpdate(e){let{testIdPrefix:t}=this.constructor;this.setAttribute("data-testid",`${t}s`),this.toggleAttribute("hidden",this.model.toasts.length===0)}render(){let{requestEvent:e,testIdPrefix:t}=this.constructor,i=this.model,o=i.toasts.slice(0,oi),r=(i.overflowCount??0)+i.toasts.length-o.length,a=i.labels??{};return u`
			<div>
				<div class="header">
					<span>${a.title??"Compatibility"}</span>
					<button
						type="button"
						class="dismiss-all"
						data-testid="${t}s-dismiss-all"
						@click=${()=>this.fire(e,{id:"dismissAll"})}
						>${a.dismissAll??"Dismiss all"}</button
					>
				</div>
				${o.map(n=>u`<div
							class="toast"
							role="status"
							data-testid=${t}
							data-code=${E(n.code)}
							data-severity=${n.severity}
						>
							${P(n.severity==="warning"?"warning":"info","icon")}
							<p class="message">${n.message}</p>
							<button
								type="button"
								data-testid="${t}-dismiss"
								aria-label=${a.dismiss??"Dismiss"}
								@click=${()=>this.fire(e,{id:"dismiss",toastId:n.id})}
								>${P("close","icon")}</button
							>
							${n.details?.length?u`<details data-testid="${t}-details">
											<summary>${a.details??"Details"}</summary>
											<ul>
												${n.details.map(l=>u`<li>${l}</li>`)}
											</ul>
										</details>`:""}
						</div>`)}
				${r>0?u`<p class="overflow">+${r}</p>`:""}
			</div>
		`}},mo=w("office-ui-toasts",()=>ri),v=(e,t,i)=>i?{...s(e,t),params:i}:s(e,t);function Oe(e){if(!e)return v("target.axis","Axis");if(e.kind==="ser")return v("target.depthAxis","Depth (Series) Axis");let t=e.kind==="val",i=e.vertical?"Vertical":"Horizontal",o=e.secondary?`secondary${i}`:i.toLowerCase(),r=`${e.secondary?"Secondary ":""}${i} (${t?"Value":"Category"}) Axis`;return v(`target.axis.${o}${t?"Value":"Category"}`,r)}function ai(e,t){switch(e.kind){case"plotArea":return v("target.plotArea","Plot Area");case"title":return v("target.title","Chart Title");case"legend":return v("target.legend","Legend");case"axis":return Oe(t.axis(e.axisIndex));case"majorGridlines":case"minorGridlines":{let i=e.kind==="majorGridlines";return{...v(i?"target.majorGridlines":"target.minorGridlines",i?"{{axis}} Major Gridlines":"{{axis}} Minor Gridlines"),paramTexts:{axis:Oe(t.axis(e.axisIndex))}}}case"series":return v("target.series",'Series "{{name}}"',{name:t.seriesName(e.seriesIndex)});case"dataLabels":return e.seriesIndex===void 0?v("target.dataLabels","Data Labels"):v("target.seriesDataLabels",'Series "{{name}}" Data Labels',{name:t.seriesName(e.seriesIndex)});default:return v("target.chartArea","Chart Area")}}function si(e){switch(e.kind){case"plotArea":return v("title.plotArea","Format Plot Area");case"title":return v("title.title","Format Chart Title");case"legend":return v("title.legend","Format Legend");case"axis":return v("title.axis","Format Axis");case"majorGridlines":return v("title.majorGridlines","Format Major Gridlines");case"minorGridlines":return v("title.minorGridlines","Format Minor Gridlines");case"series":return v("title.series","Format Data Series");case"dataLabels":return v("title.dataLabels","Format Data Labels");default:return v("title.chartArea","Format Chart Area")}}function ko(e,t){return e.map(i=>({key:fe(i),target:i,label:ai(i,t)}))}var ni={key:"chartArea",target:{kind:"chartArea"},label:v("target.chartArea","Chart Area")};function ne(e,t){let i=t.stops,o=[{id:`${e}.gradientType`,kind:"select",label:s("gradientType","Type"),value:t.type,choices:[d("linear","gradientType.linear","Linear"),d("radial","gradientType.radial","Radial")]},{id:`${e}.gradientStart`,kind:"color",label:s("gradientStart","Start color"),value:$(i[0]?.color,"#FFFFFF")},{id:`${e}.gradientEnd`,kind:"color",label:s("gradientEnd","End color"),value:$(i[i.length-1]?.color)}];return t.type==="linear"&&o.push({id:`${e}.gradientAngle`,kind:"number",label:s("angle","Angle"),value:Math.round(t.angle??0),min:0,max:359,step:1,unit:"\xB0"}),o}function li(e,t){return[{id:"fill.patternPreset",kind:"select",label:s("pattern","Pattern"),value:e.preset,choices:[...t]},{id:"fill.patternForeground",kind:"color",label:s("foreground","Foreground"),value:$(e.foreground)},{id:"fill.patternBackground",kind:"color",label:s("background","Background"),value:$(e.background,"#FFFFFF")}]}var yo="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAABoUlEQVR42j3S504CQRQF4Hn/19BojCUxMYiiomIBFKmCIh1sgL389sMxJpPZnXPvKXd2QyW70qlt37UOn0f5m/Jmq5L8HJcm/dN2dev25mA6yObSc+PeSa++E6vhvp2xvPUbu3atjmpozdIGGpyWhQwPHhYHBzU7zvB6l+3wOo3sJRpqgwQHYi+3Z93LFJSqAj0ZRIJoeL07Z/7n8DTMqT12j9vVzZjn/eFi1Nx/6BzpsKMRZt5vpIgG7F59Ow4QTY2I/z2toL3dF3DKp8t0NTAMylRRo7DEuuPccub35+GcaX08FqkEA+izWHGnhKAsAO14y/bB1R5cTyDjTI+7s0itSgIBrhUHAneN5IGBarOUiMMVMoscBCVGwmXIgyAnOXPW8msB9WtSbhTW+ZgEEyK0DCS18jGSLxPB0Kklncmz06Gbkr7I91I8XlICCsJ5NrTEatjcoZpI0KvmViVUjbdnEllm1wr1ackIKrpUo+aemgHscBeKz9wK8REHRTNWHFckO3L8ZZjQnf0av//P7B7PDxf+/2o1IA4HNEeiGij+AIB5gfnxhkAIAAAAAElFTkSuQmCC";function ci(e){let t=[{id:"fill.picture",kind:"file",label:s("pictureSource","Picture source"),accept:"image/png,image/jpeg,image/gif,image/bmp",button:s("insertPicture","Insert..."),value:!!(e?.src||e?.relId)}];return(e?.src||e?.relId)&&t.push({id:"fill.pictureTransparency",kind:"number",label:s("transparency","Transparency"),value:Math.round(e.transparency??0),min:0,max:100,step:1,unit:"%"},{id:"fill.pictureTile",kind:"checkbox",label:s("pictureTile","Tile picture as texture"),value:!!e.tile}),t}var je=[["linear","Linear"],["exp","Exponential"],["log","Logarithmic"],["poly","Polynomial"],["power","Power"],["movingAvg","Moving average"]],Ke=()=>je.map(([e,t])=>d(e,`trendline.${e}`,t)),le=(e,t,i,o,r,a)=>({id:e,kind:"number",label:s(t,i),value:o,min:r,max:a,step:1});function Le(e,t){let i=[{id:`${e}type`,kind:"select",label:s("trendline.type","Trendline"),value:t?.trendlineType??"none",choices:[d("none","marker.none","None"),...Ke()]}];if(!t)return i;let o=(r,a,n,l,c)=>le(`${e}${r}`,`trendline.${r}`,a,n,l,c);return t.trendlineType==="poly"&&i.push(o("order","Polynomial order",t.order??2,2,6)),t.trendlineType==="movingAvg"&&i.push(o("period","Period",t.period??2,2,1e5)),i.push(o("forward","Forecast forward",t.forward??0,0,1e5),o("backward","Forecast backward",t.backward??0,0,1e5)),t.trendlineType!=="movingAvg"&&i.push({id:`${e}equation`,kind:"checkbox",label:s("trendline.equation","Display equation"),value:t.displayEquation??!1},{id:`${e}rSquared`,kind:"checkbox",label:s("trendline.rSquared","Display R-squared"),value:t.displayRSquared??!1}),i}function di(e){let t=[{id:"trendlines",title:s("section.trendlines","Trendlines"),fields:Le("trendline.",e[0])}];return e.slice(1).forEach((i,o)=>t.push({id:`trendline-${o+1}`,title:{key:"chartFormat.section.trendlineN",fallback:"Trendline {{n}}",params:{n:o+2}},fields:Le(`trendline.${o+1}.`,i)})),e.length>0&&t[t.length-1].fields.push({id:"trendline.add",kind:"select",label:s("trendline.add","Add trendline"),value:"none",choices:[d("none","marker.none","None"),...Ke()]}),t}function ui(e,t,i,o){let r=String(o),a=je.some(([A])=>A===r);if(i==="trendline.add")return a?{op:"trendline",seriesIndex:t,index:e.length,edit:{type:r}}:null;let n=/^trendline\.(?:(\d+)\.)?(\w+)$/u.exec(i);if(!n)return null;let l=n[1]===void 0?0:Number(n[1]),c=n[2],f=A=>({op:"trendline",seriesIndex:t,index:l,edit:A}),b=e[l];if(c==="type")return r==="none"?b?f(null):null:a&&(b||l===e.length)?f({type:r}):null;if(!b)return null;if(c==="equation")return f({displayEquation:!!o});if(c==="rSquared")return f({displayRSquared:!!o});let h=o===""||typeof o=="boolean"?NaN:Number(o);return!["order","period","forward","backward"].includes(c)||!Number.isFinite(h)||h<0?null:f({[c]:h})}var Ve=[["fixedVal","Fixed value"],["percentage","Percentage"],["stdDev","Standard deviation"],["stdErr","Standard error"],["cust","Custom source"]],ze=(e,t)=>({id:`errorBars.${e}Values`,kind:"text",label:s(`errorBars.${e}Values`,e==="plus"?"Positive error value":"Negative error value"),value:he(t[e])});function fi(e){let t=e.errorBars,i=[{id:"errorBars.type",kind:"select",label:s("errorBars.amount","Error amount"),value:t?.valueType??"none",disabled:e.multipleErrorBars,choices:[d("none","marker.none","None"),...Ve.map(([r,a])=>d(r,r==="cust"?"errorBars.custom":`errorBars.${r}`,a))]}];t&&!e.multipleErrorBars&&(i.push({id:"errorBars.side",kind:"select",label:s("errorBars.direction","Error bar direction"),value:t.barType??"both",choices:[["both","Both"],["plus","Plus"],["minus","Minus"]].map(([r,a])=>d(r,`errorBars.${r}`,a))},{id:"errorBars.cap",kind:"checkbox",label:s("errorBars.cap","End caps"),value:!t.noEndCap}),t.valueType==="cust"?(t.barType!=="minus"&&i.push(ze("plus",t)),t.barType!=="plus"&&i.push(ze("minus",t))):t.valueType!=="stdErr"&&i.push(le("errorBars.value","errorBars.value","Error value",t.value??1,0,1e5)));let o=e.multipleErrorBars?s("analysis.multipleErrorBars","Ambiguous error bars are preserved and cannot be edited here."):t?.valueType==="cust"?e.resolveRange?e.workbookRanges?s("errorBars.customHint","Enter values such as 1, 2, 3 or a range such as Sheet1!$C$2:$C$4."):s("errorBars.customCachedHint","Enter values such as 1, 2, 3, or a range of cells this chart already plots."):s("errorBars.customValuesHint","Enter values such as 1, 2, 3."):void 0;return{id:"errorBars",title:s("section.errorBars","Error bars"),fields:i,...o?{note:o}:{}}}function hi(e){let t=[];e.marker&&t.push({id:"markers",title:s("section.markers","Markers"),fields:[{id:"marker.symbol",kind:"select",label:s("marker.symbol","Marker"),value:e.marker.symbol??"auto",choices:Y.map(o=>d(o,`marker.${o}`,o))},le("marker.size","marker.size","Marker size",e.marker.size??5,2,72)]});let i=e.analysis;return i&&(i.trendlines&&t.push(...di(i.trendlines)),t.push(fi(i))),t}var U=e=>J("1",{pointCount:e});function wo(e,t,i,o){if(!/^(marker|trendline|errorBars)\./u.test(i))return;if(!e||t.kind!=="series")return null;let r=t.seriesIndex,a=String(o),n=o===""||typeof o=="boolean"?NaN:Number(o);if(i.startsWith("marker."))return e.marker?i==="marker.symbol"?Y.some(h=>h===a)?{op:"marker",seriesIndex:r,edit:{symbol:a}}:null:i==="marker.size"&&Number.isInteger(n)&&n>=2&&n<=72?{op:"marker",seriesIndex:r,edit:{size:n}}:null:null;let l=e.analysis;if(!l)return null;if(i.startsWith("trendline."))return ui(l.trendlines??[],r,i,o);if(l.multipleErrorBars)return null;let c=h=>({op:"errorBars",seriesIndex:r,direction:"y",edit:h}),f=l.errorBars,b=l.pointCount??1;if(i==="errorBars.type")return a==="none"?f?c(null):null:Ve.some(([h])=>h===a)?a==="cust"?f?.valueType==="cust"?null:c({valueType:"cust",plus:U(b),minus:U(b)}):c({valueType:a}):null;if(!f)return null;if(i==="errorBars.cap")return c({noEndCap:!o});if(i==="errorBars.side"){if(!["both","plus","minus"].includes(a))return null;let h={barType:a};return f.valueType==="cust"&&(a!=="minus"&&!f.plus&&(h.plus=U(b)),a!=="plus"&&!f.minus&&(h.minus=U(b))),c(h)}if(i==="errorBars.plusValues"||i==="errorBars.minusValues"){if(f.valueType!=="cust")return null;let h=J(a,{pointCount:b,...l.resolveRange?{resolveRange:l.resolveRange}:{}});return h?c(i==="errorBars.plusValues"?{plus:h}:{minus:h}):null}return i==="errorBars.value"&&Number.isFinite(n)&&n>=0?c({value:n}):null}var pi=[["solid","Solid"],["sysDot","Round Dot"],["sysDash","Square Dot"],["dash","Dash"],["dashDot","Dash Dot"],["lgDash","Long Dash"],["lgDashDot","Long Dash Dot"],["lgDashDotDot","Long Dash Dot Dot"]],bi=[["sng","Single"],["dbl","Double"],["thickThin","Thick Thin"],["thinThick","Thin Thick"],["tri","Triple"]],gi=[["flat","Flat"],["sq","Square"],["rnd","Round"]],vi=[["round","Round"],["bevel","Bevel"],["miter","Miter"]],Pe=[["none","None"],["arrow","Open Arrow"],["triangle","Arrow"],["stealth","Stealth Arrow"],["diamond","Diamond Arrow"],["oval","Oval Arrow"]],O=(e,t)=>t.map(([i,o])=>d(i,`${e}.${i}`,o));function mi(e,t){if(!e.support.fill)return;if(t.slots?.fill)return{id:"fill",title:s("section.fill","Fill"),fields:[],slot:t.slots.fill};let i=e.fill.kind,o=t.patternPresets??[],r=e.support,a={id:"fill",title:s("section.fill","Fill"),fields:[{id:"fill.kind",kind:"radio",label:s("section.fill","Fill"),value:i,choices:[d("none","fill.none","No fill"),d("solid","fill.solid","Solid fill"),...r.gradient?[d("gradient","fill.gradient","Gradient fill")]:[],...r.picture?[d("picture","fill.picture","Picture or texture fill")]:[],...r.pattern&&o.length>0?[d("pattern","fill.pattern","Pattern fill")]:[],d("automatic","fill.automatic","Automatic")]}]};return i==="solid"?a.fields.push({id:"fill.color",kind:"color",label:s("color","Color"),value:$(e.fill.color)},{id:"fill.transparency",kind:"number",label:s("transparency","Transparency"),value:se(e.fill.transparency),min:0,max:100,step:1,unit:"%"}):i==="gradient"&&e.fill.gradient?a.fields.push(...ne("fill",e.fill.gradient)):i==="pattern"&&e.fill.pattern?a.fields.push(...li(e.fill.pattern,o)):i==="picture"&&a.fields.push(...ci(e.fill.picture)),a}function ki(e,t){let i=!e.support.fill,o=e.line,r=e.support.lineDetails!==!1,a={id:"line",title:i?s("section.line","Line"):s("section.border","Border"),fields:[{id:"line.kind",kind:"radio",label:i?s("section.line","Line"):s("section.border","Border"),value:o.kind,choices:[d("none","line.none","No line"),d("solid","line.solid","Solid line"),...r?[d("gradient","line.gradient","Gradient line")]:[],d("automatic","fill.automatic","Automatic")]}]};return o.kind==="none"||(o.kind==="solid"?a.fields.push({id:"line.color",kind:"color",label:s("color","Color"),value:$(o.color)},{id:"line.transparency",kind:"number",label:s("transparency","Transparency"),value:se(o.transparency),min:0,max:100,step:1,unit:"%"}):o.kind==="gradient"&&o.gradient&&a.fields.push(...ne("line",o.gradient)),a.fields.push({id:"line.width",kind:"number",label:s("width","Width"),value:o.width??"",min:0,max:1584,step:.25,unit:"pt",auto:!0}),r&&a.fields.push({id:"line.compound",kind:"select",label:s("compound","Compound type"),value:o.compound??"sng",choices:O("compound",bi)}),a.fields.push({id:"line.dash",kind:"select",label:s("dash","Dash type"),value:o.dash??"solid",choices:O("dash",pi)},{id:"line.cap",kind:"select",label:s("cap","Cap type"),value:o.cap??"flat",choices:O("cap",gi)}),!r)||(a.fields.push({id:"line.join",kind:"select",label:s("join","Join type"),value:o.join??"round",choices:O("join",vi)}),(i||t.kind==="axis")&&a.fields.push({id:"line.beginArrow",kind:"select",label:s("beginArrow","Begin Arrow type"),value:o.beginArrow??"none",choices:O("arrow",Pe)},{id:"line.endArrow",kind:"select",label:s("endArrow","End Arrow type"),value:o.endArrow??"none",choices:O("arrow",Pe)})),a}function yi(e,t,i={}){let o=mi(e,i),r=e.support.line===!1?[]:[ki(e,t)];return[...o?[o]:[],...r]}var H=(e,t,i,o,r={})=>({id:e,kind:"number",label:s(t,i),value:o??"",auto:!0,...r}),wi=[["none","None"],["in","Inside"],["out","Outside"],["cross","Cross"]],Ie=()=>wi.map(([e,t])=>d(e,`tick.${e}`,t));function xi(e){let t=e.kind==="val"||e.kind==="date",i=[];if(e.title!==void 0&&i.push({id:"axis.title",kind:"text",label:s("axis.title","Axis title"),value:e.title}),e.timeUnitsEditable)for(let[r,a]of[["baseTimeUnit","Base unit"],["majorTimeUnit","Major time unit"],["minorTimeUnit","Minor time unit"]])i.push({id:`axis.${r}`,kind:"select",label:s(`axis.${r}`,a),value:e[r]??"",choices:[d("","automatic","Auto"),d("days","axis.days","Days"),d("months","axis.months","Months"),d("years","axis.years","Years")]});t&&i.push(H("axis.min","minimum","Minimum",e.min),H("axis.max","maximum","Maximum",e.max),H("axis.majorUnit","majorUnit","Major unit",e.majorUnit,{min:0}),H("axis.minorUnit","minorUnit","Minor unit",e.minorUnit,{min:0}));let o=e.crossesAt!==void 0?"value":e.crosses??"autoZero";return i.push({id:"axis.crosses",kind:"select",label:t?s("crossesValue","Horizontal axis crosses"):s("crossesCategory","Vertical axis crosses"),value:o,choices:[d("autoZero","crosses.auto","Automatic"),d("min","crosses.min","At minimum"),d("max","crosses.max","At maximum"),d("value","crosses.value","At value")]}),o==="value"&&i.push({id:"axis.crossesAt",kind:"number",label:s("crossesAt","Axis value"),value:e.crossesAt??0}),e.kind==="val"&&(i.push({id:"axis.displayUnits",kind:"select",label:s("displayUnits","Display units"),value:e.displayUnits??"none",choices:[d("none","units.none","None"),d("hundreds","units.hundreds","Hundreds"),d("thousands","units.thousands","Thousands"),d("tenThousands","units.tenThousands","Ten Thousands"),d("hundredThousands","units.hundredThousands","Hundred Thousands"),d("millions","units.millions","Millions"),d("tenMillions","units.tenMillions","Ten Millions"),d("hundredMillions","units.hundredMillions","Hundred Millions"),d("billions","units.billions","Billions"),d("trillions","units.trillions","Trillions")]},{id:"axis.logScale",kind:"checkbox",label:s("logScale","Logarithmic scale"),value:!!e.logScale}),e.logScale&&i.push({id:"axis.logBase",kind:"number",label:s("logBase","Base"),value:e.logBase??10,min:2,max:1e3,step:1})),i.push({id:"axis.reverseOrder",kind:"checkbox",label:t?s("reverseValues","Values in reverse order"):s("reverseCategories","Categories in reverse order"),value:e.reverse}),[{id:"axisOptions",title:s("section.axisOptions","Axis Options"),fields:i},{id:"tickMarks",title:s("section.tickMarks","Tick Marks"),fields:[{id:"axis.majorTickMark",kind:"select",label:s("majorTick","Major type"),value:e.majorTickMark??"out",choices:Ie()},{id:"axis.minorTickMark",kind:"select",label:s("minorTick","Minor type"),value:e.minorTickMark??"none",choices:Ie()}]},{id:"labels",title:s("section.labels","Labels"),fields:[{id:"axis.tickLabelPosition",kind:"select",label:s("labelPosition","Label Position"),value:e.tickLabelPosition??"nextTo",choices:[d("nextTo","labelPos.nextTo","Next to Axis"),d("high","labelPos.high","High"),d("low","labelPos.low","Low"),d("none","labelPos.none","None")]}]},{id:"number",title:s("section.number","Number"),fields:[{id:"axis.numberFormat",kind:"text",label:s("formatCode","Format Code"),value:e.numberFormat??""},...e.numberFormatSourceLinked===void 0?[]:[{id:"axis.numberFormatSourceLinked",kind:"checkbox",label:s("axis.linkedFormat","Linked to source"),value:e.numberFormatSourceLinked}]]}]}var _=(e,t,i,o,r,a,n="%",l=!1)=>({id:e,kind:"number",label:s(t,i),value:o,min:r,max:a,step:1,unit:n,...l?{slider:l}:{}});function Ci(e){let t=e.chartType,i=!!e.sliders,o=[];e.secondaryAxis!==void 0&&o.push({id:"series.axis",kind:"radio",label:s("plotSeriesOn","Plot Series On"),value:e.secondaryAxis?"secondary":"primary",choices:[d("primary","axis.primary","Primary Axis"),d("secondary","axis.secondary","Secondary Axis")]}),t==="bar"||t==="bar3D"?(t==="bar"&&o.push(_("series.overlap","seriesOverlap","Series Overlap",e.overlap??0,-100,100,"%",i)),o.push(_("series.gapWidth","gapWidth","Gap Width",e.gapWidth??150,0,500,"%",i))):t==="pie"||t==="pie3D"||t==="doughnut"?(o.push(_("series.firstSliceAngle","firstSliceAngle","Angle of first slice",e.firstSliceAngle??0,0,360,"\xB0")),t==="doughnut"&&o.push(_("series.holeSize","holeSize","Doughnut Hole Size",e.holeSize??50,10,90))):t==="ofPie"&&o.push(_("series.gapWidth","gapWidth","Gap Width",e.gapWidth??100,0,500));let r={id:"seriesOptions",title:s("section.seriesOptions","Series Options"),fields:o};return o.length===0&&(r.note=s("noSeriesOptions","This chart type has no series spacing options")),[r]}function $i(e){let t=[{id:"legend.position",kind:"radio",label:s("legendPosition","Legend Position"),value:e.position??"r",choices:[d("t","legendPos.top","Top"),d("b","legendPos.bottom","Bottom"),d("l","legendPos.left","Left"),d("r","legendPos.right","Right"),d("tr","legendPos.topRight","Top Right")]}];return e.overlaySupported!==!1&&t.push({id:"legend.noOverlap",kind:"checkbox",label:s("legendNoOverlap","Show the legend without overlapping the chart"),value:e.overlay===!1}),[{id:"legendOptions",title:s("section.legendOptions","Legend Options"),fields:t}]}function Ai(e){return e==="pie"||e==="pie3D"||e==="ofPie"?[["ctr","center","Center"],["inEnd","insideEnd","Inside End"],["outEnd","outsideEnd","Outside End"],["bestFit","bestFit","Best Fit"]]:e==="bar"?[["ctr","center","Center"],["inEnd","insideEnd","Inside End"],["inBase","insideBase","Inside Base"],["outEnd","outsideEnd","Outside End"]]:e==="line"||e==="scatter"||e==="bubble"?[["ctr","center","Center"],["l","left","Left"],["r","right","Right"],["t","above","Above"],["b","below","Below"]]:[]}function Ei(e){let t=(l,c,f,b)=>({id:l,kind:"checkbox",label:s(c,f),value:!!b}),i=[t("labels.showSeriesName","labelSeriesName","Series Name",e.showSeriesName),t("labels.showCategory","labelCategoryName","Category Name",e.showCategory),t("labels.showValue","labelValue","Value",e.showValue)],o=e.chartType;(o==="pie"||o==="pie3D"||o==="doughnut"||o==="ofPie")&&i.push(t("labels.showPercent","labelPercentage","Percentage",e.showPercent)),i.push(t("labels.showLegendKey","labelLegendKey","Legend key",e.showLegendKey));let r=e.positions,a=Ai(o).filter(([l])=>r===void 0||r.includes(l));a.length>0&&i.push({id:"labels.position",kind:"radio",label:s("labelPosition","Label Position"),value:e.position??"",choices:a.map(([l,c,f])=>d(l,`dataLabelPos.${c}`,f))});let n=e.seriesScoped?s("labelsOneSeries","Label options apply to this series only"):s("labelsAllSeries","Label options apply to every series");return[{id:"labelOptions",title:s("section.labelOptions","Label Options"),fields:i,note:n}]}function Ge(e,t){switch(t.kind){case"series":{let i=e.seriesOptions?.(t.seriesIndex);return i&&[...Ci(i),...hi(i)]}case"axis":{let i=e.axisOptions?.(t.axisIndex);return i&&xi(i)}case"legend":{let i=e.legendOptions?.();return i&&$i(i)}case"dataLabels":{let i=e.labelOptions?.(t.seriesIndex);return i&&Ei(i)}default:return}}function Ti(){return[{id:"textFill",label:s("tab.textFill","Text Fill & Outline")},{id:"textEffects",label:s("tab.textEffects","Text Effects")},{id:"textBox",label:s("tab.textBox","Textbox")}]}var Me=(e,t)=>({id:e,kind:"number",label:s("transparency","Transparency"),value:se(t),min:0,max:100,step:1,unit:"%"});function Si(e){let t=e.fill??{kind:"automatic"},i={id:"textFill",title:s("section.textFill","Text Fill"),fields:[{id:"text.fill.kind",kind:"radio",label:s("section.textFill","Text Fill"),value:t.kind,choices:[d("none","fill.none","No fill"),d("solid","fill.solid","Solid fill"),d("gradient","fill.gradient","Gradient fill"),d("automatic","fill.automatic","Automatic")]}]};t.kind==="solid"?i.fields.push({id:"text.fill.color",kind:"color",label:s("color","Color"),value:$(t.color)},Me("text.fill.transparency",t.transparency)):t.kind==="gradient"&&t.gradient&&i.fields.push(...ne("text.fill",t.gradient));let o=e.outline??{kind:"automatic"},r={id:"textOutline",title:s("section.textOutline","Text Outline"),fields:[{id:"text.outline.kind",kind:"radio",label:s("section.textOutline","Text Outline"),value:o.kind,choices:[d("none","line.none","No line"),d("solid","line.solid","Solid line"),d("automatic","fill.automatic","Automatic")]}]};return o.kind==="solid"&&r.fields.push({id:"text.outline.color",kind:"color",label:s("color","Color"),value:$(o.color)},Me("text.outline.transparency",o.transparency),{id:"text.outline.width",kind:"number",label:s("width","Width"),value:o.width??.75,min:0,max:1584,step:.25,unit:"pt"}),[i,r]}function Bi(e){return{id:"textBox",title:s("section.textBox","Text Box"),fields:[{id:"text.anchor",kind:"select",label:s("verticalAlignment","Vertical alignment"),value:e.anchor??"ctr",choices:[d("t","anchor.top","Top"),d("ctr","anchor.middle","Middle"),d("b","anchor.bottom","Bottom")]},{id:"text.direction",kind:"select",label:s("textDirection","Text direction"),value:e.direction??"horz",choices:[d("horz","direction.horizontal","Horizontal"),d("vert","direction.rotate90","Rotate all text 90\xB0"),d("vert270","direction.rotate270","Rotate all text 270\xB0"),d("wordArtVert","direction.stacked","Stacked")]},{id:"text.rotation",kind:"number",label:s("customAngle","Custom angle"),value:e.rotation??"",min:-90,max:90,step:1,unit:"\xB0",auto:!0}]}}function Di(e,t){return t==="textEffects"?[Ne("text.",e.effects?.shadow),Ue("text.",e.effects?.glow)]:t==="textBox"?[Bi(e)]:Si(e)}function Fi(e,t){return(t?e?.targets.find(i=>i.key===t):void 0)??(t?e?.resolve?.(t):void 0)??e?.targets[0]??ni}var ae=e=>e.support.text&&e.text!==void 0,We=e=>e.support.effects!==!1&&e.effects!==void 0;function Oi(e){switch(e.kind){case"series":return s("tab.seriesOptions","Series Options");case"axis":return s("tab.axisOptions","Axis Options");case"legend":return s("tab.legendOptions","Legend Options");default:return s("tab.labelOptions","Label Options")}}function Li(e,t,i="chart"){let o=e.element(t);if(i==="text"&&ae(o))return Ti();let r=[{id:"fillLine",label:s("tab.fillLine","Fill & Line")}];return We(o)&&r.push({id:"effects",label:s("tab.effects","Effects")}),Ge(e,t)&&r.push({id:"options",label:Oi(t)}),r}function _e(e,t,i,o){switch(o){case"textFill":case"textEffects":case"textBox":return i.text?Di(i.text,o):[];case"effects":return We(i)?ot(i):[];case"options":return Ge(e,t)??[];default:return yi(i,t,e)}}function xo(e,t,i="fillLine",o="chart"){let r=Fi(e,t),a=e.element(r.target),n=o==="text"&&ae(a)?"text":"chart",l=Li(e,r.target,n),c=l.some(h=>h.id===i)?i:l[0].id,f=!!e.flat&&n==="chart",b=f?l.flatMap(h=>_e(e,r.target,a,h.id)):_e(e,r.target,a,c);return{title:si(r.target),targetKey:r.key,target:r.target,targets:[...e.targets],picker:e.picker??s("chartOptions","Chart Options"),tabs:f?[]:l,activeTab:f?"fillLine":c,sections:b,mode:n,textOptions:ae(a)}}var L={uploadingStart:"Saving\u2026",uploading:"Saving\u2026 {percent}%",checking:"Checking for changes\u2026",downloading:"Getting the latest version\u2026 {percent}%",downloadingUnknown:"Getting the latest version\u2026",merging:"Combining edits\u2026"},Re=(e,t)=>String(Math.max(0,Math.min(100,Math.round(e/t*100))));function Co(e,t=i=>i){switch(e.phase){case"uploading":return e.loaded>0&&e.total>0?t(L.uploading).replace("{percent}",Re(e.loaded,e.total)):t(L.uploadingStart);case"checking":return t(L.checking);case"downloading":return e.total?t(L.downloading).replace("{percent}",Re(e.loaded,e.total)):t(L.downloadingUnknown);case"merging":return t(L.merging)}}function $o(e,t){return!e||e.phase!==t.phase?!0:(t.phase==="uploading"||t.phase==="downloading")&&(e.phase==="uploading"||e.phase==="downloading")&&t.total&&e.total?Math.floor(t.loaded/t.total*10)!==Math.floor(e.loaded/e.total*10):!1}var zi=["en","fr","de","es","zh-CN","ja","ko"];function Pi(e){return/^zh(?:[-_]|$)/iu.test(e??"")?"zh-CN":pe(e,zi,"en")}var Ii={en:{securityTitle:"Macro Settings",securityOn:"Disable VBA macros with notification: a file opens with its macros disabled, and they run only after you select Enable Content on its message bar. Enabling lasts until the file is closed. This app sets this; it cannot be changed here.",securityOff:"Disable VBA macros without notification: this app has turned macros off."},fr:{securityTitle:"Param\xE8tres des macros",securityOn:"D\xE9sactiver les macros VBA avec notification : un fichier s'ouvre avec ses macros d\xE9sactiv\xE9es, qui ne s'ex\xE9cutent qu'apr\xE8s avoir s\xE9lectionn\xE9 Activer le contenu dans sa barre de messages. L'activation dure jusqu'\xE0 la fermeture du fichier. Ce param\xE8tre est fix\xE9 par cette application et ne peut pas \xEAtre modifi\xE9 ici.",securityOff:"D\xE9sactiver les macros VBA sans notification : cette application a d\xE9sactiv\xE9 les macros."},de:{securityTitle:"Makroeinstellungen",securityOn:"VBA-Makros mit Benachrichtigung deaktivieren: Eine Datei wird mit deaktivierten Makros ge\xF6ffnet; sie werden erst ausgef\xFChrt, nachdem Sie in der Meldungsleiste \u201EInhalt aktivieren\u201C gew\xE4hlt haben. Die Aktivierung gilt, bis die Datei geschlossen wird. Diese App legt die Einstellung fest; sie kann hier nicht ge\xE4ndert werden.",securityOff:"VBA-Makros ohne Benachrichtigung deaktivieren: Diese App hat Makros ausgeschaltet."},es:{securityTitle:"Configuraci\xF3n de macros",securityOn:"Deshabilitar macros de VBA con notificaci\xF3n: un archivo se abre con sus macros deshabilitadas, que solo se ejecutan despu\xE9s de seleccionar Habilitar contenido en su barra de mensajes. La habilitaci\xF3n dura hasta que se cierra el archivo. Esta aplicaci\xF3n fija esta opci\xF3n; no se puede cambiar aqu\xED.",securityOff:"Deshabilitar macros de VBA sin notificaci\xF3n: esta aplicaci\xF3n ha desactivado las macros."},"zh-CN":{securityTitle:"\u5B8F\u8BBE\u7F6E",securityOn:"\u7981\u7528 VBA \u5B8F,\u5E76\u53D1\u51FA\u901A\u77E5:\u6587\u4EF6\u6253\u5F00\u65F6\u5176\u5B8F\u5904\u4E8E\u7981\u7528\u72B6\u6001,\u53EA\u6709\u5728\u6D88\u606F\u680F\u4E2D\u9009\u62E9\u201C\u542F\u7528\u5185\u5BB9\u201D\u540E\u624D\u4F1A\u8FD0\u884C\u3002\u542F\u7528\u72B6\u6001\u6301\u7EED\u5230\u6587\u4EF6\u5173\u95ED\u4E3A\u6B62\u3002\u6B64\u8BBE\u7F6E\u7531\u6B64\u5E94\u7528\u51B3\u5B9A,\u65E0\u6CD5\u5728\u6B64\u5904\u66F4\u6539\u3002",securityOff:"\u7981\u7528 VBA \u5B8F,\u4E14\u4E0D\u901A\u77E5:\u6B64\u5E94\u7528\u5DF2\u5173\u95ED\u5B8F\u3002"},ja:{securityTitle:"\u30DE\u30AF\u30ED\u306E\u8A2D\u5B9A",securityOn:"\u8B66\u544A\u3057\u3066 VBA \u30DE\u30AF\u30ED\u3092\u7121\u52B9\u306B\u3059\u308B: \u30D5\u30A1\u30A4\u30EB\u306F\u30DE\u30AF\u30ED\u304C\u7121\u52B9\u306A\u72B6\u614B\u3067\u958B\u304D\u3001\u30E1\u30C3\u30BB\u30FC\u30B8 \u30D0\u30FC\u3067 [\u30B3\u30F3\u30C6\u30F3\u30C4\u306E\u6709\u52B9\u5316] \u3092\u9078\u629E\u3057\u305F\u5F8C\u306B\u306E\u307F\u5B9F\u884C\u3055\u308C\u307E\u3059\u3002\u6709\u52B9\u5316\u306F\u30D5\u30A1\u30A4\u30EB\u3092\u9589\u3058\u308B\u307E\u3067\u7D9A\u304D\u307E\u3059\u3002\u3053\u306E\u8A2D\u5B9A\u306F\u3053\u306E\u30A2\u30D7\u30EA\u304C\u6C7A\u3081\u3066\u304A\u308A\u3001\u3053\u3053\u3067\u306F\u5909\u66F4\u3067\u304D\u307E\u305B\u3093\u3002",securityOff:"\u8B66\u544A\u305B\u305A\u306B VBA \u30DE\u30AF\u30ED\u3092\u7121\u52B9\u306B\u3059\u308B: \u3053\u306E\u30A2\u30D7\u30EA\u306F\u30DE\u30AF\u30ED\u3092\u30AA\u30D5\u306B\u3057\u3066\u3044\u307E\u3059\u3002"},ko:{securityTitle:"\uB9E4\uD06C\uB85C \uC124\uC815",securityOn:"\uC54C\uB9BC\uC774 \uD3EC\uD568\uB41C VBA \uB9E4\uD06C\uB85C \uC0AC\uC6A9 \uC548 \uD568: \uD30C\uC77C\uC740 \uB9E4\uD06C\uB85C\uAC00 \uAEBC\uC9C4 \uC0C1\uD0DC\uB85C \uC5F4\uB9AC\uBA70 \uBA54\uC2DC\uC9C0 \uD45C\uC2DC\uC904\uC5D0\uC11C [\uCF58\uD150\uCE20 \uC0AC\uC6A9]\uC744 \uC120\uD0DD\uD55C \uD6C4\uC5D0\uB9CC \uC2E4\uD589\uB429\uB2C8\uB2E4. \uC0AC\uC6A9 \uC0C1\uD0DC\uB294 \uD30C\uC77C\uC744 \uB2EB\uC744 \uB54C\uAE4C\uC9C0 \uC720\uC9C0\uB429\uB2C8\uB2E4. \uC774 \uC124\uC815\uC740 \uC774 \uC571\uC774 \uC815\uD558\uBA70 \uC5EC\uAE30\uC11C \uBC14\uAFC0 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.",securityOff:"\uC54C\uB9BC \uC5C6\uC774 VBA \uB9E4\uD06C\uB85C \uC0AC\uC6A9 \uC548 \uD568: \uC774 \uC571\uC774 \uB9E4\uD06C\uB85C\uB97C \uAED0\uC2B5\uB2C8\uB2E4."}};function Ao(e){return Ii[Pi(e)]}var Mi=[".ttf",".otf",".woff",".woff2"],Uo=[...Mi,"font/ttf","font/otf","font/woff","font/woff2"].join(","),_i=[[/thin|hairline/iu,"100"],[/extralight|ultralight/iu,"200"],[/light/iu,"300"],[/medium/iu,"500"],[/semibold|demibold/iu,"600"],[/extrabold|ultrabold/iu,"800"],[/black|heavy/iu,"900"],[/bold/iu,"700"]],Ri=["extralight","ultralight","extrabold","ultrabold","semibold","demibold","hairline","oblique","regular","italic","medium","normal","light","black","heavy","bold","book","thin"];function Ni(e){let t=e.length;for(;t>0;){let i=e[t-1];if(i!=="-"&&i!=="_"&&!/\s/u.test(i))break;t-=1}return e.slice(0,t)}function Ui(e){for(let t of Ri)if(e.length>=t.length&&e.slice(e.length-t.length).toLowerCase()===t)return e.slice(0,e.length-t.length);return e}function Hi(e){let t=e.replace(/\.[^.]+$/u,""),i=/(?:italic|oblique)(?![a-z])/iu.test(t),o="400";for(let[n,l]of _i)if(n.test(t)){o=l;break}let r=t,a;do a=r,r=Ui(Ni(r));while(r!==a);return r=r.replace(/[-_]+/gu," ").replace(/\s+/gu," ").trim(),{family:r,weight:o,style:i?"italic":"normal"}}async function Ho(e,t){let i=t??(typeof document>"u"?void 0:document.fonts);if(!i||typeof FontFace>"u")return null;let o=Hi(e.name);if(!o.family)return null;let r=await xe(o.family,await e.arrayBuffer(),{weight:o.weight,style:o.style});return r?(i.add(r),ee(i),{family:o.family,descriptor:o,dispose:()=>{i.delete(r)&&ee(i)}}):null}var qi={theme:"theme",embedded:"embedded",custom:"custom",all:"all"};function jo(e={}){let t=[],i=new Set,o=f=>{let b=f?.trim();if(!b)return;let h=b.toLowerCase();if(!i.has(h))return i.add(h),b},r=o(e.themeFonts?.heading);r&&t.push({family:r,themeRole:"heading"});let a=o(e.themeFonts?.body);a&&t.push({family:a,themeRole:"body"});let n=ce(e.embeddedFonts,o),l=ce(e.customFonts,o),c=ce(e.allFonts,o);return[{id:"theme",entries:t},{id:"embedded",entries:n},{id:"custom",entries:l},{id:"all",entries:c}].filter(f=>f.entries.length>0).map(f=>({...f,labelKey:e.labelKeys?.[f.id]??qi[f.id]}))}function ce(e,t){let i=[];for(let o of e??[]){let r=t(o);r&&i.push({family:r})}return i}export{Xe as a,oo as b,ro as c,ao as d,so as e,dt as f,ut as g,no as h,Ot as i,lo as j,co as k,uo as l,fo as m,ho as n,po as o,bo as p,go as q,vo as r,mo as s,ai as t,ko as u,ni as v,yo as w,wo as x,xo as y,L as z,Co as A,$o as B,Pi as C,Ii as D,Ao as E,Uo as F,Ho as G,jo as H};
