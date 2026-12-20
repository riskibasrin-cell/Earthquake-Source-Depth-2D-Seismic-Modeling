import {setup,advance,simulate,directTime,DEFAULT} from "../dist/solver.mjs";
import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";
function eigen(dx){
 const g=setup({dx,duration:1.2,model:"homogeneous",width:20,height:20,sponge:0}),{nx,nz,n,dt,nt}=g;
 const mode=new Float32Array(n),omega=5.8*Math.PI*Math.sqrt(2)/20;
 let prev=new Float32Array(n),curr=new Float32Array(n),next=new Float32Array(n);
 for(let j=1;j<nz-1;j++)for(let i=1;i<nx-1;i++){const k=j*nx+i;mode[k]=Math.sin(Math.PI*i*dx/20)*Math.sin(Math.PI*j*dx/20);curr[k]=mode[k];prev[k]=mode[k]*Math.cos(omega*dt);}
 for(let it=0;it<nt;it++){advance(g,prev,curr,next);[prev,curr,next]=[curr,next,prev];}
 let err=0,den=0;for(let k=0;k<n;k++){err+=(curr[k]-Math.cos(omega*1.2)*mode[k])**2;den+=mode[k]**2;}
 return {dx,dt,error:Math.sqrt(err/den)};
}
const eigenmode=[1,.5,.25].map(eigen); const orders=eigenmode.slice(1).map((r,i)=>Math.log2(eigenmode[i].error/r.error));
assert(orders.every(o=>o>1.8&&o<2.2),"Expected second-order convergence");
const homogeneous=simulate({...DEFAULT,model:"homogeneous",duration:10},10,()=>{},false);
const predicted=directTime(10,0,"homogeneous");
const trace=homogeneous.traces[0], t=homogeneous.time;
const expected=predicted+homogeneous.meta.delay;
let peak=0;for(let i=0;i<trace.length;i++)if(Math.abs(t[i]-expected)<.7&&trace[i]>trace[peak])peak=i;
const timingError=t[peak]-expected;assert(Math.abs(timingError)<.35);
const a=simulate(DEFAULT,DEFAULT.depthA,()=>{},false);
const b=simulate(DEFAULT,DEFAULT.depthB,()=>{},false);
assert(a.traces.every(x=>x.every(Number.isFinite))&&b.traces.every(x=>x.every(Number.isFinite)));
assert(a.meta.cfl<1&&b.meta.cfl<1);
function resample(x,t,dt){let q=t/dt,i=Math.min(x.length-2,Math.max(0,Math.floor(q)));return x[i]+(x[i+1]-x[i])*(q-i);}
const coarse=simulate({...DEFAULT,dx:.5},DEFAULT.depthB,()=>{},false);
const fine=simulate({...DEFAULT,dx:.25},DEFAULT.depthB,()=>{},false);
const refined=simulate({...DEFAULT,dx:.125},DEFAULT.depthB,()=>{},false);
function mismatch(a,b){let num=0,den=0;for(let i=0;i<b.time.length;i++){const x=resample(a.traces[2],b.time[i],a.meta.dt),y=b.traces[2][i];num+=(x-y)**2;den+=y*y;}return Math.sqrt(num/den);}
const waveRefinement={offset:20,depth:25,coarseToFine:mismatch(coarse,fine),fineToRefined:mismatch(fine,refined)};
assert(waveRefinement.fineToRefined<waveRefinement.coarseToFine,"Waveform refinement must improve");
const out={eigenmode,orders,homogeneous:{directTime:predicted,sourceDelay:homogeneous.meta.delay,expectedPeak:expected,measuredPositivePeak:t[peak],timingError},waveRefinement,defaultComparison:{meta:a.meta,depths:[a,b].map(r=>({depth:r.depth,directTimes:[0,10,20,30,40].map(o=>directTime(r.depth,o)),peakAbs:r.traces.map(x=>x.reduce((m,v)=>Math.max(m,Math.abs(v)),0))}))}};
writeFileSync(new URL("../dist/verification.json",import.meta.url),JSON.stringify(out,null,2));console.log(JSON.stringify(out,null,2));
