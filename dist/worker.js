import {simulate} from "./solver.mjs";
self.onmessage=({data:opts})=>{
 try{
  const a=simulate(opts,opts.depthA,p=>self.postMessage({progress:p*.5}));
  const b=simulate(opts,opts.depthB,p=>self.postMessage({progress:.5+p*.5}));
  const buffers=[a,b].flatMap(r=>[r.time.buffer,...r.traces.map(t=>t.buffer),...r.frames.map(f=>f.buffer)]);
  self.postMessage({a,b,opts},buffers);
 }catch(e){self.postMessage({error:e.message});}
};
