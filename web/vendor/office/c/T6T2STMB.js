import{a as Me}from"./XZBYUMBA.js";import{a as M,b as N}from"./FHJTMDR3.js";import"./HQXUSJFR.js";import"./X4XVPCGW.js";import"./BF3LL76N.js";import"./EZ5FAQ3S.js";import"./F2ZNPXH5.js";import{i as ge,q as G,v as be,w as ve,x as we,y as ye}from"./QUJ4YQF2.js";import{a as mt}from"./Q42H5W7A.js";import"./ZUSQ34UI.js";import"./Q2NN4UOO.js";import"./MUMY7WQK.js";import"./SVU7OWMJ.js";import"./FDYGTEDK.js";import"./2CTWE2E7.js";import"./AEBTWEKV.js";import"./4OVRSRFH.js";import"./ZNWIQ2GJ.js";import"./KZHZMWY6.js";import{c as z,e as re,f as X,h as se}from"./KJEOHKQX.js";import"./SZH6GJGA.js";import{a as xe}from"./FRBH2N7X.js";import{a as ke,b as j,d as oe}from"./MD42NJFT.js";import{a as $e}from"./DQSRH5YA.js";import"./TOB5ETDG.js";import{h as B,i as U,l as _}from"./MLWO3X3A.js";import{g as D}from"./HM6NIBJZ.js";import"./MG3ZJJVG.js";import"./QZRB7CMZ.js";import"./MINJNXL6.js";import"./ST4WPYEG.js";import"./N5SNRTWR.js";import"./6HHLV4FI.js";import{a as me}from"./BX7G5MD2.js";import{a as E}from"./PUJLB4HF.js";import"./VOP7JMGX.js";import"./TSJRQMMC.js";import{b as u,c as w,f as b}from"./CAEKGVM4.js";import"./WENDPTJH.js";import"./H6J24WIQ.js";import"./H77EJGCT.js";import"./GJGE3JQX.js";import"./5MLO2XJ3.js";import"./UFKGFP4G.js";import"./467FXVQL.js";import"./4G6ZNAZL.js";import"./X6UOHVIP.js";import"./SUBYW6E6.js";import{d as pt}from"./VRD5PWJR.js";var T=pt(mt(),1);function gt(e){let t=new Set;for(let o of e)o.object&&t.add(o.object);let i=new Intl.Collator(void 0,{sensitivity:"base"});return[...t].sort((o,r)=>i.compare(o,r))}function Ce(e,t){return e.filter(i=>(i.object??"")===t)}function bt(e){let t=e.object?`${e.object}_`:"",i=t&&e.name.toLowerCase().startsWith(t.toLowerCase())?e.name.slice(t.length):e.name;return e.kind?`${i} (${e.kind})`:i}function vt(e){let{procedures:t,current:i,t:o}=e,r=i?.object??"",s=gt(t),a=Ce(t,r),n=l=>{let d=l.target.value;e.reveal(d?Ce(t,d)[0]?.line??1:1)};return u`<div class="bar"
		><select class="object" aria-label=${o("object")} @change=${n}
			><option value="" ?selected=${!r}>${o("general")}</option
			>${s.map(l=>u`<option value=${l} ?selected=${l===r}>${l}</option>`)}</select
		><select
			class="procedure"
			aria-label=${o("procedure")}
			@change=${l=>e.reveal(Number(l.target.value)||1)}
			>${r?b:u`<option value="0" ?selected=${!i}>${o("declarations")}</option>`}${a.map(l=>u`<option value=${l.line} ?selected=${l===i}
						>${bt(l)}</option
					>`)}</select
		><span class="position">${o("position",e.caret)}</span>${e.readOnly?u`<span class="read-only">${o("readOnly")}</span>`:b}</div
	>`}function wt(e){let t=[0],i=e.indexOf(`
`);for(;i!==-1;)t.push(i+1),i=e.indexOf(`
`,i+1);return t}function R(e,t){let i=0,o=e.length-1;for(;i<o;){let r=i+o+1>>1;(e[r]??0)<=t?i=r:o=r-1}return i}function ae(e,t){let i=R(e,t);return{line:i+1,column:t-(e[i]??0)+1}}function yt(e,t,i,o=1){let r=Math.min(Math.max(0,Math.trunc(i)-1),e.length-1),s=e[r]??0,a=r+1<e.length?(e[r+1]??t.length)-1:t.length;return Math.min(s+Math.max(0,Math.trunc(o)-1),a)}function kt(e){return e.split(`
`).map(t=>t.endsWith("\r")?t.slice(0,-1):t)}function de(e){return/[ \t]_[ \t]*$/.test(e)}function xt(e,t,i=64){let o=t;for(;o>0&&t-o<i&&de(e[o-1]??"");)o--;return o}function Fe(e){return/^[ \t]*/.exec(e)?.[0]??""}function Ee(e,t){let i=null;for(let o of e)o.line<=t&&(!i||o.line>=i.line)&&(i=o);return i}function $t(e,t){let i=t;for(;i<e.length&&/[\p{L}\p{N}_]/u.test(e[i]??"");)i++;return Math.max(i,Math.min(t+1,e.length))}function Ke(e,t,i,o=1e4){if(!t)return[];let r=i.matchCase?e:e.toLocaleLowerCase(),s=i.matchCase?t:t.toLocaleLowerCase(),a=r.length===e.length&&s.length===t.length,n=a?r:e,l=a?s:t,d=/[\p{L}\p{N}_]/u,h=[],c=n.indexOf(l);for(;c!==-1&&h.length<o;){let v=c+l.length;(!i.wholeWord||!d.test(e[c-1]??"")&&!d.test(e[v]??""))&&h.push(c),c=n.indexOf(l,c+Math.max(1,l.length))}return h}var Mt={open:!1,replace:!1,query:"",replacement:"",matchCase:!1,wholeWord:!1,matches:[],current:-1,note:""};function te(e,t,i){let o=e.open?Ke(t,e.query,e):[],r=o.length?Math.max(0,o.findIndex(s=>s>=i)):-1;return{...e,matches:o,current:r}}function Ct(e,t){let i=Ke(e,t.query,t,Number.POSITIVE_INFINITY),o=i[0];if(o===void 0)return null;let r=(i.at(-1)??o)+t.query.length,s="",a=o;for(let n of i)s+=e.slice(a,n)+t.replacement,a=n+t.query.length;return{at:o,removed:e.slice(o,r),inserted:s,count:i.length}}function Se(e,t,i){let{matches:o}=e;if(!o.length)return{...e,current:-1};let r;if(i){r=-1;for(let s=o.length-1;s>=0;s--)if((o[s]??0)<t){r=s;break}r<0&&(r=o.length-1)}else r=o.findIndex(s=>s>=t),r<0&&(r=0);return{...e,current:r}}function Et(e,t){return e.note?e.note:e.query?e.matches.length?t("matchCount",{current:e.current+1,total:e.matches.length}):t("noMatches"):""}function St(e,t,i,o){if(!e.open)return b;let r=a=>{a.isComposing||(a.key==="Enter"||a.key==="F3"?(a.preventDefault(),o.step(a.shiftKey)):a.key==="Escape"&&(a.preventDefault(),a.stopPropagation(),o.close()))},s=!e.matches.length||i;return u`<div class="find" role="search" aria-label=${t("find")} @keydown=${r}
		><label
			><span>${t("findWhat")}</span
			><input
				class="find-query"
				type="text"
				autocomplete="off"
				spellcheck="false"
				aria-describedby="find-status"
				.value=${E(e.query)}
				@input=${a=>o.change({query:a.target.value,note:""})} /></label
		>${e.replace?u`<label
						><span>${t("replaceWith")}</span
						><input
							class="find-replacement"
							type="text"
							autocomplete="off"
							spellcheck="false"
							.value=${E(e.replacement)}
							@input=${a=>o.change({replacement:a.target.value})}
					/></label>`:b}<label class="check"
			><input
				type="checkbox"
				.checked=${E(e.matchCase)}
				@change=${a=>o.change({matchCase:a.target.checked,note:""})}
			/><span>${t("matchCase")}</span></label
		><label class="check"
			><input
				type="checkbox"
				.checked=${E(e.wholeWord)}
				@change=${a=>o.change({wholeWord:a.target.checked,note:""})}
			/><span>${t("wholeWord")}</span></label
		><button
			type="button"
			data-action="find-previous"
			?disabled=${!e.matches.length}
			@click=${()=>o.step(!0)}
			>${t("findPrevious")}</button
		><button
			type="button"
			data-action="find-next"
			?disabled=${!e.matches.length}
			@click=${()=>o.step(!1)}
			>${t("findNext")}</button
		>${e.replace?u`<button
							type="button"
							data-action="replace"
							?disabled=${s}
							@click=${o.replaceOne}
							>${t("replace")}</button
						><button
							type="button"
							data-action="replace-all"
							?disabled=${s}
							@click=${o.replaceAll}
							>${t("replaceAll")}</button
						>`:b}<span id="find-status" class="find-status" role="status" aria-live="polite"
			>${Et(e,t)}</span
		><button
			type="button"
			class="find-close"
			aria-label=${t("closeFind")}
			title=${t("closeFind")}
			@click=${o.close}
			>×</button
		></div
	>`}var Lt=class{constructor(e){this.host=e}host;open(e){let{area:t,code:i}=this.host,o=t?i.slice(t.selectionStart,t.selectionEnd):"",r=o&&!o.includes(`
`)?o:this.host.find.query;this.host.find=te({...this.host.find,open:!0,replace:e,query:r,note:""},i,this.host.anchor);let s=this.host.renderRoot.querySelector(".find-query");s?.select(),s?.focus()}step(e){let t=this.host.area,i=e?t?.selectionStart??0:t?.selectionEnd??0;if(!this.host.find.open||!this.host.find.query)return this.open(!1);this.host.find=Se(this.host.find,i,e),this.selectMatch()}selectMatch(){let{find:e}=this.host,t=e.matches[e.current];t!==void 0&&this.host.select(t,t+e.query.length)}replaceOne(){let{find:e}=this.host,t=e.matches[e.current];t!==void 0&&(this.host.replace(t,t+e.query.length,e.replacement),this.host.find=Se(this.host.find,t+e.replacement.length,!1),this.selectMatch())}replaceAll(){let e=this.host.readOnly?null:Ct(this.host.code,this.host.find);e&&(this.host.replace(e.at,e.at+e.removed.length,e.inserted,[e.at,e.at]),this.host.find={...this.host.find,note:this.host.t("replacedCount",{count:e.count})})}get actions(){return{change:e=>{this.host.find=te({...this.host.find,...e},this.host.code,this.host.anchor),e.query!==void 0&&this.selectMatch()},step:e=>this.step(e),replaceOne:()=>this.replaceOne(),replaceAll:()=>this.replaceAll(),close:()=>{this.host.find={...this.host.find,open:!1,matches:[],current:-1},this.host.focusCode()}}}},F=4;function Ot(e,t,i,o){let r=R(t,i),s=R(t,Math.max(i,o-(o>i?1:0))),a=o-i>=Rt(e,t,r)&&o>i;if(r===s&&!a){let n=i-(t[r]??0),l=" ".repeat(F-n%F);return{start:i,end:o,insert:l,select:[i+l.length,i+l.length]}}return Ge(e,t,r,s,1)}function Tt(e,t,i,o){let r=R(t,i),s=R(t,Math.max(i,o-(o>i?1:0)));return Ge(e,t,r,s,-1)}function Rt(e,t,i){let o=t[i]??0;return(i+1<t.length?(t[i+1]??e.length)-1:e.length)-o}function Ge(e,t,i,o,r){let s=t[i]??0,a=o+1<t.length?(t[o+1]??e.length)-1:e.length,n=e.slice(s,a).split(`
`).map(l=>{if(r>0)return l.trim()?" ".repeat(F)+l:l;let d=Fe(l),h=0,c=0;for(;h<d.length&&c<F;)c+=d[h]==="	"?F:1,h++;return l.slice(h)}).join(`
`);return{start:s,end:a,insert:n,select:[s,s+n.length]}}function Dt(e,t,i,o){let r=R(t,i),s=`
${Fe(e.slice(t[r]??0,i))}`;return{start:i,end:o,insert:s,select:[i+s.length,i+s.length]}}var Nt=class{constructor(e){this.host=e}host;leaving=!1;apply(e,t){let i=e(this.host.code,this.host.offsets,t.selectionStart,t.selectionEnd);this.host.replace(i.start,i.end,i.insert,i.select)}keydown(e){let t=this.host.area;if(!t||e.isComposing)return;this.host.noteSelection();let i=this.leaving;this.leaving=!1;let o=e.ctrlKey||e.metaKey,r=e.key.length===1?e.key.toLowerCase():e.key;if(r==="Escape")e.preventDefault(),e.stopPropagation(),this.leaving=!0;else if(r==="Tab"&&!o&&!e.altKey){if(i||this.host.readOnly)return;e.preventDefault(),this.apply(e.shiftKey?Tt:Ot,t)}else if(r==="Enter"&&!o&&!e.altKey&&!e.shiftKey){if(this.host.readOnly)return;e.preventDefault(),this.apply(Dt,t)}else o&&!e.altKey&&(r==="z"||r==="y")?(e.preventDefault(),r==="y"||e.shiftKey?this.host.redo():this.host.undo()):o&&!e.altKey&&(r==="f"||r==="h")?(e.preventDefault(),this.host.openFind(r==="h"&&!this.host.readOnly)):r==="F3"&&(e.preventDefault(),this.host.findStep(e.shiftKey))}beforeInput(e){if(e.inputType==="historyUndo"||e.inputType==="historyRedo"){e.preventDefault(),e.inputType==="historyUndo"?this.host.undo():this.host.redo();return}this.host.noteSelection()}},fe=2e3,Xe=2e3,It=500,Pt=4e3,At=class{cache=new Map;lastMs=0;lastLines=0;reset(){this.cache.clear()}tokens(e,t,i,o){if(this.lastMs=0,!o)return e.slice(t,i).map(()=>[]);let r=a=>{let n=this.cache.get(a);return!!n&&n.text===e[a]&&n.continued===de(e[a-1]??"")},s=!1;for(let a=t;a<i&&!s;a++)s=!r(a);return s&&this.fill(e,t,i,o),e.slice(t,i).map((a,n)=>this.cache.get(t+n)?.tokens??[])}fill(e,t,i,o){this.cache.size>Pt&&this.cache.clear();let r=xt(e,t),s=e.slice(r,i).map(f=>f.length>fe?"":f),a=[],n=0;for(let f of s)a.push(n),n+=f.length+1;let l=performance.now(),d=[];try{d=o(s.join(`
`))}catch{d=[]}this.lastMs=performance.now()-l,this.lastLines=s.length;let h=s.map(()=>[]),c=0,v=Array.isArray(d)?[...d].sort((f,p)=>f.start-p.start):[];for(let f of v)if(f.end>f.start){for(;c+1<a.length&&(a[c+1]??0)<=f.start;)c++;for(let p=c;p<s.length;p++){let m=a[p]??0,$=s[p]?.length??0;if(f.start>=m+$+1)continue;if(f.end<=m)break;let g=Math.max(0,f.start-m),y=Math.min($,f.end-m),x=h[p];y>g&&x&&x.length<Xe&&x.push({kind:f.kind,start:g,end:y})}}e.slice(r,i).forEach((f,p)=>{let m=r+p;this.cache.set(m,{text:f,continued:de(e[m-1]??""),tokens:h[p]??[]})})}},Y=(e,t,i)=>Math.min(Math.max(e,t),i);function jt(e,t,i,o=0,r=e.length){let s=Y(o,0,e.length),a=Y(r,s,e.length);if(a<=s)return[];let n=[...t].sort((g,y)=>g.start-y.start),l=[],d=s;for(let g of n){if(l.length>=Xe)break;let y=Math.max(g.start,d),x=Math.min(g.end,a);x<=y||(l.push({kind:g.kind,start:y,end:x}),d=x)}let h=[];for(let g of i){if(h.length>=2*It)break;let y=Y(g.start,s,a),x=Y(g.end,s,a);x<=y||(h.push({at:y,className:g.className,delta:1}),h.push({at:x,className:g.className,delta:-1}))}h.sort((g,y)=>g.at-y.at||g.delta-y.delta);let c=new Set([s,a]);for(let g of l)c.add(g.start).add(g.end);for(let g of h)c.add(g.at);let v=[...c].sort((g,y)=>g-y),f=[],p=[],m=0,$=0;for(let g=0;g+1<v.length;g++){let y=v[g],x=v[g+1];for(;$<h.length&&h[$].at<=y;){let{className:pe,delta:ft}=h[$++];ft>0?f.push(pe):f.splice(f.indexOf(pe),1)}for(;m<l.length&&l[m].end<=y;)m++;let P=l[m],A=[P&&P.start<=y?`t-${P.kind}`:"",...f].filter(Boolean).join(" "),ie=p.at(-1);ie&&ie.className===A?ie.text+=e.slice(y,x):p.push({text:e.slice(y,x),className:A})}return p}var H=19,Le=40,Bt=40;function Oe(e,t,i){let o=Math.floor(Math.max(0,e)/H),r=t>0?Math.ceil(t/H)+1:Bt;return{from:Math.max(0,o-Le),to:Math.min(i,o+r+Le)}}var qt={error:"sq-error",warning:"sq-warning",info:"sq-info"};function _t(e,t,i){let o=new Map;for(let r of t){let s=Math.trunc(r.line)-1;if(s<i.from||s>=i.to)continue;let a=e[s]??"",n=Math.min(Math.max(0,Math.trunc(r.column)-1),Math.max(0,a.length-1)),l=r.length?Math.min(a.length,n+r.length):$t(a,n),d=o.get(s)??[];d.push({start:n,end:Math.max(l,n+1),className:qt[r.severity]??"sq-error"}),o.set(s,d)}return o}function zt(e,t,i,o){if(!t.open||!t.query)return;let r=e[i.from]??0,s=e[i.to]??Number.POSITIVE_INFINITY,a=0,n=t.matches.length;for(;a<n;){let l=a+n>>1;(t.matches[l]??0)<r?a=l+1:n=l}for(let l=a;l<t.matches.length;l++){let d=t.matches[l];if(d>=s)break;let h=R(e,d),c=d-(e[h]??0),v=o.get(h)??[],f=l===t.current?" find-current":"";v.push({start:c,end:c+t.query.length,className:`find-match${f}`}),o.set(h,v)}}function Ht(e,t,i){let o=i>0?i:8,r=Math.floor(Math.max(0,e)/o),s=Math.ceil((t>0?t:1200)/o);return{from:Math.max(0,r-200),to:r+s+200,width:o}}var W=4;function Vt(e,t){let i=0,o=0;for(;o<e.length&&!(i>=t.from&&i%W===0);o++){let a=e.charCodeAt(o);if(a===9)i+=W-i%W;else if(a>=32&&a<=126)i++;else return null}let r=i,s=o;for(;s<e.length&&i<t.to;s++)i+=e.charCodeAt(s)===9?W-i%W:1;return{from:o,to:s,column:r}}function Ut(e,t){for(let i=t.from;i<t.to;i++)if((e[i]?.length??0)>fe)return!0;return!1}function Wt(e){let{lines:t,window:i,columns:o}=e,r=e.tokens.tokens(t,i.from,i.to,e.highlighter),s=_t(t,e.diagnostics,i);zt(e.starts,e.find,i,s);let a=[],n=[];for(let l=i.from;l<i.to;l++){let d=`top: ${l*H}px`,h=t[l]??"",c=h.length>fe?Vt(h,o):null,{from:v,to:f,column:p}=c??{from:0,to:h.length,column:0},m=jt(h,r[l-i.from]??[],s.get(l)??[],v,f),$=p?`${d}; margin-left: ${p*o.width}px`:d,g=l+1,y=e.debugLines?.current===g,x=e.debugLines?.points.has(g),P=e.debugLines?.toggle;a.push(u`<div
				class="number"
				style=${d}
				data-line=${g}
				?data-breakpoint=${x}
				?data-condition=${e.debugLines?.conditions?.has(g)}
				?data-next=${y}
				?data-toggle=${!!P}
				@click=${P?()=>P(g):void 0}
				>${g}</div
			>`),n.push(u`<div class="line" style=${$} ?data-next=${y} ?data-breakpoint=${x}
				>${m.map(A=>A.className?u`<span class=${A.className}>${A.text}</span>`:A.text)}</div
			>`)}return{numbers:a,lines:n}}var Ft=64,Kt=class{constructor(e){this.host=e,e.addController(this)}host;charWidth=0;observer;observed=null;connected=!1;columns(e){return Ht(e?.scrollLeft??0,e?.clientWidth??0,this.charWidth)}hostConnected(){this.connected=!0,this.host.ownerDocument.fonts?.ready.then(()=>{this.connected&&this.refresh()})}hostDisconnected(){this.connected=!1,this.observer?.disconnect(),this.observer=void 0,this.observed=null}hostUpdated(){this.observe(),!this.charWidth&&this.measure()&&this.host.requestUpdate()}refresh(){this.measure(),this.host.requestUpdate()}measure(){let e=(this.host.renderRoot.querySelector(".measure")?.getBoundingClientRect().width??0)/Ft;return!(e>0)||e===this.charWidth?!1:(this.charWidth=e,!0)}observe(){let e=this.host.renderRoot.querySelector(".view");!e||e===this.observed||(this.observer??=this.makeObserver(),this.observed&&this.observer?.unobserve(this.observed),this.observed=e,this.observer?.observe(e))}makeObserver(){let e=this.host.ownerDocument.defaultView?.ResizeObserver;return e?new e(()=>{this.connected&&this.refresh()}):void 0}},Gt=`/* The code window: a toolbar row, an optional find row, and the gutter beside a textarea that
   sits over the drawn lines. The textarea's text is transparent: what shows is the overlay, line
   for line on the same metrics. Hosts may set --office-vba-* colours. */
:host {
	--_line: 19px;
	--_pad: 4px;
	--_mono: ui-monospace, 'Cascadia Mono', Consolas, 'Courier New', monospace;
	--_keyword: var(--office-vba-keyword, light-dark(#00007f, #6cb0f5));
	--_type: var(--office-vba-type, light-dark(#00607f, #4ec9b0));
	--_comment: var(--office-vba-comment, light-dark(#007a00, #74b45f));
	--_string: var(--office-vba-string, light-dark(#a31515, #e3a27f));
	--_number: var(--office-vba-number, light-dark(#09644c, #b5cea8));
	--_directive: var(--office-vba-directive, light-dark(#7a1fa2, #d19ae0));
	--_header: var(--office-vba-header, var(--office-muted-foreground));
	--_invalid: var(--office-vba-invalid, var(--office-danger));
	display: flex;
	flex-direction: column;
	min-height: 0;
	min-width: 0;
	background: var(--office-background);
	color: var(--office-foreground);
	font: var(--office-font-size) / 1.3 var(--office-font);
}
:host([hidden]) {
	display: none !important;
}
.bar,
.find {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--office-space-2);
	padding: var(--office-space-1) var(--office-space-2);
	border-bottom: var(--office-border-width) solid var(--office-border);
	background: var(--office-surface);
}
.object,
.procedure {
	min-width: 10rem;
	max-width: 100%;
	min-height: var(--office-control-height);
	border: var(--office-border-width) solid var(--office-control-border);
	border-radius: var(--office-radius);
	background: var(--office-background);
	color: var(--office-foreground);
	font: inherit;
}
.position {
	margin-inline-start: auto;
	color: var(--office-foreground);
	font-variant-numeric: tabular-nums;
}
.read-only {
	padding: 0 var(--office-space-2);
	border-radius: var(--office-radius);
	background: var(--office-notice-background);
	color: var(--office-notice-foreground);
}
.find label {
	display: inline-flex;
	align-items: center;
	gap: var(--office-space-2);
}
.find label.check {
	gap: var(--office-space-1);
}
.find input[type='text'] {
	width: 12rem;
	min-height: var(--office-control-height);
	padding: 0 var(--office-space-1-5);
	border: var(--office-border-width) solid var(--office-control-border);
	border-radius: var(--office-radius);
	background: var(--office-background);
	color: var(--office-foreground);
	font: inherit;
}
.find button {
	min-height: var(--office-control-height);
	padding: 0 var(--office-space-2);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius);
	background: var(--office-background);
	color: var(--office-foreground);
	font: inherit;
	cursor: pointer;
}
.find button:hover:not(:disabled) {
	background: var(--office-selected);
}
.find button:disabled {
	color: var(--office-muted-foreground);
	cursor: default;
}
.find-status {
	color: var(--office-foreground);
}
.find-close {
	margin-inline-start: auto;
	min-width: var(--office-control-height);
}
.procedure:focus-visible,
.find input:focus-visible,
.find button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
.view {
	position: relative;
	display: flex;
	flex: 1 1 auto;
	min-height: 0;
	font: 13px / var(--_line) var(--_mono);
	font-variant-ligatures: none;
	tab-size: 4;
}
.gutter {
	position: relative;
	flex: none;
	width: 4.5em;
	overflow: hidden;
	border-inline-end: var(--office-border-width) solid var(--office-border);
	background: var(--office-background);
	color: var(--office-muted-foreground);
	text-align: end;
	user-select: none;
}
.gutter-layer,
.layer {
	position: absolute;
	inset: 0;
	padding-top: var(--_pad);
	will-change: transform;
}
.number,
.line {
	position: absolute;
	height: var(--_line);
	white-space: pre;
}
.number {
	inset-inline: 0;
	margin-top: var(--_pad);
	padding-inline-end: var(--office-space-2);
}
.line {
	left: 0;
	margin-top: var(--_pad);
	padding-left: var(--office-space-2);
}
.number[data-toggle] {
	cursor: pointer;
}
.number[data-toggle]:hover {
	background: var(--office-selected);
}
.number[data-breakpoint]::before,
.number[data-next]::after {
	content: '';
	position: absolute;
	inset-inline-start: var(--office-space-1);
	top: 50%;
	transform: translateY(-50%);
	width: 10px;
	height: 10px;
	border-radius: 50%;
	background: var(--office-danger);
}
/* A ring: this breakpoint does not always pause. */
.number[data-condition]::before {
	box-sizing: border-box;
	border: 3px solid var(--office-danger);
	background: transparent;
}
.number[data-next]::after {
	width: 14px;
	height: 14px;
	border-radius: 0;
	background: var(--office-accent-ink);
	clip-path: polygon(0 34%, 50% 34%, 50% 0, 100% 50%, 50% 100%, 50% 66%, 0 66%);
}
.number[data-next][data-breakpoint]::before {
	inset-inline-start: calc(var(--office-space-1) + 15px);
}
.line[data-breakpoint] {
	background: color-mix(in srgb, var(--office-danger) 12%, transparent);
}
.line[data-next] {
	min-width: 100%;
	background: color-mix(in srgb, var(--office-warning) 23%, transparent);
	box-shadow: inset 3px 0 var(--office-warning);
}
@media (forced-colors: active) {
	.number[data-next]::after,
	.number[data-breakpoint]::before {
		forced-color-adjust: none;
		background: CanvasText;
	}
	.number[data-condition]::before {
		border-color: CanvasText;
		background: transparent;
	}
	.line[data-next] {
		outline: 1px solid Highlight;
	}
}
.code {
	position: relative;
	flex: 1 1 auto;
	min-width: 0;
}
.overlay {
	position: absolute;
	inset: 0;
	overflow: hidden;
	pointer-events: none;
}
.layer {
	padding-top: 0;
}
textarea {
	position: absolute;
	inset: 0;
	box-sizing: border-box;
	width: 100%;
	height: 100%;
	margin: 0;
	padding: var(--_pad) var(--office-space-2);
	border: 0;
	outline: none;
	resize: none;
	overflow: auto;
	background: transparent;
	color: transparent;
	caret-color: var(--office-foreground);
	font: inherit;
	font-variant-ligatures: none;
	white-space: pre;
	tab-size: 4;
}
.code:focus-within {
	box-shadow: inset 0 0 0 var(--office-focus-width) var(--office-ring);
}
textarea::selection {
	background: color-mix(in srgb, var(--office-accent) 30%, transparent);
	color: transparent;
}
.t-keyword {
	color: var(--_keyword);
}
.t-type {
	color: var(--_type);
}
.t-comment {
	color: var(--_comment);
}
.t-string,
.t-date {
	color: var(--_string);
}
.t-number {
	color: var(--_number);
}
.t-directive {
	color: var(--_directive);
}
.t-header {
	color: var(--_header);
}
.t-invalid {
	color: var(--_invalid);
}
.sq-error,
.sq-warning,
.sq-info {
	text-decoration: underline wavy;
	text-decoration-skip-ink: none;
	text-underline-offset: 3px;
}
.sq-error {
	text-decoration-color: var(--office-danger);
}
.sq-warning {
	text-decoration-color: var(--office-warning);
}
.sq-info {
	text-decoration-color: var(--office-accent);
}
.find-match {
	background: color-mix(in srgb, var(--office-warning) 30%, transparent);
	border-radius: 2px;
}
.find-match.find-current {
	outline: 1px solid var(--office-warning);
}
.sr-only {
	position: absolute;
	width: 1px;
	height: 1px;
	margin: 0;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}
/* One run of 64 digits in the code font: its width gives the column width long lines use. */
.measure {
	position: absolute;
	visibility: hidden;
	white-space: pre;
	font: inherit;
}
@media (pointer: coarse) {
	.object,
	.procedure,
	.find input[type='text'],
	.find button {
		min-height: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	/* System colours replace the highlighting: show the textarea's own text, hide the overlay. */
	.overlay {
		display: none;
	}
	textarea {
		color: CanvasText;
		caret-color: CanvasText;
	}
	.code:focus-within {
		box-shadow: none;
		outline: 2px solid Highlight;
	}
	.gutter,
	.bar,
	.find {
		border-color: CanvasText;
	}
	.find button:disabled {
		color: GrayText;
	}
}
`,Z=64,Xt=class{text="";lines=[""];starts=[0];crlf=!1;source="";load(e){if(e===this.source)return!1;let t=String(e??""),i=t.replace(/\r\n?/g,`
`);return this.crlf=t.includes(`\r
`),this.source=t,i===this.text?!1:(this.text=i,this.lines=kt(i),this.starts=wt(i),!0)}get value(){return this.source??=this.crlf?this.text.replace(/\n/g,`\r
`):this.text,this.source}apply(e,t){let{at:i,removed:o,inserted:r}=e,s=R(this.starts,i),a=R(this.starts,i+o.length),n=this.starts[s]??0,l=this.starts[a+1];this.text=t??this.text.slice(0,i)+r+this.text.slice(i+o.length);let d=r.length-o.length,h=l===void 0?this.text.length:l+d-1,c=this.text.slice(n,h).split(`
`);if(c.length===a-s+1){let v=n;for(let f=0;f<c.length;f++){let p=c[f];this.lines[s+f]=p,this.starts[s+f]=v,v+=p.length+1}if(d)for(let f=a+1;f<this.starts.length;f++)this.starts[f]=this.starts[f]+d}else{let v=[],f=n;for(let m of c)v.push(f),f+=m.length+1;this.lines=this.lines.slice(0,s).concat(c,this.lines.slice(a+1));let p=this.starts.slice(a+1);for(let m=0;m<p.length;m++)p[m]=p[m]+d;this.starts=this.starts.slice(0,s).concat(v,p)}this.source=null}};function Te(e,t,i,o){let r=t.length-e.length,s=Math.max(0,Math.min(i[0],o[0],e.length,t.length)),a=Math.min(t.length,Math.max(i[1]+r,o[1],s)),n=a-r;for(n>=s&&n<=e.length&&e.slice(Math.max(0,s-Z),s)===t.slice(Math.max(0,s-Z),s)&&e.slice(n,n+Z)===t.slice(a,a+Z)||(s=0,a=t.length,n=e.length);s<n&&s<a&&e.charCodeAt(s)===t.charCodeAt(s);)s++;for(;n>s&&a>s&&e.charCodeAt(n-1)===t.charCodeAt(a-1);)n--,a--;return s===n&&s===a?null:{at:s,removed:e.slice(s,n),inserted:t.slice(s,a),before:i,after:o}}var Yt=class{constructor(e=100,t=()=>Date.now()){this.depth=e,this.now=t}depth;now;done=[];undone=[];lastTime=0;sealed=!0;get canUndo(){return this.done.length>0}get canRedo(){return this.undone.length>0}push(e,t=!1){this.undone.length=0;let i=this.now(),o=this.done.at(-1);t&&!this.sealed&&o&&i-this.lastTime<1e3&&Zt(o,e)?this.done[this.done.length-1]={at:o.at,removed:o.removed,inserted:o.inserted+e.inserted,before:o.before,after:e.after}:(this.done.push(e),this.done.length>this.depth&&this.done.shift()),this.lastTime=i,this.sealed=!t||/\n/.test(e.inserted)}seal(){this.sealed=!0}undo(){let e=this.done.pop()??null;return e&&this.undone.push(e),this.sealed=!0,e}redo(){let e=this.undone.pop()??null;return e&&this.done.push(e),this.sealed=!0,e}clear(){this.done.length=0,this.undone.length=0,this.sealed=!0}};function Zt(e,t){return!e.removed&&!t.removed&&t.at===e.at+e.inserted.length&&!/\n/.test(e.inserted)}var Qt="office-vba-code-change";function Jt(e){return e.length===1||e.length===2&&(e.codePointAt(0)??0)>65535}var ei=class{constructor(e){this.host=e}host;buffer=new Xt;history=new Yt;tokens=new WeakMap;composing=null;reset(){this.history.clear(),this.composing=null}replace(e,t,i,o){let r=this.host.area;if(!r||this.host.readOnly)return;let s=this.buffer.text.slice(e,t);if(!s&&!i)return;let a={at:e,removed:s,inserted:i,before:[r.selectionStart,r.selectionEnd],after:o??[e+i.length,e+i.length]};this.write(a),this.history.push(a,!1),this.changed(a)}changed(e,t=!1){if(!e.removed&&!this.composing)return this.host.changed();let i=this.composing?.token??this.tokens.get(e)??{};this.tokens.set(e,i),this.host.changed({token:i,undo:t})}undo(){!this.host.area||this.host.readOnly||this.travel(this.history.undo(),!0)}redo(){!this.host.area||this.host.readOnly||this.travel(this.history.redo(),!1)}travel(e,t){!e||!this.host.area||this.host.readOnly||(this.write({at:e.at,removed:t?e.inserted:e.removed,inserted:t?e.removed:e.inserted,before:e.after,after:t?e.before:e.after}),this.changed(e,t))}write(e){let t=this.host.area;if(!t)return;let i=t.scrollTop;t.setRangeText(e.inserted,e.at,e.at+e.removed.length),t.scrollTop=i,t.setSelectionRange(e.after[0],e.after[1]),this.buffer.apply(e),this.composing&&(this.composing={text:this.buffer.text,before:e.after,token:{}})}input(e,t){let i=this.take(t);return i?(this.composing||this.history.push(i,e.inputType==="insertText"&&Jt(i.inserted)),this.changed(i),!0):!1}compose(e,t){let i=this.host.area;if(!i)return;if(e.type==="compositionstart"){this.history.seal(),this.composing={text:this.buffer.text,before:[i.selectionStart,i.selectionEnd],token:{}};return}let o=this.composing;if(this.composing=null,!o)return;this.take(t)&&this.host.changed({token:o.token,undo:!1});let r=[i.selectionStart,i.selectionEnd],s=Te(o.text,this.buffer.text,o.before,r);s&&(this.tokens.set(s,o.token),this.history.push(s,!1))}take(e){let t=this.host.area;if(!t)return null;let i=t.value,o=[t.selectionStart,t.selectionEnd],r=Te(this.buffer.text,i,e,o);return r&&this.buffer.apply(r,i),r}};function ti(e){let{on:t}=e,i=`translate(${-e.scrollLeft}px, ${-e.scrollTop}px)`;return u`<div class="view"
		><div class="gutter" aria-hidden="true"
			><div class="gutter-layer" style="transform: translateY(${-e.scrollTop}px)"
				>${e.numbers}</div
			></div
		><div class="code"
			><div class="overlay" aria-hidden="true"
				><span class="measure">${"0".repeat(64)}</span
				><div class="layer" style="transform: ${i}">${e.lines}</div></div
			><textarea
				wrap="off"
				spellcheck="false"
				autocapitalize="off"
				autocomplete="off"
				aria-label=${e.label}
				aria-describedby="hint"
				?readonly=${e.readOnly}
				@input=${t.input}
				@beforeinput=${t.beforeInput}
				@compositionstart=${t.compose}
				@compositionend=${t.compose}
				@keydown=${t.keydown}
				@scroll=${t.scroll}
				@keyup=${t.moved}
				@pointerup=${()=>{t.seal(),t.moved()}}
				@blur=${t.seal}
			></textarea></div
	></div>`}var ii=class extends _{static styles=B(Gt);static properties={readOnly:{attribute:"read-only",...U},label:{type:String},highlighter:{attribute:!1},diagnostics:{attribute:!1},debugLines:{attribute:!1},procedures:{attribute:!1},locale:{type:String},strings:{attribute:!1},find:{state:!0}};session=new ei(this);tokens=new At;keys=new Nt(this);finder=new Lt(this);window={from:0,to:0};columns={from:0,to:0,width:8};measure=new Kt(this);selection=[0,0];last={inputMs:0,highlightMs:0,highlightLines:0};constructor(){super(),this.readOnly=!1,this.label="",this.highlighter=null,this.diagnostics=[],this.debugLines=null,this.procedures=[],this.locale="",this.strings=null,this.find=Mt}get value(){return this.buffer.value}set value(e){if(!this.buffer.load(e))return;this.session.reset(),this.selection=[0,0];let t=this.area;t&&(t.value=this.buffer.text,t.setSelectionRange(0,0),t.scrollTop=0,t.scrollLeft=0),this.find.open&&(this.find=te(this.find,this.buffer.text,0)),this.requestUpdate()}get metrics(){return{...this.last}}get canUndo(){return this.session.history.canUndo}get canRedo(){return this.session.history.canRedo}get buffer(){return this.session.buffer}get caret(){return ae(this.buffer.starts,this.area?.selectionStart??this.selection[0])}get currentProcedure(){return Ee(this.procedures,this.caret.line)}get t(){return N(M(this.locale,this.strings))}get area(){return this.renderRoot.querySelector("textarea")}get code(){return this.buffer.text}get offsets(){return this.buffer.starts}focusCode(){this.area?.focus()}reveal(e,t=1,i=0){let o=this.area;if(!o)return;let r=yt(this.buffer.starts,this.buffer.text,e,t),s=Math.min(r+Math.max(0,i),this.buffer.text.length);o.focus(),o.setSelectionRange(r,s),this.selection=[r,s],this.scrollToLine(Math.max(0,Math.trunc(e)-1)),this.session.history.seal(),this.requestUpdate()}scrollToLine(e){let t=this.area;if(!t)return;let i=e*H,o=t.clientHeight||H*20;(i<t.scrollTop||i+H>t.scrollTop+o)&&(t.scrollTop=Math.max(0,i-Math.floor(o/3))),this.onScroll()}replace(e,t,i,o){this.session.replace(e,t,i,o)}undo(){this.session.undo()}redo(){this.session.redo()}changed(e){let t=performance.now(),i=this.area;this.selection=[i?.selectionStart??0,i?.selectionEnd??0],this.find.open?this.find=te(this.find,this.buffer.text,this.selection[0]):this.requestUpdate(),this.last.inputMs=performance.now()-t;let o=this;this.fire(Qt,{...e&&{history:e},get source(){return o.value}})}noteSelection(){let e=this.area;e&&(this.selection=[e.selectionStart,e.selectionEnd])}onScroll(){let e=this.area;if(!e)return;let t=this.renderRoot.querySelector(".layer"),i=this.renderRoot.querySelector(".gutter-layer");t&&(t.style.transform=`translate(${-e.scrollLeft}px, ${-e.scrollTop}px)`),i&&(i.style.transform=`translateY(${-e.scrollTop}px)`);let o=Oe(e.scrollTop,e.clientHeight,this.buffer.lines.length),r=this.measure.columns(e),s=Math.abs(r.from-this.columns.from)>100&&Ut(this.buffer.lines,this.window);(o.from<this.window.from||o.to>this.window.to||s)&&this.requestUpdate()}openFind(e){this.finder.open(e)}findStep(e){this.finder.step(e)}get anchor(){return this.selection[0]}select(e,t){let i=this.area;i&&(i.setSelectionRange(e,t),this.selection=[e,t],this.scrollToLine(ae(this.buffer.starts,e).line-1))}firstUpdated(){let e=this.area;e&&(e.value=this.buffer.text,e.setSelectionRange(0,0),e.scrollTop=0)}willUpdate(e){e.has("highlighter")&&this.tokens.reset()}render(){let e=this.t,t=this.area,{lines:i,starts:o}=this.buffer;this.window=Oe(t?.scrollTop??0,t?.clientHeight??0,i.length),this.columns=this.measure.columns(t);let r=Wt({lines:i,starts:o,window:this.window,columns:this.columns,tokens:this.tokens,highlighter:this.highlighter,diagnostics:this.diagnostics,debugLines:this.debugLines,find:this.find});this.last.highlightMs=this.tokens.lastMs,this.last.highlightLines=this.tokens.lastLines;let s=ae(o,t?.selectionStart??this.selection[0]);return u`${vt({procedures:this.procedures,current:Ee(this.procedures,s.line),caret:s,readOnly:this.readOnly,t:e,reveal:a=>this.reveal(a)})}${St(this.find,e,this.readOnly,this.finder.actions)}${ti({numbers:r.numbers,lines:r.lines,scrollTop:t?.scrollTop??0,scrollLeft:t?.scrollLeft??0,label:this.label?e("codePane",{module:this.label}):e("editorTitle"),readOnly:this.readOnly,on:{input:a=>this.session.input(a,this.selection),beforeInput:a=>this.keys.beforeInput(a),compose:a=>this.session.compose(a,this.selection),keydown:a=>this.keys.keydown(a),scroll:()=>this.onScroll(),moved:()=>this.requestUpdate(),seal:()=>this.session.history.seal()}})}<p id="hint" class="sr-only">${e("codeHint")}</p>`}},Ye=D("office-ui-vba-code-pane",()=>ii),ne=e=>/^[\p{L}\p{Nd}_]+$/u.test(e)?e.toLowerCase():e;function Ze(e,t){let{reason:i,name:o="",number:r=0,description:s=""}=e;return i==="name"?t("evaluateName",{name:o}):i==="statement"?t("evaluateStatement"):i==="frame"?t("evaluateFrame"):i==="limit"?t("evaluateLimit"):i==="type"?t("evaluateType"):i==="syntax"?`${t("evaluateSyntax")} ${s}`.trim():t("evaluateError",{number:r,description:s})}var oi=class{constructor(e){this.update=e}update;#e=[];lastPoint;#o;#s;#i=new Map;#r=new Map;#t;#l;#f=0;get running(){return!!this.#s}get snapshot(){return this.#l}get frame(){return this.#f}get current(){return this.#l?.stack[this.#f]}get breakpoints(){return this.#e}get watches(){return this.#i}get watchesFull(){return this.#i.size>=64}maxExpression=1024;explain=Ze;isWatched(e){return this.#i.has(ne(e))}result(e){return this.#r.get(e)}toggle(e,t){if(this.running||!e||t<1||!Number.isSafeInteger(t))return;let i=this.#e,o=i.findIndex(r=>r.module===e&&r.line===t);if(o>=0)this.#e=i.filter((r,s)=>s!==o);else if(i.length<1024&&e.length<=128)this.#e=[...i,{module:e,line:t}];else return;this.lastPoint={module:e,line:t,added:o<0},this.update()}setCondition(e,t,i){let o=i.trim()&&i;this.running||i.length>1024||(this.#e=this.#e.map(r=>r.module===e&&r.line===t?{module:e,line:t,...o&&{condition:o}}:r),this.update())}clearBreakpoints(e){this.running||(this.lastPoint=void 0,this.#e=e?this.#e.filter(t=>t.module!==e):[],this.update())}watch(e){let t=ne(e);!this.#i.delete(t)&&this.#i.size<64&&this.current?.locals.some(i=>i.name===e)&&this.#i.set(t,e),this.update()}addWatch(e){let t=e.trim(),i=ne(t);return!t||t.length>1024||/[\r\n]/.test(t)||!this.#i.has(i)&&this.#i.size>=64?!1:(this.#i.set(i,t),this.#h(),this.update(),!0)}removeWatch(e){this.#i.delete(e)&&this.update()}#h(){this.#r=new Map;let e=this.#r,t=new Set(this.current?.locals.map(o=>o.name.toLowerCase())),i=[...this.#i].filter(([o])=>!t.has(o));!this.#t||!this.#l||!i.length||this.#t.evaluate(i.map(([,o])=>o),this.#f).then(o=>{!o||e!==this.#r||(i.forEach(([r],s)=>o[s]&&e.set(r,o[s])),this.update())},()=>{})}async print(e){return(await this.#t?.print(e,this.#f))?.error}select(e){let t=this.#l?.stack[e];t&&(this.#f=e,this.#h(),this.update(t))}start(e,t){return this.lastPoint=void 0,this.#s=e,this.update(),{breakOnEntry:t,breakpoints:this.#e.flatMap(({module:i,line:o,condition:r})=>{let s=e.get(i.toLowerCase());return s===void 0?[]:[{module:i,line:o+s,...r&&{condition:r.trim()}}]})}}hold(e,t,i){let o=this.#s;if(this.#o||!o||t.aborted)return Promise.resolve("stop");let r=s=>({...s,line:Math.max(1,s.line-(o.get(s.module.toLowerCase())??0))});return e.stack.some(s=>!o.has(s.module.toLowerCase()))?Promise.resolve("stop"):(this.#l={...e,stack:e.stack.map(r),...e.deferredFrom?{deferredFrom:r(e.deferredFrom)}:{}},this.#f=0,this.#t=i,this.#h(),new Promise(s=>{let a=()=>this.resume("stop");t.addEventListener("abort",a,{once:!0}),this.#o=n=>{t.removeEventListener("abort",a),this.#o=void 0,this.#l=void 0,this.#t=void 0,this.#r=new Map,s(n),this.update()},this.update(this.current)}))}resume(e){this.#o?.(e)}end(){this.resume("stop"),this.#s=void 0,this.update()}reset(){this.lastPoint=void 0,this.#e=[],this.#i.clear(),this.end()}};function ri(e){if(e.defaultPrevented||e.altKey||e.metaKey)return;let{key:t,ctrlKey:i,shiftKey:o}=e;if(t==="F8"){if(!i)return o?"stepOver":"stepInto";if(o)return"stepOut"}if(t==="F9"&&i===o)return i?"clear":"toggle";if((t==="Pause"||t==="Cancel")&&i&&!o)return"pause"}var si={stepInto:w`<path d="M10 2v9 M6 7l4 4 4-4"></path><circle class="fill" cx="10" cy="16" r="2"></circle>`,stepOver:w`<path d="M2 10a8 8 0 0116 0 M14 7l4 4V6"></path><circle class="fill" cx="10" cy="15" r="2"></circle>`,stepOut:w`<path d="M10 12V3 M6 7l4-4 4 4"></path><circle class="fill" cx="10" cy="16" r="2"></circle>`,pause:w`<path class="fill" d="M5 4h3v12H5z M12 4h3v12h-3z"></path>`,breakpoint:w`<circle class="fill" cx="10" cy="10" r="6"></circle>`,condition:w`<circle cx="10" cy="10" r="7"></circle><path d="M7 8.5h6 M7 11.5h6"></path>`,clearBreakpoints:w`<circle cx="8" cy="8" r="5"></circle><path d="M12 12l6 6 M12 18l6-6"></path>`,run:w`<path class="fill" d="M6 4l10 6-10 6z"></path>`,reset:w`<rect class="fill" x="5" y="5" width="10" height="10" rx="1"></rect>`,module:w`<path d="M5 3h7l3 3v11H5z M12 3v3h3 M7.5 9.5h5 M7.5 12h5 M7.5 14.5h3"></path>`,class:w`<path d="M5 3h7l3 3v11H5z M12 3v3h3"></path><circle cx="10" cy="12" r="2.5"></circle>`,document:w`<path d="M3 4h14v12H3z M3 8h14 M8 8v8"></path>`,form:w`<path d="M3 4h14v12H3z M3 7h14 M6 10h8v2H6z"></path>`,folder:w`<path d="M2.5 5.5h5l1.5 1.5h8.5v8.5h-15z"></path>`,project:w`<path d="M3 3h6v6H3z M11 11h6v6h-6z M6 9v5h5"></path>`,find:w`<circle cx="8.5" cy="8.5" r="4.5"></circle><path d="M12 12l5 5"></path>`,undo:w`<path d="M7 5L3 9l4 4 M3 9h9a4 4 0 010 8H9"></path>`,redo:w`<path d="M13 5l4 4-4 4 M17 9H8a4 4 0 000 8h3"></path>`,remove:w`<path d="M4 6h12 M8 6V4h4v2 M6 6l1 11h6l1-11"></path>`,explorer:w`<path d="M3 4h4v4H3z M9 6h8 M5 8v8h4 M9 12h8 M9 16h8"></path>`,close:w`<path d="M5 5l10 10 M15 5L5 15"></path>`,collapse:w`<path d="M5 8l5 5 5-5"></path>`,expand:w`<path d="M5 12l5-5 5 5"></path>`};function I(e,t="glyph"){return u`<svg class=${t} viewBox="0 0 20 20" aria-hidden="true">${si[e]}</svg>`}function ai(e){return I(e==="standard"?"module":e,`glyph kind-${e}`)}var ni={critical:w`<circle class="disc" cx="16" cy="16" r="14"></circle><path class="mark" d="M11 11l10 10 M21 11L11 21"></path>`,question:w`<circle class="disc" cx="16" cy="16" r="14"></circle><path class="mark" d="M12 12.5a4 4 0 117 2.6c-1.6 1.4-3 2-3 4.4"></path><circle class="dot" cx="16" cy="23.5" r="1.6"></circle>`,exclamation:w`<path class="disc" d="M16 3l14 25H2z"></path><path class="mark" d="M16 11v9"></path><circle class="dot" cx="16" cy="24" r="1.6"></circle>`,information:w`<circle class="disc" cx="16" cy="16" r="14"></circle><circle class="dot" cx="16" cy="9.5" r="1.8"></circle><path class="mark" d="M16 14v10"></path>`};function li(e,t){return u`<svg class="msgbox-icon icon-${e}" viewBox="0 0 32 32" role="img" aria-label=${t}>${ni[e]}</svg>`}var Re=200,De=1024,ci=e=>e.length>De?`${e.slice(0,De)}\u2026`:e,di=6;function J(e,t=e.value){t!==e.value&&(e.value=t),e.rows=Math.min(di,t.split(`
`).length)}var hi=class{constructor(e){this.root=e}root;kept=[];recalled=[];recall=-1;get lines(){return this.kept.map(e=>e.text)}get log(){return this.root()?.querySelector(".immediate-log")??null}append(e,t=!1){let i=String(e).replace(/\r\n?/g,`
`).split(`
`);i.length>1&&i.at(-1)===""&&i.pop();let o=i.slice(-Re).map(a=>({text:ci(a),echo:t}));this.kept.push(...o);let r=Math.max(0,this.kept.length-Re);this.kept.splice(0,r);let s=this.log;if(s){if(s.childElementCount!==this.kept.length-o.length+r)return this.sync();for(let a=0;a<r;a++)s.firstElementChild?.remove();s.append(...o.map(a=>this.node(a))),s.scrollTop=s.scrollHeight}}clear(){this.kept=[],this.log?.replaceChildren()}sync(){let e=this.log;!e||e.childElementCount===this.kept.length||(e.replaceChildren(...this.kept.map(t=>this.node(t))),e.scrollTop=e.scrollHeight)}node(e){let t=document.createElement("div");return t.className=e.echo?"line echo":"line",t.textContent=e.text,t}onKey(e,t){let i=e.target;if(!e.isComposing){if(e.key==="Enter"){if(e.shiftKey)return;if(e.preventDefault(),e.ctrlKey)return i.readOnly?void 0:(i.setRangeText(`
`,i.selectionStart,i.selectionEnd,"end"),J(i));let o=i.value;if(!o.trim()||i.readOnly)return;this.recalled.push(o),this.recall=-1,J(i,""),this.append(o,!0),t(o)}else if((e.key==="ArrowUp"||e.key==="ArrowDown")&&this.recalled.length){if((e.key==="ArrowUp"?i.value.slice(0,i.selectionStart):i.value.slice(i.selectionEnd)).includes(`
`))return;e.preventDefault();let o=this.recalled.length-1;e.key==="ArrowUp"?this.recall=this.recall<0?o:Math.max(0,this.recall-1):this.recall=this.recall<0||this.recall>=o?-1:this.recall+1,J(i,this.recall<0?"":this.recalled[this.recall]??"")}}}};function ui(e,t,i){return u`<div
			class="immediate-log"
			role="log"
			aria-live="polite"
			aria-labelledby="tab-immediate"
			tabindex="0"
		></div
		><div class="immediate-input"
			><span class="prompt" aria-hidden="true">&gt;</span
			><textarea
				rows="1"
				autocomplete="off"
				spellcheck="false"
				aria-label=${e("immediateInput")}
				aria-describedby=${t?"immediate-reason":b}
				placeholder=${t?b:e("immediatePlaceholder")}
				?readonly=${!!t}
				aria-disabled=${t?"true":b}
				@keydown=${i}
				@input=${o=>J(o.currentTarget)}
			></textarea
			>${t?u`<span id="immediate-reason" class="reason">${t}</span>`:b}</div
		>`}function fi(e,t,i){return e.breakpoints.length?u`<table class="breakpoints" aria-label=${t("breakpoints")}>
		<thead
			><tr
				><th scope="col">${t("breakpoint")}</th><th scope="col">${t("breakpointCondition")}</th></tr
			></thead
		>
		<tbody
			>${e.breakpoints.map(({module:o,line:r,condition:s=""})=>{let a={module:o,line:r},n=({currentTarget:d})=>d.value,l=t("removeBreakpoint",a);return u`<tr
					><th scope="row"
						><button
							type="button"
							class="watch-toggle"
							aria-label=${l}
							title=${l}
							?disabled=${e.running}
							@click=${()=>e.toggle(o,r)}
							>${I("close")}</button
						><button type="button" @click=${()=>i(o,r)}
							>${t("breakpointAt",a)}</button
						></th
					>
					<td
						><input
							type="text"
							autocomplete="off"
							spellcheck="false"
							maxlength=${1024}
							data-point=${`${o}:${r}`}
							aria-label=${t("conditionFor",a)}
							placeholder=${t("conditionPlaceholder")}
							.value=${E(s)}
							?disabled=${e.running}
							@input=${d=>e.setCondition(o,r,n(d))}
							@change=${d=>e.setCondition(o,r,n(d).trim())} /></td
				></tr>`})}</tbody
		>
	</table>`:u`<p>${t("noBreakpoints")}</p>`}function C(e,t,i,o,r){return u`<button
		type="button"
		class=${r.text?"tool with-text":"tool"}
		data-tool=${r.id}
		aria-label=${r.text?b:t}
		aria-pressed=${r.pressed===void 0?b:String(r.pressed)}
		title=${r.title??t}
		tabindex="-1"
		?disabled=${!i}
		@click=${o}
		>${I(e,`glyph tool-${e}`)}${r.text?u`<span>${t}</span>`:b}</button
	>`}function pi(e,t,i){let o=e.debug;if(!o)return b;let r=!!o.snapshot,s=o.lastPoint,a=(n,l,d,h,c)=>C(n,t(l),c,()=>i.debugAction(d),{id:n,title:`${t(l)} (${h})`});return u`${a("pause","pauseRun","pause","Ctrl+Break",o.running&&!r)}
		${a("stepInto","stepInto","stepInto","F8",r||!e.running&&e.hasCode)}
		${a("stepOver","stepOver","stepOver","Shift+F8",r)}
		${a("stepOut","stepOut","stepOut","Ctrl+Shift+F8",r)}
		<span class="separator" role="separator" aria-orientation="vertical"></span>
		${a("breakpoint","toggleBreakpoint","toggle","F9",!e.running&&e.hasCode)}
		${C("condition",t("editCondition"),!e.running&&e.hasCode,()=>i.debugAction("condition"),{id:"condition"})}
		${a("clearBreakpoints","clearBreakpoints","clear","Ctrl+Shift+F9",!e.running&&!!o.breakpoints.length)}
		<span role="status" class="breakpoint-note"
			>${s?t(s.added?"breakpointSet":"breakpointRemoved",{module:s.module,line:s.line}):""}</span
		>`}function mi(e,t,i){let o=e.debug?.snapshot?.stack[0],r=e.editable&&!!e.module&&!e.module.readOnly&&e.module.kind!=="document",s=e.module?.kind==="document"?t("cannotRemoveDocument"):t("removeModule",{module:e.module?.name??""});return u`<div class="toolbar" role="toolbar" aria-label=${t("toolbar")}
		>${C("explorer",t("showExplorer"),!0,i.toggleExplorer,{id:"explorer",pressed:e.explorerOpen})}<span class="separator" role="separator" aria-orientation="vertical"></span>${C("module",`${t("insert")}: ${t("insertModule")}`,e.editable,()=>i.insert("standard"),{id:"insert-module"})}${C("class",`${t("insert")}: ${t("insertClassModule")}`,e.editable,()=>i.insert("class"),{id:"insert-class"})}${C("remove",t("removeModule",{module:e.module?.name??""}),r,i.remove,{id:"remove",title:s})}<span class="separator" role="separator" aria-orientation="vertical"></span
		>${C("undo",t("undo"),e.editable&&e.canUndo,i.undo,{id:"undo"})}${C("redo",t("redo"),e.editable&&e.canRedo,i.redo,{id:"redo"})}${C("find",t("find"),e.hasCode,()=>i.find(!1),{id:"find"})}${C("find",t("replace"),e.hasCode&&e.editable,()=>i.find(!0),{id:"replace",text:!0})}<span class="separator" role="separator" aria-orientation="vertical"></span>${C("run",t(o?"continueRun":"runSub"),!!o||e.hasCode&&!e.running,i.run,{id:"run",text:!0,title:o?`${t("continueRun")} (F5)`:t("runShortcut")})}${pi(e,t,i)}${C("reset",t("reset"),e.running,i.reset,{id:"reset"})}${e.running?u`<span class="running" role="status"
						>${o?t("pausedAt",{procedure:o.procedure,line:o.line}):t("running")}</span
					>`:b}</div
	>`}var gi={standard:"kindStandard",class:"kindClass",document:"kindDocument",form:"kindForm"};function bi(e,t,i){let{module:o}=e;return u`<section class="properties" aria-labelledby="properties-title"
		><h3 id="properties-title">${t("properties",{module:o.name})}</h3
		><div class="property"
			><label for="module-name">${t("nameProperty")}</label
			><input
				id="module-name"
				type="text"
				autocomplete="off"
				spellcheck="false"
				maxlength="31"
				?readonly=${!e.editable||o.readOnly||o.kind==="document"}
				aria-invalid=${e.error?"true":"false"}
				aria-describedby=${e.error?"module-name-error":b}
				.value=${E(e.draft)}
				@input=${r=>i.input(r.target.value)}
				@change=${()=>i.commit()}
				@keydown=${r=>{r.key==="Enter"?(r.preventDefault(),i.commit()):r.key==="Escape"&&e.draft!==o.name&&(r.preventDefault(),r.stopPropagation(),i.revert())}} /></div
		>${e.error?u`<p id="module-name-error" class="error" role="alert">${e.error}</p>`:b}<p
			class="kind"
			>${t(gi[o.kind]??"kindStandard")}</p
		></section
	>`}function vi(e,t,i){let{module:o}=e,r=e.project?.name??"";return u`<div class="side" id="side" ?hidden=${!e.open}
		><section class="explorer" aria-labelledby="explorer-title"
			><h3 id="explorer-title">${t("projectExplorer",{project:r})}</h3
			><office-ui-vba-project-tree
				.project=${e.project}
				.selected=${e.selected}
				.locale=${e.locale}
				.strings=${e.strings}
				@office-vba-module-select=${s=>i.select(s.detail.module)}
				@office-vba-module-open=${s=>i.open(s.detail.module)}
			></office-ui-vba-project-tree></section
		>${o?bi({module:o,draft:e.draft??o.name,error:e.error,editable:e.editable},t,i):b}</div
	>`}var Qe={error:"severityError",warning:"severityWarning",info:"severityInfo"},wi=(e,t)=>`${e.module.name}: ${t("problemAt",{line:e.line,column:e.column})}`,Ne=200,yi=(e,t)=>t(Qe[e]??"severityError");function ki(e,t,i){if(!e.length)return u`<p class="empty">${t("noProblems")}</p>`;let o=e.length-Ne;return u`<ul class="problems"
		>${e.slice(0,Ne).map(r=>u`<li
					><button
						type="button"
						class=${`problem ${Object.hasOwn(Qe,r.severity)?r.severity:"error"}`}
						@click=${()=>i(r)}
						><span class="severity">${yi(r.severity,t)}</span
						><span class="where">${wi(r,t)}</span
						><span class="message">${r.message}</span></button
					></li
				>`)}${o>0?u`<li class="more">${t("moreProblems",{count:o})}</li>`:""}</ul
	>`}function xi(e,t,i){let o=e.problems.filter(n=>n.severity==="error").length,r=(n,l)=>u`<button
			type="button"
			role="tab"
			id=${`tab-${n}`}
			aria-selected=${String(e.tab===n)}
			aria-controls=${`panel-${n}`}
			tabindex=${e.tab===n?"0":"-1"}
			@click=${()=>i.select(n)}
			>${l}</button
		>`,s=n=>e.open&&e.tab===n,a=n=>u`<div
			id=${`panel-${n}`}
			class="inspector"
			role="tabpanel"
			aria-labelledby=${`tab-${n}`}
			?hidden=${!s(n)}
		>
			${!s(n)||!e.debug?null:n==="breakpoints"?fi(e.debug,t,i.openLine):e.inspector?e.inspector.renderInspector(e.debug,t,n==="watches",I("close")):e.inspector===!1?u`<p>${t("inspectorMissing")}</p>`:null}
		</div>`;return u`<div class=${e.open?"bottom":"bottom closed"} id="bottom"
		><div class="tab-row"
			><div class="tabs" role="tablist"
				>${r("immediate",t("immediate"))}${r("errors",o?`${t("errorList")} (${o})`:t("errorList"))}${e.debug?[r("locals",t("locals")),r("watches",t("watches")),r("breakpoints",t("breakpoints"))]:null}</div
			><button type="button" class="clear" ?hidden=${!s("immediate")} @click=${i.clear}
				>${t("clearImmediate")}</button
			><button
				type="button"
				class="collapse"
				aria-expanded=${String(e.open)}
				aria-controls=${e.debug?"panel-immediate panel-errors panel-locals panel-watches panel-breakpoints":"panel-immediate panel-errors"}
				aria-label=${e.open?t("hidePanel"):t("showPanel")}
				title=${e.open?t("hidePanel"):t("showPanel")}
				@click=${i.toggle}
				>${I(e.open?"collapse":"expand")}</button
			></div
		><div
			id="panel-immediate"
			class="immediate"
			role="tabpanel"
			aria-labelledby="tab-immediate"
			?hidden=${!s("immediate")}
			>${ui(t,e.immediateReason,i.immediateKey)}</div
		><div id="panel-errors" role="tabpanel" aria-labelledby="tab-errors" ?hidden=${!s("errors")}
			>${ki(e.problems,t,i.open)}</div
		>${e.debug?[a("locals"),a("watches"),a("breakpoints")]:null}</div
	>`}var $i=new Set(`Call Case Close Const Declare DefBool DefByte DefCur DefDate DefDbl DefDec DefInt DefLng
	DefLngLng DefLngPtr DefObj DefSng DefStr DefVar Dim Do Else ElseIf End EndIf Enum Erase Event Exit
	For Friend Function Get Global GoSub GoTo If Implements Input Let Lock Loop LSet Next On Open
	Option Print Private Public Put RaiseEvent ReDim Resume Return RSet Seek Select Set Static Stop
	Sub Type Unlock Wend While With Write Any As ByRef ByVal Each In New Shared Until WithEvents
	Optional ParamArray Preserve Spc Tab Then To AddressOf And Eqv Imp Is Like Mod Not Or TypeOf Xor
	Array Circle InputB LBound Scale UBound Boolean Byte Currency Date Decimal Double Integer Long
	LongLong LongPtr Single String Variant True False Nothing Empty Null Abs CBool CByte CCur CDate
	CDbl CDec CInt CLng CLngLng CLngPtr CSng CStr CVar CVErr Debug DoEvents Fix Int Len LenB Me PSet
	Sgn Attribute CDecl LineInput Rem`.toLowerCase().split(/\s+/));function Je(e){return $i.has(e.toLowerCase())}var et=new RegExp("^\\p{L}[\\p{L}\\p{Nd}_]*$","u");function tt(e){return e.length<=255&&et.test(e)&&!Je(e)}function Mi(e,t=""){return e.length<=31&&et.test(e)&&!Je(e)&&e.toLowerCase()!==t.toLowerCase()}function Ci(e){return e===""||new RegExp("^\\p{L}$","u").test(e)}var O=e=>e.toLocaleLowerCase();function Ei(e){let t=new Intl.Collator(void 0,{sensitivity:"base",numeric:!0});return[...e].sort((i,o)=>t.compare(i.name,o.name)||t.compare(i.qualifiedName,o.qualifiedName))}function ee(e,t){let i=O(e.name);return t.some(o=>o!==e&&O(o.name)===i)?e.qualifiedName:e.name}function Ie(e,t){let i=O(t.trim());return i?e.filter(o=>O(o.name).startsWith(i)||O(o.qualifiedName).startsWith(i)):e}function he(e,t,i=null){let o=O(t.trim());return o?i&&e.includes(i)&&(O(i.name)===o||O(i.qualifiedName)===o)?i:e.find(r=>O(r.qualifiedName)===o)??e.find(r=>O(r.name)===o)??null:null}var Q={enabled:!0},L=e=>e?{enabled:!1,reason:e}:{enabled:!1};function Pe(e,t,i,o=null){let r=he(e.macros,t,o),s=t.trim(),a=e.disabledReason??i("macrosDisabled"),n=e.editDisabledReason??e.disabledReason??i("macrosDisabled"),l=h=>e.canEdit?r?.readOnly||!r?L():Q:L(n),d;return e.canEdit?!s||r?d=L(r?i("createNeedsNewName"):void 0):tt(s)?d=Q:d=L(i("invalidMacroName")):d=L(n),{run:e.canRun?r?Q:L():L(a),stepInto:e.canDebug?e.canRun?r?Q:L():L(a):L(e.editDisabledReason??i("stepIntoUnavailable")),edit:l(),create:d,delete:l(),options:l()}}function Si(e,t,i=!1){let o=t.filter(d=>!d.disabled);if(!o.length)return!1;let r=o[0].getRootNode(),s=o.indexOf(j(r)),a=i?"ArrowDown":"ArrowRight",n=i?"ArrowUp":"ArrowLeft",l;return e.key===a?l=o[(s+1)%o.length]:e.key===n?l=o[(s-1+o.length)%o.length]:e.key==="Home"?l=o[0]:e.key==="End"&&(l=o.at(-1)),l?(e.preventDefault(),it(t,l),l.focus(),!0):!1}function it(e,t){let i=e.filter(r=>!r.disabled),o=t&&i.includes(t)?t:i[0];for(let r of e)r.tabIndex=r===o?0:-1}function Li(e,t){return[e.querySelector("office-ui-vba-project-tree"),t,e.querySelector(".bottom"),e.querySelector(".toolbar"),e.querySelector('slot[name="macro-trust"]')?.assignedElements().find(i=>i.localName==="office-ui-vba-trust-bar")].filter(i=>!!i&&!i.closest("[hidden]"))}function Oi(e){e&&(e.localName==="office-ui-vba-code-pane"?e.focusCode():e.localName==="office-ui-vba-project-tree"?e.shadowRoot?.querySelector('[tabindex="0"]')?.focus():e.localName==="office-ui-vba-trust-bar"?e.focusConsent():e.querySelector('[tabindex="0"], button:not([disabled])')?.focus())}function Ti(e,t){let i=e.ownerDocument??document,o=j(i);for(let[r,s]of[[".toolbar",".toolbar .tool"],[".tabs",'.tabs [role="tab"]']]){let a=e.querySelector(r);if(!a||!o||!oe(a,o))continue;let n=Si(t,[...e.querySelectorAll(s)]);return n&&r===".tabs"&&j(i)?.click(),n}return!1}function Ri(e,t){return e.findIndex(i=>!!i&&oe(i,t))}function Di(e,t){if(e.key!=="Tab"||e.defaultPrevented)return;let i=ke(t);if(!i.length)return;let o=j(t.getRootNode()),r=i[0],s=i.at(-1);e.shiftKey&&(o===r||o===t)?(e.preventDefault(),s.focus()):!e.shiftKey&&o===s&&(e.preventDefault(),r.focus())}function Ni(e,t){for(let i of e.composedPath()){if(i===t)return!1;if(i instanceof Element&&(i.localName==="office-ui-message-dialog"||i.matches('dialog[open], [aria-modal="true"], [role="alertdialog"]')))return!0}return!1}var Ii=16,Pi=64,ot=(e,t,i)=>Math.round(Math.min(Math.max(e,t),Math.max(t,i)));function Ai(e,t){let i=t.shiftKey?Pi:Ii,o=e.inverted?-i:i,r=e.orientation==="vertical"?{ArrowRight:o,ArrowLeft:-o}:{ArrowDown:o,ArrowUp:-o};if(t.key==="Home")return e.min;if(t.key==="End")return e.max;let s=r[t.key];return s===void 0?null:ot(e.value+s,e.min,e.max)}function Ae(e){let t=o=>{let r=Ai(e,o);r!==null&&(o.preventDefault(),e.change(r))},i=o=>{if(o.button!==0)return;let r=o.currentTarget;o.preventDefault(),r.focus(),r.setPointerCapture?.(o.pointerId);let s=e.orientation==="vertical"?o.clientX:o.clientY,a=e.value,n=d=>{let h=e.orientation==="vertical"?d.clientX:d.clientY,c=e.inverted?s-h:h-s;e.change(ot(a+c,e.min,e.max))},l=()=>{r.removeEventListener("pointermove",n),r.removeEventListener("pointerup",l),r.removeEventListener("pointercancel",l)};r.addEventListener("pointermove",n),r.addEventListener("pointerup",l),r.addEventListener("pointercancel",l)};return u`<div
		class=${`splitter ${e.orientation}`}
		role="separator"
		tabindex="0"
		aria-orientation=${e.orientation}
		aria-label=${e.label}
		aria-controls=${e.controls}
		aria-valuenow=${e.value}
		aria-valuemin=${e.min}
		aria-valuemax=${e.max}
		@keydown=${t}
		@pointerdown=${i}
	></div>`}var rt={min:160,max:640,initial:256},st={min:64,max:640,initial:144};function ji(e){let{t}=e,i=e.modules.some(o=>o.id===e.active);return u`${e.locked?u`<div class="notice" role="note"
					><strong>${t("lockedTitle")}</strong><p>${t("lockedMessage")}</p></div
				>`:i?b:u`<p class="notice" role="note">${t("noModule")}</p>`}${me(e.modules,o=>o.id,o=>u`<office-ui-vba-code-pane
				data-module=${o.id}
				?hidden=${o.id!==e.active}
				?read-only=${!e.editable||o.readOnly}
				label=${o.name}
				locale=${e.locale}
				.strings=${e.strings}
				.value=${o.source}
				.highlighter=${e.highlighter}
				.procedures=${o.procedures??[]}
				.diagnostics=${o.diagnostics??[]}
				.debugLines=${e.debug?{points:new Set(e.debug.breakpoints.filter(r=>r.module===o.name).map(r=>r.line)),conditions:new Set(e.debug.breakpoints.filter(r=>r.module===o.name&&r.condition).map(r=>r.line)),current:e.debug.current?.module.toLowerCase()===o.name.toLowerCase()?e.debug.current.line:0,...!e.running&&{toggle:r=>e.debug?.toggle(o.name,r)}}:null}
			></office-ui-vba-code-pane>`)}`}function Bi(e){let{t}=e,i=`--_side: ${e.sideWidth}px; --_bottom: ${e.bottomHeight}px`;return u`<div
		class="window"
		role=${e.modal?"dialog":"region"}
		aria-modal=${e.modal?"true":b}
		aria-labelledby="title"
		style=${i}
		><header class="title"
			><h2 id="title">${e.title}</h2>${e.modal?u`<button
							type="button"
							class="close"
							aria-label=${t("close")}
							title=${t("close")}
							@click=${e.close}
							>${I("close")}</button
						>`:b}</header
		>${e.toolbar}<slot name="macro-trust"></slot>${e.banner?u`<p class="banner" role="note">${e.banner}</p>`:b}<div class="body"
			>${e.side}${e.explorerOpen?Ae({orientation:"vertical",value:e.sideWidth,...rt,label:t("resizeExplorer"),controls:"side",change:e.resizeSide}):b}<div class="panes" @office-vba-code-change=${e.codeChange}>${e.panes}</div></div
		>${e.bottomOpen?Ae({orientation:"horizontal",value:e.bottomHeight,...st,label:t("resizeBottom"),controls:"bottom",inverted:!0,change:e.resizeBottom}):b}${e.bottom}</div
	>`}var qi=`/* The VBA editor window: title, toolbar, explorer and properties beside the code panes, the
   Immediate window and the error list below. The host sizes it; \`modal\` fills the viewport. */
:host {
	display: block;
	height: 100%;
	min-height: 24rem;
	container-type: inline-size;
	color: var(--office-foreground);
	font: var(--office-font-size) / 1.3 var(--office-font);
}
:host([hidden]) {
	display: none !important;
}
:host([modal]) {
	position: fixed;
	inset: 0;
	z-index: calc(var(--office-z-popover) + 100);
	height: auto;
	padding: var(--office-space-4);
	background: var(--office-overlay);
}
.window {
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	height: 100%;
	min-height: 0;
	border: var(--office-border-width) solid var(--office-border);
	background: var(--office-background);
}
:host([modal]) .window {
	border-radius: var(--office-radius-lg);
	box-shadow: var(--office-shadow-lg);
	overflow: hidden;
}
.title {
	display: flex;
	align-items: center;
	gap: var(--office-space-2);
	padding: var(--office-space-1) var(--office-space-3);
	border-bottom: var(--office-border-width) solid var(--office-border);
	background: var(--office-surface);
}
.title h2 {
	flex: 1 1 auto;
	margin: 0;
	overflow: hidden;
	font-size: var(--office-font-size);
	font-weight: 600;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.toolbar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--office-space-0-5, 2px);
	padding: var(--office-space-1) var(--office-space-2);
	border-bottom: var(--office-border-width) solid var(--office-border);
}
.separator {
	align-self: stretch;
	width: var(--office-border-width);
	margin: var(--office-space-1) var(--office-space-1);
	background: var(--office-border);
}
button {
	box-sizing: border-box;
	display: inline-flex;
	align-items: center;
	gap: var(--office-space-1);
	min-width: var(--office-control-height);
	min-height: var(--office-control-height);
	padding: 0 var(--office-space-1-5);
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	color: inherit;
	font: inherit;
	cursor: pointer;
	touch-action: manipulation;
}
button:hover:not(:disabled) {
	background: var(--office-surface);
}
button:disabled {
	color: var(--office-muted-foreground);
	cursor: default;
}
button[aria-pressed='true'] {
	background: var(--office-selected);
}
button:focus-visible,
[tabindex='0']:focus-visible,
input:focus-visible,
textarea:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
.glyph {
	flex: none;
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
.glyph .fill {
	fill: currentColor;
	stroke: none;
}
.tool-run {
	color: var(--office-vba-run, light-dark(#107c10, #6ccb5f));
}
.tool-breakpoint,
.tool-condition,
.tool-clearBreakpoints {
	color: var(--office-danger);
}
.breakpoint-note {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
}
.tool-stepInto,
.tool-stepOver,
.tool-stepOut,
.tool-reset {
	color: var(--office-accent-ink);
}
button:disabled .glyph {
	color: var(--office-muted-foreground);
}
.running {
	margin-inline-start: var(--office-space-2);
	color: var(--office-muted-foreground);
}
.banner {
	margin: 0;
	padding: var(--office-space-1-5) var(--office-space-3);
	border-bottom: var(--office-border-width) solid var(--office-notice-border);
	background: var(--office-notice-background);
	color: var(--office-notice-foreground);
}
.body {
	display: flex;
	flex: 1 1 auto;
	min-height: 0;
}
.side {
	display: flex;
	flex: none;
	flex-direction: column;
	/* The splitter sets the width; the code keeps at least half the window (at 200% zoom too). */
	width: var(--_side, 16rem);
	max-width: 50%;
	min-height: 0;
}
.side[hidden] {
	display: none;
}
.explorer {
	display: flex;
	flex: 1 1 auto;
	flex-direction: column;
	min-height: 0;
}
h3 {
	margin: 0;
	padding: var(--office-space-1) var(--office-space-2);
	border-bottom: var(--office-border-width) solid var(--office-border);
	background: var(--office-surface);
	font-size: var(--office-font-size-sm);
	font-weight: 600;
}
office-ui-vba-project-tree {
	flex: 1 1 auto;
}
.properties {
	flex: none;
	border-top: var(--office-border-width) solid var(--office-border);
}
.property {
	display: grid;
	grid-template-columns: auto 1fr;
	align-items: center;
	gap: var(--office-space-2);
	padding: var(--office-space-2);
}
.property input {
	box-sizing: border-box;
	min-width: 0;
	min-height: var(--office-control-height);
	padding: 0 var(--office-space-1-5);
	border: var(--office-border-width) solid var(--office-control-border);
	border-radius: var(--office-radius);
	background: var(--office-background);
	color: var(--office-foreground);
	font: inherit;
}
.properties .error,
.properties .kind {
	margin: 0;
	padding: 0 var(--office-space-2) var(--office-space-2);
}
.properties .error {
	color: var(--office-danger);
}
.properties .kind {
	color: var(--office-muted-foreground);
}
.panes {
	position: relative;
	display: flex;
	flex: 1 1 auto;
	flex-direction: column;
	min-width: 0;
	min-height: 0;
}
office-ui-vba-code-pane {
	flex: 1 1 auto;
}
.notice {
	margin: auto;
	padding: var(--office-space-4);
	max-width: 28rem;
	color: var(--office-muted-foreground);
	text-align: center;
}
.notice p {
	margin: var(--office-space-2) 0 0;
}
.bottom {
	display: flex;
	flex: none;
	flex-direction: column;
	height: var(--_bottom, 9rem);
	max-height: 45%;
	min-height: 0;
}
.bottom.closed {
	height: auto;
	border-top: var(--office-border-width) solid var(--office-border);
}
/* The splitters: a thin line with a wider grip, focusable and draggable. */
.splitter {
	position: relative;
	flex: none;
	background: var(--office-border);
	touch-action: none;
}
.splitter.vertical {
	width: var(--office-border-width);
	cursor: col-resize;
}
.splitter.horizontal {
	height: var(--office-border-width);
	cursor: row-resize;
}
.splitter::before {
	content: '';
	position: absolute;
	inset: -3px;
}
.splitter:hover,
.splitter:focus-visible {
	background: var(--office-accent);
	outline: none;
	box-shadow: 0 0 0 2px var(--office-accent);
}
.collapse {
	margin-inline-start: var(--office-space-1);
}
.immediate:not([hidden]) {
	display: flex;
	flex-direction: column;
	overflow: hidden;
}
.immediate-input {
	display: flex;
	flex: none;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--office-space-1);
	padding: var(--office-space-0-5, 2px) var(--office-space-2);
	border-top: var(--office-border-width) solid var(--office-border);
	font:
		13px / 19px ui-monospace,
		'Cascadia Mono',
		Consolas,
		'Courier New',
		monospace;
}
.immediate-input .prompt {
	color: var(--office-muted-foreground);
}
.immediate-input textarea {
	flex: 1 1 12rem;
	min-width: 0;
	min-height: var(--office-control-height);
	box-sizing: border-box;
	padding: var(--office-space-1);
	resize: none;
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	color: inherit;
	font: inherit;
}
.immediate-input textarea:focus-visible {
	border-color: var(--office-control-border);
}
.immediate-input textarea[aria-disabled='true'] {
	cursor: not-allowed;
}
.immediate-input .reason {
	flex: 1 1 100%;
	color: var(--office-muted-foreground);
	font: var(--office-font-size-sm) / 1.3 var(--office-font);
}
.tab-row {
	display: flex;
	align-items: center;
	padding: 0 var(--office-space-2);
	border-bottom: var(--office-border-width) solid var(--office-border);
	background: var(--office-surface);
}
.tab-row .clear[hidden] {
	display: none;
}
.tabs {
	display: flex;
	flex: 1 1 auto;
	overflow-x: auto;
	white-space: nowrap;
}
.inspector p,
.debug-stack {
	margin: 0;
	padding: var(--office-space-1) var(--office-space-2);
}
.debug-stack,
.debug-stack label {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: var(--office-space-2);
}
.debug-stack label {
	min-width: 0;
}
.debug-stack select {
	min-width: 0;
	max-width: 100%;
	color: var(--office-foreground);
	background: var(--office-background);
	font: inherit;
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius);
	padding: var(--office-space-1);
}
.watch-add {
	display: flex;
	gap: var(--office-space-1);
	padding: var(--office-space-1) var(--office-space-2);
}
.inspector input {
	box-sizing: border-box;
	flex: 1 1 12rem;
	min-width: 0;
	min-height: var(--office-control-height);
	padding: 0 var(--office-space-1);
	border: var(--office-border-width) solid var(--office-control-border);
	border-radius: var(--office-radius);
	background: var(--office-background);
	color: var(--office-foreground);
	font-family: ui-monospace, Consolas, monospace;
}
.breakpoints input {
	width: 100%;
}
.inspector .failed {
	color: var(--office-danger);
}
.inspector table {
	border-collapse: collapse;
	table-layout: fixed;
	width: 100%;
}
.inspector th,
.inspector td {
	text-align: start;
	padding: 0 var(--office-space-2);
	border: var(--office-border-width) solid var(--office-border);
	overflow-wrap: anywhere;
}
.inspector thead th {
	position: sticky;
	top: 0;
	padding-block: var(--office-space-1);
	background: var(--office-surface);
}
.inspector thead th:nth-child(2) {
	width: 50%;
}
.inspector tbody {
	font-family: ui-monospace, Consolas, monospace;
}
.inspector tbody th {
	font-weight: 400;
}
.inspector td {
	white-space: pre-wrap;
}
.watch-toggle {
	justify-content: center;
	margin-inline-end: var(--office-space-1);
	color: var(--office-accent-ink);
}
[role='tab'] {
	border-radius: 0;
	border-bottom: 2px solid transparent;
}
[role='tab'][aria-selected='true'] {
	border-bottom-color: var(--office-accent);
	font-weight: 600;
}
[role='tabpanel'] {
	flex: 1 1 auto;
	min-height: 0;
	overflow: auto;
}
[role='tabpanel'][hidden] {
	display: none;
}
.immediate-log {
	box-sizing: border-box;
	flex: 1 1 auto;
	min-height: 0;
	overflow: auto;
	margin: 0;
	padding: var(--office-space-1) var(--office-space-2);
	font:
		13px / 19px ui-monospace,
		'Cascadia Mono',
		Consolas,
		'Courier New',
		monospace;
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}
.problems {
	margin: 0;
	padding: 0;
	list-style: none;
}
.problem {
	display: flex;
	width: 100%;
	justify-content: flex-start;
	gap: var(--office-space-2);
	border-radius: 0;
	text-align: start;
}
.problem .severity {
	flex: none;
	width: 6rem;
	font-weight: 600;
}
.problem.error .severity {
	color: var(--office-danger);
}
.problem .where {
	flex: none;
	color: var(--office-muted-foreground);
}
.immediate-log .echo {
	color: var(--office-muted-foreground);
}
.problems .more {
	padding: var(--office-space-1) var(--office-space-2);
	color: var(--office-muted-foreground);
}
.empty {
	margin: 0;
	padding: var(--office-space-2);
	color: var(--office-muted-foreground);
}
@container (max-width: 40rem) {
	.body {
		flex-direction: column;
	}
	.side {
		width: auto;
		max-width: none;
		max-height: 40%;
		border-bottom: var(--office-border-width) solid var(--office-border);
	}
	/* Stacked: the side has no width to drag. */
	.splitter.vertical {
		display: none;
	}
	.properties {
		display: none;
	}
	.bottom:not(.closed) {
		height: min(var(--_bottom, 7rem), 7rem);
	}
}
@media (max-width: 40rem) {
	:host([modal]) {
		padding: 0;
	}
	:host([modal]) .window {
		border-radius: 0;
	}
}
@media (pointer: coarse) {
	button,
	.property input,
	.inspector input,
	.immediate-input textarea {
		min-height: var(--office-target-size-touch);
		min-width: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	.window,
	.title,
	.toolbar,
	.side,
	.bottom,
	.tab-row,
	h3,
	.immediate-input {
		border-color: CanvasText;
	}
	.splitter {
		background: CanvasText;
	}
	.splitter:hover,
	.splitter:focus-visible {
		forced-color-adjust: none;
		background: Highlight;
		box-shadow: 0 0 0 2px Highlight;
	}
	button[aria-pressed='true'],
	[role='tab'][aria-selected='true'] {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
		border-bottom-color: HighlightText;
	}
	button:disabled,
	button:disabled .glyph {
		color: GrayText;
	}
	.tool-run,
	.tool-reset {
		color: ButtonText;
	}
	.banner {
		border-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
}
`,k={sourceChange:"office-vba-source-change",insert:"office-vba-module-insert",remove:"office-vba-module-remove",rename:"office-vba-module-rename",run:"office-vba-run",stepInto:"office-vba-step-into",pause:"office-vba-pause",reset:"office-vba-reset",immediate:"office-vba-immediate",close:"office-vba-editor-close"},_i=class extends _{static styles=B(qi);static properties={project:{attribute:!1},active:{type:String},highlighter:{attribute:!1},running:U,modal:U,immediateDisabledReason:{type:String,attribute:"immediate-disabled-reason"},note:{type:String},locale:{type:String},strings:{attribute:!1},explorerOpen:{state:!0},tab:{state:!0},selected:{state:!0},nameDraft:{state:!0},nameError:{state:!0},sideWidth:{state:!0},bottomHeight:{state:!0},bottomOpen:{state:!0}};opened=[];returnFocus=null;immediateLog=new hi(()=>this.renderRoot);history="";constructor(){super(),this.project=null,this.active="",this.highlighter=null,this.running=!1,this.modal=!1,this.immediateDisabledReason="",this.note="",this.locale="",this.strings=null,this.explorerOpen=!0,this.tab="immediate",this.selected="",this.nameDraft=null,this.nameError="",this.sideWidth=rt.initial,this.bottomHeight=st.initial,this.bottomOpen=!0,this.addEventListener("keydown",e=>this.onKey(e))}get t(){return N(M(this.locale,this.strings))}get modules(){return this.project&&!this.project.locked?this.project.modules:[]}module(e){return this.modules.find(t=>t.id===e)??null}get editable(){return!!this.project&&!this.project.locked&&!this.project.readOnly}get codePane(){return this.renderRoot.querySelector(`office-ui-vba-code-pane[data-module="${CSS.escape(this.active)}"]`)}get immediateLines(){return this.immediateLog.lines}appendImmediate(e){this.immediateLog.append(e)}clearImmediate(){this.immediateLog.clear()}openModule(e,t,i){this.module(e)&&(this.active=e,this.selected=e,t!==void 0?this.codePane?.reveal(t,i):this.codePane?.focusCode())}willUpdate(e){let t=new Set(this.modules.map(i=>i.id));if(this.active&&this.project&&!t.has(this.active)&&(this.active=""),!this.active&&e.has("project")&&(this.active=this.modules.find(i=>i.kind!=="document")?.id??this.modules[0]?.id??""),this.opened=this.opened.filter(i=>t.has(i)),this.active&&!this.opened.includes(this.active)&&(this.opened=[...this.opened,this.active]),(!this.selected||!t.has(this.selected))&&(this.selected=this.active),e.has("selected")&&(this.nameDraft=null,this.nameError=""),e.has("modal")&&this.modal){let i=j(this.ownerDocument);this.returnFocus=i instanceof HTMLElement&&!this.contains(i)?i:null}}updated(e){let t=[...this.renderRoot.querySelectorAll(".toolbar .tool")];it(t,t.find(o=>o.tabIndex===0)),this.immediateLog.sync();let i=this.codePane;this.history=`${!!i?.canUndo}${!!i?.canRedo}`,e.has("modal")&&this.modal?this.codePane?.focusCode():e.has("modal")&&e.get("modal")&&this.restoreFocus()}disconnectedCallback(){super.disconnectedCallback(),this.modal&&this.restoreFocus()}restoreFocus(){let e=this.returnFocus;this.returnFocus=null,e?.isConnected&&e.focus()}run(){if(!this.active||this.running||this.project?.locked)return;let e=this.codePane?.currentProcedure?.name??null;this.fire(k.run,{module:this.active,procedure:e})}async confirmRemove(){let e=this.module(this.selected);!e||e.readOnly||!this.editable||e.kind==="document"||await X({title:this.t("removeTitle"),message:this.t("removeMessage",{module:e.name}),confirmLabel:this.t("removeConfirm"),cancelLabel:this.t("cancel"),tone:"danger",host:this})&&this.editable&&this.module(e.id)===e&&this.fire(k.remove,{module:e.id})}commitName(){let e=this.module(this.selected),t=(this.nameDraft??"").trim();if(!e||!this.editable||e.readOnly||e.kind==="document"||this.nameDraft===null||t===e.name)return;let i=this.modules.some(r=>r.id!==e.id&&r.name.toLowerCase()===t.toLowerCase()),o=this.project?.name??"";o&&t.toLowerCase()===o.toLowerCase()?this.nameError=this.t("duplicateModuleName",{name:t}):Mi(t,o)?i?this.nameError=this.t("duplicateModuleName",{name:t}):(this.nameError="",this.nameDraft=null,this.fire(k.rename,{module:e.id,name:t})):this.nameError=this.t("invalidModuleName")}onKey(e){let t=this.renderRoot,i=t.querySelector(".window");if(!Ni(e,i)&&!this.debugShortcut(e))if(e.key==="F5"&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey)e.preventDefault(),e.stopPropagation(),this.run();else if(e.key==="F6"){e.preventDefault();let o=Li(t,this.codePane),r=Ri(o,j(this.ownerDocument)),s=e.shiftKey?-1:1;Oi(o[(r+s+o.length)%o.length])}else{if(Ti(t,e))return;this.modal&&e.key==="Escape"&&!e.defaultPrevented?(e.preventDefault(),this.fire(k.close,{})):this.modal&&i&&Di(e,i)}}debugShortcut(e){return!1}onCodeChange(e){e.stopPropagation();let t=e.target,i=e.detail;this.fire(k.sourceChange,{module:t.dataset.module??"",...i.history&&{history:i.history},get source(){return i.source}}),`${t.canUndo}${t.canRedo}`!==this.history&&this.requestUpdate()}selectTab(e){this.tab=e,this.bottomOpen=!0}},zi=`:host {
	display: block;
	min-height: 0;
	overflow: auto;
	background: var(--office-background);
	color: var(--office-foreground);
	font: var(--office-font-size) / 1.3 var(--office-font);
}
:host([hidden]) {
	display: none !important;
}
[role='tree'] {
	position: relative;
	padding: var(--office-space-1) 0;
}
/* The Tab stop when it is scrolled out of the drawn rows: drawn in its place, out of the flow. */
.away {
	position: absolute;
	inset-inline: 0;
}
.item {
	outline: none;
}
.row {
	display: flex;
	align-items: center;
	gap: var(--office-space-1);
	min-height: var(--office-control-height);
	padding-inline-end: var(--office-space-2);
	white-space: nowrap;
	cursor: default;
	user-select: none;
}
.row:hover {
	background: var(--office-surface);
}
.item[aria-selected='true'] {
	background: var(--office-selected);
	box-shadow: inset 3px 0 0 var(--office-accent);
}
.item:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
.twisty {
	display: inline-block;
	width: 1em;
	flex: none;
	color: var(--office-muted-foreground);
	text-align: center;
}
.glyph {
	flex: none;
	width: var(--office-icon-size-md);
	height: var(--office-icon-size-md);
	fill: none;
	stroke: currentColor;
	stroke-width: var(--office-icon-stroke);
	stroke-linecap: round;
	stroke-linejoin: round;
}
.locked {
	margin-inline-start: var(--office-space-2);
	color: var(--office-muted-foreground);
	font-style: italic;
}
@media (pointer: coarse) {
	.row {
		min-height: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	.item[aria-selected='true'] {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
		box-shadow: none;
	}
	.item:focus-visible {
		outline-color: CanvasText;
	}
}
`,V="project";function Hi(e,t){if(!e)return[];let i=[{id:V,parent:null,expandable:!e.locked}];if(e.locked||t.has(V))return i;let o=new Map;for(let r of e.modules){let s=o.get(r.kind);s?s.push(r):o.set(r.kind,[r])}for(let r of e.groups){let s=o.get(r.kind);if(!s?.length)continue;let a=`group-${r.kind}`;if(i.push({id:a,parent:V,expandable:!0}),!t.has(a))for(let n of s)i.push({id:`module-${n.id}`,parent:a,expandable:!1,module:n})}return i}function Vi(e){let t=new Map;for(let o of e)t.set(o.parent,(t.get(o.parent)??0)+1);let i=new Map;return e.map(o=>{let r=(i.get(o.parent)??0)+1;i.set(o.parent,r);let s=o.parent===null?1:o.module?3:2;return{row:o,level:s,size:t.get(o.parent)??1,position:r}})}var Ui=300,je=30;function Be(e,t,i,o){if(o<=Ui)return{from:0,to:o};let r=i>0?i:24,s=Math.floor(Math.max(0,e)/r),a=Math.ceil((t>0?t:600)/r);return{from:Math.max(0,s-je),to:Math.min(o,s+a+je)}}var qe={select:"office-vba-module-select",open:"office-vba-module-open"},Wi=24,Fi=class extends _{static styles=B(zi);static properties={project:{attribute:!1},selected:{type:String},locale:{type:String},strings:{attribute:!1},collapsed:{state:!0},focusId:{state:!0}};rowHeight=Wi;drawn={from:0,to:0};constructor(){super(),this.project=null,this.selected="",this.locale="",this.strings=null,this.collapsed=new Set,this.focusId="",this.addEventListener("scroll",()=>this.onScroll())}rows(){return Hi(this.project,this.collapsed)}toggle(e,t){let i=new Set(this.collapsed);t?i.delete(e):i.add(e),this.collapsed=i}moveTo(e,t){if(!e)return;let i=t.indexOf(e)*this.rowHeight;i<this.scrollTop?this.scrollTop=i:i+this.rowHeight>this.scrollTop+this.clientHeight&&(this.scrollTop=i+this.rowHeight-this.clientHeight),this.focusId=e.id,this.requestUpdate(),this.rowElement(e.id)?.focus(),e.module&&e.module.id!==this.selected&&(this.selected=e.module.id,this.fire(qe.select,{module:e.module.id}))}rowElement(e){return[...this.renderRoot.querySelectorAll("[data-row]")].find(t=>t.dataset.row===e)}activate(e,t){e.module?this.fire(qe.open,{module:e.module.id}):e.expandable&&this.toggle(e.id,!t)}onKey(e){let t=this.rows(),i=this.current(t),o=Math.max(0,t.findIndex(l=>l.id===i)),r=t[o];if(!r)return;let s=r.expandable&&!this.collapsed.has(r.id),a=Math.max(1,Math.floor(this.clientHeight/this.rowHeight)-1),n={ArrowDown:t[o+1],ArrowUp:t[o-1],PageDown:t[Math.min(t.length-1,o+a)],PageUp:t[Math.max(0,o-a)],Home:t[0],End:t.at(-1)};if(Object.hasOwn(n,e.key))this.moveTo(n[e.key],t);else if(e.key==="ArrowRight")r.expandable&&!s?this.toggle(r.id,!0):s&&this.moveTo(t[o+1],t);else if(e.key==="ArrowLeft")s?this.toggle(r.id,!1):this.moveTo(t.find(l=>l.id===r.parent),t);else if(e.key==="Enter")this.activate(r,s);else return;e.preventDefault()}onScroll(){let e=this.rows().length,t=Be(this.scrollTop,this.clientHeight,this.rowHeight,e);(t.from<this.drawn.from||t.to>this.drawn.to)&&this.requestUpdate()}current(e){if(e.some(i=>i.id===this.focusId))return this.focusId;let t=`module-${this.selected}`;return e.some(i=>i.id===t)?t:V}label(e){let t=this.project;if(e.module)return{text:e.module.name,icon:ai(e.module.kind)};if(e.id===V)return{text:t.document?`${t.name} (${t.document})`:t.name,icon:I("project")};let i=e.id.slice(6);return{text:t.groups.find(o=>o.kind===i)?.label??i,icon:I("folder")}}updated(e){if(e.has("selected")&&this.selected){let i=this.rows().findIndex(r=>r.module?.id===this.selected),o=i*this.rowHeight;i>=0&&(o<this.scrollTop||o+this.rowHeight>this.scrollTop+this.clientHeight)&&(this.scrollTop=Math.max(0,o-Math.floor(this.clientHeight/3)))}let t=this.renderRoot.querySelector('[role="treeitem"]')?.getBoundingClientRect().height??0;t>0&&Math.abs(t-this.rowHeight)>.5&&(this.rowHeight=t,this.requestUpdate())}render(){let e=N(M(this.locale,this.strings)),t=this.rows(),i=this.current(t),o=Vi(t),r=t.findIndex(c=>c.id===i),{from:s,to:a}=Be(this.scrollTop,this.clientHeight,this.rowHeight,t.length);this.drawn={from:s,to:a};let n=s*this.rowHeight,l=(t.length-a)*this.rowHeight,d=o.slice(s,a),h=r>=0&&(r<s||r>=a)?o[r]:null;return h&&d.push(h),u`<div
			role="tree"
			aria-label=${e("projectTree")}
			style=${`padding-block: calc(${n}px + var(--office-space-1)) calc(${l}px + var(--office-space-1))`}
			@keydown=${this.onKey}
			>${d.map(({row:c,level:v,size:f,position:p})=>{let m=c.expandable&&!this.collapsed.has(c.id),{text:$,icon:g}=this.label(c);return u`<div
					role="treeitem"
					data-row=${c.id}
					aria-level=${v}
					aria-setsize=${f}
					aria-posinset=${p}
					aria-expanded=${c.expandable?String(m):b}
					aria-selected=${c.module?String(c.module.id===this.selected):b}
					tabindex=${c.id===i?"0":"-1"}
					class=${c===h?.row?"item row away":"item row"}
					style=${`padding-inline-start: calc(${v-1} * 1.25rem + 0.25rem)${c===h?.row?`; top: calc(${r*this.rowHeight}px + var(--office-space-1))`:""}`}
					@focus=${()=>this.focusId=c.id}
					@click=${()=>this.moveTo(c,t)}
					@dblclick=${()=>this.activate(c,m)}
					><span
						class="twisty"
						aria-hidden="true"
						@click=${y=>{c.expandable&&(y.stopPropagation(),this.toggle(c.id,!m),this.moveTo(c,this.rows()))}}
						>${c.expandable?m?"\u25BE":"\u25B8":""}</span
					>${g}<span class="label">${$}</span>${c.id===V&&this.project?.locked?u`<span class="locked">${e("lockedTitle")}</span>`:b}</div
				>`})}</div
		>`}},at=D("office-ui-vba-project-tree",()=>Fi),Ki=class extends _i{debug=new oi(e=>{if(e){this.selectTab(this.tab==="watches"?"watches":"locals");let t=this.modules.find(i=>i.name.toLowerCase()===e.module.toLowerCase())?.id;t&&(this.openModule(t),this.updateComplete.then(async()=>{let i=this.codePane;await i?.updateComplete,this.isConnected&&this.active===t&&this.debug.current===e&&i?.reveal(e.line,e.column)}))}this.requestUpdate()});inspector=null;inspectorLoading=!1;get debuggerEnabled(){return!!this.project?.canDebug&&!this.project.locked}willUpdate(e){if(super.willUpdate(e),!!e.has("project")){if(!this.debuggerEnabled){this.debug.reset(),this.tab!=="errors"&&(this.tab="immediate");return}if(this.debug.breakpoints.length)for(let t of e.get("project")?.modules??[]){let i=this.module(t.id);(t.name!==i?.name||t.source!==i.source)&&this.debug.clearBreakpoints(t.name)}}}async loadInspector(){if(!(this.inspector||this.inspectorLoading)){this.inspectorLoading=!0;try{this.inspector=await import("./KVHMB45T.js")}catch{this.inspector=!1}this.inspectorLoading=!1,this.requestUpdate()}}updated(e){if(super.updated(e),!this.debuggerEnabled)return;let t=this.tab==="locals"||this.tab==="watches";(e.has("running")&&this.running||t&&this.inspector===null)&&this.loadInspector()}disconnectedCallback(){this.debug.end(),super.disconnectedCallback()}run(){this.debug.snapshot?this.debug.resume("continue"):super.run()}debugAction(e){if(this.debuggerEnabled)if(e==="pause")this.debug.running&&!this.debug.snapshot&&this.fire(k.pause,{});else if(e==="toggle"||e==="condition"||e==="clear"){if(this.running)return;let t=this.module(this.active);if(e==="clear")this.debug.clearBreakpoints();else if(t&&this.codePane){let{line:i}=this.codePane.caret;e==="toggle"?this.debug.toggle(t.name,i):this.editCondition(t.name,i)}}else this.debug.snapshot?this.debug.resume(e):e==="stepInto"&&!this.running&&this.active&&this.fire(k.stepInto,{module:this.active,procedure:this.codePane?.currentProcedure?.name??null})}editCondition(e,t){let i=()=>this.debug.breakpoints.some(o=>o.module===e&&o.line===t);i()||this.debug.toggle(e,t),i()&&(this.selectTab("breakpoints"),this.updateComplete.then(()=>this.renderRoot.querySelector(`[data-point="${CSS.escape(`${e}:${t}`)}"]`)?.focus()))}async printPaused(e){let t=await this.debug.print(e).catch(()=>{});t&&this.appendImmediate(Ze(t,this.t))}debugShortcut(e){let t=ri(e);return!t||!this.debuggerEnabled?!1:(e.preventDefault(),e.stopPropagation(),e.repeat||this.debugAction(t),!0)}render(){let e=this.t,t=this.project,i=!!t?.locked,o=this.editable&&!this.running,r=this.debuggerEnabled?this.debug:null,s=this.module(this.selected),a=this.codePane,n=this.modules.flatMap(c=>(c.diagnostics??[]).map(v=>({...v,module:c}))),l=mi({editable:o,running:this.running,canUndo:!!a?.canUndo,canRedo:!!a?.canRedo,hasCode:!!this.module(this.active),module:s,explorerOpen:this.explorerOpen,debug:r},e,{insert:c=>this.fire(k.insert,{kind:c}),remove:()=>{this.confirmRemove()},undo:()=>{a?.undo(),this.requestUpdate()},redo:()=>{a?.redo(),this.requestUpdate()},find:c=>a?.openFind(c),run:()=>this.run(),debugAction:c=>this.debugAction(c),reset:()=>this.fire(k.reset,{}),toggleExplorer:()=>this.explorerOpen=!this.explorerOpen}),d=vi({project:t,selected:this.selected,module:s,open:this.explorerOpen,locale:this.locale,strings:this.strings,draft:this.nameDraft,error:this.nameError,editable:o},e,{select:c=>this.selected=c,open:c=>this.openModule(c),input:c=>{this.nameDraft=c,this.nameError=""},commit:()=>this.commitName(),revert:()=>{this.nameDraft=null,this.nameError=""}}),h=xi({tab:this.tab,debug:r,inspector:this.inspector,open:this.bottomOpen,problems:n,immediateReason:this.immediateDisabledReason},e,{select:c=>{this.inspector||=null,this.selectTab(c),this.requestUpdate()},toggle:()=>this.bottomOpen=!this.bottomOpen,clear:()=>this.clearImmediate(),open:c=>this.openModule(c.module.id,c.line,c.column),openLine:(c,v)=>{let f=this.modules.find(p=>p.name===c)?.id;f&&this.openModule(f,v)},immediateKey:c=>this.immediateLog.onKey(c,v=>{this.debug.snapshot?this.printPaused(v):this.fire(k.immediate,{text:v})})});return Bi({t:e,modal:this.modal,title:t?e("editorTitleProject",{project:t.name}):e("editorTitle"),toolbar:l,banner:t?.readOnly&&!i?t.readOnlyReason??e("readOnly"):this.note,side:d,explorerOpen:this.explorerOpen,sideWidth:this.sideWidth,bottomHeight:this.bottomHeight,bottomOpen:this.bottomOpen,panes:ji({t:e,locked:i,debug:r,running:this.running,active:this.active,modules:this.opened.map(c=>this.module(c)).filter(c=>!!c),editable:o,locale:this.locale,strings:this.strings,highlighter:this.highlighter}),bottom:h,close:()=>this.fire(k.close,{}),resizeSide:c=>this.sideWidth=c,resizeBottom:c=>this.bottomHeight=c,codeChange:c=>this.onCodeChange(c)})}},Gi=D("office-ui-vba-editor",()=>Ki,[at,Ye]),Xi=class extends z{static resultEvent="office-vba-inputbox-result";static properties={...z.properties,locale:{type:String},strings:{attribute:!1}};constructor(){super(),this.kind="prompt",this.locale="",this.strings=null}get confirmFirst(){return!0}willUpdate(e){super.willUpdate(e);let t=M(this.locale,this.strings);this.confirmLabel=t.ok,this.cancelLabel=t.cancel,this.heading||(this.heading=t.defaultTitle)}},nt=D("office-ui-vba-inputbox",()=>Xi);function q(e,t,i,o,r=""){let s=i.reason?`${t}-reason`:void 0;return u`<button
			type="button"
			class=${r||b}
			data-command=${t}
			?disabled=${!i.enabled&&!s}
			aria-disabled=${!i.enabled&&s?"true":b}
			aria-describedby=${s??b}
			title=${i.reason??b}
			@click=${o}
			>${e}</button
		>${s?u`<span id=${s} class="sr-only">${i.reason}</span>`:b}`}function Yi(e,t,i,o){let r=(s,a)=>()=>{a.enabled&&o(s)};return u`<div class="commands"
		>${q(i("run"),"run",e.run,r("run",e.run))}${q(i("stepInto"),"step-into",e.stepInto,r("stepInto",e.stepInto))}${q(i("edit"),"edit",e.edit,r("edit",e.edit))}${q(i("create"),"create",e.create,r("create",e.create))}${q(i("delete"),"delete",e.delete,r("delete",e.delete))}${t?q(i("options"),"options",e.options,r("options",e.options)):b}${q(i("cancel"),"cancel",{enabled:!0},()=>o("cancel"),"cancel")}</div
	>`}function Zi(e,t,i,o,r,s){return e.length?u`${e.map((a,n)=>u`<div
				id=${`macro-${n}`}
				role="option"
				class="option"
				aria-selected=${a===i||!i&&n===o?"true":"false"}
				?data-active=${n===o}
				@click=${()=>s.pick(a,n)}
				@dblclick=${()=>{s.pick(a,n),s.run()}}
				>${ee(a,t)}</div
			>`)}`:u`<p class="empty">${r("noMacros")}</p>`}function Qi(e,t){return e&&e!==e.toLocaleLowerCase()?t("shortcutCtrlShift"):t("shortcutCtrl")}function Ji(e,t,i){return u`<office-ui-dialog
		?open=${e!==null}
		class="options-dialog"
		heading=${t("optionsTitle")}
		close-label=${t("close")}
		@office-dialog-close=${o=>{o.target===o.currentTarget&&(o.preventDefault(),i.cancel())}}
		>${e?eo(e,t,i):b}</office-ui-dialog
	>`}function eo(e,t,i){let o=()=>{if(!Ci(e.shortcut))return i.change({...e,error:t("invalidShortcut")});i.save(e)};return u`<div class="options"
			><p class="options-macro">${t("optionsMacro",{name:e.macro.name})}</p>${i.hasShortcuts===!1?b:u`<label for="shortcut">${t("shortcutKey")}</label
							><div class="shortcut"
								><span id="shortcut-prefix">${Qi(e.shortcut,t)}</span
								><input
									id="shortcut"
									type="text"
									maxlength="1"
									autocomplete="off"
									spellcheck="false"
									aria-describedby=${e.error?"shortcut-prefix shortcut-hint shortcut-error":"shortcut-prefix shortcut-hint"}
									aria-invalid=${e.error?"true":"false"}
									.value=${E(e.shortcut)}
									@input=${r=>i.change({...e,shortcut:r.target.value,error:""})}
									@keydown=${r=>{r.key==="Enter"&&!r.isComposing&&(r.preventDefault(),o())}} /></div
							><p id="shortcut-hint" class="hint">${t("shortcutHint")}</p>${e.error?u`<p id="shortcut-error" class="error" role="alert">${e.error}</p>`:b}`}<label for="options-description">${t("description")}</label
			><input
				id="options-description"
				type="text"
				@keydown=${r=>{r.key==="Enter"&&!r.isComposing&&(r.preventDefault(),o())}}
				.value=${E(e.description)}
				@input=${r=>i.change({...e,description:r.target.value})} /></div
		><button slot="footer" type="button" class="primary" data-command="options-ok" @click=${o}
			>${t("ok")}</button
		><button
			slot="footer"
			type="button"
			data-command="options-cancel"
			@click=${()=>i.cancel()}
			>${t("cancel")}</button
		>`}var to=`:host {
	display: contents;
}
office-ui-dialog {
	/* A dark page leaves the shared scrim too faint: darken it there. */
	--office-overlay: light-dark(rgb(0 0 0 / 40%), rgb(0 0 0 / 65%));
}
office-ui-dialog::part(box) {
	width: min(34rem, calc(100vw - 2 * var(--office-space-4)));
	border-color: light-dark(
		var(--office-border),
		color-mix(in srgb, var(--office-foreground) 35%, var(--office-background))
	);
	box-shadow: var(--office-shadow-lg);
}
office-ui-dialog.options-dialog::part(box) {
	width: min(24rem, calc(100vw - 2 * var(--office-space-4)));
}
.layout {
	display: flex;
	gap: var(--office-space-4);
	align-items: stretch;
}
.main {
	display: flex;
	flex: 1 1 auto;
	flex-direction: column;
	gap: var(--office-space-1);
	min-width: 0;
}
.main label {
	margin-top: var(--office-space-2);
}
.main label:first-child {
	margin-top: 0;
}
input,
select {
	box-sizing: border-box;
	width: 100%;
	min-height: var(--office-control-height-lg);
	padding: var(--office-space-1) var(--office-space-2);
	border: var(--office-border-width) solid var(--office-control-border);
	border-radius: var(--office-radius-md);
	background: var(--office-background);
	color: var(--office-foreground);
	font: inherit;
}
input:focus-visible,
select:focus-visible,
button:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
.list {
	box-sizing: border-box;
	height: 11rem;
	overflow: auto;
	border: var(--office-border-width) solid var(--office-control-border);
	border-radius: var(--office-radius-md);
	background: var(--office-background);
}
.option {
	padding: var(--office-space-1) var(--office-space-2);
	cursor: default;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
.option:hover {
	background: var(--office-surface);
}
.option[aria-selected='true'] {
	background: var(--office-selected);
	box-shadow: inset 3px 0 0 var(--office-accent);
}
.option[data-active] {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(-1 * var(--office-focus-width));
}
.empty {
	margin: 0;
	padding: var(--office-space-2);
	color: var(--office-muted-foreground);
}
.description {
	margin-top: var(--office-space-2);
}
.description p {
	min-height: 2.8em;
	margin: var(--office-space-1) 0 0;
	padding: var(--office-space-1) var(--office-space-2);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-md);
	background: var(--office-surface);
	white-space: pre-wrap;
	overflow-wrap: anywhere;
}
.notice {
	margin: var(--office-space-2) 0 0;
	padding: var(--office-space-1-5) var(--office-space-2);
	border-radius: var(--office-radius-md);
	background: var(--office-notice-background);
	color: var(--office-notice-foreground);
}
.commands {
	display: flex;
	flex: none;
	flex-direction: column;
	gap: var(--office-space-2);
	width: 8rem;
}
button {
	box-sizing: border-box;
	min-height: var(--office-control-height-lg);
	padding: var(--office-space-1) var(--office-space-3);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-md);
	background: var(--office-surface);
	color: var(--office-foreground);
	font: 500 var(--office-font-size) / 1.2 var(--office-font);
	cursor: pointer;
	touch-action: manipulation;
}
button:hover:not(:disabled, [aria-disabled='true']) {
	background: var(--office-selected);
}
/* Unavailable commands stay readable (a reason is announced for most): softer, not faint. */
button:disabled,
button[aria-disabled='true'] {
	border-style: dashed;
	background: transparent;
	color: color-mix(in srgb, var(--office-foreground) 72%, var(--office-background));
	cursor: not-allowed;
}
button.primary {
	border-color: var(--office-accent);
	background: var(--office-accent);
	color: var(--office-accent-foreground);
}
.commands .cancel {
	margin-top: auto;
}
.options {
	display: flex;
	flex-direction: column;
	gap: var(--office-space-1);
}
.options-macro {
	margin: 0 0 var(--office-space-2);
	overflow-wrap: anywhere;
}
.shortcut {
	display: flex;
	align-items: center;
	gap: var(--office-space-2);
}
.shortcut input {
	width: 3rem;
	text-align: center;
}
.hint {
	margin: 0 0 var(--office-space-2);
	color: var(--office-muted-foreground);
	font-size: var(--office-font-size-sm);
}
.error {
	margin: 0 0 var(--office-space-2);
	color: var(--office-danger);
}
.sr-only {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}
@media (max-width: 30rem) {
	.layout {
		flex-direction: column;
	}
	.commands {
		flex-direction: row;
		flex-wrap: wrap;
		width: auto;
	}
	.commands button {
		flex: 1 1 6rem;
	}
	.commands .cancel {
		margin-top: 0;
	}
}
@media (pointer: coarse) {
	button,
	input,
	select {
		min-height: var(--office-target-size-touch);
	}
	input,
	select {
		font-size: var(--office-font-size-touch);
	}
	.option {
		padding-block: var(--office-space-2);
	}
}
@media (forced-colors: active) {
	.option[aria-selected='true'] {
		forced-color-adjust: none;
		background: Highlight;
		color: HighlightText;
		box-shadow: none;
	}
	.option[data-active] {
		outline-color: CanvasText;
	}
	button:disabled,
	button[aria-disabled='true'] {
		color: GrayText;
		border-color: GrayText;
	}
	button.primary {
		border-color: ButtonText;
		background: ButtonFace;
		color: ButtonText;
	}
	.notice,
	.description p {
		border: 1px solid CanvasText;
		background: Canvas;
		color: CanvasText;
	}
}
`,S={run:"office-vba-macro-run",stepInto:"office-vba-macro-step-into",edit:"office-vba-macro-edit",create:"office-vba-macro-create",delete:"office-vba-macro-delete",optionsChange:"office-vba-macro-options-change",scopeChange:"office-vba-macro-scope-change",close:"office-vba-macros-close"},io={macros:[],scopes:[],canRun:!1,canEdit:!1},oo=class extends _{static styles=B(to);static properties={open:U,model:{attribute:!1},locale:{type:String},strings:{attribute:!1},typed:{state:!0},query:{state:!0},active:{state:!0},picked:{state:!0},draft:{state:!0}};soft=!1;constructor(){super(),this.open=!1,this.model=io,this.locale="",this.strings=null,this.typed="",this.query="",this.active=-1,this.picked=null,this.draft=null}get t(){return N(M(this.locale,this.strings))}get scope(){return this.model.scope??this.model.scopes[0]?.id??""}get sorted(){return Ei(this.model.macros)}get named(){return he(this.model.macros,this.typed,this.picked)}detail(e){return{macro:e,name:this.typed.trim(),scope:this.scope}}willUpdate(e){if(e.has("open")&&this.open||e.has("model")&&!this.typed){let t=this.model.selected??this.sorted[0]?.name??"";this.picked=he(this.model.macros,t),this.typed=this.picked?ee(this.picked,this.model.macros):t,this.query="",this.active=-1,this.draft=null}e.has("model")&&this.picked&&!this.model.macros.includes(this.picked)&&(this.picked=null)}updated(e){let t=e.has("draft")&&this.draft&&!e.get("draft")?this.model.hasShortcuts===!1?"#options-description":"#shortcut":e.has("open")&&this.open?"#name":"";t&&this.renderRoot.querySelector(t)?.focus(),(e.has("active")||e.has("open"))&&this.renderRoot.querySelector(this.active>=0?`#macro-${this.active}`:'.option[aria-selected="true"]')?.scrollIntoView?.({block:"nearest"})}focusName(){this.renderRoot.querySelector("#name")?.focus()}close(){this.open=!1,this.draft=null,this.fire(S.close,this.detail(null))}async command(e){let t=this.named;if(e==="cancel")return this.close();if(e==="options"){t&&(this.draft={macro:t,shortcut:t.shortcut??"",description:t.description??"",error:""});return}if(e==="delete"){if(!t)return;await X({title:this.t("deleteTitle"),message:this.t("deleteMessage",{name:ee(t,this.model.macros)}),confirmLabel:this.t("yes"),cancelLabel:this.t("no"),tone:"danger",host:this.renderRoot.querySelector("office-ui-dialog")})&&this.fire(S.delete,this.detail(t));return}this.fire(S[e],this.detail(e==="create"?null:t)),this.open=!1}pick(e,t){this.picked=e,this.typed=ee(e,this.model.macros),this.active=t,this.soft=!1}onInput(e,t){this.typed=e,this.query=e,this.picked=null,this.active=e.trim()&&t(e).length?0:-1,this.soft=this.active===0}onNameKey(e,t){if(e.key==="ArrowDown"||e.key==="ArrowUp"){if(e.preventDefault(),!t.length)return;let i=e.key==="ArrowDown"?this.soft?0:1:-1,o=Math.min(t.length-1,Math.max(0,this.active+i));this.pick(t[o],o)}else e.key==="Enter"&&!e.isComposing&&(e.preventDefault(),Pe(this.model,this.typed,this.t,this.picked).run.enabled&&this.command("run"))}saveOptions(e){if(e.shortcut&&e.shortcut!==e.macro.shortcut&&this.model.macros.some(t=>t.shortcut===e.shortcut)){this.draft={...e,error:this.t("shortcutInUse")};return}this.draft=null,this.fire(S.optionsChange,{...this.detail(e.macro),shortcut:e.shortcut,description:e.description})}render(){let e=this.t,t=this.model,i=this.sorted,o=Ie(i,this.query),r=this.named,s=Pe(t,this.typed,e,this.picked),a=this.active>=0&&this.active<o.length?`macro-${this.active}`:"",n=t.canRun?"":t.disabledReason??e("macrosDisabled");return u`<office-ui-dialog
				?open=${this.open}
				heading=${e("macrosTitle")}
				close-label=${e("close")}
				@office-dialog-close=${l=>{l.target===l.currentTarget&&(l.preventDefault(),this.close())}}
				><div class="layout"
					><div class="main"
						><label for="name">${e("macroName")}</label
						><input
							id="name"
							type="text"
							role="combobox"
							autocomplete="off"
							spellcheck="false"
							aria-autocomplete="list"
							aria-expanded="true"
							aria-controls="list"
							aria-activedescendant=${a||b}
							.value=${E(this.typed)}
							@input=${l=>this.onInput(l.target.value,d=>Ie(i,d))}
							@keydown=${l=>this.onNameKey(l,o)}
						/><div id="list" class="list" role="listbox" aria-label=${e("macroList")}
							>${Zi(o,t.macros,r,this.active,e,{pick:(l,d)=>this.pick(l,d),run:()=>t.canRun&&void this.command("run")})}</div
						><label for="scope">${e("macrosIn")}</label
						><select
							id="scope"
							.value=${E(this.scope)}
							@change=${l=>this.fire(S.scopeChange,{...this.detail(null),scope:l.target.value})}
							>${t.scopes.map(l=>u`<option value=${l.id} ?selected=${l.id===this.scope}
										>${l.label}</option
									>`)}</select
						><div class="description" role="group" aria-labelledby="description-label"
							><span id="description-label">${e("description")}</span
							><p>${r?.description||(r?e("noDescription"):"")}</p></div
						><slot name="macro-trust"
							>${n?u`<p class="notice" role="note">${n}</p>`:b}</slot
						></div
					>${Yi(s,t.hasOptions!==!1,e,l=>{this.command(l)})}</div
				></office-ui-dialog
			>${Ji(this.draft,e,{hasShortcuts:t.hasShortcuts!==!1,change:l=>this.draft=l,save:l=>this.saveOptions(l),cancel:()=>this.draft=null})}`}},ro=D("office-ui-vba-macros-dialog",()=>oo,[xe]),so=`/* VBA MsgBox on top of the message dialog's sheet: icon beside the prompt, buttons in a row. */
.message-row {
	display: flex;
	align-items: flex-start;
	gap: var(--office-space-3);
}
.message-row.end {
	justify-content: flex-end;
	text-align: end;
}
.message-row .message {
	flex: 1 1 auto;
	min-width: 0;
	max-height: 50vh;
}
.msgbox-icon {
	flex: none;
	width: 32px;
	height: 32px;
}
.msgbox-icon .disc {
	stroke: none;
}
.msgbox-icon .mark {
	fill: none;
	stroke-width: 3;
	stroke-linecap: round;
	stroke-linejoin: round;
}
.icon-critical .disc {
	fill: var(--office-danger);
}
.icon-critical .mark {
	stroke: var(--office-danger-foreground);
}
.icon-question .disc,
.icon-information .disc {
	fill: var(--office-accent);
}
.icon-question .mark,
.icon-information .mark {
	stroke: var(--office-accent-foreground);
}
.icon-question .dot,
.icon-information .dot {
	fill: var(--office-accent-foreground);
}
.icon-exclamation .disc {
	fill: var(--office-warning);
}
.icon-exclamation .mark {
	stroke: var(--office-foreground);
}
.icon-exclamation .dot {
	fill: var(--office-foreground);
}
.actions {
	justify-content: flex-end;
}
/* The default button is outlined, as the Windows message box draws it, not filled. */
button.default {
	border-color: var(--office-accent);
	box-shadow: inset 0 0 0 1px var(--office-accent);
}
@media (forced-colors: active) {
	button.default {
		border-color: Highlight;
		box-shadow: inset 0 0 0 1px Highlight;
	}
	.msgbox-icon .disc {
		fill: Canvas;
		stroke: CanvasText;
		stroke-width: 1.5;
	}
	.msgbox-icon .mark {
		stroke: CanvasText;
	}
	.msgbox-icon .dot {
		fill: CanvasText;
	}
}
`,le={vbMsgBoxHelpButton:16384,vbMsgBoxRight:524288,vbMsgBoxRtlReading:1048576},ao={vbOK:1,vbCancel:2,vbAbort:3,vbRetry:4,vbIgnore:5,vbYes:6,vbNo:7},{vbOK:lt,vbCancel:ue,vbAbort:no,vbRetry:lo,vbIgnore:co,vbYes:ho,vbNo:uo}=ao,_e={label:"ok",result:lt},ce={label:"cancel",result:ue},ze={label:"yes",result:ho},He={label:"no",result:uo},Ve={label:"retry",result:lo},Ue=[[_e],[_e,ce],[{label:"abort",result:no},Ve,{label:"ignore",result:co}],[ze,He,ce],[ze,He],[Ve,ce]],fo=[null,"critical","question","exclamation","information"];function po(e=0){let t=Number.isFinite(e)?Math.trunc(e)>>>0:0,i=Ue[t&15]??Ue[0],o=fo[t>>4&15]??null,r=t>>8&15,s=r<i.length?r:0,a=i.find(n=>n.result===ue)?ue:i.length===1?lt:null;return{buttons:i,icon:o,defaultIndex:s,escapeResult:a,alignEnd:(t&le.vbMsgBoxRight)!==0,rtl:(t&le.vbMsgBoxRtlReading)!==0,helpRequested:(t&le.vbMsgBoxHelpButton)!==0}}var mo={critical:"iconCritical",question:"iconQuestion",exclamation:"iconExclamation",information:"iconInformation"},go=class extends z{static resultEvent="office-vba-msgbox-result";static styles=[...z.styles,...B(so).slice(1)];static properties={...z.properties,buttons:{type:Number},locale:{type:String},strings:{attribute:!1}};answer=0;constructor(){super(),this.kind="alert",this.buttons=0,this.locale="",this.strings=null}get layout(){return po(this.buttons)}choose(e){this.layout.buttons.some(t=>t.result===e)&&(this.answer=e,this.finish(!0))}resultDetail(e){return{confirmed:e,value:String(this.answer),button:this.answer}}dismiss(e){let t=this.layout.escapeResult;e==="escape"&&t!==null&&this.choose(t)}accept(){let{buttons:e,defaultIndex:t}=this.layout,i=e[t];i&&this.choose(i.result)}initialFocus(){return this.renderRoot.querySelector("button[data-default]")}renderContent(e,t){let i=N(M(this.locale,this.strings)),o=this.layout,r=this.heading||i("defaultTitle");return u`<h2 id=${e}>${r}</h2>
			<div
				id=${t}
				class=${o.alignEnd?"message-row end":"message-row"}
				dir=${o.rtl?"rtl":"auto"}
				>${o.icon?li(o.icon,i(mo[o.icon])):""}<p class="message"
					>${this.message}</p
				></div
			>
			<div class="actions" dir=${o.rtl?"rtl":"ltr"}
				>${o.buttons.map((s,a)=>u`<button
							type="button"
							class=${a===o.defaultIndex?"default":""}
							?data-default=${a===o.defaultIndex}
							data-result=${s.result}
							@click=${()=>this.choose(s.result)}
							>${i(s.label)}</button
						>`)}</div
			>`}},ct=D("office-ui-vba-msgbox",()=>go),bo=`:host {
	position: relative;
	display: block;
	flex: none;
}
:host([hidden]) {
	display: none !important;
}
button.details {
	box-sizing: border-box;
	flex: none;
	min-height: var(--office-control-height);
	padding: var(--office-space-1) var(--office-space-2);
	border: var(--office-border-width) solid transparent;
	border-radius: var(--office-radius);
	background: transparent;
	color: inherit;
	font: inherit;
	text-decoration: underline;
	cursor: pointer;
	touch-action: manipulation;
}
button.details:hover {
	background: color-mix(in srgb, currentColor 10%, transparent);
}
button.details:focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: calc(var(--office-focus-offset) / 2);
}
.details-panel {
	position: absolute;
	inset-inline-end: var(--office-space-4);
	top: 100%;
	z-index: var(--office-z-popover);
	box-sizing: border-box;
	width: min(24rem, calc(100% - 2 * var(--office-space-4)));
	padding: var(--office-space-3) var(--office-space-4);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-md);
	background: var(--office-popover);
	color: var(--office-popover-foreground);
	box-shadow: var(--office-shadow-lg);
	font: var(--office-font-size-sm) / 1.4 var(--office-font);
}
.details-panel[hidden] {
	display: none;
}
.details-panel h3 {
	margin: 0 0 var(--office-space-2);
	font-size: var(--office-font-size);
	font-weight: 600;
}
.details-panel p,
.details-panel ul {
	margin: 0 0 var(--office-space-2);
}
.details-panel ul {
	padding-inline-start: var(--office-space-5);
}
.details-panel code {
	font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
}
.publisher {
	color: var(--office-muted-foreground);
}
@media (pointer: coarse) {
	button.details {
		min-height: var(--office-target-size-touch);
	}
}
@media (forced-colors: active) {
	button.details {
		color: ButtonText;
	}
	.details-panel {
		border-color: CanvasText;
		background: Canvas;
		color: CanvasText;
	}
	button.details:focus-visible {
		outline-color: Highlight;
	}
}
`,K={enable:"office-vba-trust-enable",dismiss:"office-vba-trust-dismiss",details:"office-vba-trust-details"};function vo(e,t){let i=t("dismissMacroWarning");switch(e.kind){case"signed-untrusted":return{kind:"security",title:t("securityWarning"),message:e.message??(e.publisher?t("trustSigned",{publisher:e.publisher}):t("trustSignedUnknown")),actionLabel:t("enableContent"),closeLabel:i};case"suspicious":return{kind:"risk",title:t("securityRisk"),message:e.message??t("trustSuspicious"),closeLabel:i};case"internet":return{kind:"risk",title:t("securityRisk"),message:e.message??t("trustInternet"),closeLabel:i};default:return{kind:"security",title:t("securityWarning"),message:e.message??t("trustDisabled"),actionLabel:t("enableContent"),closeLabel:i}}}var wo=class extends _{static styles=B(bo);static properties={model:{attribute:!1},locale:{type:String},strings:{attribute:!1},detailsOpen:{attribute:!1}};constructor(){super(),this.model={kind:"disabled"},this.locale="",this.strings=null,this.detailsOpen=!1}focusConsent(){(this.renderRoot.querySelector("office-ui-message-bar")?.shadowRoot?.querySelector("button.action")??this.renderRoot.querySelector("button.details"))?.focus()}toggleDetails(e=!this.detailsOpen){e!==this.detailsOpen&&(this.detailsOpen=e,this.fire(K.details,{open:e}),e||this.renderRoot.querySelector("button.details")?.focus())}onRequest(e){e.stopPropagation();let{id:t}=e.detail;t==="action"&&this.model.kind!=="suspicious"&&this.model.kind!=="internet"?this.fire(K.enable,{model:this.model}):t==="close"&&this.fire(K.dismiss,{model:this.model})}onKey(e){e.key==="Escape"&&this.detailsOpen&&(e.preventDefault(),e.stopPropagation(),this.toggleDetails(!1))}willUpdate(e){this.setAttribute("data-kind",this.model.kind),e.has("model")&&e.get("model")!==void 0&&(this.detailsOpen=!1)}render(){let e=N(M(this.locale,this.strings)),t=this.model.autoExec??[];return u`<office-ui-message-bar
				.state=${vo(this.model,e)}
				@office-message-bar-request=${this.onRequest}
				@keydown=${this.onKey}
				><button
					type="button"
					class="details"
					aria-expanded=${this.detailsOpen?"true":"false"}
					aria-controls="details"
					@click=${()=>this.toggleDetails()}
					>${e("details")}</button
				></office-ui-message-bar
			><section
				@keydown=${this.onKey}
				id="details"
				class="details-panel"
				aria-labelledby="details-title"
				?hidden=${!this.detailsOpen}
				><h3 id="details-title">${e("autoExecTitle")}</h3>${t.length?u`<p>${e("autoExecIntro")}</p
								><ul
									>${t.map(i=>u`<li><code>${i}</code></li>`)}</ul
								>`:u`<p>${e("autoExecNone")}</p>`}${this.model.publisher?u`<p class="publisher">${this.model.publisher}</p>`:b}</section
			>`}},yo=D("office-ui-vba-trust-bar",()=>wo,[$e]);async function ko(e){(await import("./KLI6R7CZ.js")).defineVbaUserForm(e)}function xo(e,t){return re({tag:"office-ui-vba-msgbox",define:ct,host:e,...t.signal?{signal:t.signal}:{},fallback:0,result:i=>i.button??0,configure:i=>{let o=i;o.buttons=t.buttons??0,o.locale=t.locale??"",o.strings=t.strings??null,o.heading=t.title??"",o.message=t.prompt}})}function $o(e,t){return re({tag:"office-ui-vba-inputbox",define:nt,host:e,...t.signal?{signal:t.signal}:{},fallback:{cancelled:!0,value:""},result:i=>({cancelled:!i.confirmed,value:i.value}),configure:i=>{let o=i;o.locale=t.locale??"",o.strings=t.strings??null,o.heading=t.title||M(t.locale,t.strings).defaultTitle,o.message=t.prompt,o.value=t.defaultValue??""}})}function Mo(e){ro(e),yo(e),ct(e),nt(e),at(e),Ye(e),Gi(e)}function Co(e,t){let i=e.replace(/(\r\n)+$/,""),o=i?`${i}\r
\r
`:"";return{code:`${o}Sub ${t}()\r
\r
End Sub\r
`,line:o.split(`\r
`).length+1}}var Eo=/^\s*End\s+Sub\s*(?:'.*)?$/i,So=/^\s*(?:(?:Public|Private|Friend)\s+)?(?:Static\s+)?(?:Sub|Function|Property)\s+/i;function Lo(e,t,i){let o=e.split(`\r
`),r=t-1;if(r<0||r>=o.length)return e;let s=Math.min(o.length,i??o.length),a=r+1;for(;a<s&&!Eo.test(o[a]??"");){if(So.test(o[a]??""))return e;a++}return a>=s||i!==void 0&&a+1!==i?e:(a+1<o.length&&(o[a+1]??"").trim()===""&&a+2<o.length&&a++,o.splice(r,a-r+1),o.join(`\r
`))}var Oo={"0{00020819-0000-0000-c000-000000000046}":"Workbook","0{00020820-0000-0000-c000-000000000046}":"Worksheet","0{00020821-0000-0000-c000-000000000046}":"Chart"};function dt(e,t){if(t.kind==="document"){if(e==="excel"){let i=G(t.source).attributes.find(r=>r.name.toLowerCase()==="vb_base");return i&&Oo[i.value.toLowerCase()]||(t.name.toLowerCase()==="thisworkbook"?"Workbook":"Worksheet")}if(e==="word"||e==="visio")return"Document"}}var To={excel:{cls:"Workbook",event:"Open"},word:{cls:"Document",event:"Open"},visio:{cls:"Document",event:"DocumentOpened"},powerpoint:void 0},Ro={excel:["auto_open"],word:["autoopen"],visio:[],powerpoint:[]};function ht(e,t){let i=To[e],o=new Map(t.runnableModules().map(a=>[a.name,a])),r=[],s=[];for(let{module:a,procedure:n}of t.autoExecProcedures()){let l=n.autoExec,d=o.get(a);if(!l||!d)continue;let h=`${a}.${n.name}`;if(l.kind==="document-event"&&i)dt(e,d)===i.cls&&l.object.toLowerCase()===i.cls.toLowerCase()&&l.event.toLowerCase()===i.event.toLowerCase()&&r.push({kind:"event",module:a,event:i.event,label:h});else if(l.kind==="auto-macro"&&d.kind==="standard"){let c=l.event.toLowerCase();(Ro[e].includes(c)||e==="word"&&c==="main"&&l.object.toLowerCase()==="autoopen")&&s.push({kind:"macro",name:h,label:h})}}return[...r,...s]}function Do(e,t,i){switch(e.status){case"none":return null;case"untrusted":return{kind:"suspicious",message:i("projectUntrusted")};case"unreadable":return{kind:"suspicious",message:i("projectUnreadable")};default:{let o=ht(t,e.project).map(r=>r.label);return{kind:e.project.signature.signed?"signed-untrusted":"disabled",autoExec:o}}}}var ut="ooxml-vba-start",No=`(() => {
	let started = false;
	addEventListener('message', (event) => {
		const data = event.data;
		const ports = event.ports;
		if (started || event.source !== parent || !data || data.type !== '${ut}') return;
		if (typeof data.source !== 'string' || ports.length !== 2) return;
		started = true;
		const control = ports[1];
		const fail = (message) => control.postMessage({ type: 'error', message: String(message || 'The macro Worker failed.') });
		try {
			const url = URL.createObjectURL(new Blob([data.source], { type: 'text/javascript' }));
			const worker = new Worker(url, { name: 'ooxml-vba-port' });
			worker.addEventListener('error', (error) => {
				error.preventDefault();
				fail(error.message);
			});
			worker.addEventListener('messageerror', () => fail('The macro Worker received a message it could not read.'));
			worker.postMessage({ type: 'ooxml-vba-port' }, [ports[0]]);
		} catch (error) {
			fail(error && error.message);
		}
	});
})();`,Io="'sha256-4NE2Xp5AFlVfPxutGjnGdydqXIT+cUOFIRX9hp8r0Ms='",Po=["default-src 'none'",`script-src ${Io}`,"worker-src blob:","connect-src 'none'","img-src 'none'","style-src 'none'","font-src 'none'","media-src 'none'","object-src 'none'","frame-src 'none'","form-action 'none'","base-uri 'none'"].join("; ");function Ao(){return`<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${Po}"></head><body><script>${No}<\/script></body></html>`}async function jo(e){if(typeof e=="string")return e;if(e)return e();let{VBA_WORKER_SOURCE:t}=await import("./FKQ6EEGK.js");if(!t)throw new Error("The macro Worker script is only in the built ooxml-core/vba/worker-source entry; pass workerSource when running from source.");return t}function Bo(e,t){return new Promise((i,o)=>{let r=setTimeout(()=>{e.removeEventListener("load",s),o(new Error("The macro sandbox did not load."))},t),s=()=>{clearTimeout(r),i()};e.addEventListener("load",s,{once:!0})})}async function qo(e={}){let t=await jo(e.workerSource),i=e.container??document.body,o=i.ownerDocument.createElement("iframe");o.setAttribute("sandbox","allow-scripts"),o.setAttribute("aria-hidden","true"),o.setAttribute("tabindex","-1"),o.setAttribute("title","Macro sandbox"),o.setAttribute("referrerpolicy","no-referrer"),o.style.cssText="position:absolute;width:0;height:0;border:0;visibility:hidden",o.srcdoc=Ao();let r=Bo(o,e.loadTimeoutMillis??1e4);i.append(o);try{await r}catch(d){throw o.remove(),d}let s=o.contentWindow;if(!s)throw o.remove(),new Error("The macro sandbox has no window.");let a=new MessageChannel,n=new MessageChannel;s.postMessage({type:ut,source:t},"*",[a.port2,n.port2]);let l=!1;return{postMessage(d){l||a.port1.postMessage(d)},onMessage(d){let h=v=>d(v.data),c=v=>{let f=v.data;if(f?.type!=="error")return;let p=typeof f.message=="string"?f.message.slice(0,1024):"";d({type:"fault",message:p||"The macro Worker failed."})};return a.port1.addEventListener("message",h),n.port1.addEventListener("message",c),a.port1.start(),n.port1.start(),()=>{a.port1.removeEventListener("message",h),n.port1.removeEventListener("message",c)}},terminate(){l||(l=!0,a.port1.close(),n.port1.close(),o.remove())}}}var _o=class{constructor(e,t,i,o){this.host=e,this.design=t,this.locale=i,this.run=o}host;design;locale;run;#e;binding;show(e){if(!e.visible){this.#e?.remove(),this.#e=void 0;return}let t=this.#e;if(t){t.model=e;return}let i=(this.host.ownerDocument??this.host).createElement("office-ui-vba-user-form");i.design=this.design,i.locale=this.locale(),i.model=e;let o=Promise.resolve(),r=0;i.action=s=>{if(r>=64||i!==this.#e)return Promise.resolve();r++;let a=d=>i.model?.controls.find(h=>h.name===d)?.list,n=s.kind==="act"?a(s.name):void 0,l=()=>this.run(e.modal,async()=>{if(this.#e!==i||!i.isConnected)return;let d=this.binding;if(s.kind==="hide")return d.hide();let h=i.model?.controls.find(c=>c.name===s.name);if(!(!h?.visible||!h.enabled||!i.model?.enabled)&&!(s.action.kind==="select"&&!Me(h.list,n??[])))return d.act(s.name,s.action)});return o=o.then(l,l).finally(()=>{r--}),o},this.#e=i,this.host.appendChild(i)}};function zo(e,t){let i=[],o=0;for(let r of t){if(r.kind!=="form")continue;let s=e.userForm(r.name);if(!s)continue;let{controls:a}=s;if(a.every(n=>{switch(n.kind){case"CheckBox":case"ToggleButton":return!n.tripleState&&typeof n.value=="boolean";case"OptionButton":return typeof n.value=="boolean";default:return!0}})){if(o+=a.length,i.length===32||o>512)return[];i.push({module:r,design:s,controls:a})}}return i}function Ho(e,t,i,o,r){let s=e.map(({design:n})=>new _o(i,n,o,r)),a=(0,T.bindVbaUserForms)(t,e.map(({module:n,design:l,controls:d},h)=>({module:n,caption:l.caption,showModal:l.showModal,controls:d,allowModal:!0,onChange:c=>s[h].show(c)})));return a.forEach((n,l)=>{s[l].binding=n}),new Map(a.map(n=>[n.module.name,n]))}var Vo=class{#e;#o=null;#s=null;#i=-1;#r;#t;#l;#f;#h=new Map;constructor(e){this.#e=e}get busy(){return!!this.#o?.busy}#b(){if(this.#o)return this.#o;let e=this.#e;return this.#s=new T.VbaHostObjects,this.#o=new T.VbaRunner({start:e.start??(()=>qo()),objects:this.#s,...e.limits?{limits:e.limits}:{},debug:e.debug,...e.onPause&&{onPause:e.onPause},ui:{msgBox:(t,i,o,r)=>xo(e.dialogHost(),{prompt:t,buttons:i,title:o||e.appName,locale:e.locale(),signal:r}),inputBox:async(t,i,o,r)=>{let s=await $o(e.dialogHost(),{prompt:t,title:i||e.appName,defaultValue:o,locale:e.locale(),signal:r});return s.cancelled?null:s.value}}}),this.#o}async load(e,t){if(t===this.#i&&this.#r&&this.#o?.isLoaded(this.#r))return null;this.dispose();let i=this.#b(),o=this.#s;this.#f=new AbortController;let r=!("host"in e),s=await this.#e.officeHost?.(this.#f.signal,r);if(this.#o!==i)return null;let a=s?.(o),n=[],l=e.runnableModules(),d=new Map,h=r?[]:zo(e,l),c=this.#e.dialogHost(),{runForm:v}=this.#e;if(h.length&&c&&v){let p=c.ownerDocument??c,m=await ko(p.defaultView?.customElements).then(()=>!0,()=>!1);if(this.#o!==i)return null;m?d=Ho(h,o,c,this.#e.locale,v):this.#e.onFormsMissing?.()}this.#h=d;for(let p of d.values())n.push(p.documentObject);for(let p of l){let m=dt(this.#e.product,p);if(!m)continue;o.classes().some(g=>g.name===m)||o.defineClass({name:m,members:[]});let $=a?.documentObject?.(p.name,m)??o.add(m,{});n.push({module:p.name,object:$})}let f=await i.load({modules:l.map(p=>d.get(p.name)?.module??p),documentObjects:n,...a&&{globals:a.globals},...a?.constants&&{constants:a.constants},...a?.globalObject&&{globalObject:a.globalObject},...r?e.projectName?{projectName:e.projectName}:{}:{projectName:e.name}});if(this.#o===i){for(let p of d.values()){let m=await p.initialize(i,f,{defer:!0});if(this.#o!==i)return null;if(!m.ok)throw this.dispose(),new Error(m.error?.description??m.message??m.status)}this.#i=t,this.#r=f,this.#t=r?void 0:a?.worksheetEvents,this.#l=r?void 0:a?.workbookEvents}return f}acceptsWorksheetEvent(e,t){if(this.#o?.handlingRequest)return!1;if(this.#i!==e)return!0;let i=t.toLowerCase();return!!this.#t&&!!this.#r?.procedures.some(o=>{let r=o.name.toLowerCase();return r==="worksheet_"+i||r==="workbook_sheet"+i})}async worksheetEvent(e){let t=this.#o,i=this.#r;if(!(!t||!i))for(let{module:o,event:r,args:s}of this.#t?.(e)??[]){if(!t.isLoaded(i))return;let a=await t.fireEvent(o,r,s);if(!a.ok)return a}}async workbookEvent(e){let t=this.#o,i=this.#r;if(!t||!i||!t.isLoaded(i))return;let o=this.#l?.(e)[0];if(o)return t.fireEvent(o.module,o.event,o.args)}run(e,t){return this.#b().run(e,[],t)}pause(){return this.#o?.pause()??!1}async evaluate(e,t){return this.#o?.evaluate(e,t)}async print(e,t){return this.#o?.print(e,t)}fireEvent(e,t){return this.#b().fireEvent(e,t)}immediate(e){return this.#b().immediate(e)}async reset(){if(this.#h.size)return this.dispose();await this.#o?.reset()}cancel(){this.#o?.cancel()}dispose(){this.#f?.abort();for(let e of this.#h.values())e.dispose();this.#h.clear(),this.#o?.dispose(),this.#o=null,this.#s=null,this.#i=-1,this.#r=void 0,this.#t=void 0,this.#l=void 0}},Uo=class{constructor(e,t){this.kind=e,this.source=t}kind;source;#e;#o=!1;#s=!1;#i;#r;project;async#t(e,t,i,o){if(this.#s||this.#o||this.#e)return!1;this.#o=!0;try{if(!this.#i){let n=await this.source();if(this.#s)return;this.#i=n instanceof Uint8Array?Uint8Array.from(n):new Uint8Array(n.slice(0))}let r=this.#i,s=this.#r??=await(0,T.listOpenDocumentBasicModules)(r,this.kind);if(this.#s)return;if(!s.length){o(i.basicEmpty);return}try{let{defineVbaBasicPicker:n}=await import("./7M3NZJCB.js");n(e.ownerDocument.defaultView?.customElements)}catch{return this.#s||o(i.basicUnavailable),!1}if(this.#s)return;let a=e.ownerDocument.createElement("office-ui-vba-basic-picker");return this.#e=a,a.entries=s,a.locale=t,{bytes:r,dialog:a}}catch{this.#s||o(i.basicUnavailable)}finally{this.#o=!1}}async open(e,t,i,o,r){let s=await this.#t(e,t,i,o);if(!s||this.#s)return;let{bytes:a,dialog:n}=s;n.selection=new Set(n.entries.filter(l=>this.project?.module(l.name)?.library===l.library)),n.cancel=()=>{this.#e===n&&(this.#e=void 0,n.remove())},n.choose=async l=>{if(n.busy||!l.length||this.#e!==n)return;n.busy=!0;let d;try{d=await(0,T.inspectBasicVbaProject)(a,this.kind,l)}catch{n.unavailable=!0,n.busy=!1;return}this.#e!==n||this.#s||!n.isConnected||(n.cancel?.(),r(d))},e.append(n)}async copy(e,t,i,o){let r=await this.#t(e,t,i,o);if(this.#s)return!1;if(!r)return r;let{bytes:s,dialog:a}=r;return a.forCopy=!0,new Promise(n=>{let l=d=>{this.#e===a&&(this.#e=void 0,a.remove(),n(d))};a.cancel=()=>l(!1),a.choose=d=>{this.#s||!a.isConnected||this.#e!==a||l(d.length?{basicModules:{source:s.slice(),modules:d}}:{})},e.append(a)})}dispose(){this.#s=!0,this.#e?.cancel?.(),this.#i=void 0}},Wo={excel:"groupObjectsExcel",word:"groupObjectsWord",powerpoint:"groupObjectsPowerPoint",visio:"groupObjectsVisio"};function Fo(e,t,i){return{macros:(e?.macros()??[]).map(o=>({name:o.name,qualifiedName:o.qualifiedName,module:o.module,...o.description?{description:o.description}:{},...o.shortcut?{shortcut:o.shortcut}:{},...e?.module(o.module)?.readOnly?{readOnly:!0}:{}})),scopes:[{id:"document",label:i}],scope:"document",canRun:t.canRun,canDebug:!!e&&!("locked"in e&&e.locked),canEdit:t.canEdit,hasOptions:!!e&&"host"in e,hasShortcuts:!!e&&"host"in e&&e.host==="excel",...t.runReason?{disabledReason:t.runReason}:{},...t.editReason?{editDisabledReason:t.editReason}:{}}}var We=e=>e.match(/\r\n|\r|\n/g)?.length??0;function Ko(e,t){return e.procedures(t).map(i=>({name:i.name,line:i.line,kind:i.kind,...i.autoExec?.kind==="document-event"?{object:i.autoExec.object}:{}}))}function Go(e,t){let i=new Map;for(let o of e){let r=o.line-t(o.module);if(r<1)continue;let s=i.get(o.module.toLowerCase())??[];s.push({message:o.message,line:r,column:o.column,severity:o.severity}),i.set(o.module.toLowerCase(),s)}return i}function Xo(e,t,i,o,r,s=new Map){let a=[{kind:"document",label:r(Wo[t])},{kind:"form",label:r("groupForms")},{kind:"standard",label:r("groupModules")},{kind:"class",label:r("groupClassModules")}];return e?"locked"in e&&e.locked?{name:e.name,document:o,groups:a,modules:[],locked:!0}:{name:e.name,document:o,groups:a,canDebug:!0,modules:e.modules().map(n=>({id:n.name,name:n.name,kind:n.kind,source:n.code,...n.readOnly?{readOnly:!0}:{},procedures:Ko(e,n.name),diagnostics:s.get(n.name.toLowerCase())??[]})),...i.canEdit?{}:{readOnly:!0,readOnlyReason:i.editReason??""}}:{name:"VBAProject",document:o,groups:a,modules:[],...i.canEdit?{}:{readOnly:!0,readOnlyReason:i.editReason??""}}}var lr=class{constructor(e){this.options=e,Mo(e.dialogs.ownerDocument.defaultView?.customElements),this.#e=new Vo({product:e.product,appName:e.appName,dialogHost:()=>e.dialogs,locale:e.locale,debug:t=>this.#d?.appendImmediate(t),onPause:(t,i)=>{let o=this.#d;return this.#t||!this.#i||this.#c?.locked||!o?.isConnected?"stop":o.debug.hold(t,i,this.#e)},runForm:async(t,i)=>{let o=this.#a;if(!(this.#t||!this.#i)){if(t){try{await i()}catch(r){this.#L(r)}return}for(;this.#l&&!this.#t&&this.#a===o;)await this.#f;this.#a===o&&await this.#g(i)}},onFormsMissing:()=>{this.#t||e.onNotice(this.#n("formsMissing"))},...e.startWorker?{start:e.startWorker}:{},...e.officeHost?{officeHost:e.officeHost}:{}})}options;#e;#o=new AbortController;#s={status:"none"};#i=!1;#r;#t=!1;#l=!1;#f=Promise.resolve();#h=!1;#b=!1;#u;#v=[];#w=[];#a=0;#M=new Map;#C=new Map;#p;#d;load(e,t){return this.loadResult(()=>be(e,t))}async loadResult(e){this.#d?.debug.reset(),this.#r?.dispose(),this.#r=void 0,this.#h=!0,this.#i=!1,this.#b=!1,this.#u=void 0,this.#s={status:"none"},this.#E(),this.#e.dispose();let t=++this.#a;try{let i=await e();if(this.#t||t!==this.#a)return;if(i.status==="ok"&&i.project.host!==this.options.product){this.block();return}this.#s=i,this.#y()}finally{t===this.#a&&(this.#h=!1,this.syncWorksheets(),this.refresh())}}get#c(){return this.#s.status==="ok"?this.#s.project:null}get#x(){return this.#r?.project??this.#c}bindBasic(e,t){if(this.#t||this.#h||this.#s.status!=="none"||this.#r)return;let i=e==="spreadsheet"?"excel":e==="text"?"word":"powerpoint";if(this.options.product!==i)return this.block();this.#r=new Uo(e,t)}async chooseBasicCopy(){if(this.#t||this.#l)return!1;if(this.#r?.kind!=="spreadsheet")return;let e=this.options.locale();return this.#r.copy(this.options.dialogs,e,M(e),t=>this.options.onNotice(t))}async chooseBasic(e){let t=this.#r;if(!t||this.#l||this.#t)return;let i=this.options.locale();await t.open(this.options.dialogs,i,M(i),o=>this.options.onNotice(o),o=>{if(this.#r!==t||this.#l||this.#t)return;let r=t.project;(!r||r.modules().length!==o.modules().length||o.modules().some(s=>r.module(s.name)?.library!==s.library))&&(this.#e.dispose(),this.#d?.debug.reset(),this.#i=!1,this.#a++,this.#E(),this.#M=new Map,t.project=o,this.#y()),e==="editor"?this.openEditor(o.modules()[0]?.name):this.openMacros()})}get hasProjectChanges(){return this.#c?.changed===!0}get editRevision(){return this.#h?void 0:this.#a}syncWorksheets(e=!1){let t=this.#c;if(!t||t.host!=="excel"||this.#t||this.#h||!this.options.worksheetModules)return;if(t.locked){e&&this.#T();return}let i=e||!!this.#u;try{let o=this.options.worksheetModules();i=t.syncWorksheetModules(o)||i,this.#u=void 0,this.options.onWorksheetModules?.(t.modules().map(r=>r.name),t.hasDetachedWorksheetEdits,t.detachedWorksheetNames(),t.editedOriginalWorksheetNames())}catch(o){let r=o instanceof Error?o.message:String(o),s=r!==this.#u;this.#u=r,this.options.onWorksheetModules?.([],!0),s&&this.#L(o),i=!0}i&&!this.#t&&this.#T()}#T(){this.#v=[],this.#a++,this.#e.dispose(),this.#M=new Map,this.#E(),this.#y(),this.refresh()}get editedProject(){let e=this.#c;return e?.changed?e:void 0}block(){this.#i=!1,this.#r?.dispose(),this.#r=void 0,this.#e.dispose(),this.#s={status:"untrusted",suspicion:[],message:this.#n("projectUntrusted")},this.#y(),this.refresh()}get#n(){return N(M(this.options.locale()))}get#m(){let e=this.#c;if(this.#r)return{canEdit:!1,editReason:this.#n("basicReadOnly"),canRun:!!this.#r.project&&this.#i&&!this.#l,...this.#i?{}:{runReason:this.#n("enableToRun")}};let t=this.#s.status==="untrusted"?this.#n("projectUntrusted"):this.#s.status==="unreadable"?this.#n("projectUnreadable"):null;return{canRun:!!e&&this.#i&&!this.#l&&!this.#u,canEdit:!t&&!this.#u&&!e?.locked&&!this.options.readOnly()&&!this.#l&&!this.#h,...this.#u?{runReason:this.#u,editReason:this.#u}:this.#i?{}:{runReason:t??this.#n(e?"enableToRun":"macrosDisabled")},...e?.locked?{editReason:this.#n("projectLocked")}:t?{editReason:t}:{}}}#E(){for(let e of this.#C.values())e.remove();this.#C.clear()}#y(){this.#$(this.options.notices),this.#d?.isConnected&&this.#$(this.#d),this.#p?.open&&this.#$(this.#p)}#$(e){if(this.#i)return;let t=this.#r?.project,i=t?{kind:"disabled",autoExec:[],message:this.#n("basicTrust",{modules:t.modules().map(r=>r.library+"."+r.name).join(", ")})}:Do(this.#s,this.options.product,this.#n);if(!i)return;let o=this.#C.get(e)??this.#P(e);return this.#C.set(e,o),o.model=i,o.locale=this.options.locale(),o.parentElement!==e&&e.append(o),o}#P(e){let t=this.options.notices.ownerDocument.createElement("office-ui-vba-trust-bar");e!==this.options.notices&&(t.slot="macro-trust");let i=this.#o.signal,o=()=>{e===this.#d&&this.#d.codePane?.focusCode(),e===this.#p&&this.#p.focusName()};return t.addEventListener(K.enable,()=>{let r=this.#c;if(!r&&!this.#r?.project||this.#i||this.#t||!t.isConnected||this.#C.get(e)!==t||e===this.#p&&!this.#p.open)return;let s=this.#a;if(this.#i=!0,this.#E(),this.refresh(),o(),!r)return;let a=ht(this.options.product,r);a.length&&this.#g(async()=>{for(let n of a){if(this.#t||s!==this.#a)return;let l=n.kind==="event"?await this.#e.fireEvent(n.module,n.event):await this.#e.run(n.name);if(!l.ok)return l}})},{signal:i}),t.addEventListener(K.dismiss,()=>{t.remove(),o()},{signal:i}),t}openMacros(){this.#t||(this.#p??=this.#A(),this.refresh(),this.#p.isConnected||this.options.dialogs.append(this.#p),this.#p.open=!0,this.#$(this.#p))}#A(){let e=this.options.dialogs.ownerDocument.createElement("office-ui-vba-macros-dialog"),t=this.#o.signal,i=o=>o.detail;return e.addEventListener(S.run,o=>{let r=i(o).macro;r&&(this.#d?.isConnected&&this.#d.debug.breakpoints.length?this.#O(r.qualifiedName,!1):this.#g(()=>this.#e.run(r.qualifiedName)))},{signal:t}),e.addEventListener(S.stepInto,o=>{let r=this.#x?.macros().find(s=>s.qualifiedName===i(o).macro?.qualifiedName);!r||!this.#m.canRun||this.#c?.locked||(this.openEditor(r.module),this.#O(r.qualifiedName,!0))},{signal:t}),e.addEventListener(S.edit,o=>{let r=i(o).macro;if(!r)return;let s=this.#c?.macros().find(a=>a.qualifiedName===r.qualifiedName);s&&this.openEditor(s.module,this.#j(s.module,s.procedure))},{signal:t}),e.addEventListener(S.create,o=>{let r=i(o).name;tt(r)&&this.#k(s=>{let a=s.modules().find(l=>l.kind==="standard"&&!l.readOnly)??s.addModule("standard");if(s.procedures(a.name).some(l=>l.name.toLowerCase()===r.toLowerCase()))return;let n=Co(a.code,r);s.setModuleCode(a.name,n.code),this.openEditor(a.name,n.line)})},{signal:t}),e.addEventListener(S.optionsChange,o=>{let{macro:r,description:s,shortcut:a}=i(o);!r||!this.#c||typeof s!="string"||typeof a!="string"||s===(r.description??"")&&a===(r.shortcut??"")||this.#k(n=>n.setMacroOptions(r.qualifiedName,{description:s,...n.host==="excel"&&{shortcut:a}}))},{signal:t}),e.addEventListener(S.delete,o=>{let r=i(o).macro,s=this.#c?.macros().find(h=>h.qualifiedName===r?.qualifiedName);if(!s)return;let a=this.#c?.procedures(s.module).filter(h=>h.name.toLowerCase()===s.procedure.toLowerCase()),n=a?.[0],l=this.#c?.module(s.module);if(!l||!n?.isMacro||a?.length!==1)return;let d=Lo(l.code,n.line,n.endLine);if(d===l.code){this.options.onNotice(this.#n("cannotDeleteMacro"));return}this.#k(h=>h.setModuleCode(l.name,d))},{signal:t}),e}#j(e,t){return this.#c?.procedures(e).find(i=>i.name===t)?.line}openEditor(e,t){this.#t||(this.#d??=this.#B(),this.refresh(),this.#d.isConnected||this.options.dialogs.append(this.#d),this.#$(this.#d),e&&this.#d.openModule(e,t))}#B(){let e=this.options.dialogs.ownerDocument.createElement("office-ui-vba-editor");e.modal=!0,e.highlighter=ge;let t=this.#o.signal,i=(r,s)=>{e.addEventListener(r,a=>s(a.detail),{signal:t})};i(k.sourceChange,({module:r,source:s,history:a})=>this.#k(n=>n.setModuleCode(r,s,a))),i(k.insert,({kind:r})=>this.#k(s=>this.openEditor(s.addModule(r).name))),i(k.remove,({module:r})=>this.#k(s=>s.removeModule(r))),i(k.rename,({module:r,name:s})=>this.#k(a=>{if(r===s)return;let n=this.options.prepareModuleRename?.(r,s,a.macros().filter(l=>l.module.toLowerCase()===r.toLowerCase()).map(l=>l.procedure));a.renameModule(r,s),n?.(),this.openEditor(s)}));let o=({module:r,procedure:s},a)=>{if(!this.#i&&this.#x){this.#$(e)?.focusConsent();return}s?this.#O(`${r}.${s}`,a):this.openMacros()};return i(k.run,r=>o(r,!1)),i(k.stepInto,r=>o(r,!0)),i(k.pause,()=>this.#e.pause()),i(k.immediate,({text:r})=>{this.#g(()=>this.#e.immediate(r))}),i(k.reset,()=>{this.#q().catch(r=>this.#L(r))}),i(k.close,()=>{e.debug.running&&this.#e.cancel(),e.remove()}),e}async#q(){let e=this.#a;this.#l&&(this.#S(),this.#e.cancel(),await this.#f),this.#i&&!this.#l&&!this.#t&&e===this.#a&&await this.#e.reset()}#O(e,t){let i=this.#d;!i?.isConnected||this.#c?.locked||!this.#m.canRun||this.#g(async()=>{let o=this.#x;if(!o||!i.isConnected||!this.#i||this.#c?.locked)return;let r=new Map(o.runnableModules().map(a=>[a.name.toLowerCase(),We(G(a.source).header)])),s=i.debug.start(r,t);try{return await this.#e.run(e,s)}finally{i.debug.end()}})}#k(e){if(!(!this.#m.canEdit||this.#t))try{let t=this.#c,i=t?void 0:this.options.documentModules?.(),o=t??ve(this.options.product,i?{documentModules:i}:{});this.#s={status:"ok",project:o};try{e(o)}catch(r){throw t||(this.#s={status:"none"}),r}this.#M=new Map,this.#a++,this.#e.dispose(),t||this.options.onProjectCreated?.(),this.syncWorksheets(),this.#y(),this.options.onChange()}catch(t){this.#L(t)}finally{this.refresh()}}macroShortcut(e){let t=this.#c;if(!e||t?.host!=="excel"||!this.#i||this.#u||this.#t||this.#l||this.#h||this.options.readOnly())return;let i=t.macros().filter(o=>o.shortcut===e);return i.length===1?i[0]?.qualifiedName:void 0}buttonMacros(){let e=this.#c;if(!e||e.host!=="excel"||!this.#m.canRun||this.#t||this.#h||this.options.readOnly())return;let t=new Map;for(let i of e.macros()){let o=i.qualifiedName.toLowerCase();t.set(o,t.has(o)?null:i.qualifiedName)}return[...t.values()].filter(i=>i!==null)}runAssignedMacro(e){if(!this.#c||this.#t||this.#h||this.#l||this.#u||this.options.readOnly())return!1;if(!this.#i)return this.#y(),this.options.onNotice(this.#n("enableToRun")),!0;let t=this.#R(e);return t?(this.#g(()=>this.#e.run(t)),!0):!1}#R(e){let t=e.toLowerCase(),i=this.#c?.macros().filter(o=>o.name.toLowerCase()===t||o.qualifiedName.toLowerCase()===t)??[];return i.length===1?i[0]?.qualifiedName:void 0}formFieldMacros(e){if(!(this.options.product!=="word"||!this.#c||!this.#i||this.#t||this.#h||this.options.readOnly())){for(let t of e){let i=this.#R(t);i&&this.#w.length<16&&this.#w.push(i)}this.#D()}}#D(){if(!this.#w.length||this.#l)return;if(!this.#m.canRun||this.#t||this.options.readOnly()){this.#w=[];return}let e=this.#a;this.#g(async()=>{for(;this.#w.length&&!this.#t&&e===this.#a&&!this.options.readOnly();){let t=await this.#e.run(this.#w.shift());if(!t.ok)return t}})}get workbookEventsEnabled(){return this.#c?.host==="excel"&&this.#i&&!this.#t&&!this.#h&&!this.#u&&!this.options.readOnly()}async workbookEvent(e){let t=this.#c;if(!t||!this.workbookEventsEnabled)return!0;let i=this.#a;for(;this.#l&&!this.#t&&i===this.#a;)await this.#f;if(!this.workbookEventsEnabled||i!==this.#a||!this.#m.canRun)return!1;let o="workbook_"+e.kind.toLowerCase();if(!t.autoExecProcedures().some(({procedure:s})=>s.name.toLowerCase()===o))return!0;let r=!1;return await this.#g(async()=>{let s=await this.#e.workbookEvent(e),a=s?.args.at(-1);return r=!s||s.ok&&(e.kind==="AfterSave"||a?.t==="boolean"&&!a.v),s}),r&&!this.#t&&i===this.#a}worksheetEvent(e){this.#r||this.options.product!=="excel"||!this.#i||this.#t||this.#h||this.#u||this.options.readOnly()||!this.#e.acceptsWorksheetEvent(this.#a,e.kind)||"areas"in e&&(!e.areas.length||e.areas.length>256)||this.#v.length>=64||(this.#v.push(e),this.#N())}#N(){if(!this.#v.length||this.#l)return;if(!this.#m.canRun||this.#t||this.options.readOnly()){this.#v=[];return}let e=this.#a;this.#g(async()=>{for(;this.#v.length&&!this.#t&&e===this.#a&&!this.options.readOnly();){let t=await this.#e.worksheetEvent(this.#v.shift());if(t&&!t.ok)return t}})}async#g(e){let t=this.#x;if(!t||!this.#m.canRun||this.#t)return;let i=this.#a;this.#l=!0;let o;this.#f=new Promise(r=>{o=r}),this.refresh();try{let r=await this.#e.load(t,i);if(this.#t||this.#a!==i)return;if(r){let a=new Map(t.runnableModules().map(n=>[n.name.toLowerCase(),We(G(n.source).header)]));this.#M=Go(r.diagnostics,n=>a.get(n.toLowerCase())??0)}let s=await e();if(this.#t||i!==this.#a)return;if(s&&!s.ok&&this.#S(),s&&!s.ok&&s.status!=="cancel"&&!this.#t){let a=s.error,n=a?.description??s.message??s.status,l=s.status==="compile"?this.#n("compileError",{description:n}):a?this.#n("runtimeError",{number:a.number,description:n}):this.#n("runStopped",{message:n});await se({host:this.options.dialogs,title:this.#n("errorTitle"),message:l})}}catch(r){this.#S(),i===this.#a&&this.#L(r)}finally{this.#l=!1,o(),this.refresh(),i===this.#a?(this.#N(),this.#D()):this.#S()}}#S(){this.#v=[],this.#w=[]}#L(e){this.#t||this.options.onNotice(this.#n("editFailed",{message:e instanceof Error?e.message:String(e)}))}refresh(){let e=this.#m,t=this.options.fileName();this.#p&&(this.#p.locale=this.options.locale(),this.#p.model=Fo(this.#x,e,t)),this.#d&&(this.#d.locale=this.options.locale(),this.#d.project=Xo(this.#x,this.options.product,e,t,this.#n,this.#M),this.#d.running=this.#l,this.#d.note=this.#r?this.#n("basicReadOnly"):this.options.officeHost?"":this.#n("sessionNote"),this.#d.immediateDisabledReason=e.runReason??"")}async save(e,t,i=!1){let o=this.#c,r={bytes:e,changed:!1,notices:[]};if(this.#u)throw new Error(this.#u);if(!o?.changed||this.#t)return r;let s=this.#a,a=await ye(e,o,t);if(this.#t||s!==this.#a)throw new Error("The VBA project changed while saving.");let n=a.extension,l=a.notices.some(({code:d})=>d==="made-macro-enabled");!i&&n&&l&&await this.#I(n,s);for(let d of a.notices)!i&&d.code==="signatures-removed"&&this.options.onNotice(this.#n("noticeSignaturesRemoved"));return a}async preparePresentationSave(e,t,i="pptm"){return(await this.preparePresentationEdit(e,t,i))?.vbaProject}async preparePresentationEdit(e,t,i="pptm"){let o=this.#c;if(!o?.changed||this.#t)return;let r=this.#a;return!e&&!t&&await this.#I(i,r),!t&&o.signaturesWillBeRemoved&&this.options.onNotice(this.#n("noticeSignaturesRemoved")),we(o)}async#I(e,t){if(!this.#b){let i=await X({host:this.options.dialogs.ownerDocument,signal:this.#o.signal,title:this.#n("saveMacrosTitle"),message:this.#n("saveMacrosMessage",{extension:e}),confirmLabel:this.#n("yes"),cancelLabel:this.#n("cancel")});if(this.#t||t!==this.#a)throw new Error("The VBA project changed while saving.");if(!i)throw new DOMException(this.#n("saveCancelled"),"AbortError");this.#b=!0}}macroSecurity(){this.#y(),se({host:this.options.dialogs,title:this.#n("securityTitle"),message:this.#n("securityOn")})}dispose(){this.#t=!0,this.#r?.dispose(),this.#r=void 0,this.#S(),this.#o.abort(),this.#e.dispose(),this.#E(),this.#p?.remove(),this.#d?.debug.reset(),this.#d?.remove()}};export{lr as VbaDocumentSession};
