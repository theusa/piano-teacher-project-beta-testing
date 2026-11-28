// How soon after an onset does a 2 s sliding window report it reliably?
const fs=require('fs');
const BP=require('../node_modules/@spotify/basic-pitch');
const tf=require('../node_modules/@tensorflow/tfjs');
function readWav(f){const b=fs.readFileSync(f);let o=12,data;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return data;}
(async()=>{
  const dir='../node_modules/@spotify/basic-pitch/model/';
  const mj=JSON.parse(fs.readFileSync(dir+'model.json')); const w=fs.readFileSync(dir+'group1-shard1of1.bin');
  const model=await tf.loadGraphModel(tf.io.fromMemory({modelTopology:mj.modelTopology,weightSpecs:mj.weightsManifest[0].weights,weightData:w.buffer.slice(w.byteOffset,w.byteOffset+w.length)}));
  const audio=readWav(process.argv[2]); const N=43844, SR=22050, FPS=SR/256;
  const out=[]; const t0=Date.now();
  for(let T=2.0;T<+process.argv[3];T+=0.1){
    const end=Math.round(T*SR); const x=audio.slice(end-N,end);
    const r=model.execute(tf.tensor(x,[1,N,1]),['Identity_1','Identity_2','Identity']);
    const fr=(await r[0].array())[0], on=(await r[1].array())[0];
    r.forEach(t=>t.dispose());
    const notes=BP.noteFramesToTime(BP.outputToNotesPoly(fr,on,0.5,0.3,5,true,null,null,true,11)).map(n=>({on:n.startTimeSeconds+T-N/SR,p:n.pitchMidi,v:n.amplitude}));
    out.push({T,notes,frames:fr.length});
  }
  console.error('per window ms',(Date.now()-t0)/out.length);
  fs.writeFileSync('stream_out.json',JSON.stringify(out));
})();
