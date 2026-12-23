// Diagnóstico: repite los enlaces del mazo con repaso y registra cada movimiento. Uso: node diag.mjs <sitio> <vueltas>
import {webkit} from "playwright"; import {createServer} from "node:http"; import {join,extname} from "node:path"; import {existsSync,statSync,readFileSync} from "node:fs";
const D=process.argv[2], N=+process.argv[3]||40, T={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".svg":"image/svg+xml",".json":"application/json",".woff2":"font/woff2"};
const s=createServer((r,w)=>{let p=join(D,decodeURIComponent(new URL(r.url,"http://x").pathname)); if(existsSync(p)&&statSync(p).isDirectory())p=join(p,"index.html"); if(!existsSync(p))return w.writeHead(404).end(); setTimeout(()=>w.writeHead(200,{"content-type":T[extname(p)]??"application/octet-stream"}).end(readFileSync(p)),p.endsWith("preguntas.json")?400:0)}); await new Promise(o=>s.listen(0,o)); const B=`http://127.0.0.1:${s.address().port}`;
const n=await webkit.launch(); console.log("webkit",n.version(),process.platform); const p=await (await n.newContext({viewport:{width:390,height:800}})).newPage();
const V=process.argv[4]??"hoy"; await p.addInitScript(`window.__variante=${JSON.stringify(V)}`); await p.addInitScript(()=>{ const t0=performance.now(), log=window.__log=[]; const id=()=>location.hash.slice(1);
  const nota=(q)=>{const e=document.getElementById(id()); log.push(`${Math.round(performance.now()-t0)} ${q} y=${Math.round(scrollY)} top=${e?Math.round(e.getBoundingClientRect().top):"-"} rep=${document.querySelectorAll(".cap-repaso").length} libre=${"snapLibre" in document.documentElement.dataset}`)};
  addEventListener("scroll",()=>nota("scroll")); addEventListener("scrollend",()=>nota("scrollend"));
  // Variantes del arreglo, solo sobre el scrollIntoView que acomoda la lectura cuando entra el repaso.
  const f=Element.prototype.scrollIntoView, V=window.__variante;
  Element.prototype.scrollIntoView=function(...a){ if(!document.querySelector(".cap-repaso")) return f.apply(this,a); nota("antes acomodar");
    if(V==="hoy") f.apply(this,a); if(V==="dos"){ f.apply(this,a); nota("primera"); f.apply(this,a); }
    if(V==="cuadro"){ f.apply(this,a); requestAnimationFrame(()=>{ f.apply(this,a); nota("en el cuadro"); }); }
    if(V==="scrollTo"){ const pad=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)||0; scrollTo({top:scrollY+this.getBoundingClientRect().top-pad,behavior:"instant"}); }
    nota("después acomodar"); };
  const ins=Node.prototype.insertBefore; Node.prototype.insertBefore=function(x,...a){ const rep=x.classList?.contains("cap-repaso"); if(rep)nota("antes insertar"); const r=ins.call(this,x,...a); if(rep)nota("después insertar"); return r; };
  let u=null; const cuadro=()=>{const y=scrollY; if(y!==u){u=y; nota("cuadro")} requestAnimationFrame(cuadro)}; requestAnimationFrame(cuadro); });
const casos=[["/atajos/taller-ficticio/","entrada/01","cierre/#c-01"],["/capsulas/capsulas-ficticias/","mirar/01","mirar/#c-02"]]; const cuenta={}; let mostradas={};
for(let k=0;k<N;k++) for(const [i,l,r] of casos){ const id=r.split("#")[1]; await p.goto(B+i); await p.evaluate(([c,l])=>{localStorage.clear();localStorage.setItem(`gufa:${c}:${l}`,JSON.stringify({completos:["leida"],fechas:{leida:new Date(Date.now()-2*864e5).toISOString()}}))},[i.split("/")[2],l]);
  await p.goto(B+i+r); await p.waitForSelector(".cap-repaso",{state:"attached"}); await p.evaluate(()=>new Promise(o=>requestAnimationFrame(()=>requestAnimationFrame(o)))); const top=()=>p.evaluate(id=>Math.round(document.getElementById(id).getBoundingClientRect().top),id); const a=await top(); await p.waitForTimeout(400); const b=await top();
  const c=`${r} ${a}->${b}`; cuenta[c]=(cuenta[c]??0)+1; if((mostradas[c]=(mostradas[c]??0)+1)<=1) console.log(`\n== ${c}\n`+(await p.evaluate(()=>window.__log)).join("\n")); }
console.log("RESUMEN",V,JSON.stringify(cuenta)); await n.close(); s.close();
