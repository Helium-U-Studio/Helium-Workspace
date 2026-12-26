import{b as d}from"./CAEKGVM4.js";var h=16,w=64,s=(e,a,o)=>Math.round(Math.min(Math.max(e,a),Math.max(a,o)));function x(e,a){let o=a.shiftKey?w:h,r=e.inverted?-o:o,t=e.orientation==="vertical"?{ArrowRight:r,ArrowLeft:-r}:{ArrowDown:r,ArrowUp:-r};if(a.key==="Home")return e.min;if(a.key==="End")return e.max;let n=t[a.key];return n===void 0?null:s(e.value+n,e.min,e.max)}function E(e){let a=r=>{let t=x(e,r);t!==null&&(r.preventDefault(),e.change(t))},o=r=>{if(r.button!==0)return;let t=r.currentTarget;r.preventDefault(),t.focus(),t.setPointerCapture?.(r.pointerId);let n=e.orientation==="vertical"?r.clientX:r.clientY,v=e.value,i=m=>{let c=e.orientation==="vertical"?m.clientX:m.clientY,f=e.inverted?n-c:c-n;e.change(s(v+f,e.min,e.max))},l=()=>{t.removeEventListener("pointermove",i),t.removeEventListener("pointerup",l),t.removeEventListener("pointercancel",l)};t.addEventListener("pointermove",i),t.addEventListener("pointerup",l),t.addEventListener("pointercancel",l)};return d`<div
		class=${`splitter ${e.orientation}`}
		role="separator"
		tabindex="0"
		aria-orientation=${e.orientation}
		aria-label=${e.label}
		aria-controls=${e.controls}
		aria-valuenow=${e.value}
		aria-valuemin=${e.min}
		aria-valuemax=${e.max}
		@keydown=${a}
		@pointerdown=${o}
	></div>`}export{s as a,x as b,E as c};
