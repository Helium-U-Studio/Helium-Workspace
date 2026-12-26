import{a as f}from"./45SH4URG.js";import"./BXBUP6WZ.js";import"./GFJFDJPC.js";import"./ESBY3A6I.js";import"./DWLKB7W7.js";import"./CJOEEIKN.js";import"./O3O6IOKP.js";import"./WQLDIP7R.js";import"./TDJRIJDI.js";import"./IXIYYVVY.js";import"./U5S3KTQ7.js";import"./KEXSL53X.js";import"./SDSSQGNE.js";import"./5GTGOBVZ.js";import"./3OQFGJRT.js";import"./EBWVXZ5P.js";import"./LV6QG6B3.js";import"./ECGCJ4CA.js";import"./F3MP6TSY.js";import"./MT6Q7HSJ.js";import"./CDODOKMW.js";import"./BNNNULPK.js";import{a as l}from"./S6F7JOTM.js";import"./RPR7ZH5A.js";import"./Q6VGMOLT.js";import"./NAXEJWNC.js";import"./OIBSWRPS.js";import"./A555YMRM.js";import{a,e as c,i as s}from"./FBGSPIGU.js";import"./HU464D36.js";import"./MINJNXL6.js";import"./ST4WPYEG.js";import"./N5SNRTWR.js";import"./KQWIG5KS.js";import"./6HHLV4FI.js";import"./BX7G5MD2.js";import"./PUJLB4HF.js";import"./VOP7JMGX.js";import"./252U5K2W.js";import"./DFOGDVMX.js";import"./TSJRQMMC.js";import{b as t,f as r}from"./CAEKGVM4.js";import"./WENDPTJH.js";import"./H6J24WIQ.js";import"./SB5ZWZ7K.js";import"./H77EJGCT.js";import"./GJGE3JQX.js";import"./5MLO2XJ3.js";import"./UFKGFP4G.js";import"./467FXVQL.js";import"./4G6ZNAZL.js";import"./HZBD6R7C.js";import"./X6UOHVIP.js";import"./SUBYW6E6.js";import"./VRD5PWJR.js";var p=`:host {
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
`,d=class extends s{static styles=c(p);static properties={entries:{attribute:!1},selection:{attribute:!1},locale:{type:String},busy:{type:Boolean},forCopy:{attribute:!1},unavailable:{type:Boolean}};choose;cancel;constructor(){super(),this.entries=[],this.selection=new Set,this.locale="",this.busy=!1,this.forCopy=!1,this.unavailable=!1}connectedCallback(){l(this.ownerDocument.defaultView?.customElements),super.connectedCallback()}#i(i){if(this.busy)return;let e=new Set(this.selection);e.delete(i)||e.add(i),this.selection=e,this.unavailable=!1}render(){let i=f(this.locale),e=this.forCopy?i.basicCopyTitle:i.basicTitle,n=this.forCopy?this.selection.size?i.basicCopySelected:i.basicCopyNone:i.basicNext;return t`<office-ui-dialog
			open
			.heading=${e}
			.closeLabel=${i.close}
			@office-dialog-close=${()=>this.cancel?.()}
		>
			<p>${this.forCopy?i.basicCopyIntro:i.basicIntro}</p>
			<div class="entries" role="group" aria-label=${e}>
				${this.entries.map(o=>t`<label>
							<input
								type="checkbox"
								.checked=${this.selection.has(o)}
								?disabled=${this.busy}
								@change=${()=>this.#i(o)}
							/>
							<bdi>${o.library}.${o.name}</bdi>
						</label>`)}
			</div>
			${this.unavailable?t`<p role="alert">${i.basicUnavailable}</p>`:r}
			<div slot="footer" class="actions">
				<button type="button" @click=${()=>this.cancel?.()}>${i.cancel}</button>
				<button
					type="button"
					class="primary"
					?disabled=${!this.forCopy&&!this.selection.size||this.busy}
					@click=${()=>this.choose?.(this.entries.filter(o=>this.selection.has(o)))}
					>${n}</button
				>
			</div>
		</office-ui-dialog>`}},v=a("office-ui-vba-basic-picker",()=>d);export{d as OfficeUiVbaBasicPicker,v as defineVbaBasicPicker};
