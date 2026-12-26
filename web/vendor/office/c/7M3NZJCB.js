import{a as f}from"./FHJTMDR3.js";import"./HQXUSJFR.js";import"./X4XVPCGW.js";import"./BF3LL76N.js";import"./EZ5FAQ3S.js";import"./F2ZNPXH5.js";import"./Q2NN4UOO.js";import"./MUMY7WQK.js";import"./SVU7OWMJ.js";import"./FDYGTEDK.js";import"./2CTWE2E7.js";import"./AEBTWEKV.js";import"./4OVRSRFH.js";import"./ZNWIQ2GJ.js";import"./KZHZMWY6.js";import"./KJEOHKQX.js";import"./SZH6GJGA.js";import{a as l}from"./FRBH2N7X.js";import"./MD42NJFT.js";import"./DQSRH5YA.js";import"./TOB5ETDG.js";import{h as c,l as s}from"./MLWO3X3A.js";import{g as a}from"./HM6NIBJZ.js";import"./MG3ZJJVG.js";import"./QZRB7CMZ.js";import"./MINJNXL6.js";import"./ST4WPYEG.js";import"./N5SNRTWR.js";import"./6HHLV4FI.js";import"./BX7G5MD2.js";import"./PUJLB4HF.js";import"./VOP7JMGX.js";import"./TSJRQMMC.js";import{b as t,f as r}from"./CAEKGVM4.js";import"./WENDPTJH.js";import"./H6J24WIQ.js";import"./H77EJGCT.js";import"./GJGE3JQX.js";import"./5MLO2XJ3.js";import"./UFKGFP4G.js";import"./467FXVQL.js";import"./4G6ZNAZL.js";import"./X6UOHVIP.js";import"./SUBYW6E6.js";import"./VRD5PWJR.js";var p=`:host {
	display: contents;
}
office-ui-dialog::part(box) {
	width: min(28rem, calc(100vw - var(--office-space-6)));
}
p {
	margin: 0 0 var(--office-space-3);
	line-height: 1.45;
}
.entries {
	display: grid;
	gap: var(--office-space-1);
	max-height: 45vh;
	overflow: auto;
	padding: var(--office-space-1);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-md);
}
label {
	display: flex;
	align-items: center;
	gap: var(--office-space-2);
	padding: var(--office-space-2);
	cursor: pointer;
	border-radius: var(--office-radius-sm);
}
bdi {
	overflow-wrap: anywhere;
}
label:hover {
	background: var(--office-selected);
}
input {
	margin: 0;
	accent-color: var(--office-accent);
}
.actions {
	display: flex;
	flex-wrap: wrap;
	gap: var(--office-space-2);
	justify-content: flex-end;
}
button {
	min-height: var(--office-control-height-lg);
	min-width: var(--office-dialog-button-min-width);
	padding: var(--office-space-1) var(--office-space-3);
	border: var(--office-border-width) solid var(--office-border);
	border-radius: var(--office-radius-md);
	background: var(--office-surface);
	color: var(--office-foreground);
	font: inherit;
	cursor: pointer;
}
button.primary {
	background: var(--office-accent);
	color: var(--office-accent-foreground);
	border-color: var(--office-accent);
}
button:disabled {
	opacity: 0.6;
	cursor: default;
}
:is(input, button):focus-visible {
	outline: var(--office-focus-width) solid var(--office-ring);
	outline-offset: var(--office-focus-offset);
}
[role='alert'] {
	margin-top: var(--office-space-2);
	color: var(--office-danger);
}

/* See theme.ts. */
@media (forced-colors: active) {
	button.primary {
		forced-color-adjust: none;
		border-color: Highlight;
		background: Highlight;
		color: HighlightText;
	}
}
`,d=class extends s{static styles=c(p);static properties={entries:{attribute:!1},selection:{attribute:!1},locale:{type:String},busy:{type:Boolean},forCopy:{attribute:!1},unavailable:{type:Boolean}};choose;cancel;constructor(){super(),this.entries=[],this.selection=new Set,this.locale="",this.busy=!1,this.forCopy=!1,this.unavailable=!1}connectedCallback(){l(this.ownerDocument.defaultView?.customElements),super.connectedCallback()}#e(e){if(this.busy)return;let i=new Set(this.selection);i.delete(e)||i.add(e),this.selection=i,this.unavailable=!1}render(){let e=f(this.locale),i=this.forCopy?e.basicCopyTitle:e.basicTitle,n=this.forCopy?this.selection.size?e.basicCopySelected:e.basicCopyNone:e.basicNext;return t`<office-ui-dialog
			open
			.heading=${i}
			.closeLabel=${e.close}
			@office-dialog-close=${()=>this.cancel?.()}
		>
			<p>${this.forCopy?e.basicCopyIntro:e.basicIntro}</p>
			<div class="entries" role="group" aria-label=${i}>
				${this.entries.map(o=>t`<label>
							<input
								type="checkbox"
								.checked=${this.selection.has(o)}
								?disabled=${this.busy}
								@change=${()=>this.#e(o)}
							/>
							<bdi>${o.library}.${o.name}</bdi>
						</label>`)}
			</div>
			${this.unavailable?t`<p role="alert">${e.basicUnavailable}</p>`:r}
			<div slot="footer" class="actions">
				<button type="button" @click=${()=>this.cancel?.()}>${e.cancel}</button>
				<button
					type="button"
					class="primary"
					?disabled=${!this.forCopy&&!this.selection.size||this.busy}
					@click=${()=>this.choose?.(this.entries.filter(o=>this.selection.has(o)))}
					>${n}</button
				>
			</div>
		</office-ui-dialog>`}},g=a("office-ui-vba-basic-picker",()=>d);export{d as OfficeUiVbaBasicPicker,g as defineVbaBasicPicker};
