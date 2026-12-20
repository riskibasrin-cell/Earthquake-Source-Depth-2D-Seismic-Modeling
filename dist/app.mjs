import {DEFAULT,OFFSET,LAYERS,directTime} from "./solver.mjs";
const $=id=>document.getElementById(id);
let worker=null, result=null, frame=0, playing=false, animation=null,last=0,dirty=false;
const controlIds=["depthA","depthB","frequency","medium","spacing","duration"];
function opts(){return {depthA:+$("depthA").value,depthB:+$("depthB").value,f0:+$("frequency").value,dx:+$("spacing").value,duration:+$("duration").value,model:$("medium").value};}
function settings(){
 const o=opts(),vmax=o.model==="ak135"?8.04:5.8,nt=Math.ceil(o.duration/(.55*o.dx/(vmax*Math.SQRT2))),dt=o.duration/nt,ppw=5.8/(1.45*o.f0*o.dx);
 $("depthA-val").value=o.depthA+" km";$("depthB-val").value=o.depthB+" km";$("frequency-val").value=o.f0.toFixed(2)+" Hz";
 $("grid").textContent=(120/o.dx+1)+" × "+(65/o.dx+1);$("ppw").textContent=ppw.toFixed(1);$("dt").textContent=dt.toFixed(5)+" s";$("cfl").textContent=(Math.SQRT2*vmax*dt/o.dx).toFixed(3);
 $("warning").hidden=ppw>=10;
}
controlIds.forEach(id=>$(id).addEventListener("input",()=>{settings();dirty=true;if(!worker)$("status").textContent="Settings changed · run to update";}));
function lock(b){controlIds.forEach(id=>$(id).disabled=b);$("run").disabled=b;$("cancel").hidden=!b;$("progress").hidden=!b;$("reset").disabled=b;}
function playbackState(b){["play","back","forward","timeline","csv","json"].forEach(id=>$(id).disabled=!b);}
function stop(){playing=false;$("play").textContent="▶";$("play").setAttribute("aria-label","Play wavefield");if(animation)cancelAnimationFrame(animation);animation=null;}
function run(){
 if(worker)return;
 stop();settings();lock(true);playbackState(false);$("progress-bar").style.width="0%";$("status").textContent="Computing two wavefields…";
 const o=opts();worker=new Worker("./worker.js",{type:"module"});
 worker.onmessage=({data})=>{
 if(data.progress!==undefined){$("progress-bar").style.width=(data.progress*100).toFixed(0)+"%";$("status").textContent="Computing · "+Math.round(data.progress*100)+"%";return;}
 if(data.error){failed(data.error);return;}
 worker.terminate();worker=null;result=data;dirty=false;lock(false);playbackState(true);
 $("status").textContent="Simulation complete";$("depthA-label").textContent=data.a.depth+" km depth";$("depthB-label").textContent=data.b.depth+" km depth";
 $("timeline").max=data.a.frames.length-1;frame=Math.min(data.a.frames.length-1,Math.round(data.a.frames.length*.36));redraw();
 };
 worker.onerror=e=>failed(e.message||"Worker failed");
 worker.postMessage(o);
}
function failed(msg){if(worker)worker.terminate();worker=null;lock(false);playbackState(!!result);$("status").textContent="Simulation failed: "+msg;}
$("run").onclick=run;$("cancel").onclick=()=>{if(worker)worker.terminate();worker=null;lock(false);playbackState(!!result);$("status").textContent="Calculation cancelled";};
$("reset").onclick=()=>{Object.entries({depthA:DEFAULT.depthA,depthB:DEFAULT.depthB,frequency:DEFAULT.f0,medium:DEFAULT.model,spacing:DEFAULT.dx,duration:DEFAULT.duration}).forEach(([k,v])=>$(k).value=v);settings();run();};
function context(canvas){
 const dpr=Math.min(devicePixelRatio||1,2),w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
 const ctx=canvas.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);ctx.font="11px system-ui";return {ctx,w,h};
}
function wave(canvas,rec,idx,clip,model){
 const {ctx,w,h}=context(canvas),left=38,right=11,top=13,bottom=28,pw=w-left-right,ph=h-top-bottom;const X=x=>left+x/120*pw,Z=z=>top+z/65*ph;
 ctx.fillStyle="#f2f6f9";ctx.fillRect(0,0,w,h);ctx.fillStyle="#eef4f7";ctx.fillRect(left,top,pw,ph);
 if(rec){let temp=document.createElement("canvas");temp.width=rec.sw;temp.height=rec.sh;
 const tx=temp.getContext("2d"),img=tx.createImageData(rec.sw,rec.sh),vals=rec.frames[idx];
 for(let i=0;i<vals.length;i++){let z=Math.floor(i/rec.sw)/(rec.sh-1)*65;
 let base=model==="homogeneous"||z<20?[232,240,243]:z<35?[218,228,235]:[205,215,227];
 let s=Math.min(1,Math.sqrt(Math.abs(vals[i])/clip)),tgt=vals[i]<0?[27,96,186]:[199,72,42];
 for(let c=0;c<3;c++)img.data[i*4+c]=Math.round(base[c]*(1-s)+tgt[c]*s);img.data[i*4+3]=255;
 }
 tx.putImageData(img,0,0);ctx.imageSmoothingEnabled=true;ctx.drawImage(temp,left,top,pw,ph);
 }else{let zz=[0,20,35,65],cols=["#e8f0f3","#dae4eb","#cdd7e3"];for(let i=0;i<3;i++){ctx.fillStyle=cols[i];ctx.fillRect(left,Z(zz[i]),pw,Z(zz[i+1])-Z(zz[i]));}}
 ctx.save();ctx.beginPath();ctx.rect(left,top,pw,ph);ctx.clip();
 ctx.fillStyle="#243e5a17";ctx.fillRect(X(0),top,X(10)-X(0),ph);ctx.fillRect(X(110),top,X(120)-X(110),ph);ctx.fillRect(left,Z(55),pw,Z(65)-Z(55));
 ctx.strokeStyle="#47657975";ctx.setLineDash([3,3]);ctx.lineWidth=1;
 for(let x of [10,110]){ctx.beginPath();ctx.moveTo(X(x),top);ctx.lineTo(X(x),Z(55));ctx.stroke();}
 ctx.beginPath();ctx.moveTo(X(10),Z(55));ctx.lineTo(X(110),Z(55));ctx.stroke();
 if(model!=="homogeneous")for(let z of [20,35]){ctx.strokeStyle="#57768a";ctx.beginPath();ctx.moveTo(left,Z(z));ctx.lineTo(left+pw,Z(z));ctx.stroke();}
 ctx.setLineDash([]);ctx.restore();
 for(let k=0;k<OFFSET.length;k++){let x=X(60+OFFSET[k]),y=Z(1);ctx.fillStyle=k===+$("station").value?"#0c747b":"#263a53";ctx.beginPath();ctx.moveTo(x,y-5);ctx.lineTo(x-4.5,y+4);ctx.lineTo(x+4.5,y+4);ctx.closePath();ctx.fill();}
 let dep=rec?.depth??(canvas.id==="waveA"?opts().depthA:opts().depthB),x=X(60),y=Z(dep);
 ctx.fillStyle="#b66b00";ctx.strokeStyle="#fff";ctx.lineWidth=1.5;ctx.beginPath();for(let j=0;j<8;j++){let a=j*Math.PI/4-Math.PI/2,r=j%2===0?7:2.8;let px=x+Math.cos(a)*r,py=y+Math.sin(a)*r;j?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();ctx.fill();ctx.stroke();
 ctx.strokeStyle="#75899a";ctx.lineWidth=.8;ctx.strokeRect(left,top,pw,ph);
 ctx.fillStyle="#536b7e";ctx.textAlign="center";for(let x of [0,30,60,90,120])ctx.fillText(x,X(x),top+ph+13);ctx.fillText("Distance (km)",left+pw*.5,h-2);
 ctx.textAlign="right";for(let z of [0,20,35,65])ctx.fillText(z,left-5,Z(z)+4);
 ctx.save();ctx.translate(11,top+ph/2);ctx.rotate(-Math.PI/2);ctx.textAlign="center";ctx.fillText("Depth (km)",0,0);ctx.restore();
}
function drawWave(){
 const max=result?Math.max(result.a.max,result.b.max)*.12:1,model=result?.opts.model??opts().model;
 wave($("waveA"),result?.a,frame,Math.max(max,1e-12),model);wave($("waveB"),result?.b,frame,Math.max(max,1e-12),model);
 $("timeline").value=frame;$("timeBadge").textContent="t = "+(result?.a.frameTimes[frame]||0).toFixed(2)+" s";
}
function absPeak(arr){return arr.reduce((m,v)=>Math.max(m,Math.abs(v)),0);}
function tracePlot(){
 const {ctx,w,h}=context($("traces")),l=60,r=18,t=17,b=37,pw=w-l-r,ph=h-t-b,k=+$("station").value,offset=OFFSET[k],duration=result?.opts.duration??opts().duration;
 let a=result?.a.traces[k],bb=result?.b.traces[k],ampA=a?absPeak(a):0,ampB=bb?absPeak(bb):0,amplitude=Math.max(ampA,ampB,1e-10);
 const X=x=>l+x/duration*pw,Y=y=>t+(1-y/amplitude)*ph/2;
 ctx.fillStyle="#fbfcfe";ctx.fillRect(0,0,w,h);ctx.font="11px system-ui";ctx.strokeStyle="#e1e8ef";ctx.fillStyle="#64798a";ctx.textAlign="right";
 for(let v of [-1,-.5,0,.5,1]){let y=Y(v*amplitude);ctx.beginPath();ctx.moveTo(l,y);ctx.lineTo(w-r,y);ctx.stroke();ctx.fillText(v.toFixed(1),l-8,y+4);}
 ctx.textAlign="center";for(let i=0;i<=6;i++){let sec=duration*i/6,x=X(sec);ctx.beginPath();ctx.moveTo(x,t);ctx.lineTo(x,t+ph);ctx.stroke();ctx.fillText(sec.toFixed(0),x,t+ph+15);}
 ctx.fillText("Time (s)",l+pw/2,h-6);ctx.save();ctx.translate(15,t+ph/2);ctx.rotate(-Math.PI/2);ctx.fillText("Normalized relative pressure",0,0);ctx.restore();
 if(!result){ctx.fillStyle="#64798a";ctx.fillText("Run the simulation to generate receiver traces",l+pw/2,t+ph/2-12);return;}
 const travelA=directTime(result.a.depth,offset,result.opts.model),travelB=directTime(result.b.depth,offset,result.opts.model);
 ctx.save();ctx.beginPath();ctx.rect(l,t,pw,ph);ctx.clip();
 for(const [rec,arr,col,travel] of [[result.a,a,"#1466b4",travelA],[result.b,bb,"#db7835",travelB]]){
 ctx.strokeStyle=col;ctx.globalAlpha=.65;ctx.setLineDash([4,4]);let x=X(travel+rec.meta.delay);ctx.beginPath();ctx.moveTo(x,t);ctx.lineTo(x,t+ph);ctx.stroke();ctx.globalAlpha=1;ctx.setLineDash([]);
 ctx.lineWidth=1.5;ctx.beginPath();for(let i=0;i<arr.length;i++){let xx=X(rec.time[i]),yy=Y(arr[i]);i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.stroke();
 }
 ctx.strokeStyle="#0e7482";ctx.lineWidth=1;let x=X(result.a.frameTimes[frame]);ctx.beginPath();ctx.moveTo(x,t);ctx.lineTo(x,t+ph);ctx.stroke();ctx.restore();
 $("travelA").textContent=travelA.toFixed(2)+" s";$("travelB").textContent=travelB.toFixed(2)+" s";$("peakA").textContent=ampA.toExponential(2);$("peakB").textContent=ampB.toExponential(2);
}
function redraw(){drawWave();tracePlot();}
function step(delta){if(!result)return;frame=Math.min(result.a.frames.length-1,Math.max(0,frame+delta));redraw();}
$("timeline").oninput=()=>{stop();frame=+$("timeline").value;redraw();};$("back").onclick=()=>{stop();step(-1);};$("forward").onclick=()=>{stop();step(1);};
function animate(now){if(!playing||!result)return;const ms=1000*(result.a.frameTimes[1]-result.a.frameTimes[0])/+$("speed").value;if(now-last>=ms){last=now;step(1);if(frame===result.a.frames.length-1){stop();return;}}animation=requestAnimationFrame(animate);}
$("play").onclick=()=>{if(!result)return;if(playing){stop();return;}if(frame===result.a.frames.length-1)frame=0;playing=true;$("play").textContent="Ⅱ";$("play").setAttribute("aria-label","Pause wavefield");last=performance.now();animation=requestAnimationFrame(animate);};
$("station").onchange=redraw;
function download(name,text,type){const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$("csv").onclick=()=>{if(!result)return;let rows=["time_s,"+["A","B"].flatMap(s=>OFFSET.map(o=>s+"_offset_"+o+"km_relative_pressure")).join(",")];for(let i=0;i<result.a.time.length;i++)rows.push([result.a.time[i].toFixed(8),...result.a.traces.map(x=>x[i].toExponential(8)),...result.b.traces.map(x=>x[i].toExponential(8))].join(","));download("seismic_waveforms.csv",rows.join("\n"),"text/csv");};
$("json").onclick=()=>{if(!result)return;download("seismic_run_metadata.json",JSON.stringify({options:result.opts,grid:result.a.meta,model:result.opts.model==="ak135"?LAYERS:[{...LAYERS[0],bottom:65}],peakUnits:"arbitrary relative pressure",plotNormalization:"common station peak across A and B",directRayTimes:[result.a,result.b].map(x=>({depth:x.depth,times:OFFSET.map(o=>directTime(x.depth,o,result.opts.model))})),reference:"Kennett, Engdahl & Buland (1995), DOI: 10.1111/j.1365-246X.1995.tb03540.x"},null,2),"application/json");};
async function verification(){try{let res=await fetch("verification.json");if(!res.ok)throw Error("No test results");let v=await res.json();
 $("eigen-table").innerHTML="<table><thead><tr><th>Grid (km)</th><th>Time step (s)</th><th>L2 error</th></tr></thead><tbody>"+v.eigenmode.map(r=>"<tr><td>"+r.dx+"</td><td>"+r.dt.toFixed(5)+"</td><td>"+r.error.toExponential(3)+"</td></tr>").join("")+"</tbody></table>";
 $("order").textContent="Observed convergence order: "+v.orders.map(x=>x.toFixed(2)).join(" and ")+" (expected: 2).";
 $("tests").innerHTML="<table><tbody><tr><td>Direct ray time</td><td>"+v.homogeneous.directTime.toFixed(3)+" s</td></tr><tr><td>Measured peak minus expected center</td><td>"+v.homogeneous.timingError.toFixed(3)+" s</td></tr><tr><td>500 m → 250 m waveform difference</td><td>"+(100*v.waveRefinement.coarseToFine).toFixed(1)+"%</td></tr><tr><td>250 m → 125 m waveform difference</td><td>"+(100*v.waveRefinement.fineToRefined).toFixed(1)+"%</td></tr></tbody></table>";
 }catch(e){$("eigen-table").textContent="Verification results unavailable."; $("tests").textContent="Verification results unavailable.";}}
new ResizeObserver(redraw).observe($("waveA"));new ResizeObserver(tracePlot).observe($("traces"));
settings();redraw();verification();run();
