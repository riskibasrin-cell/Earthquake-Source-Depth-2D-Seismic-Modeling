// AGC I research portfolio: variable-density acoustic finite differences.
// All lengths in km, times in s, density in Mg/m^3. Relative pressure.
export const LAYERS = [
  {name:"Upper crust",top:0,bottom:20,vp:5.8,rho:2.72},
  {name:"Lower crust",top:20,bottom:35,vp:6.5,rho:2.92},
  {name:"Upper mantle",top:35,bottom:65,vp:8.04,rho:3.32}
];
export const OFFSET=[0,10,20,30,40];
export const DEFAULT={depthA:5,depthB:25,f0:0.8,dx:0.25,duration:18,model:"ak135"};
export const ricker=(t,f)=>{const a=Math.PI*f*(t-1.5/f);return(1-2*a*a)*Math.exp(-a*a);};
export function properties(z,model="ak135"){
 if(model==="homogeneous") return LAYERS[0];
 return z<20?LAYERS[0]:z<35?LAYERS[1]:LAYERS[2];
}
// Direct transmitted ray through horizontal layers; may not be the first arrival.
export function directTime(depth,offset,model="ak135",receiverDepth=1){
 const segments=[];let z=receiverDepth;
 while(z<depth-1e-10){const layer=properties(z,model),end=Math.min(depth,model==="homogeneous"?depth:layer.bottom);segments.push({h:end-z,v:layer.vp});z=end;}
 if(offset===0)return segments.reduce((s,{h,v})=>s+h/v,0);
 let lo=0,hi=(1-1e-12)/Math.max(...segments.map(s=>s.v));
 for(let i=0;i<64;i++){let q=(lo+hi)/2;let x=segments.reduce((s,{h,v})=>s+h*q*v/Math.sqrt(1-(q*v)**2),0);if(x<offset)lo=q;else hi=q;}
 const q=(lo+hi)/2;return segments.reduce((s,{h,v})=>s+h/(v*Math.sqrt(1-(q*v)**2)),0);
}
export function setup({dx=.25,duration=18,model="ak135",width=120,height=65,sponge=10,gammaMax=5}={}){
 const nx=Math.round(width/dx)+1,nz=Math.round(height/dx)+1;
 const vmax=model==="homogeneous"?5.8:8.04;
 const nt=Math.ceil(duration/(.55*dx/(vmax*Math.SQRT2))),dt=duration/nt;
 const n=nx*nz, cL=new Float32Array(n),cR=new Float32Array(n),cU=new Float32Array(n),cD=new Float32Array(n),inv=new Float32Array(n),back=new Float32Array(n);
 const rho=Array.from({length:nz},(_,j)=>properties(j*dx,model).rho);
 const v=Array.from({length:nz},(_,j)=>properties(j*dx,model).vp);
 const factor=(dt/dx)**2;
 for(let j=1;j<nz-1;j++)for(let i=1;i<nx-1;i++){
  const k=j*nx+i,K=rho[j]*v[j]**2;
  cL[k]=cR[k]=factor*K/rho[j];cU[k]=factor*K*2/(rho[j]+rho[j-1]);cD[k]=factor*K*2/(rho[j]+rho[j+1]);
  const d=sponge?Math.max(0,(sponge-i*dx)/sponge,(sponge-(width-i*dx))/sponge,(sponge-(height-j*dx))/sponge):0;
  const g=gammaMax*d*d*dt;inv[k]=1/(1+g);back[k]=1-g;
 }
 return {nx,nz,nt,dt,n,cL,cR,cU,cD,inv,back,dx,width,height,vmax,cfl:vmax*dt*Math.SQRT2/dx};
}
export function advance(g,previous,current,next){
 const {nx,nz,cL,cR,cU,cD,inv,back}=g;
 for(let j=1;j<nz-1;j++){
  const end=(j+1)*nx-1;
  for(let k=j*nx+1;k<end;k++){
   const p=current[k];
   next[k]=inv[k]*(2*p-back[k]*previous[k]+cL[k]*(current[k-1]-p)+cR[k]*(current[k+1]-p)+cU[k]*(current[k-nx]-p)+cD[k]*(current[k+nx]-p));
  }
 }
}
export function simulate(opt,depth,report=()=>{},snapshots=true){
 const g=setup(opt),{nx,nz,nt,dt,n,dx}=g, sx=60,rz=1;
 if(depth<=rz||depth>=55||!Number.isFinite(opt.f0)||opt.f0<=0)throw Error("Invalid source depth or frequency");
 const iz=Math.round(depth/dx),ix=Math.round(sx/dx),src=iz*nx+ix,receivers=OFFSET.map(o=>Math.round(rz/dx)*nx+Math.round((sx+o)/dx));
 const traces=receivers.map(()=>new Float32Array(nt+1)),time=new Float64Array(nt+1);
 let p=new Float32Array(n),q=new Float32Array(n),next=new Float32Array(n);
 const stride=Math.max(1,Math.round(.5/dx)),sw=Math.floor((nx-1)/stride)+1,sh=Math.floor((nz-1)/stride)+1;
 const every=Math.max(1,Math.ceil(nt/100)),frames=[],frameTimes=[];let max=0;
 function capture(t){let frame=new Float32Array(sw*sh);for(let j=0;j<sh;j++)for(let i=0;i<sw;i++){const val=q[j*stride*nx+i*stride];frame[j*sw+i]=val;max=Math.max(max,Math.abs(val));}frames.push(frame);frameTimes.push(t);}
 if(snapshots)capture(0);
 for(let it=0;it<nt;it++){
  advance(g,p,q,next);
  next[src]+=g.inv[src]*dt**2/dx**2*ricker(it*dt,opt.f0);
  [p,q,next]=[q,next,p];
  time[it+1]=(it+1)*dt;
  for(let k=0;k<receivers.length;k++)traces[k][it+1]=q[receivers[k]];
  if(snapshots&&((it+1)%every===0||it===nt-1))capture(time[it+1]);
  if(it%Math.max(1,Math.floor(nt/30))===0)report(it/nt);
 }
 report(1);
 return {depth,time,traces,frames,frameTimes,sw,sh,max,meta:{nx,nz,nt,dt,dx,cfl:g.cfl,pointsPerWavelength:5.8/(1.45*opt.f0*dx),sourceX:sx,receiverDepth:rz,offsets:OFFSET,delay:1.5/opt.f0}};
}
