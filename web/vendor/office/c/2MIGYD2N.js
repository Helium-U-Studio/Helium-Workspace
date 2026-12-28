import{o as B}from"./BJWXIE3J.js";import"./NW65222E.js";import"./5KR2BM3N.js";import"./HCPPPGRV.js";import{c as I}from"./GSIHY6VO.js";import"./XL4SKEUD.js";import"./BEEEGDV3.js";import"./N2PUK4XJ.js";import"./LKIYB2VN.js";import{d as P,e as W,h as $}from"./3OT3FPFA.js";import"./3EAIDWKV.js";import"./ICWUPWSA.js";import{c as H,d as K}from"./GTXTKZHW.js";import"./HAP4A3CB.js";import{x as T,y as z}from"./VYVIDC2Y.js";import"./WIZGMEAP.js";import"./L63N3HZW.js";import"./QFHBZYZF.js";import"./AU5AMAJC.js";import"./FS3XHNML.js";import"./2THBTDX7.js";import"./HSTFJJMT.js";import"./SIEH3DFN.js";import"./YKC4HQBI.js";import"./VJW7U5LX.js";import"./A6KGYPHL.js";import"./6QXUGGUB.js";import"./ZOD6KO5P.js";import"./JDN3ZKO4.js";import"./RRFD4JVF.js";import"./FNUAWHOL.js";import"./W52D5W5E.js";import"./W77OK5VF.js";import"./CPMUFPNY.js";import"./L4HYQNFU.js";import"./TI33QIXW.js";import"./AEGL3PIA.js";import"./C74DMW6Y.js";import"./I7IJTL5V.js";import"./3KVF7A2N.js";import"./CWYNXT23.js";import"./HWJW2HES.js";import"./4CYSLU6I.js";import"./6ZSWEFBS.js";import"./KDQOHFD5.js";import"./R3LUHIHK.js";import"./BHGVW5GX.js";import"./FDCFIHGC.js";import"./YG3U2NT3.js";import"./IYYBIXL5.js";import"./FG46G2YI.js";import"./Z5VCTN45.js";import"./WDFD7E47.js";import"./BPVOFQYW.js";import"./5IKYYSLZ.js";import"./RKWSPJKV.js";import"./SCOXGQTY.js";import"./PH5VNXHK.js";import"./XPH7CMMI.js";import"./WDCY5DCE.js";import"./AAB3IRCZ.js";import"./FO5MEDN7.js";import"./RJXVZGM4.js";import"./7DY6ICSM.js";import"./7XITVKYF.js";import"./QVR4WBHW.js";import"./2RE3ZGGB.js";import"./WZEKLQNH.js";import"./4GI35UIS.js";import"./VYRWVPUY.js";import"./UQSGOC52.js";import"./LJDECUKO.js";import"./IJBN6DK7.js";import"./2V2U67WY.js";import"./UJAARQGG.js";import"./HWMTGCX5.js";import"./FLKVF3KV.js";import"./SHX42IKF.js";import"./6FFC6LR2.js";import"./ZP2CEPBQ.js";import"./J7Y4D2PY.js";import"./OQGMPTZS.js";import"./FITCJVEM.js";import"./3CF3L6AN.js";import"./QF7ZTKKP.js";import"./A6CRXQWQ.js";import"./BOK33SE5.js";import"./U3ODSXST.js";import"./64FD3H2Y.js";import"./6MHYNDMK.js";import"./JE6RLN64.js";import"./GVGKF4HA.js";import"./N3FCGFN4.js";import"./S2XVZ6MS.js";import"./W4NBDZTE.js";import"./RCZXOO5X.js";import"./55WGNMTB.js";import"./RUOU6KX2.js";import"./Q6ULRIHS.js";import"./MV5NUQCH.js";import"./6K6HZGO7.js";import"./U5S3KTQ7.js";import"./5GGS5JUX.js";import"./A6WTN2X3.js";import"./HU464D36.js";import"./WVZLFQ37.js";import"./KQWIG5KS.js";import"./VOP7JMGX.js";import"./DFOGDVMX.js";import"./WENDPTJH.js";import"./XOSZ4MF5.js";import"./H6J24WIQ.js";import"./SB5ZWZ7K.js";import"./7EL5NSFB.js";import"./YDPFZOBO.js";import"./7KVRKSWR.js";import"./H77EJGCT.js";import"./GJGE3JQX.js";import"./5MLO2XJ3.js";import"./UFKGFP4G.js";import"./467FXVQL.js";import"./4G6ZNAZL.js";import"./HZBD6R7C.js";import"./X6UOHVIP.js";import"./SUBYW6E6.js";import"./VRD5PWJR.js";function V(o){let l=[];return o.descendants((r,n)=>r.type.name!=="noteReference"?!0:(l.push({pos:n,kind:r.attrs.kind==="endnote"?"endnote":"footnote",id:String(r.attrs.id??""),label:String(r.attrs.label??r.attrs.number)}),!1)),l}function F(o,l){return(l.kind==="endnote"?o.endnotes:o.footnotes)?.find(r=>r.id===l.id)}var O=(o,l)=>W(o,l.kind==="endnote"?"readMode.endnote":"readMode.footnote",{number:l.label}),S=new z("dve-read-notes");function j(o,l,r){let n,L,p,M=new T({key:S,state:{init:(e,a)=>y(a.doc),apply:(e,a)=>e.docChanged||e.getMeta(S)?y(e.doc):a.map(e.mapping,e.doc)},props:{decorations:e=>S.getState(e)}});function y(e){let a=l();return K.create(e,V(e).filter(i=>F(r(),i)).map(i=>H.node(i.pos,i.pos+1,{tabindex:"0",role:"button","aria-haspopup":"dialog","aria-label":O(a,i),"data-read-note":String(i.pos)})))}let k=e=>{let a=e instanceof Element?e.closest("[data-read-note]"):null;if(!n||!a||!n.dom.contains(a))return;let i=Number(a.dataset.readNote);return V(n.state.doc).find(d=>d.pos===i)},E=e=>{let a=n?.nodeDOM(e.pos);return a instanceof HTMLElement?a:void 0};function g(e){if(!p)return;let{reference:a,callout:i}=p;p=void 0,i.remove(),e&&E(a)?.focus({preventScroll:!0})}function x(e){let a=F(r(),e);if(!a)return;g(!1);let i=o.ownerDocument,d=i.createElement("div");d.className="dve-reader-note",d.setAttribute("role","dialog");let u=i.createElement("div");u.className="dve-reader-note-title",u.id=`dve-reader-note-${e.kind}-${e.id}`,u.textContent=O(l(),e),d.setAttribute("aria-labelledby",u.id);let b=i.createElement("div");b.className="dve-reader-note-body",b.append(B(a.blocks,r()));let s=i.createElement("button");s.type="button",s.className="dve-reader-note-back",s.textContent=P(l(),"readMode.backToText"),s.addEventListener("click",()=>g(!0)),d.append(u,b,s),d.addEventListener("keydown",w=>{w.key==="Escape"&&(w.preventDefault(),w.stopPropagation(),g(!0))}),d.addEventListener("focusout",w=>{let A=w.relatedTarget;A instanceof globalThis.Node&&!d.contains(A)&&g(!1)}),o.append(d),p={reference:e,callout:d},D(d,E(e)),s.focus({preventScroll:!0})}function D(e,a){let i=o.ownerDocument.defaultView,d=a?.getBoundingClientRect();if(!d||!i)return;let u=Math.min(360,i.innerWidth-32);e.style.width=`${u}px`,e.style.left=`${Math.max(16,Math.min(d.left-u/2,i.innerWidth-u-16))}px`;let b=d.bottom+8,s=e.offsetHeight;e.style.top=`${b+s>i.innerHeight-16?Math.max(16,d.top-s-8):b}px`}let f=e=>{let a=k(e.target);a?(e.preventDefault(),x(a)):p&&!p.callout.contains(e.target)&&g(!1)};return o.addEventListener("click",f),{escape(){return p?(g(!0),!0):!1},keydown(e){if(e.key!=="Enter"&&e.key!==" ")return!1;let a=k(e.target);return a?(e.preventDefault(),e.stopPropagation(),x(a),!0):!1},sync(e){e!==n?(v(),n=e&&!e.isDestroyed?e:void 0,n&&(L=l(),n.updateState(n.state.reconfigure({plugins:[M,...n.state.plugins]})))):n&&L!==l()&&(L=l(),n.dispatch(n.state.tr.setMeta(S,!0).setMeta("addToHistory",!1)))},dispose(){g(!1),o.removeEventListener("click",f),v(),n=void 0}};function v(){n&&!n.isDestroyed&&n.updateState(n.state.reconfigure({plugins:n.state.plugins.filter(e=>e!==M)}))}}var q=`.dve-frame:has([data-document-view='read'])
	> :is(.dve-ribbon, .dve-titlebar, [data-quick-access-row], .dve-status, .dve-search-panel),
.dve-frame:has([data-document-view='read']) > .dve-body > :not(.dve-canvas),
[data-document-view='read'] > :not(.dve-paper) {
	display: none !important;
}
.dve-canvas[data-document-view='read'] {
	container-type: inline-size;
	display: flex;
	justify-content: center;
	padding: clamp(12px, 3vw, 36px);
	overflow: hidden;
}
[data-document-view='read'] > .dve-paper {
	flex: none;
	/* Keep the column flow bounded by the viewport, including on narrow screens. */
	align-self: stretch;
	width: min(100%, 72rem) !important;
	min-width: 0;
	min-height: 0 !important;
	padding: 0 !important;
	column-count: auto !important;
	overflow: auto hidden;
	scrollbar-width: none;
	zoom: 1;
	direction: ltr;
	box-shadow: none;
}
[data-document-view='read'] .ProseMirror {
	box-sizing: border-box;
	height: 100%;
	padding-block: 0.75rem;
	column-count: 1;
	column-gap: 32px;
	column-fill: auto;
	/* The page offsets and column order share a left-to-right scroll coordinate. */
	direction: ltr;
	overflow-wrap: anywhere;
}
@container (min-width: 680px) {
	[data-document-view='read'] .ProseMirror {
		column-count: 2;
		column-fill: balance;
	}
}
[data-document-view='read'] .dve-break-marker,
[data-document-view='read'] .dve-section-end::after {
	display: none !important;
}
.dve-reader-page-extent {
	position: absolute;
	inset: 0 auto auto 0;
	height: 0;
	pointer-events: none;
}
.dve-reader-controls {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: center;
	gap: 0.5rem;
	padding: 0.5rem;
	-webkit-user-select: none;
	user-select: none;
}
.dve-reader-controls button {
	padding: 0.25rem 0.6rem;
	font: inherit;
	color: var(--ink);
	background: var(--surface);
	border: 1px solid var(--line);
	border-radius: 4px;
}
.dve-reader-controls button[aria-disabled='true'] {
	opacity: 0.65;
}
[data-document-view='read'] [data-read-note] {
	cursor: pointer;
	border-radius: 2px;
}
[data-document-view='read'] [data-read-note]:focus-visible {
	outline: 2px solid var(--word);
	outline-offset: 1px;
}
.dve-reader-note {
	position: fixed;
	z-index: 20;
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
	max-height: min(50vh, 24rem);
	padding: 0.75rem;
	color: var(--ink);
	background: var(--surface);
	border: 1px solid var(--line);
	border-radius: 6px;
	box-shadow: 0 4px 16px rgb(0 0 0 / 18%);
}
.dve-reader-note-title {
	font-weight: 600;
}
.dve-reader-note-body {
	overflow: auto;
	min-height: 0;
}
.dve-reader-note-back {
	align-self: flex-end;
	padding: 0.25rem 0.6rem;
	font: inherit;
	color: var(--ink);
	background: var(--surface);
	border: 1px solid var(--line);
	border-radius: 4px;
}
`;function Y(o){let{canvas:l,paper:r,frame:n}=o,L=I(o,q),p=document.createElement("div");p.className="dve-reader-controls",p.setAttribute("role","group");let M=(t,c)=>{let m=document.createElement("button");return m.type="button",m.dataset.label=t,m.addEventListener("click",c),m},y=document.createElement("span");y.setAttribute("role","status");let k=M("Previous page",()=>s(-1)),E=M("Next page",()=>s(1)),g=M("Exit Read Mode",o.leave);p.append(k,y,E,g),n.append(p);let x=document.createElement("span");x.className="dve-reader-page-extent",x.setAttribute("aria-hidden","true"),r.append(x);let D=l.tabIndex;l.tabIndex=0;let f=0,v,e,a=0,i=!1,d=()=>{let t=v?.dom,c=t&&parseFloat(getComputedStyle(t).columnGap)||0,m=Math.max(1,r.clientWidth+c),h=(t?.scrollWidth??0)-r.clientWidth,_=Math.max(0,Math.ceil((h-1)/m));return{step:m,lastPage:_}},u=()=>{let{lastPage:t}=d();k.setAttribute("aria-disabled",String(f===0)),E.setAttribute("aria-disabled",String(f>=t));let c=$(o.locale(),f+1,t+1);y.textContent!==c&&(y.textContent=c)};function b(t){let{step:c,lastPage:m}=d();f=Math.max(0,Math.min(m,t)),x.style.width=`${r.clientWidth+m*c}px`,r.scrollLeft=f*c,u()}function s(t){b(f+t)}function w(){a||(a=requestAnimationFrame(()=>{if(a=0,!i&&v){i=!0;let{node:t}=v.domAtPos(v.state.selection.head),c=((t instanceof HTMLElement?t:t.parentElement)?.getBoundingClientRect().left??0)-r.getBoundingClientRect().left+r.scrollLeft;f=Math.floor(c/d().step)}b(f)}))}let A=typeof ResizeObserver>"u"?void 0:new ResizeObserver(w);A?.observe(r);let R=()=>{let{step:t,lastPage:c}=d();f=Math.min(c,Math.round(r.scrollLeft/t)),u()},N=j(n,()=>o.locale(),()=>o.model()),C=t=>{if(t.defaultPrevented||t.altKey||t.ctrlKey||t.metaKey||N.keydown(t))return;let c=t.composedPath(),m=c.find(h=>h===k||h===E);if(!(m&&!["ArrowLeft","ArrowRight","PageUp","PageDown"].includes(t.key))&&!c.some(h=>h instanceof HTMLElement&&h!==m&&(h.isContentEditable||h.matches('input, textarea, select, button, dialog, [role="dialog"], office-ui-dialog')))){switch(t.key){case"ArrowLeft":s(-1);break;case"ArrowRight":s(1);break;case"PageUp":case"Backspace":s(-1);break;case"PageDown":s(1);break;case" ":s(t.shiftKey?-1:1);break;case"Home":b(0);break;case"End":b(d().lastPage);break;default:return}t.preventDefault(),t.stopPropagation()}};return r.addEventListener("scroll",R,{passive:!0}),n.addEventListener("keydown",C,!0),{escape:()=>N.escape(),sync(t){N.sync(t),p.setAttribute("aria-label",P(o.locale(),"Read Mode")),k.textContent=P(o.locale(),"Previous page"),E.textContent=P(o.locale(),"Next page"),g.textContent=P(o.locale(),"Exit Read Mode"),(t!==v||t?.state.doc!==e)&&(v=t,e=t?.state.doc,w()),u()},dispose(){N.dispose(),A?.disconnect(),a&&cancelAnimationFrame(a),r.removeEventListener("scroll",R),n.removeEventListener("keydown",C,!0),r.scrollLeft=0,l.tabIndex=D,x.remove(),p.remove(),L.remove()}}}export{Y as mountView};
