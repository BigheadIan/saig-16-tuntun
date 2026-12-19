// Downsample mono microphone input to 200 ms of 8 kHz signed PCM.
class CallSamples extends AudioWorkletProcessor {
 constructor(){super();this.pos=0;this.buffer=new Int16Array(1600);this.phase=0;this.sum=0;this.n=0}
 process(inputs){
  const ch=inputs[0]?.[0];if(!ch)return true;
  for(const a of ch){
   this.sum+=a;this.n++;this.phase+=8000;
   if(this.phase>=sampleRate){
    this.buffer[this.pos++]=Math.round(Math.min(1,Math.max(-1,this.sum/this.n))*32767);
    this.sum=this.n=0;this.phase-=sampleRate;
    if(this.pos===1600){this.port.postMessage(this.buffer);this.pos=0}
   }
  }
  return true
 }
}
registerProcessor('call-samples',CallSamples)
