import{a as ne}from"./RMFZRTAK.js";import{a as ie}from"./ZRZXJRYE.js";import{a as oe}from"./XTCJ3BSC.js";import{a as ae}from"./MRSRDGSI.js";import"./BXBUP6WZ.js";import"./GFJFDJPC.js";import"./ESBY3A6I.js";import"./DWLKB7W7.js";import"./CJOEEIKN.js";import{g as J,h as W,i as Q,j as ee,k as te,l as re,n as _}from"./3ZSSBHGO.js";import"./WQLDIP7R.js";import"./QREYBH6D.js";import"./TDJRIJDI.js";import"./IXIYYVVY.js";import{b as ue}from"./MV5NUQCH.js";import"./U5S3KTQ7.js";import"./KEXSL53X.js";import"./SDSSQGNE.js";import"./5GTGOBVZ.js";import"./3OQFGJRT.js";import"./EBWVXZ5P.js";import"./LV6QG6B3.js";import"./ECGCJ4CA.js";import"./F3MP6TSY.js";import"./MT6Q7HSJ.js";import{a as X}from"./CDODOKMW.js";import"./BNNNULPK.js";import{a as Y}from"./S6F7JOTM.js";import"./RPR7ZH5A.js";import"./Q6VGMOLT.js";import"./NAXEJWNC.js";import"./OIBSWRPS.js";import"./A555YMRM.js";import"./FBGSPIGU.js";import"./HU464D36.js";import"./MINJNXL6.js";import"./ST4WPYEG.js";import"./N5SNRTWR.js";import"./KQWIG5KS.js";import"./6HHLV4FI.js";import"./BX7G5MD2.js";import"./PUJLB4HF.js";import"./VOP7JMGX.js";import"./252U5K2W.js";import"./DFOGDVMX.js";import"./TSJRQMMC.js";import"./CAEKGVM4.js";import{b as Z}from"./WENDPTJH.js";import"./H6J24WIQ.js";import"./SB5ZWZ7K.js";import"./H77EJGCT.js";import{H,pa as K,qa as V,wa as $,xa as q,ya as z}from"./GJGE3JQX.js";import"./5MLO2XJ3.js";import"./UFKGFP4G.js";import"./467FXVQL.js";import"./4G6ZNAZL.js";import"./HZBD6R7C.js";import"./X6UOHVIP.js";import"./SUBYW6E6.js";import"./VRD5PWJR.js";var le=10,de=54e5;function se(p,i){let o=(r,u)=>ae(i.locale,r,u),g=ie(p,{locale:i.locale,theme:i.theme,onPick:r=>M(r)}),{rgb:n,hexOf:I}=g,t=[],b=de,l=0,B=p.createElement("div");B.className="office-word-art-gradient";let d=p.createElement("label");d.className="office-word-art-check";let h=p.createElement("input");h.type="checkbox",d.append(h,o("gradient"));let E=p.createElement("div");E.className="office-word-art-gradient-panel";let T=ne(p),A=p.createElement("div");A.className="office-word-art-gradient-row";let N=(r,u)=>{let a=p.createElement("label");a.textContent=o(r);let c=p.createElement("input");return c.type="number",c.min="0",c.max=String(u),a.append(c),A.append(a),c},m=N("position",100),w=N("angle",359);w.step="any";let F=r=>{let u=p.createElement("button");return u.type="button",u.textContent=o(r),A.append(u),u},y=F("add"),D=F("remove");E.append(T.element,A),B.append(d,E,g.element);let x=()=>{let r=h.checked&&t.length>1;if(E.hidden=!r,!r){g.update(t[0]?.color??W("000000"),"fill");return}l=Math.max(0,Math.min(t.length-1,l));let u=t[l];T.update({stops:t.map(a=>({position:a.position/1e3,color:I(a.color)})),selected:l,disabled:!1,label:o("stops"),stopLabel:a=>o("stop",{n:a+1,p:Math.round((t[a]?.position??0)/1e3)}),onSelect:a=>{l=a,x()},onMove:(a,c)=>S(a,c)}),m.value=String(Math.round(u.position/10)/100),m.step="any",w.value=String(Math.round(b/600)/100),y.disabled=t.length>=le,D.disabled=t.length<=2,g.update(u.color,"color")},s=()=>{x();let[r]=t,u=h.checked?ee(t,b,n):r&&Q(r.color,n);u&&i.onChange(u)},k=(r,u)=>{t=t.map((a,c)=>c===r?u:a).map((a,c)=>({item:a,order:c})).sort((a,c)=>a.item.position-c.item.position||a.order-c.order).map(({item:a})=>a),l=t.indexOf(u),s()},S=(r,u)=>{let a=t[r];a&&Number.isFinite(u)&&k(r,{...a,position:Math.round(Math.max(0,Math.min(100,u))*1e3)})},M=r=>{let u=t[l];u&&k(l,{...u,color:r})};return h.addEventListener("change",()=>{if(!h.checked){t=[{position:0,color:t[0]?.color??W("26374A")}],l=0,s();return}t=[{position:0,color:t[0]?.color??W("26374A")},{position:1e5,color:W("FFFFFF")}],l=0,s()}),m.addEventListener("change",()=>{m.value!==""?S(l,Number(m.value)):x()}),w.addEventListener("change",()=>{let r=Number(w.value);w.value!==""&&Number.isFinite(r)&&(b=Math.round((r%360+360)%360*6e4)%216e5),s()}),y.addEventListener("click",()=>{if(t.length>=le)return;let r=Math.min(l,t.length-2),u=t[r],a=t[r+1],c={position:Math.round((u.position+a.position)/2),color:W(J(I(u.color),I(a.color),.5).replace(/^#/,""))};t=[...t.slice(0,r+1),c,...t.slice(r+1)],l=r+1,s()}),D.addEventListener("click",()=>{let r=H(t,l);r&&(t=r,s(),D.disabled&&m.focus())}),{element:B,update(r){({stops:t}=te(r)),b=r.gradient?.angle??de,h.checked=!!r.gradient,l=0,x()}}}var pe=`.office-word-art {
	display: grid;
	gap: 12px;
}

.office-word-art input,
.office-word-art textarea,
.office-word-art select {
	padding: 6px 8px;
	font: inherit;
	color: inherit;
	background: var(--office-surface);
	border: 1px solid var(--office-border);
	border-radius: 4px;
}

.office-word-art-choices {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(49px, 1fr));
	gap: 6px;
	max-height: 181px;
	overflow: auto;
}

.office-word-art-choices button {
	padding: 6px 8px;
	font:
		bold 26px Arial,
		sans-serif;
	border: 1px solid var(--office-border);
	border-radius: 4px;
	background: var(--office-surface);
	cursor: pointer;
}

.office-word-art label {
	display: grid;
	gap: 4px;
}

.office-word-art-preview {
	display: grid;
	place-items: center;
	min-height: 80px;
}

.office-word-art-preview svg {
	max-width: 100%;
}

.office-word-art-preview-box {
	position: relative;
	width: 344px;
	max-width: 100%;
	height: 80px;
}

.office-word-art .office-word-art-check {
	display: flex;
	align-items: center;
	gap: 6px;
}

.office-word-art-gradient-panel[hidden] {
	display: none;
}

.office-word-art-gradient-row {
	display: flex;
	flex-wrap: wrap;
	align-items: end;
	gap: 8px;
	margin-bottom: 8px;
}

.office-word-art-gradient-row input {
	width: 72px;
}

.office-word-art-gradient-row button {
	padding: 6px 8px;
	font: inherit;
	color: inherit;
	background: var(--office-surface);
	border: 1px solid var(--office-border);
	border-radius: 4px;
}

.office-word-art-choices button[aria-pressed='true'] {
	border-color: var(--office-accent);
	background: var(--office-accent-soft);
}

@media (forced-colors: active) {
	.office-word-art-choices button[aria-pressed='true'] {
		border-color: Highlight;
		outline: 2px solid Highlight;
		outline-offset: -2px;
	}
}
`,ce=["en","fr","de","es","zh-CN","ja","ko"],fe={textNoShape:["No Transform","Aucune transformation","Keine Transformation","Sin transformaci\xF3n","\u65E0\u8F6C\u6362","\u5909\u5F62\u306A\u3057","\uBCC0\uD658 \uC5C6\uC74C"],textArchUp:["Arch Up","Arc vers le haut","Bogen aufw\xE4rts","Arco hacia arriba","\u4E0A\u5F27\u5F62","\u4E0A\u30A2\u30FC\u30C1","\uC704\uCABD \uC544\uCE58"],textArchDown:["Arch Down","Arc vers le bas","Bogen abw\xE4rts","Arco hacia abajo","\u4E0B\u5F27\u5F62","\u4E0B\u30A2\u30FC\u30C1","\uC544\uB798\uCABD \uC544\uCE58"],textCircle:["Circle","Cercle","Kreis","C\xEDrculo","\u5706\u5F62","\u30B5\u30FC\u30AF\u30EB","\uC6D0"],textWave1:["Wave 1","Vague 1","Welle 1","Onda 1","\u6CE2\u6D6A 1","\u6CE2 1","\uBB3C\uACB0 1"],textInflate:["Inflate","Gonfler","Aufbl\xE4hen","Inflar","\u81A8\u80C0","\u81A8\u5F35","\uD33D\uCC3D"],textDeflate:["Deflate","D\xE9gonfler","Abflachen","Desinflar","\u6536\u7F29","\u53CE\u7E2E","\uC218\uCD95"],textCurveUp:["Curve Up","Courbe vers le haut","Kurve aufw\xE4rts","Curva hacia arriba","\u4E0A\u66F2\u7EBF","\u4E0A\u30AB\u30FC\u30D6","\uC704\uB85C \uD718\uAE30"],textCurveDown:["Curve Down","Courbe vers le bas","Kurve abw\xE4rts","Curva hacia abajo","\u4E0B\u66F2\u7EBF","\u4E0B\u30AB\u30FC\u30D6","\uC544\uB798\uB85C \uD718\uAE30"],textWave2:["Wave 2","Vague 2","Welle 2","Onda 2","\u6CE2\u6D6A 2","\u6CE2 2","\uBB3C\uACB0 2"],textWave4:["Wave 4","Vague 4","Welle 4","Onda 4","\u6CE2\u6D6A 4","\u6CE2 4","\uBB3C\uACB0 4"],textDoubleWave1:["Double Wave","Double vague","Doppelwelle","Onda doble","\u53CC\u6CE2\u6D6A","\u4E8C\u91CD\u6CE2","\uC774\uC911 \uBB3C\uACB0"],textCanUp:["Can Up","Cylindre vers le haut","Zylinder aufw\xE4rts","Cilindro hacia arriba","\u4E0A\u7F50\u5F62","\u4E0A\u30EF\u30FC\u30D7","\uC704\uCABD \uC6D0\uD1B5"],textCanDown:["Can Down","Cylindre vers le bas","Zylinder abw\xE4rts","Cilindro hacia abajo","\u4E0B\u7F50\u5F62","\u4E0B\u30EF\u30FC\u30D7","\uC544\uB798\uCABD \uC6D0\uD1B5"],textButton:["Button","Bouton","Schaltfl\xE4che","Bot\xF3n","\u6309\u94AE","\u30DC\u30BF\u30F3","\uB2E8\uCD94"],textRingInside:["Ring Inside","Anneau int\xE9rieur","Ring innen","Anillo interior","\u5185\u73AF","\u5185\u5074\u30EA\u30F3\u30B0","\uC548\uCABD \uACE0\uB9AC"],textRingOutside:["Ring Outside","Anneau ext\xE9rieur","Ring au\xDFen","Anillo exterior","\u5916\u73AF","\u5916\u5074\u30EA\u30F3\u30B0","\uBC14\uAE65\uCABD \uACE0\uB9AC"],textCascadeUp:["Cascade Up","Cascade vers le haut","Kaskade aufw\xE4rts","Cascada hacia arriba","\u4E0A\u5C42\u53E0","\u4E0A\u30AB\u30B9\u30B1\u30FC\u30C9","\uC704\uB85C \uACC4\uB2E8\uC2DD"],textCascadeDown:["Cascade Down","Cascade vers le bas","Kaskade abw\xE4rts","Cascada hacia abajo","\u4E0B\u5C42\u53E0","\u4E0B\u30AB\u30B9\u30B1\u30FC\u30C9","\uC544\uB798\uB85C \uACC4\uB2E8\uC2DD"],textTriangle:["Triangle","Triangle","Dreieck","Tri\xE1ngulo","\u4E09\u89D2\u5F62","\u4E09\u89D2","\uC0BC\uAC01\uD615"],textTriangleInverted:["Triangle Inverted","Triangle invers\xE9","Dreieck umgekehrt","Tri\xE1ngulo invertido","\u5012\u4E09\u89D2\u5F62","\u9006\u4E09\u89D2\u5F62","\uC5ED\uC0BC\uAC01\uD615"],textStop:["Stop","Arr\xEAt","Stopp","Parada","\u505C\u6B62","\u505C\u6B62","\uC911\uC9C0"],textChevron:["Chevron","Chevron","Winkel","Chevron","V \u5F62","\u5C71\u5F62","\uAC08\uB9E4\uAE30\uD615 \uC218\uC7A5"],textChevronInverted:["Chevron Inverted","Chevron invers\xE9","Winkel umgekehrt","Chevron invertido","\u5012 V \u5F62","\u9006\u5C71\u5F62","\uC5ED\uAC08\uB9E4\uAE30\uD615 \uC218\uC7A5"],textInflateBottom:["Inflate Bottom","Gonfler en bas","Unten aufbl\xE4hen","Inflar abajo","\u4E0B\u90E8\u81A8\u80C0","\u4E0B\u81A8\u5F35","\uC544\uB798\uCABD \uD33D\uCC3D"],textInflateTop:["Inflate Top","Gonfler en haut","Oben aufbl\xE4hen","Inflar arriba","\u4E0A\u90E8\u81A8\u80C0","\u4E0A\u81A8\u5F35","\uC704\uCABD \uD33D\uCC3D"],textDeflateBottom:["Deflate Bottom","D\xE9gonfler en bas","Unten abflachen","Desinflar abajo","\u4E0B\u90E8\u6536\u7F29","\u4E0B\u53CE\u7E2E","\uC544\uB798\uCABD \uC218\uCD95"],textDeflateTop:["Deflate Top","D\xE9gonfler en haut","Oben abflachen","Desinflar arriba","\u4E0A\u90E8\u6536\u7F29","\u4E0A\u53CE\u7E2E","\uC704\uCABD \uC218\uCD95"],textSlantUp:["Slant Up","Inclinaison vers le haut","Schr\xE4g aufw\xE4rts","Inclinar hacia arriba","\u4E0A\u503E\u659C","\u53F3\u4E0A\u304C\u308A","\uC704\uB85C \uAE30\uC6B8\uC774\uAE30"],textSlantDown:["Slant Down","Inclinaison vers le bas","Schr\xE4g abw\xE4rts","Inclinar hacia abajo","\u4E0B\u503E\u659C","\u53F3\u4E0B\u304C\u308A","\uC544\uB798\uB85C \uAE30\uC6B8\uC774\uAE30"],textFadeRight:["Fade Right","Fondu vers la droite","Nach rechts verblassen","Desvanecer a la derecha","\u53F3\u6E10\u9690","\u53F3\u3059\u307C\u307E\u308A","\uC624\uB978\uCABD \uC6D0\uADFC"],textFadeLeft:["Fade Left","Fondu vers la gauche","Nach links verblassen","Desvanecer a la izquierda","\u5DE6\u6E10\u9690","\u5DE6\u3059\u307C\u307E\u308A","\uC67C\uCABD \uC6D0\uADFC"],textFadeUp:["Fade Up","Fondu vers le haut","Nach oben verblassen","Desvanecer hacia arriba","\u4E0A\u6E10\u9690","\u4E0A\u3059\u307C\u307E\u308A","\uC704\uCABD \uC6D0\uADFC"],textFadeDown:["Fade Down","Fondu vers le bas","Nach unten verblassen","Desvanecer hacia abajo","\u4E0B\u6E10\u9690","\u4E0B\u3059\u307C\u307E\u308A","\uC544\uB798\uCABD \uC6D0\uADFC"],textArchUpPour:["Arch Up Pour","Arc vers le haut vers\xE9","Bogen aufw\xE4rts gie\xDFen","Arco hacia arriba vertido","\u4E0A\u5F27\u5F62\u503E\u6CFB","\u4E0A\u30A2\u30FC\u30C1 (\u30DD\u30A2)","\uC704\uCABD \uC544\uCE58(\uCC44\uC6B0\uAE30)"],textArchDownPour:["Arch Down Pour","Arc vers le bas vers\xE9","Bogen abw\xE4rts gie\xDFen","Arco hacia abajo vertido","\u4E0B\u5F27\u5F62\u503E\u6CFB","\u4E0B\u30A2\u30FC\u30C1 (\u30DD\u30A2)","\uC544\uB798\uCABD \uC544\uCE58(\uCC44\uC6B0\uAE30)"],textCirclePour:["Circle Pour","Cercle vers\xE9","Kreis gie\xDFen","C\xEDrculo vertido","\u5706\u5F62\u503E\u6CFB","\u5186 (\u30DD\u30A2)","\uC6D0(\uCC44\uC6B0\uAE30)"],textButtonPour:["Button Pour","Bouton vers\xE9","Schaltfl\xE4che gie\xDFen","Bot\xF3n vertido","\u6309\u94AE\u503E\u6CFB","\u30DC\u30BF\u30F3 (\u30DD\u30A2)","\uB2E8\uCD94(\uCC44\uC6B0\uAE30)"],textDeflateInflate:["Deflate Inflate","D\xE9gonfler et gonfler","Abflachen und aufbl\xE4hen","Desinflar e inflar","\u7F29\u5C0F\u5E76\u81A8\u80C0","\u51F9\u30EC\u30F3\u30BA \u4E0B\u51F8\u30EC\u30F3\u30BA","\uC624\uBAA9\uD558\uAC8C \uBCFC\uB85D\uD558\uAC8C"],textDeflateInflateDeflate:["Deflate Inflate Deflate","D\xE9gonfler, gonfler, d\xE9gonfler","Abflachen, aufbl\xE4hen, abflachen","Desinflar, inflar y desinflar","\u7F29\u5C0F\u3001\u81A8\u80C0\u3001\u7F29\u5C0F","\u51F9\u30EC\u30F3\u30BA \u4E0B\u51F8\u30EC\u30F3\u30BA \u51F9\u30EC\u30F3\u30BA","\uC624\uBAA9\uD558\uAC8C \uBCFC\uB85D\uD558\uAC8C \uC624\uBAA9\uD558\uAC8C"],textPlain:["Plain","Simple","Einfach","Simple","\u666E\u901A","\u6A19\u6E96","\uC77C\uBC18"]};function Ee(p,i){let o=ce.indexOf(Z(i,ce,"en"));return fe[p]?.[o]??p}var Ae=0,me=344,xe=80;function Te(p,i,o,g){let n=p.ownerDocument,I=n.defaultView?.customElements;Y(I),X(I);let t=n.createElement("office-ui-dialog");t.heading=i.heading,t.closeLabel=i.close;let b=n.createElement("style");b.textContent=pe;let l=n.createElement("div");l.className="office-word-art";let B=o?.text.split(`
`).length??1,d=n.createElement(B>1?"textarea":"input");"rows"in d?d.rows=Math.min(B,6):d.type="text",d.setAttribute("aria-label",i.text),d.value=o?.text??i.placeholder;let h=d.value;d.addEventListener("focus",()=>d.select(),{once:!0});let E=n.createElement("div");E.className="office-word-art-choices";let T=n.createElement("label");T.textContent=i.transform;let A=n.createElement("select"),N=o?.style.warp?.preset??"textNoShape";for(let x of new Set([...$(),N])){let s=n.createElement("option");s.value=x,s.textContent=Ee(x,i.locale),A.append(s)}A.value=N,T.append(A);let m=n.createElement("div");m.className="office-word-art-preview";let w=`office-word-art-preview-${++Ae}`,F=n.createElement("office-ui-dialog-footer");F.slot="footer";let y=n.createElement("div");y.className="office-word-art-preview-box";let D=n.createElement("div");return D.setAttribute("role","img"),D.setAttribute("aria-label",i.preview),y.append(D),m.append(y),t.append(b,l,F),new Promise(x=>{let s=[...V],k=o?.style.warp,S,M=se(n,{locale:i.locale,theme:g,onChange:e=>{S=e,P()}}),r=oe(n,{locale:i.locale,onPreview:e=>{let f=a();f&&j({...f,style:{...f.style,warp:e}})},onCommit:e=>{k=e,P()}});y.append(r.element),l.append(d,E,M.element,T,m);let u=o?s.findIndex(e=>K(e,o.style)):0;o&&u<0&&(u=s.push(o.style)-1);let a=()=>{let e=B>1?d.value:d.value.trim(),f=o&&d.value===h?o.text:e,C=s[u];if(!C||!f.trim())return;let{warp:L,...v}=C,{fill:R,fillColor:he,gradient:De,...Ce}=v,G=S?{...Ce,...S}:v,U=A.value;return U==="textNoShape"?{text:f,style:G}:(k?.preset!==U&&(k=o?.style.warp?.preset===U?o.style.warp:{preset:U,guides:[]}),{text:f,style:{...G,warp:k}})},c=()=>{let e=a();e&&(x(e),t.close())},j=e=>{D.innerHTML=e?z({id:w,style:_(e.style,g),lines:e.text.split(`
`),width:me,height:xe,fontPx:32,wrap:!1}):"",ue(D)},P=()=>{let e=a();j(e),r.update(e?.style.warp);for(let[f,C]of Array.from(E.querySelectorAll("button")).entries())C.setAttribute("aria-pressed",String(f===u)),C.tabIndex=f===u?0:-1;F.state={actions:[{id:"cancel",label:i.cancel},{id:"confirm",label:i.confirm,variant:"primary",disabled:!d.value.trim()}]}},O=()=>{S=void 0;let e=s[u];e&&M.update(e),P()};s.forEach((e,f)=>{let C=n.createElement("button");C.type="button",C.setAttribute("aria-label",i.style(f+1)),C.textContent="Aa";let L=_(e,g);C.style.color=`#${L.fill}`;let v=re(L);v&&(C.style.backgroundImage=`linear-gradient(${v.angle/6e4+90}deg, ${v.stops.map(R=>`#${R.color} ${R.offset*100}%`).join(", ")})`,C.style.backgroundClip="text",C.style.webkitTextFillColor="transparent"),e.outline&&(C.style.webkitTextStroke=`1px #${e.outline}`),C.style.textShadow=q(e,.7)??"",C.addEventListener("click",()=>{u=f,O()}),E.append(C)}),d.addEventListener("input",P),A.addEventListener("change",P),E.addEventListener("keydown",e=>{let f=n.defaultView?.getComputedStyle(E).gridTemplateColumns.split(" ").length??1,C={ArrowLeft:-1,ArrowRight:1,ArrowUp:-f,ArrowDown:f},L=Object.entries(C).find(([v])=>v===e.key)?.[1];L===void 0&&e.key!=="Home"&&e.key!=="End"||(e.preventDefault(),u=e.key==="Home"?0:e.key==="End"?s.length-1:Math.max(0,Math.min(s.length-1,u+(L??0))),O(),E.querySelectorAll("button")[u]?.focus())}),d.addEventListener("keydown",e=>{e.key!=="Enter"||e.isComposing||(B===1||e.ctrlKey||e.metaKey)&&(e.preventDefault(),c())}),F.addEventListener("office-dialog-footer-request",e=>{e.detail.id==="confirm"?c():t.close()}),t.addEventListener("office-dialog-close",()=>{x(void 0),queueMicrotask(()=>t.remove())}),O(),p.append(t),t.show()})}export{Te as pickWordArt};
