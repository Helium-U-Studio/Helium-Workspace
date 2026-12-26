import{a as E,b as L}from"./PJQ4OOXR.js";import{m as D}from"./5YDKL7YD.js";import"./SMMPY7LR.js";import"./I3ZIUPXH.js";import"./V4EOPYO6.js";import"./7U4BCZQ3.js";import"./ITHNEWAP.js";import"./5IODLBSJ.js";import"./I55H5KFE.js";import{g as $}from"./P2TXS3TY.js";import"./IQFEFEOZ.js";import"./OF4RM47W.js";import{Ac as W,Bc as b,Mb as C,Nb as T,Xa as z,b as x,m as S,sa as A,zc as M}from"./LGQ6WAAM.js";import"./AXNYMN5A.js";import"./HASNO43D.js";import"./QREYBH6D.js";import"./UGZZDJRO.js";import"./Q6ULRIHS.js";import"./MV5NUQCH.js";import"./5GGS5JUX.js";import"./SDSSQGNE.js";import"./5GTGOBVZ.js";import"./3OQFGJRT.js";import"./EBWVXZ5P.js";import"./LV6QG6B3.js";import"./ECGCJ4CA.js";import"./F3MP6TSY.js";import"./MT6Q7HSJ.js";import"./CDODOKMW.js";import"./BNNNULPK.js";import"./S6F7JOTM.js";import"./RPR7ZH5A.js";import"./Q6VGMOLT.js";import"./NAXEJWNC.js";import"./OIBSWRPS.js";import"./A555YMRM.js";import"./FBGSPIGU.js";import"./HU464D36.js";import"./LYEQRLQA.js";import"./ST4WPYEG.js";import"./N5SNRTWR.js";import"./KQWIG5KS.js";import"./6HHLV4FI.js";import"./BX7G5MD2.js";import"./PUJLB4HF.js";import"./VOP7JMGX.js";import"./252U5K2W.js";import"./DFOGDVMX.js";import"./TSJRQMMC.js";import"./CAEKGVM4.js";import"./WENDPTJH.js";import"./XOSZ4MF5.js";import"./H6J24WIQ.js";import"./SB5ZWZ7K.js";import"./PKKEY6T6.js";import"./FJMQCVLO.js";import"./VS6YPVH4.js";import"./E7TI43RD.js";import"./DUSPVLJY.js";import"./KF75FPM3.js";import"./7BZPLAHV.js";import"./WH6EQGKL.js";import"./MQSA7WFH.js";import"./R3QP5A3E.js";import"./IOG4G2UA.js";import"./JLHUZ3DA.js";import"./L2TSAG3T.js";import"./OBPMQIPJ.js";import"./DU3EAVD2.js";import"./FG4ISOYX.js";import"./UZDZUM6Q.js";import"./FZJEW7RP.js";import"./D7N5G6TO.js";import"./LZZJXNMF.js";import"./ACB2Q2BS.js";import"./J3Z5XXNV.js";import"./H6FP74VN.js";import"./CHPEMITJ.js";import"./V5R6ZM6T.js";import"./LTU4GJKV.js";import"./QN2JGSTI.js";import"./PXOL72YO.js";import"./J5FG4GTK.js";import"./WFVJ4H5X.js";import"./2IILU5UP.js";import"./VYVPW2G5.js";import"./AEAYAHBX.js";import"./ROPELYIQ.js";import"./QW5HVFYC.js";import"./EADZQQUA.js";import"./OTYDKLCR.js";import"./KQTWM6DX.js";import"./GZY46JQL.js";import"./CIZJZKFY.js";import"./7TWN2AU2.js";import"./XP36Q74B.js";import"./SMQFGJRC.js";import"./UFLMLB7X.js";import"./LYSNBRAD.js";import"./QP7COVVG.js";import"./4R577VQV.js";import"./3GLJLJKZ.js";import"./7PIDQL55.js";import"./4APHZKFJ.js";import"./HVWNM6Z2.js";import"./AZFHWMLL.js";import"./EOATNGSL.js";import"./K3J2QTRJ.js";import"./ZM3QGCZ5.js";import"./XA36VUGP.js";import"./45EO5KUS.js";import"./KFMTVFCI.js";import"./JKN4ASXV.js";import"./MJE5OTMM.js";import"./TE3ODCDV.js";import"./WJLKKLXD.js";import"./XNYKZG3B.js";import"./YDPFZOBO.js";import"./7KVRKSWR.js";import"./H77EJGCT.js";import"./GJGE3JQX.js";import"./5MLO2XJ3.js";import"./UFKGFP4G.js";import"./467FXVQL.js";import"./4G6ZNAZL.js";import"./HZBD6R7C.js";import"./X6UOHVIP.js";import"./SUBYW6E6.js";import"./VRD5PWJR.js";var f=20;function H(e){let[t]=e;if(!(!t||e.length!==2))return t.width===100?"horizontal":t.height===100?"vertical":void 0}function P(e,t,s,i,n){let a=s==="vertical",[h,o]=a?["left","width"]:["top","height"],r=e.ownerDocument.createElement("div"),d=l=>{i=Math.min(Math.max(l,f),100-f),t[0].style[o]=`${i}%`,t[1].style[h]=`${i}%`,t[1].style[o]=`${100-i}%`,r.style[h]=`${i}%`,r.setAttribute("aria-valuenow",String(Math.round(i))),n(i)},c=()=>{let l=(a?e.clientWidth:e.clientHeight)||1,u=l*f/100;return{size:l,value:l*i/100,min:u,max:l-u}};return r.className="xve-window-divider",r.tabIndex=0,r.setAttribute("role","separator"),r.setAttribute("aria-orientation",s),r.setAttribute("aria-valuemin",String(f)),r.setAttribute("aria-valuemax",String(100-f)),r.addEventListener("keydown",l=>{let{size:u,...v}=c(),m=L({orientation:s,label:"",controls:"",change(){},...v},l);m!==null&&(l.preventDefault(),l.stopPropagation(),d(m/u*100))}),r.addEventListener("pointerdown",l=>{if(l.button!==0)return;l.preventDefault(),r.focus(),r.setPointerCapture?.(l.pointerId);let u=a?l.clientX:l.clientY,{size:v,value:m,min:p,max:w}=c(),y=k=>{let O=(a?k.clientX:k.clientY)-u;d(E(m+O,p,w)/v*100)},g=()=>{r.removeEventListener("pointermove",y),r.removeEventListener("pointerup",g),r.removeEventListener("pointercancel",g)};r.addEventListener("pointermove",y),r.addEventListener("pointerup",g),r.addEventListener("pointercancel",g)}),d(i),e.append(r),r}var N=e=>e?.kind;function q(e,t,s,i){let n=()=>b(e.workbook()?.sheets??[],i.sheet),a=e.workbook()?.sheets[n()],h=i.sheet===a?i.selection:void 0,o=new Set,r,d=Object.assign(Object.create(e),{activeSheet:n,windowViews:()=>s,selection:T(h?{...h,sheet:n()}:C(n(),e.workbook(),a&&(s?.viewOf(a)??a.view))),readOnly:()=>!0,grid:()=>r,attachGrid:p=>{r=p},onModelChange(p){return o.add(p),()=>{o.delete(p)}},requestRender:()=>{},emit:()=>!0,macroShortcut:()=>{},runAssignedMacro:()=>!1,remoteSelections:()=>[],commands:S(()=>d),dialogs:z(()=>d)});x(d).rules=x(e).rules;let c=D(d,t),l=t.querySelector(".xg-scroller");t.querySelector(".xg-root")?.removeAttribute("part");let u=p=>{for(let w of[...o])w(p)};u({kind:"window",place:i});let v=()=>{i.scrollLeft=l.scrollLeft,i.scrollTop=l.scrollTop};l.addEventListener("scroll",v,{passive:!0});let m=e.onModelChange(p=>{N(p)!=="window"&&N(p)!=="sheet"&&u(p)});return{scroller:l,destroy(){v(),l.removeEventListener("scroll",v),m(),c()}}}function I(e,t){let s=new Map([e,t].map(o=>[o,{left:o.scrollLeft,top:o.scrollTop}])),i=o=>s.set(o,{left:o.scrollLeft,top:o.scrollTop}),n=(o,r)=>()=>{let d=s.get(o),c=o.scrollLeft-d.left,l=o.scrollTop-d.top;i(o),c&&(r.scrollLeft+=c),l&&(r.scrollTop+=l),(c||l)&&i(r)},a=n(e,t),h=n(t,e);return e.addEventListener("scroll",a,{passive:!0}),t.addEventListener("scroll",h,{passive:!0}),()=>{e.removeEventListener("scroll",a),t.removeEventListener("scroll",h)}}var R=`/* Several windows on one workbook (View > Window), in the place of the single grid. */
.xve-windows {
	position: relative;
	flex: 1;
	min-height: 0;
	min-width: 0;
	overflow: hidden;
	background: var(--chrome);
}
.xve-window {
	position: absolute;
	display: flex;
	flex-direction: column;
	box-sizing: border-box;
	overflow: hidden;
	border: 1px solid var(--line);
	background: var(--xve-sheet-bg, var(--office-paper));
}
.xve-window[data-active] {
	border-color: var(--accent, currentColor);
}
.xve-window-caption {
	display: flex;
	flex: none;
	align-items: center;
	height: 24px;
	background: var(--chrome);
	color: var(--ink);
}
.xve-window[data-active] > .xve-window-caption {
	font-weight: 600;
}
.xve-window-caption button {
	height: 24px;
	padding: 0 8px;
	border: 0;
	background: none;
	color: inherit;
	font: inherit;
	cursor: pointer;
}
.xve-window-caption button:hover {
	background: var(--xl-soft);
}
.xve-window-title {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-align: start;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.xve-window-divider {
	position: absolute;
	z-index: 2;
	touch-action: none;
}
.xve-window-divider[aria-orientation='horizontal'] {
	inset-inline: 0;
	height: 6px;
	margin-top: -3px;
	cursor: row-resize;
}
.xve-window-divider[aria-orientation='vertical'] {
	top: 0;
	bottom: 0;
	width: 6px;
	margin-left: -3px;
	cursor: col-resize;
}
.xve-window-divider:hover,
.xve-window-divider:focus-visible {
	outline: none;
	background: var(--accent, currentColor);
}
.xve-window-body {
	position: relative;
	display: flex;
	flex: 1;
	min-height: 0;
	min-width: 0;
}
`,X=16,j=class{#r;#o;#i;#e;#t;#h=new Map;#l=[];#s;#d;constructor(e){this.#r=e;let t=e.gridHost.ownerDocument;this.#o=t.createElement("div"),this.#o.className="xve-windows",this.#e={views:void 0,place:this.#v(),hidden:!1},this.#i=[this.#e],e.core.host.addEventListener("editor-state-change",this.#p)}get list(){return this.#i}get active(){return this.#e}get visible(){return this.#i.filter(e=>!e.hidden)}get hidden(){return this.#i.filter(e=>e.hidden)}get sideBySide(){return this.#t?.pair!==void 0}get scrollTogether(){return this.#t?.pair?.sync===!0}set scrollTogether(e){let t=this.#t?.pair;t&&(t.sync=e,this.#g())}title(e){let t=this.#r.core.fileName;return this.#i.length>1?`${t}:${this.#i.indexOf(e)+1}`:t}open(){let{core:e}=this.#r,{workbook:t}=e;if(!t||this.#i.length>=X||!this.#n())return!1;let s=new M(n=>e.workbook?.sheets[n],(n,a)=>e.notifyModel({kind:"view",label:a,sheet:n,structural:!0,viewOnly:!0}));for(let n of t.sheets)s.copy(n,A(e.ctx,n));let i={views:s,place:{...this.#e.place},hidden:!1};return this.#i.push(i),this.#t?.pair?this.#t=void 0:this.#t?.order.push(i),this.#a(i),!0}activate(e){if(e===this.#e)return this.#r.core.ctx.grid()?.focus(),!0;if(!this.#i.includes(e)||!this.#n())return!1;e.hidden=!1;let t=this.#t;return t&&!t.order.includes(e)&&(t.pair?this.#t=void 0:t.order.push(e)),this.#a(e),!0}hide(){return this.#m(this.#e,()=>{this.#e.hidden=!0})}close(e){if(!e.views||!this.#i.includes(e))return!1;let t=()=>{this.#i=this.#i.filter(s=>s!==e),e.views?.release()};if(e.hidden)t();else if(!this.#m(e,t))return this.activate(this.#i.find(s=>s!==e))&&this.close(e);return!0}arrange(e){let t=this.#w(),s=t.length===2?this.#t?.pair:void 0;this.#c({arrangement:e,order:t,...s?{pair:{...s,share:50}}:{}})}compare(e){this.#c(e&&e!==this.#e?{arrangement:"horizontal",order:[this.#e,e],pair:{sync:!0,share:50}}:void 0)}resetPositions(){let e=this.#t;e?.pair&&this.#c({...e,arrangement:"horizontal",pair:{...e.pair,share:50}})}keepActiveSheet(){let{workbook:e}=this.#r.core,[t]=this.#i;e&&t&&t!==this.#e&&(e.activeSheet=b(e.sheets,t.place.sheet))}destroy(){this.#r.core.host.removeEventListener("editor-state-change",this.#p),this.#f();for(let{views:e}of this.#i)e?.release();this.#o.replaceWith(this.#r.gridHost)}#w(){return[this.#e,...this.visible.filter(e=>e!==this.#e)]}#u(){return this.#r.gridHost.querySelector(".xg-scroller")}#v(){let{core:e}=this.#r,t=this.#u();return{sheet:e.workbook?.sheets[e.activeSheet],scrollLeft:t?.scrollLeft??0,scrollTop:t?.scrollTop??0,selection:e.selection.get()}}#n(){let{core:e,gridHost:t}=this.#r,s=e.ctx.grid();if(s?.isEditing()&&!s.commitEdit())return!1;let i=t.getRootNode().activeElement;return i?.closest(".xpl-root")&&i.blur(),s?.closePopups?.(),this.#e.place=this.#v(),!0}#c(e){this.#n()&&(this.#t=e,this.#a(this.#e))}#m(e,t){let s=this.visible.find(n=>n!==e);if(!s||!this.#n())return!1;t();let i=this.#t;return i&&(i.order=i.order.filter(n=>n!==e),(i.pair||i.order.length<2)&&(this.#t=void 0)),this.#a(e===this.#e?this.#t?.order[0]??s:this.#e),!0}#a(e){let{core:t}=this.#r;this.#e=e,this.#x(),t.enterWindow(e.views,e.place),this.#g(),t.ctx.grid()?.focus()}#f(){this.#s?.(),this.#s=void 0;for(let e of this.#l)e.destroy();this.#l=[],this.#d=void 0,this.#h.clear()}#x(){let{gridHost:e}=this.#r;if(this.#f(),this.#i.length===1){this.#o.isConnected&&this.#o.replaceWith(e);return}$(this.#r.core.ctx.root,"xve-windows",R),this.#o.isConnected||e.replaceWith(this.#o);let t=this.#t?.order??[this.#e],s=W(t.length,this.#t?.arrangement??"tiled"),i=t.map((o,r)=>{let{box:d,body:c}=this.#b(o),l=s[r];return d.style.left=`${l.left}%`,d.style.top=`${l.top}%`,d.style.width=`${l.width}%`,d.style.height=`${l.height}%`,d.style.zIndex=o===this.#e?"1":"0",{window:o,box:d,body:c}}),n=i.map(({box:o})=>o);this.#o.replaceChildren(...n);let a=this.#t?.pair,h=a&&H(s);h&&(this.#d=P(this.#o,n,h,a.share,o=>{a.share=o}));for(let{window:o,body:r}of i)o===this.#e?r.append(e):this.#l.push(q(this.#r.core.ctx,r,o.views,o.place));this.#p()}#b(e){let t=this.#o.ownerDocument,s=e===this.#e,i=t.createElement("section");i.className="xve-window",i.toggleAttribute("data-active",s);let n=t.createElement("div");n.className="xve-window-caption";let a=t.createElement("button");a.type="button",a.className="xve-window-title",s&&a.setAttribute("aria-current","true"),a.addEventListener("click",()=>this.activate(e)),n.append(a);let h;e.views&&(h=t.createElement("button"),h.type="button",h.textContent="\xD7",h.addEventListener("click",r=>{r.stopPropagation(),this.close(e)}),n.append(h));let o=t.createElement("div");return o.className="xve-window-body",i.append(n,o),s||(o.inert=!0,i.addEventListener("pointerdown",r=>{r.button!==0||n.contains(r.target)||(r.preventDefault(),this.activate(e))}),i.addEventListener("wheel",r=>{let d=o.querySelector(".xg-scroller");if(!d||r.ctrlKey)return;r.preventDefault();let c=r.deltaMode===1?40:1,l=r.shiftKey&&!r.deltaX;d.scrollLeft+=(l?r.deltaY:r.deltaX)*c,d.scrollTop+=(l?0:r.deltaY)*c},{passive:!1})),this.#h.set(e,{box:i,title:a,...h?{close:h}:{}}),{box:i,body:o}}#g(){this.#s?.(),this.#s=void 0;let e=this.#u(),t=this.#l[0]?.scroller;this.scrollTogether&&e&&t&&(this.#s=I(e,t))}#p=()=>{let{ctx:e}=this.#r.core;this.#d?.setAttribute("aria-label",e.t("Resize the windows"));for(let[t,{box:s,title:i,close:n}]of this.#h){let a=this.title(t);i.textContent!==a&&(i.textContent=a),i.title=a,s.setAttribute("aria-label",a);let h=e.t("Close");n?.setAttribute("aria-label",`${h} ${a}`),n&&(n.title=h)}}};export{X as MAX_WINDOWS,j as WorkbookWindows};
