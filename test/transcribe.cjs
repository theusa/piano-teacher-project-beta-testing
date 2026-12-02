// Node transcription with Basic Pitch (pure tfjs CPU backend) for testing
const fs = require('fs');
const path = require('path');
const BP = require('/home/claude/deps/node_modules/@spotify/basic-pitch');
const tf = require('/home/claude/deps/node_modules/@spotify/basic-pitch/node_modules/@tensorflow/tfjs');
const wav = process.argv[2], out = process.argv[3];
function readWav(f){const b=fs.readFileSync(f);let o=12;let data,sr;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='fmt ')sr=b.readUInt32LE(o+12);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return {data,sr};}
(async()=>{
  const dir='/home/claude/deps/node_modules/@spotify/basic-pitch/model/';
  const mj=JSON.parse(fs.readFileSync(dir+'model.json'));
  const w=fs.readFileSync(dir+'group1-shard1of1.bin');
  const model=tf.loadGraphModel(tf.io.fromMemory({modelTopology:mj.modelTopology,weightSpecs:mj.weightsManifest[0].weights,weightData:w.buffer.slice(w.byteOffset,w.byteOffset+w.length),format:mj.format,generatedBy:mj.generatedBy,convertedBy:mj.convertedBy}));
  const bp=new BP.BasicPitch(model);
  let {data,sr}=readWav(wav); if(sr!==22050) throw 'sr';
  const corr=+(process.argv[4]||0), k=2**(corr/1200);
  if(corr){const n=Math.floor(data.length/k),o=new Float32Array(n);for(let j=0;j<n;j++){const x=j*k,i=Math.floor(x),w=x-i;o[j]=data[i]*(1-w)+(data[i+1]||0)*w;}data=o;}
  const frames=[],onsets=[],contours=[]; const t0=Date.now();
  await bp.evaluateModel(data,(f,o,c)=>{frames.push(...f);onsets.push(...o);contours.push(...c);},p=>{});
  console.error('inference s',(Date.now()-t0)/1000);
  fs.writeFileSync(out,JSON.stringify({frames,onsets,k}));
})();
