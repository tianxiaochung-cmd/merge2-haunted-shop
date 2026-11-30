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
  var hits=new Float64Array(8).fill(-Infinity),windowAt=-Infinity,voices=0;
  function hit(context,tier){
    if(context?.state!=='running')return false;
    var now=context.currentTime,id=tier-1;
    if(now-hits[id]<.045)return false;
    if(now-windowAt>=.045){windowAt=now;voices=0;}
    if(voices>=2)return false;
    hits[id]=now;voices++;
    var profile=profiles[id],pitch=profile[1],end=now+profile[3];
    var tone=context.createOscillator(),gain=context.createGain();
    tone.type=profile[0];tone.frequency.setValueAtTime(pitch,now);
    tone.frequency.exponentialRampToValueAtTime(profile[2],end);
    gain.gain.setValueAtTime(.001,now);
    gain.gain.exponentialRampToValueAtTime(tone.type==='square'||tone.type==='sawtooth'?.030:.055,now+.006);
    gain.gain.exponentialRampToValueAtTime(.001,end);
    tone.connect(gain).connect(context.destination);
    tone.onended=function(){tone.disconnect();gain.disconnect();};
    tone.start(now);tone.stop(end);
    return true;
  }
  return {hit:hit};
})();
