var TowerAudio=(function(){
  var profiles=[
    ['triangle',640,270,.042],
    ['sine',168,54,.074],
    ['triangle',340,860,.056],
    ['sine',1200,750,.075],
    ['sawtooth',190,108,.092],
    ['triangle',940,1180,.070],
    ['square',145,64,.100],
    ['sine',510,1020,.120]
  ];
  var hits=new Float64Array(8).fill(-Infinity),sounding=new Set();
  function hit(context,tier,speed=1){
    if(context?.state!=='running')return false;
    var now=context.currentTime,id=tier-1;
    if(now-hits[id]<.045||sounding.has(id)||sounding.size>=2)return false;
    hits[id]=now;sounding.add(id);
    var profile=profiles[id],pitch=profile[1],end=now+profile[3]/speed;
    var tone=context.createOscillator(),gain=context.createGain();
    tone.type=profile[0];tone.frequency.setValueAtTime(pitch,now);
    tone.frequency.exponentialRampToValueAtTime(profile[2],end);
    gain.gain.setValueAtTime(.001,now);
    gain.gain.exponentialRampToValueAtTime(tone.type==='square'||tone.type==='sawtooth'?.030:.055,now+.006);
    gain.gain.exponentialRampToValueAtTime(.001,end);
    tone.connect(gain).connect(context.destination);
    tone.onended=function(){sounding.delete(id);tone.disconnect();gain.disconnect();};
    tone.start(now);tone.stop(end);
    return true;
  }
  return {hit:hit};
})();
