import{a as w}from"./OWMN2NQ3.js";import{b as h}from"./5LGZJUYN.js";var f=`/* The Draw tab's pointer surface over the pages, the lasso's selection, Ink Replay and the tab's own
   ribbon commands, added with the tab. */
.dve-ink-surface {
	position: absolute;
	left: 0;
	top: 0;
}
.dve-ink-lasso-box {
	position: absolute;
	box-sizing: border-box;
	border: 1px dashed var(--blue, #2b579a);
	pointer-events: none;
	z-index: 4;
}
.dve-ink-replay {
	position: absolute;
	left: 0;
	top: 0;
	pointer-events: none;
	overflow: visible;
	z-index: 5;
}
.dve-ink-replaying .dve-print-float[data-ink] {
	visibility: hidden;
}
.dve-canvas.dve-inking {
	position: relative;
}

/* The Draw tab's commands size to their captions, which wrap between words and never clip
   ("Mit Toucheingabe zeichnen" in German), as Excel's do. A caption wraps near 104 pixels, but
   never narrower than its longest word ("Freihandwiedergabe"). */
:is(.ribbon-group, .ribbon-overflow-panel) button.ribbon-large.dve-draw-command {
	width: auto;
	min-width: 52px;
}
:is(.ribbon-group, .ribbon-overflow-panel) button.dve-draw-command > span {
	min-width: min-content;
	max-width: 104px;
	overflow: visible;
	text-overflow: clip;
	overflow-wrap: normal;
}
.ribbon-popover.dve-add-pen-menu {
	grid-template-columns: minmax(120px, max-content);
	gap: 0;
	padding: 4px;
}
.dve-add-pen-item {
	min-height: 28px;
	padding: 6px 12px;
	border: 0;
	border-radius: 4px;
	background: transparent;
	color: inherit;
	font: inherit;
	text-align: start;
	cursor: pointer;
}
.dve-add-pen-item:is(:hover, :focus-visible) {
	background: var(--accent-soft);
	outline: none;
}
`;function k(e){let t=e.getRootNode(),n=t instanceof ShadowRoot?t:(e.ownerDocument??document).head;if(n.querySelector("style[data-draw-surface]"))return;let r=document.createElement("style");r.dataset.drawSurface="",r.textContent=f,n.append(r)}function R(e,t,n,r){let u=e.getBoundingClientRect(),m=t.flatMap(a=>{let o=a.element.getBoundingClientRect(),s=o.width/(a.ink.width||1),g=o.height/(a.ink.height||1);return a.ink.strokes.map(l=>({points:h().inkPathPoints(l.path).map(v=>({x:o.left-u.left+e.scrollLeft+v.x*s,y:o.top-u.top+e.scrollTop+v.y*g})),style:{...l,width:l.width*s}}))}),i=document.createElementNS("http://www.w3.org/2000/svg","svg");i.classList.add("dve-ink-replay"),i.setAttribute("aria-hidden","true"),i.setAttribute("width",String(e.scrollWidth)),i.setAttribute("height",String(e.scrollHeight)),k(e),e.classList.add("dve-inking","dve-ink-replaying"),e.append(i);let b=()=>{i.remove(),e.classList.remove("dve-ink-replaying"),r()||e.classList.remove("dve-inking")},p=w(i,m,(a,o,s)=>{!s&&a>=o&&setTimeout(n,400)},h());if(!p){b();return}return p.toggle(),{replay:p,dispose:b}}var c,d=new Map;function x(e){let t=e.attrs.ink;if(!(typeof t!="string"||e.type.name!=="image")){if(!d.has(t)){d.size>63&&d.clear();let n;try{n=JSON.parse(t)}catch{n=void 0}d.set(t,n)}return d.get(t)}}function T(e){c={...e,inkOf:x}}function z(){if(!c)throw new Error("The Draw tab ran before it was loaded.");return c}export{k as a,R as b,T as c,z as d};
