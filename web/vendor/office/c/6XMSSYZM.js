import{a as v,b as M,e as y,f as k,i as S}from"./FBGSPIGU.js";import{Hb as f,oa as F,qa as g,ra as m}from"./MINJNXL6.js";import{a as d}from"./PUJLB4HF.js";import{b as r,f as C}from"./CAEKGVM4.js";import{c as $}from"./WENDPTJH.js";var w=[["","Automatic"],["hundreds","Hundreds"],["thousands","Thousands"],["millions","Millions"],["billions","Billions"]];function b(e,i,a,t,n){return r`<label
		>${e.t(i)}<select
			aria-label=${e.t(i)}
			.value=${d(a)}
			?disabled=${e.disabled}
			@change=${s=>n(s.target.value)}
			>${t.map(([s,l])=>r`<option value=${s}>${e.t(l)}</option>`)}</select
		></label
	>`}function x(e,i,a,t){return r`<label
		>${e.t(i)}<input
			type="text"
			aria-label=${e.t(i)}
			.value=${d(a)}
			?disabled=${e.disabled}
			@change=${n=>t(n.target.value)}
	/></label>`}function P(e,i,a){let t=i.plotArea.axes[a];if(!t)return C;let n=l=>e.send({op:"axisOptions",axisIndex:a,edit:l}),s=t.scaling?.kind==="val";return r`${e.check("Visible",!t.hidden,l=>n({visible:l}))}${x(e,"Axis title",t.title?.tx?.value??t.title?.tx?.rich?.text??"",l=>n({title:l.trim()||null}))}${e.check("Major gridlines",!!t.majorGridlines,l=>n({majorGridlines:l}))}${e.check("Minor gridlines",!!t.minorGridlines,l=>n({minorGridlines:l}))}${s?r`${x(e,"Number format",t.numberFormat?.formatCode??"",l=>n({numberFormat:l.trim()?{formatCode:l.trim(),sourceLinked:!1}:null}))}${t.units?.unit==="percentage"?C:b(e,"Display units",t.units?.unit??"",w,l=>n({units:l||null}))}`:C}`}function O(e,i,a){let t=i.plotArea.series[a];if(!t||t.ownerIndex!==void 0)return C;let n=t.layoutProperties,s=m(i),l=x(e,"Series name",t.tx?.value??t.tx?.rich?.text??"",u=>e.send({op:"seriesName",seriesIndex:a,name:u})),h=s==="clusteredColumn"||s==="pareto"?r`${e.check("By category",!!n?.aggregation,u=>e.send({op:"binning",seriesIndex:a,binning:u?"category":{...n?.binning}}))}${n?.aggregation?C:["overflow","underflow"].map(u=>e.number(u==="overflow"?"Overflow bin":"Underflow bin",typeof n?.binning?.[u]=="number"?n.binning[u]:void 0,o=>e.send({op:"binning",seriesIndex:a,binning:{...n?.binning,[u]:o??"auto"}})))}`:C,E=i.plotArea.axes.findIndex(u=>u.scaling?.kind==="cat"),p=s==="funnel"&&E>=0?e.number("Gap width",(()=>{let u=i.plotArea.axes[E].scaling;return u?.kind==="cat"&&typeof u.gapWidth=="number"?Math.round(u.gapWidth*100):void 0})(),u=>{u!==void 0&&(u<0||u>500)||e.send({op:"axis",axisIndex:E,edit:{scaling:{kind:"cat",gapWidth:u===void 0?"auto":u/100}}})}):C,c=n?.geography,D=s==="regionMap"?r`<fieldset
					><legend>${e.t("Map")}</legend>${c?r`${b(e,"Map projection",c.projectionType??"auto",[["auto","Automatic"],...f.map(u=>[u,u.charAt(0).toUpperCase()+u.slice(1)])],u=>e.send({op:"regionMap",seriesIndex:a,options:{projectionType:u}}))}${b(e,"Map area",c.viewedRegionType??"auto",[["auto","Automatic"],["dataOnly","Only regions with data"],["world","World"]],u=>e.send({op:"regionMap",seriesIndex:a,options:{viewedRegionType:u}}))}`:C}${b(e,"Map labels",n?.regionLabelLayout??"auto",[["auto","Automatic"],["none","None"],["bestFitOnly","Best fit only"],["showAll","Show all"]],u=>e.send({op:"regionMap",seriesIndex:a,options:{regionLabelLayout:u}}))}${c?.geoCacheXml?C:r`<p role="note">
									${e.t("Map outlines here are approximate. Office draws a new map only after it adds map data through its online service.")}
								</p>`}</fieldset
				>`:C;return r`${l}${h}${p}${D}`}var I=["Chart title","Chart type","Series","Add series","Remove series","Connector lines","Subtotal points","Bin size","Bin count","Parent labels","None","Banner","Overlapping","Mean line","Mean marker","Outliers","Inner points","Quartile method","Inclusive","Exclusive","Axis","Minimum","Maximum","Major unit","Minor unit","Show tick labels","Point label","Show value","Waterfall","Histogram","Box and Whisker","Treemap","Sunburst","Funnel","Map","Series name","Pareto line","Visible","Axis title","Major gridlines","Minor gridlines","Number format","Display units","Category axis","Value axis","Percentage axis","Automatic","Hundreds","Thousands","Millions","Billions","By category","Overflow bin","Underflow bin","Gap width","Map projection","Map area","Map labels","Mercator","Miller","Robinson","Albers","Only regions with data","World","Best fit only","Show all","Pareto","Map outlines here are approximate. Office draws a new map only after it adds map data through its online service."],j={en:I,de:["Diagrammtitel","Diagrammtyp","Datenreihe","Datenreihe hinzuf\xFCgen","Datenreihe entfernen","Verbindungslinien","Zwischensummenpunkte","Klassenbreite","Klassenanzahl","\xDCbergeordnete Beschriftungen","Keine","Banner","\xDCberlappend","Mittelwertlinie","Mittelwertmarkierung","Ausrei\xDFer","Innere Punkte","Quartilmethode","Inklusiv","Exklusiv","Achse","Minimum","Maximum","Haupteinheit","Hilfseinheit","Teilstrichbeschriftungen anzeigen","Datenpunktbeschriftung","Wert anzeigen","Wasserfall","Histogramm","Kastengrafik","Treemap","Sunburst","Trichter","Karte","Datenreihenname","Pareto-Linie","Sichtbar","Achsentitel","Hauptgitternetzlinien","Hilfsgitternetzlinien","Zahlenformat","Anzeigeeinheiten","Rubrikenachse","Gr\xF6\xDFenachse","Prozentachse","Automatisch","Hunderter","Tausender","Millionen","Milliarden","Nach Kategorie","\xDCberlaufklasse","Unterlaufklasse","Abstandsbreite","Kartenprojektion","Kartenbereich","Kartenbeschriftungen","Mercator","Miller","Robinson","Albers","Nur Regionen mit Daten","Welt","Nur optimale Anpassung","Alle anzeigen","Pareto","Die Kartenumrisse sind hier angen\xE4hert. Office zeichnet eine neue Karte erst, nachdem es \xFCber seinen Onlinedienst Kartendaten hinzugef\xFCgt hat."],fr:["Titre du graphique","Type de graphique","S\xE9rie","Ajouter une s\xE9rie","Supprimer la s\xE9rie","Lignes de connexion","Points de sous-total","Largeur de classe","Nombre de classes","\xC9tiquettes parentes","Aucune","Banni\xE8re","Superpos\xE9es","Ligne de moyenne","Marqueur de moyenne","Valeurs aberrantes","Points internes","M\xE9thode des quartiles","Inclusive","Exclusive","Axe","Minimum","Maximum","Unit\xE9 principale","Unit\xE9 secondaire","Afficher les \xE9tiquettes de graduation","\xC9tiquette de point","Afficher la valeur","Cascade","Histogramme","Bo\xEEte \xE0 moustaches","Compartimentage","Rayons de soleil","Entonnoir","Carte","Nom de la s\xE9rie","Courbe de Pareto","Visible","Titre de l\u2019axe","Quadrillage principal","Quadrillage secondaire","Format de nombre","Unit\xE9s d\u2019affichage","Axe des abscisses","Axe des ordonn\xE9es","Axe des pourcentages","Automatique","Centaines","Milliers","Millions","Milliards","Par cat\xE9gorie","Classe de d\xE9passement sup\xE9rieur","Classe de d\xE9passement inf\xE9rieur","Largeur de l\u2019intervalle","Projection cartographique","Zone cartographique","\xC9tiquettes de carte","Mercator","Miller","Robinson","Albers","Uniquement les r\xE9gions avec des donn\xE9es","Monde","Ajustement optimal uniquement","Afficher tout","Pareto","Les contours de la carte sont approximatifs ici. Office ne dessine une nouvelle carte qu\u2019apr\xE8s y avoir ajout\xE9 des donn\xE9es cartographiques via son service en ligne."],es:["T\xEDtulo del gr\xE1fico","Tipo de gr\xE1fico","Serie","Agregar serie","Quitar serie","L\xEDneas de conexi\xF3n","Puntos de subtotal","Ancho del intervalo","N\xFAmero de intervalos","Etiquetas principales","Ninguna","Banda","Superpuestas","L\xEDnea de media","Marcador de media","Valores at\xEDpicos","Puntos internos","M\xE9todo de cuartiles","Inclusivo","Exclusivo","Eje","M\xEDnimo","M\xE1ximo","Unidad principal","Unidad secundaria","Mostrar etiquetas de graduaci\xF3n","Etiqueta de punto","Mostrar valor","Cascada","Histograma","Cajas y bigotes","Rect\xE1ngulos","Proyecci\xF3n solar","Embudo","Mapa","Nombre de la serie","L\xEDnea de Pareto","Visible","T\xEDtulo del eje","L\xEDneas de divisi\xF3n principales","L\xEDneas de divisi\xF3n secundarias","Formato de n\xFAmero","Unidades de visualizaci\xF3n","Eje de categor\xEDas","Eje de valores","Eje de porcentaje","Autom\xE1tico","Centenas","Miles","Millones","Miles de millones","Por categor\xEDa","Discretizaci\xF3n de desbordamiento","Discretizaci\xF3n de subdesbordamiento","Ancho del intervalo","Proyecci\xF3n de mapa","\xC1rea del mapa","Etiquetas de mapa","Mercator","Miller","Robinson","Albers","Solo regiones con datos","Mundo","Solo mejor ajuste","Mostrar todo","Pareto","Aqu\xED los contornos del mapa son aproximados. Office dibuja un mapa nuevo solo despu\xE9s de a\xF1adirle datos de mapa mediante su servicio en l\xEDnea."],"zh-CN":["\u56FE\u8868\u6807\u9898","\u56FE\u8868\u7C7B\u578B","\u7CFB\u5217","\u6DFB\u52A0\u7CFB\u5217","\u5220\u9664\u7CFB\u5217","\u8FDE\u63A5\u7EBF","\u5C0F\u8BA1\u6570\u636E\u70B9","\u7BB1\u5BBD\u5EA6","\u7BB1\u6570\u91CF","\u7236\u7EA7\u6807\u7B7E","\u65E0","\u6A2A\u5E45","\u91CD\u53E0","\u5E73\u5747\u503C\u7EBF","\u5E73\u5747\u503C\u6807\u8BB0","\u5F02\u5E38\u503C","\u5185\u90E8\u6570\u636E\u70B9","\u56DB\u5206\u4F4D\u6570\u65B9\u6CD5","\u5305\u542B","\u4E0D\u5305\u542B","\u5750\u6807\u8F74","\u6700\u5C0F\u503C","\u6700\u5927\u503C","\u4E3B\u8981\u5355\u4F4D","\u6B21\u8981\u5355\u4F4D","\u663E\u793A\u523B\u5EA6\u6807\u7B7E","\u6570\u636E\u70B9\u6807\u7B7E","\u663E\u793A\u6570\u503C","\u7011\u5E03\u56FE","\u76F4\u65B9\u56FE","\u7BB1\u5F62\u56FE","\u6811\u72B6\u56FE","\u65ED\u65E5\u56FE","\u6F0F\u6597\u56FE","\u5730\u56FE","\u7CFB\u5217\u540D\u79F0","\u6392\u5217\u7EBF","\u53EF\u89C1","\u5750\u6807\u8F74\u6807\u9898","\u4E3B\u8981\u7F51\u683C\u7EBF","\u6B21\u8981\u7F51\u683C\u7EBF","\u6570\u5B57\u683C\u5F0F","\u663E\u793A\u5355\u4F4D","\u5206\u7C7B\u8F74","\u6570\u503C\u8F74","\u767E\u5206\u6BD4\u8F74","\u81EA\u52A8","\u767E","\u5343","\u767E\u4E07","\u5341\u4EBF","\u6309\u7C7B\u522B","\u6EA2\u51FA\u7BB1","\u4E0B\u6EA2\u7BB1","\u95F4\u9699\u5BBD\u5EA6","\u5730\u56FE\u6295\u5F71","\u5730\u56FE\u533A\u57DF","\u5730\u56FE\u6807\u7B7E","\u58A8\u5361\u6258","\u7C73\u52D2","\u7F57\u5BBE\u68EE","\u963F\u5C14\u4F2F\u65AF","\u4EC5\u9650\u5305\u542B\u6570\u636E\u7684\u533A\u57DF","\u4E16\u754C","\u4EC5\u6700\u4F73\u5339\u914D","\u5168\u90E8\u663E\u793A","\u6392\u5217\u56FE","\u6B64\u5904\u7684\u5730\u56FE\u8F6E\u5ED3\u4E3A\u8FD1\u4F3C\u503C\u3002Office \u4EC5\u5728\u901A\u8FC7\u5176\u8054\u673A\u670D\u52A1\u6DFB\u52A0\u5730\u56FE\u6570\u636E\u540E\u624D\u4F1A\u7ED8\u5236\u65B0\u5730\u56FE\u3002"],ja:["\u30B0\u30E9\u30D5 \u30BF\u30A4\u30C8\u30EB","\u30B0\u30E9\u30D5\u306E\u7A2E\u985E","\u7CFB\u5217","\u7CFB\u5217\u306E\u8FFD\u52A0","\u7CFB\u5217\u306E\u524A\u9664","\u30B3\u30CD\u30AF\u30BF\u306E\u7DDA","\u5C0F\u8A08\u306E\u30C7\u30FC\u30BF\u8981\u7D20","\u30D3\u30F3\u306E\u5E45","\u30D3\u30F3\u306E\u6570","\u89AA\u30E9\u30D9\u30EB","\u306A\u3057","\u30D0\u30CA\u30FC","\u91CD\u306A\u308A","\u5E73\u5747\u7DDA","\u5E73\u5747\u30DE\u30FC\u30AB\u30FC","\u7279\u7570\u30DD\u30A4\u30F3\u30C8","\u5185\u5074\u306E\u30DD\u30A4\u30F3\u30C8","\u56DB\u5206\u4F4D\u6570\u8A08\u7B97","\u5305\u62EC\u7684\u306A\u4E2D\u592E\u5024","\u6392\u4ED6\u7684\u306A\u4E2D\u592E\u5024","\u8EF8","\u6700\u5C0F\u5024","\u6700\u5927\u5024","\u4E3B\u5358\u4F4D","\u88DC\u52A9\u5358\u4F4D","\u76EE\u76DB\u30E9\u30D9\u30EB\u3092\u8868\u793A","\u30C7\u30FC\u30BF\u8981\u7D20\u306E\u30E9\u30D9\u30EB","\u5024\u3092\u8868\u793A","\u30A6\u30A9\u30FC\u30BF\u30FC\u30D5\u30A9\u30FC\u30EB","\u30D2\u30B9\u30C8\u30B0\u30E9\u30E0","\u7BB1\u3072\u3052\u56F3","\u30C4\u30EA\u30FC\u30DE\u30C3\u30D7","\u30B5\u30F3\u30D0\u30FC\u30B9\u30C8","\u3058\u3087\u3046\u3054","\u30DE\u30C3\u30D7","\u7CFB\u5217\u540D","\u30D1\u30EC\u30FC\u30C8\u7DDA","\u8868\u793A","\u8EF8\u30E9\u30D9\u30EB","\u4E3B\u8EF8\u76EE\u76DB\u7DDA","\u88DC\u52A9\u76EE\u76DB\u7DDA","\u8868\u793A\u5F62\u5F0F","\u8868\u793A\u5358\u4F4D","\u9805\u76EE\u8EF8","\u5024\u8EF8","\u30D1\u30FC\u30BB\u30F3\u30C8\u8EF8","\u81EA\u52D5","\u767E","\u5343","\u767E\u4E07","\u5341\u5104","\u30AB\u30C6\u30B4\u30EA\u5225","\u30D3\u30F3\u306E\u30AA\u30FC\u30D0\u30FC\u30D5\u30ED\u30FC","\u30D3\u30F3\u306E\u30A2\u30F3\u30C0\u30FC\u30D5\u30ED\u30FC","\u8981\u7D20\u306E\u9593\u9694","\u5730\u56F3\u6295\u5F71\u6CD5","\u30DE\u30C3\u30D7 \u30A8\u30EA\u30A2","\u30DE\u30C3\u30D7 \u30E9\u30D9\u30EB","\u30E1\u30EB\u30AB\u30C8\u30EB\u56F3\u6CD5","\u30DF\u30E9\u30FC\u56F3\u6CD5","\u30ED\u30D3\u30F3\u30BD\u30F3\u56F3\u6CD5","\u30A2\u30EB\u30D9\u30EB\u30B9\u56F3\u6CD5","\u30C7\u30FC\u30BF\u306E\u3042\u308B\u5730\u57DF\u306E\u307F","\u4E16\u754C","\u53CE\u307E\u308B\u3082\u306E\u306E\u307F","\u3059\u3079\u3066\u8868\u793A","\u30D1\u30EC\u30FC\u30C8\u56F3","\u3053\u3053\u306B\u8868\u793A\u3055\u308C\u308B\u5730\u56F3\u306E\u8F2A\u90ED\u306F\u8FD1\u4F3C\u5024\u3067\u3059\u3002Office \u306F\u3001\u30AA\u30F3\u30E9\u30A4\u30F3 \u30B5\u30FC\u30D3\u30B9\u3067\u5730\u56F3\u30C7\u30FC\u30BF\u3092\u8FFD\u52A0\u3057\u305F\u5F8C\u306B\u306E\u307F\u65B0\u3057\u3044\u30DE\u30C3\u30D7\u3092\u63CF\u753B\u3057\u307E\u3059\u3002"],ko:["\uCC28\uD2B8 \uC81C\uBAA9","\uCC28\uD2B8 \uC885\uB958","\uACC4\uC5F4","\uACC4\uC5F4 \uCD94\uAC00","\uACC4\uC5F4 \uC81C\uAC70","\uC5F0\uACB0\uC120","\uBD80\uBD84\uD569 \uB370\uC774\uD130 \uC694\uC18C","\uACC4\uAE09\uAD6C\uAC04 \uB108\uBE44","\uACC4\uAE09\uAD6C\uAC04 \uC218","\uC0C1\uC704 \uB808\uC774\uBE14","\uC5C6\uC74C","\uBC30\uB108","\uACB9\uCE68","\uD3C9\uADE0\uC120","\uD3C9\uADE0 \uD45C\uC2DD","\uC774\uC0C1\uAC12","\uB0B4\uBD80 \uC694\uC18C","\uC0AC\uBD84\uC704\uC218 \uACC4\uC0B0","\uD3EC\uAD04 \uC911\uC559\uAC12","\uB2E8\uB3C5 \uC911\uC559\uAC12","\uCD95","\uCD5C\uC18C","\uCD5C\uB300","\uC8FC \uB2E8\uC704","\uBCF4\uC870 \uB2E8\uC704","\uB208\uAE08 \uB808\uC774\uBE14 \uD45C\uC2DC","\uB370\uC774\uD130 \uC694\uC18C \uB808\uC774\uBE14","\uAC12 \uD45C\uC2DC","\uD3ED\uD3EC","\uD788\uC2A4\uD1A0\uADF8\uB7A8","\uC0C1\uC790 \uC218\uC5FC","\uD2B8\uB9AC\uB9F5","\uC120\uBC84\uC2A4\uD2B8","\uAE54\uB54C\uAE30\uD615","\uC9C0\uB3C4","\uACC4\uC5F4 \uC774\uB984","\uD30C\uB808\uD1A0 \uC120","\uD45C\uC2DC","\uCD95 \uC81C\uBAA9","\uC8FC \uB208\uAE08\uC120","\uBCF4\uC870 \uB208\uAE08\uC120","\uD45C\uC2DC \uD615\uC2DD","\uD45C\uC2DC \uB2E8\uC704","\uD56D\uBAA9 \uCD95","\uAC12 \uCD95","\uBC31\uBD84\uC728 \uCD95","\uC790\uB3D9","\uBC31","\uCC9C","\uBC31\uB9CC","\uC2ED\uC5B5","\uD56D\uBAA9\uBCC4","\uC624\uBC84\uD50C\uB85C \uACC4\uAE09\uAD6C\uAC04","\uC5B8\uB354\uD50C\uB85C \uACC4\uAE09\uAD6C\uAC04","\uAC04\uACA9 \uB108\uBE44","\uC9C0\uB3C4 \uD22C\uC601\uBC95","\uC9C0\uB3C4 \uC601\uC5ED","\uC9C0\uB3C4 \uB808\uC774\uBE14","\uBA54\uB974\uCE74\uD1A0\uB974","\uBC00\uB7EC","\uB85C\uBE48\uC2A8","\uC54C\uBCA0\uB974\uC2A4","\uB370\uC774\uD130\uAC00 \uC788\uB294 \uC9C0\uC5ED\uB9CC","\uC804 \uC138\uACC4","\uAC00\uC7A5 \uC801\uD569\uD55C \uD56D\uBAA9\uB9CC","\uBAA8\uB450 \uD45C\uC2DC","\uD30C\uB808\uD1A0","\uC5EC\uAE30\uC758 \uC9C0\uB3C4 \uC724\uACFD\uC120\uC740 \uADFC\uC0AC\uCE58\uC785\uB2C8\uB2E4. Office\uB294 \uC628\uB77C\uC778 \uC11C\uBE44\uC2A4\uB97C \uD1B5\uD574 \uC9C0\uB3C4 \uB370\uC774\uD130\uB97C \uCD94\uAC00\uD55C \uD6C4\uC5D0\uB9CC \uC0C8 \uC9C0\uB3C4\uB97C \uADF8\uB9BD\uB2C8\uB2E4."]};function L(e,i){return j[$(e)][I.indexOf(i)]??i}var N=`:host {
	display: block;
	color: var(--office-foreground);
	font: inherit;
}
fieldset {
	margin: 8px 0;
	border: 1px solid var(--office-border);
	padding: 8px;
}
label {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	margin: 6px 0;
}
input,
select {
	color: var(--office-foreground);
	background: var(--office-surface);
	border: 1px solid var(--office-border);
	max-width: 180px;
	padding: 4px;
}
button {
	margin: 4px;
	color: var(--office-foreground);
	background: var(--office-surface);
	border: 1px solid var(--office-border);
	padding: 4px 8px;
}
`,q=class extends S{static styles=y(N);static properties={space:{attribute:!1},locale:{type:String},disabled:k};seriesIndex=0;axisIndex=0;pointIndex=0;send(e){this.disabled||M(this,"office-chart-ex-edit",{action:e})}t(e){return L(this.locale??"en",e)}check(e,i,a){return r`<label
			>${this.t(e)}<input
				type="checkbox"
				aria-label=${this.t(e)}
				.checked=${d(i??!1)}
				?disabled=${this.disabled}
				@change=${t=>a(t.target.checked)}
		/></label>`}number(e,i,a){return r`<label
			>${this.t(e)}<input
				type="number"
				aria-label=${this.t(e)}
				.value=${d(i===void 0?"":String(i))}
				?disabled=${this.disabled}
				@change=${t=>{let n=t.target,s=n.value===""?void 0:Number(n.value);(s===void 0||Number.isFinite(s))&&a(s)}}
		/></label>`}host(){return{t:e=>this.t(e),send:e=>this.send(e),disabled:this.disabled,check:(e,i,a)=>this.check(e,i,a),number:(e,i,a)=>this.number(e,i,a)}}render(){let e=this.space;if(!e)return C;let i=Math.min(this.seriesIndex,e.plotArea.series.length-1),a=e.plotArea.series[i];if(!a)return C;let t=a.layoutProperties,n=Math.min(this.axisIndex,Math.max(0,e.plotArea.axes.length-1)),s=e.plotArea.axes[n],l=m(e)??"waterfall",h={waterfall:"Waterfall",clusteredColumn:"Histogram",pareto:"Pareto",boxWhisker:"Box and Whisker",treemap:"Treemap",sunburst:"Sunburst",funnel:"Funnel",regionMap:"Map"},E=u=>s?.scaling?.kind==="val"&&typeof s.scaling[u]=="number"?s.scaling[u]:void 0,p=(u,o)=>this.send({op:"axis",axisIndex:n,edit:{scaling:{...s?.scaling?.kind==="val"?s.scaling:{kind:"val"},[u]:o??"auto"}}}),c=F(e).categories.length,D=a.dataLabels?.labels.find(u=>u.index===this.pointIndex);return r` <label
				>${this.t("Chart title")}<input
					type="text"
					aria-label=${this.t("Chart title")}
					.value=${d(e.title?.tx?.value??e.title?.tx?.rich?.text??"")}
					?disabled=${this.disabled}
					@change=${u=>this.send({op:"title",text:u.target.value||void 0})}
			/></label>
			<label
				>${this.t("Chart type")}<select
					aria-label=${this.t("Chart type")}
					.value=${d(l)}
					?disabled=${this.disabled}
					@change=${u=>this.send({op:"layout",layout:u.target.value})}
					>${g.filter(u=>u!=="regionMap"||l==="regionMap").map(u=>r`<option value=${u}>${this.t(h[u])}</option>`)}</select
				></label
			>
			<label
				>${this.t("Series")}<select
					aria-label=${this.t("Series")}
					.value=${d(String(i))}
					@change=${u=>{this.seriesIndex=Number(u.target.value),this.requestUpdate()}}
					>${e.plotArea.series.map((u,o)=>r`<option value=${o}>${u.ownerIndex!==void 0&&u.layoutId==="paretoLine"?this.t("Pareto line"):u.tx?.value??u.tx?.rich?.text??o+1}</option>`)}</select
				></label
			>
			<button
				?disabled=${this.disabled||l==="pareto"||!["boxWhisker","clusteredColumn"].includes(a.layoutId)}
				@click=${()=>this.send({op:"addSeries",name:`${this.t("Series")} ${e.plotArea.series.length+1}`,templateIndex:i})}
				>${this.t("Add series")}</button
			>
			<button
				?disabled=${this.disabled||e.plotArea.series.filter(u=>u.ownerIndex===void 0).length<2}
				@click=${()=>this.send({op:"removeSeries",seriesIndex:i})}
				>${this.t("Remove series")}</button
			>
			${O(this.host(),e,i)}
			${a.layoutId==="waterfall"?r`<fieldset
							><legend>${this.t("Waterfall")}</legend>
							${this.check("Connector lines",t?.visibility?.connectorLines??!0,u=>this.send({op:"waterfall",seriesIndex:i,options:{connectorLines:u}}))}
							<label
								>${this.t("Subtotal points")}<input
									aria-label=${this.t("Subtotal points")}
									.value=${d((t?.subtotals??[]).join(", "))}
									?disabled=${this.disabled}
									@change=${u=>{let o=u.target.value,B=o.trim()?o.split(",").map(A=>Number(A.trim())):[];B.every(A=>Number.isSafeInteger(A)&&A>=0&&A<c)&&this.send({op:"waterfall",seriesIndex:i,options:{subtotals:B}})}} /></label
						></fieldset>`:C}
			${a.layoutId==="clusteredColumn"?r`<fieldset
							><legend>${this.t("Histogram")}</legend>${this.number("Bin size",t?.binning?.binSize,u=>{u!==void 0&&u>0&&this.send({op:"binning",seriesIndex:i,binning:{...t?.binning,binSize:u}})})}${this.number("Bin count",t?.binning?.binCount,u=>{if(u!==void 0&&Number.isSafeInteger(u)&&u>0){let{binSize:o,...B}=t?.binning??{};this.send({op:"binning",seriesIndex:i,binning:{...B,binCount:u}})}})}</fieldset
						>`:C}
			${a.layoutId==="treemap"?r`<label
							>${this.t("Parent labels")}<select
								aria-label=${this.t("Parent labels")}
								.value=${d(t?.parentLabelLayout??"banner")}
								?disabled=${this.disabled}
								@change=${u=>this.send({op:"parentLabels",seriesIndex:i,layout:u.target.value})}
								>${["none","banner","overlapping"].map((u,o)=>r`<option value=${u}>${this.t(["None","Banner","Overlapping"][o])}</option>`)}</select
							></label
						>`:C}
			${a.layoutId==="boxWhisker"?r`<fieldset
							><legend>${this.t("Box and Whisker")}</legend
							>${["meanLine","meanMarker","outliers","nonoutliers"].map((u,o)=>this.check(["Mean line","Mean marker","Outliers","Inner points"][o],t?.visibility?.[u],B=>this.send({op:"boxWhisker",seriesIndex:i,options:{[u]:B}})))}<label
								>${this.t("Quartile method")}<select
									aria-label=${this.t("Quartile method")}
									.value=${d(t?.statistics?.quartileMethod??"inclusive")}
									?disabled=${this.disabled}
									@change=${u=>this.send({op:"boxWhisker",seriesIndex:i,options:{quartileMethod:u.target.value}})}
									><option value="inclusive">${this.t("Inclusive")}</option
									><option value="exclusive">${this.t("Exclusive")}</option></select
								></label
							></fieldset
						>`:C}
			${e.plotArea.axes.length?r`<fieldset
							><legend>${this.t("Axis")}</legend
							><select
								aria-label=${this.t("Axis")}
								.value=${d(String(n))}
								@change=${u=>{this.axisIndex=Number(u.target.value),this.requestUpdate()}}
								>${e.plotArea.axes.map((u,o)=>r`<option value=${o}>${this.t(u.scaling?.kind==="cat"?"Category axis":u.units?.unit==="percentage"?"Percentage axis":"Value axis")} ${u.id??o+1}</option>`)}</select
							>${s?.scaling?.kind==="val"?r`${this.number("Minimum",E("min"),u=>p("min",u))}${this.number("Maximum",E("max"),u=>p("max",u))}${this.number("Major unit",E("majorUnit"),u=>{(u===void 0||u>0)&&p("majorUnit",u)})}${this.number("Minor unit",E("minorUnit"),u=>{(u===void 0||u>0)&&p("minorUnit",u)})}`:C}${this.check("Show tick labels",!!s?.tickLabels,u=>this.send({op:"tickLabels",axisIndex:n,visible:u}))}${P(this.host(),e,n)}</fieldset
						>`:C}
			<fieldset
				><legend>${this.t("Point label")}</legend
				><input
					type="number"
					min="0"
					max=${Math.max(0,c-1)}
					aria-label=${this.t("Point label")}
					.value=${d(String(this.pointIndex))}
					@change=${u=>{let o=Number(u.target.value);Number.isSafeInteger(o)&&o>=0&&o<c&&(this.pointIndex=o,this.requestUpdate())}}
				/>${this.check("Show value",D?.visibility?.value??a.dataLabels?.visibility?.value,u=>this.send({op:"pointLabel",seriesIndex:i,pointIndex:this.pointIndex,label:{...D,visibility:{...D?.visibility,value:u}}}))}</fieldset
			>`}},R=v("office-ui-chart-ex-options",()=>q);export{R as a};
