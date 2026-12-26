import{c as s}from"./GSIHY6VO.js";import{d as l}from"./3OT3FPFA.js";import"./3EAIDWKV.js";import"./ICWUPWSA.js";import"./GTXTKZHW.js";import"./HAP4A3CB.js";import"./VYVIDC2Y.js";import"./WIZGMEAP.js";import"./L63N3HZW.js";import"./RUOU6KX2.js";import"./A6WTN2X3.js";import"./HU464D36.js";import"./WVZLFQ37.js";import"./WENDPTJH.js";import"./YDPFZOBO.js";import"./7KVRKSWR.js";import"./HZBD6R7C.js";import"./SUBYW6E6.js";import"./VRD5PWJR.js";var v=`.dve-frame[data-focus-view] {
	position: fixed;
	inset: 0;
	z-index: 2147483647;
}
.dve-frame[data-focus-view]
	> :is(.dve-ribbon, .dve-titlebar, [data-quick-access-row], .dve-status, .dve-search-panel) {
	display: none !important;
}
.dve-frame[data-focus-view] > .dve-body > :not(.dve-canvas) {
	display: none !important;
}
.dve-focus-exit {
	align-self: center;
	margin: 0.4rem;
	padding: 0.25rem 0.8rem;
	font: inherit;
	color: var(--ink);
	background: var(--surface);
	border: 1px solid var(--line);
	border-radius: 4px;
}
`;function x(n){let{frame:e,element:d}=n,u=s(n,v),t=document.createElement("button");t.type="button",t.className="dve-focus-exit",t.addEventListener("click",n.leave);let a=()=>t.textContent=l(n.locale(),"Exit Focus");a(),e.append(t);let m=d.shadowRoot,r=()=>m?.fullscreenElement===e,o=!1,i=!1;function c(){r()?o=!0:o&&n.leave()}return e.addEventListener("fullscreenchange",c),e.requestFullscreen?.().then(()=>{i&&r()&&e.ownerDocument.exitFullscreen?.().catch(()=>{})}).catch(()=>{}),{sync:a,dispose(){i=!0,e.removeEventListener("fullscreenchange",c),r()&&e.ownerDocument.exitFullscreen?.().catch(()=>{}),t.remove(),u.remove()}}}export{x as mountView};
