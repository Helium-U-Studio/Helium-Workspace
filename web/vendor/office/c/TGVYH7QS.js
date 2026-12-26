var o=new Set,c=new Set,s=(e,t)=>(e.add(t),()=>{e.delete(t)});function l(e,...t){let r=new Set(e);for(let d of t)for(let u of d)for(let n of u())n&&!n.includes("<")&&r.add(n);return[...r].join(`

`)}function f(e){return s(o,e)}function i(e){return s(c,e)}function F(){return l([],o)}function a(e=[]){return l(e,c,o)}export{f as a,i as b,F as c,a as d};
