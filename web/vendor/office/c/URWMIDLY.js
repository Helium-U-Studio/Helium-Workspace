import{a as y}from"./CDODOKMW.js";import{a as z}from"./S6F7JOTM.js";var L=`.office-icon-picker .icon-filters {
	display: flex;
	align-items: center;
	gap: 8px;
	margin-bottom: 12px;
}
.office-icon-picker input[type='search'] {
	flex: 1;
	min-width: 0;
	padding: 6px 8px;
	color: var(--office-fg, #252525);
	background: var(--office-surface, #fff);
	border: 1px solid var(--office-border, #888);
	border-radius: 4px;
}
.office-icon-picker .icon-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(46px, 1fr));
	gap: 4px;
}
.office-icon-picker .icon-grid button {
	display: grid;
	place-items: center;
	min-height: 44px;
	background: #fff;
	border: 1px solid var(--office-border, #aaa);
	border-radius: 4px;
	cursor: pointer;
}
.office-icon-picker .icon-grid button[aria-pressed='true'] {
	outline: 2px solid var(--office-accent, #2266bb);
	outline-offset: -3px;
}
`,M="http://www.w3.org/2000/svg",S=[["Arrow right","M4 12h16m-6-6 6 6-6 6"],["Bar chart","M4 4v16h16M8 16v-4m5 4V7m5 9v-6"],["Bell","M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 20h4"],["Calendar","M4 6h16v14H4zM4 10h16M8 4v4m8-4v4"],["Camera","M3 7h5l2-3h4l2 3h5v13H3zM9 13a3 3 0 1 0 6 0 3 3 0 0 0-6 0z"],["Check mark","m4 12 5 5L20 6"],["Clock","M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0zm9-5v5l3 2"],["Cloud","M7 18a4 4 0 1 1 0-8 5 5 0 0 1 9.7 1 3.5 3.5 0 1 1 .8 7z"],["Document","M6 3h8l4 4v14H6zm8 0v5h4M9 12h6m-6 4h6"],["Envelope","M3 6h18v12H3zm0 0 9 7 9-7"],["Flag","M5 21V4c4-3 7 3 14 0v10c-7 3-10-3-14 0"],["Heart","M12 20 5 13c-6-6 2-12 7-6 5-6 13 0 7 6z"],["Home","m3 11 9-8 9 8M6 9v12h12V9m-8 12v-6h4v6"],["Light bulb","M9 17v-3a6 6 0 1 1 6 0v3zm0 3h6"],["Location pin","M12 21s-7-6-7-12a7 7 0 0 1 14 0c0 6-7 12-7 12zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],["Lock","M5 10h14v11H5zm3 0V7a4 4 0 1 1 8 0v3m-4 5v2"],["Person","M8 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0zM4 21v-2a8 6 0 0 1 16 0v2z"],["Shield","m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6z"],["Star","m12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"]];function H(x,l={}){let e=x.ownerDocument,E=e.defaultView?.customElements;z(E),y(E);let a=e.createElement("office-ui-dialog");a.heading=l.heading??"Icons",a.closeLabel=l.close??null,a.style.setProperty("--office-dialog-width","min(420px, calc(100vw - 32px))");let k=e.createElement("style");k.textContent=L;let u=e.createElement("div");u.className="office-icon-picker";let v=e.createElement("div");v.className="icon-filters";let s=e.createElement("input");s.type="search",s.placeholder=l.search??"Search icons",s.setAttribute("aria-label",s.placeholder);let c=e.createElement("input");c.type="color",c.value="#262626",c.setAttribute("aria-label",l.color??"Icon color");let h=e.createElement("div");h.className="icon-grid";let m=e.createElement("p");m.textContent=l.empty??"No matching icons.",m.setAttribute("role","status");let f=e.createElement("office-ui-dialog-footer");f.slot="footer",v.append(s,c),u.append(v,h,m),a.append(k,u,f);let d=new Set,g=o=>l.iconName?.(o)??o,A=(o,p,t)=>{let r=e.createElementNS(M,"svg");r.setAttribute("xmlns",M),r.setAttribute("width",String(t)),r.setAttribute("height",String(t)),r.setAttribute("viewBox","0 0 24 24");let i=e.createElementNS(M,"path");return i.setAttribute("d",o),i.setAttribute("stroke",p),i.setAttribute("fill","none"),i.setAttribute("stroke-width","1.75"),i.setAttribute("stroke-linecap","round"),i.setAttribute("stroke-linejoin","round"),r.append(i),r},w=()=>{f.state={actions:[{id:"cancel",label:l.cancel??"Cancel"},{id:"insert",label:l.insert??"Insert",variant:"primary",disabled:d.size===0}]}},b=()=>{let o=s.value.trim().toLocaleLowerCase(),p=S.filter(([t])=>[t,g(t)].some(r=>r.toLocaleLowerCase().includes(o)));h.replaceChildren(...p.map(t=>{let[r,i]=t,n=e.createElement("button");return n.type="button",n.title=g(r),n.setAttribute("aria-label",n.title),n.setAttribute("aria-pressed",String(d.has(t))),n.append(A(i,c.value,26)),n.addEventListener("click",()=>{d.delete(t)||d.add(t),n.setAttribute("aria-pressed",String(d.has(t))),w()}),n})),m.hidden=p.length>0,w()};return s.addEventListener("input",b),c.addEventListener("input",b),b(),new Promise(o=>{a.addEventListener("office-dialog-close",()=>{queueMicrotask(()=>a.remove()),o([])}),f.addEventListener("office-dialog-footer-request",p=>{let{id:t}=p.detail;t==="insert"&&o([...d].map(([r,i])=>({name:g(r),path:i,color:c.value,svg:A(i,c.value,96).outerHTML}))),a.close()}),x.append(a),a.show()})}export{H as a};
