(function(){
'use strict';
var $=function(id){return document.getElementById(id);};
var AUDIO_EXT=/\.(mp3|flac|wav|ogg|m4a|aac)$/i;
var IMG_EXT=/\.(jpe?g|png|webp|gif|bmp)$/i;

var state={
  tracks:[], dirFiles:[], dirMap:{}, dirName:'',
  queue:[], current:-1, query:'',
  mode:0, volume:80, muted:false, lastVol:80,
  currentObjUrl:null, lrc:null, lrcLine:-1, lrcText:null, lrcName:null,
  stopped:true,
  autoColor:true, menuUid:null, favs:{}
};
var audio=$('audio');
var machine=$('machine');

/* 补一个隐藏音量滑杆供既有逻辑读写 */
var volRange=document.createElement('input');
volRange.type='range';volRange.id='vol';volRange.min='0';volRange.max='100';
volRange.value='80';volRange.style.display='none';document.body.appendChild(volRange);

/* ---------------- 窄屏等比缩放 ---------------- */
function fitUnit(){
  var u=$('machine');if(!u)return;
  var baseW=900;
  var narrow=window.matchMedia('(max-width:1280px)').matches;
  if(narrow){
    var z=Math.min(1,(window.innerWidth-24)/baseW);
    u.style.zoom=z.toFixed(4);
  }else{
    u.style.zoom='';
  }
}
fitUnit();
window.addEventListener('resize',function(){fitUnit();fitVfdLrc(true);});

var playBtnEl=$('playBtn');
/* 换带：整机轻微一顿 + PLAY 键自动点压 */
function tapeSwapFx(){
  machine.style.transition='transform .08s';
  machine.style.transform='translateY(1.5px)';
  setTimeout(function(){machine.style.transform='translateY(0)';},90);
  if(playBtnEl){playBtnEl.classList.add('pressed');setTimeout(function(){playBtnEl.classList.remove('pressed');},220);}
}

/* ---------------- 工具 ---------------- */
function toast(msg){var t=$('toast');t.textContent=msg;t.classList.add('show');
  clearTimeout(t._h);t._h=setTimeout(function(){t.classList.remove('show');},1900);}
function fmt(s){if(!isFinite(s)||s<0)return'--:--';s=Math.round(s);
  var m=Math.floor(s/60),x=s%60;return m+':'+(x<10?'0':'')+x;}
function naturalCmp(a,b){return a.localeCompare(b,'zh-Hans-CN',{numeric:true,sensitivity:'base'});}
function basename(p){return p.split(/[\\/]/).pop();}
function stripExt(n){return n.replace(/\.[^.]+$/,'');}
function escapeHtml(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function parseName(fileName){
  var base=stripExt(basename(fileName)).replace(/^[\s._-]+/,'');
  var m=base.match(/^(\d{1,4})\s*[._\-\s]?\s*(.*)$/);
  if(m&&m[2]){base=m[2];}
  var title=base,artist='未知艺人',album='未知专辑';
  var parts=base.split(/\s*-\s*/);
  if(parts.length>=3){album=parts[0].trim();artist=parts[1].trim();title=parts.slice(2).join(' - ').trim();}
  else if(parts.length===2){artist=parts[0].trim();title=parts[1].trim();}
  if(!artist)artist='未知艺人';if(!album)album='未知专辑';if(!title)title=base;
  return{title:title,artist:artist,album:album};
}

/* ---------------- 内嵌封面 ---------------- */
function u24(b,o){return(b[o]<<16)|(b[o+1]<<8)|b[o+2];}
function u32(b,o){return((b[o]<<24)>>>0)|(b[o+1]<<16)|(b[o+2]<<8)|b[o+3];}
function parseID3Image(buf){
  if(buf.length<10||buf[0]!==0x49||buf[1]!==0x44||buf[2]!==0x33)return null;
  var ver=buf[3],off=10;
  if(buf[5]&0x40){off+=u24(buf,6);}
  function frameSize(o){return ver===4?u24(buf,o+4):u32(buf,o+4);}
  while(off+10<=buf.length){
    var id=String.fromCharCode(buf[off],buf[off+1],buf[off+2],buf[off+3]);
    if(id==='\0\0\0\0')break;
    var size=frameSize(off);
    if(size<=0||off+10+size>buf.length)break;
    if(id==='APIC'){
      var p=off+10,end=off+10+size,enc=buf[p];p++;
      while(p<end&&buf[p]!==0)p++;p++;p++;
      if(enc===1||enc===2){
        if(p+1<end&&((buf[p]===0xFF&&buf[p+1]===0xFE)||(buf[p]===0xFE&&buf[p+1]===0xFF)))p+=2;
        while(p+1<end&&!(buf[p]===0&&buf[p+1]===0))p+=2;p+=2;
      }else{while(p<end&&buf[p]!==0)p++;p++;}
      if(p<end)return buf.slice(p,end);
    }
    off+=10+size;
  }
  return null;
}
function parseFlacImage(buf){
  if(buf.length<4||buf[0]!==102||buf[1]!==76||buf[2]!==97||buf[3]!==67)return null;
  var off=4,last=false;
  while(!last&&off+4<buf.length){
    var hdr=buf[off];last=(hdr&0x80)!==0;var type=hdr&0x7f;
    var len=u24(buf,off+1);off+=4;
    if(type===6&&off+4<=buf.length){
      var p=off+u32(buf,off);p+=4+u32(buf,p);p+=16;
      var dataLen=u32(buf,p);var ds=p+4;
      if(dataLen>0&&ds+dataLen<=buf.length)return buf.slice(ds,ds+dataLen);
    }
    off+=len;
  }
  return null;
}
function mimeFromBytes(b){
  if(b.length>=3&&b[0]===0xFF&&(b[1]&0xE0)===0xE0)return'image/jpeg';
  if(b.length>=8&&b[0]===0x89&&b[1]===0x50&&b[2]===0x4E&&b[3]===0x47)return'image/png';
  if(b.length>=6&&b[0]===0x47&&b[1]===0x49&&b[2]===0x46)return'image/gif';
  if(b.length>=12&&b[8]===0x57&&b[9]===0x45&&b[10]===0x42&&b[11]===0x50)return'image/webp';
  if(b.length>=2&&b[0]===0x42&&b[1]===0x4D)return'image/bmp';
  return'image/jpeg';
}

/* ---------------- 扫描 ---------------- */
function scanFiles(files){
  var list=[].slice.call(files);
  var audioFiles=list.filter(function(f){return AUDIO_EXT.test(f.name);});
  if(!audioFiles.length){toast('这里没有可播放的音频');return;}
  var root=(list[0]&&list[0].webkitRelativePath)?list[0].webkitRelativePath.split('/')[0]:'音乐文件夹';
  state.dirName=root;$('pathBox').textContent='本地文件夹 / '+root;
  var dirMap={};
  list.forEach(function(f){
    var rel=f.webkitRelativePath||f.name;var seg=rel.split('/');var dir=seg.length>1?seg.slice(0,-1).join('/'):'';
    (dirMap[dir.toLowerCase()]=dirMap[dir.toLowerCase()]||[]).push(f);
  });
  state.dirFiles=list;state.dirMap=dirMap;
  audioFiles.sort(function(a,b){return naturalCmp(a.webkitRelativePath||a.name,b.webkitRelativePath||b.name);});
  state.tracks=audioFiles.map(function(f,i){
    var meta=parseName(f.name);
    return{uid:i+1,file:f,name:f.name,rel:f.webkitRelativePath||f.name,
      dir:(f.webkitRelativePath||f.name).split('/').slice(0,-1).join('/'),
      base:stripExt(f.name),title:meta.title,artist:meta.artist,album:meta.album,
      dur:null,coverUrl:null};
  });
  state.queue=[];state.current=-1;state.lrc=null;state.lrcText=null;state.lrcName=null;
  stopAudio();renderAll();updateTape();
  toast('已装入 '+state.tracks.length+' 盘磁带');
  loadDurations();
}
/* 某些本地文件（拖拽/部分系统选择器）给出的 MIME 为空或 octet-stream，
   浏览器会拒绝解码；按扩展名重新包一层带正确 MIME 的 Blob，保证可播 */
function audioObjectUrl(file){
  var ext=(/\.([a-z0-9]+)$/i.exec(file.name)||[])[1]||'';ext=ext.toLowerCase();
  var map={mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',aac:'audio/aac',flac:'audio/flac'};
  var want=map[ext];
  if(want&&file.type&&file.type!==want){
    try{return URL.createObjectURL(new Blob([file],{type:want}));}catch(e){}
  }
  if(want&&!file.type){
    try{return URL.createObjectURL(new Blob([file],{type:want}));}catch(e){}
  }
  return URL.createObjectURL(file);
}
function loadDurations(){
  var i=0,workers=0;
  function next(){
    if(i>=state.tracks.length)return;
    var t=state.tracks[i++];workers++;
    var el=new Audio();el.preload='metadata';
    var url=audioObjectUrl(t.file);
    function done(){URL.revokeObjectURL(url);el.src='';workers--;next();}
    el.onloadedmetadata=function(){t.dur=isFinite(el.duration)?el.duration:null;patchDuration(t.uid);done();};
    el.onerror=function(){t.dur=null;done();};
    el.src=url;
  }
  for(var k=0;k<4;k++)next();
}
function patchDuration(uid){
  var t=state.tracks.find(function(x){return x.uid===uid;});if(!t)return;
  document.querySelectorAll('.track-row[data-uid="'+uid+'"] .t-dur').forEach(function(el){el.textContent=fmt(t.dur);});
  updateFooter();updateLcd();
}

/* ---------------- 资源匹配 ---------------- */
function dirKey(t){return(t.dir||'').toLowerCase();}
function findSameBase(t,pred){
  var arr=state.dirMap[dirKey(t)]||[];
  for(var i=0;i<arr.length;i++){var f=arr[i];
    if(f!==t.file&&stripExt(f.name).toLowerCase()===t.base.toLowerCase()&&pred(f))return f;}
  return null;
}
function findFolderCover(t){
  var arr=state.dirMap[dirKey(t)]||[];var pref=null;
  for(var i=0;i<arr.length;i++){var f=arr[i];
    if(IMG_EXT.test(f.name)){var n=f.name.toLowerCase();
      if(n.indexOf('cover')>=0||n.indexOf('folder')>=0||n.indexOf('front')>=0){pref=f;break;}}}
  if(pref)return pref;
  for(var j=0;j<arr.length;j++){if(IMG_EXT.test(arr[j].name))return arr[j];}
  return null;
}
function findLrcFile(t){
  var exact=findSameBase(t,function(f){return/\.lrc$/i.test(f.name);});
  if(exact)return exact;
  var arr=state.dirMap[dirKey(t)]||[];
  for(var i=0;i<arr.length;i++){if(/\.lrc$/i.test(arr[i].name))return arr[i];}
  return null;
}

/* ---------------- 播放 ---------------- */
var audioCtx=null,gainNode=null,analyser=null,freqData=null;
function ensureGraph(){
  if(audioCtx){if(audioCtx.state==='suspended')audioCtx.resume();return;}
  try{
    audioCtx=new(window.AudioContext||window.webkitAudioContext)();
    var src=audioCtx.createMediaElementSource(audio);
    gainNode=audioCtx.createGain();analyser=audioCtx.createAnalyser();
    analyser.fftSize=256;analyser.smoothingTimeConstant=.8;
    freqData=new Uint8Array(analyser.frequencyBinCount);
    src.connect(gainNode);gainNode.connect(analyser);analyser.connect(audioCtx.destination);
    applyGain();
  }catch(e){gainNode=null;analyser=null;}
}
function applyGain(){if(gainNode){gainNode.gain.value=state.muted?0:state.volume/100;}}
function currentTrack(){return state.current>=0?state.tracks[state.current]:null;}
function playAt(ti){
  var t=state.tracks[ti];if(!t)return;
  state.current=ti;state.stopped=false;resetCounter();
  if(audio.dataset.url)URL.revokeObjectURL(audio.dataset.url);
  var playUrl=audioObjectUrl(t.file);audio.dataset.url=playUrl;audio.src=playUrl;
  audio.volume=state.muted?0:state.volume/100;
  if(audioCtx&&audioCtx.state==='suspended')audioCtx.resume();
  audio.play().catch(function(){});
  renderNow();renderListMarks();renderQueue();loadCurrentCover();loadLyricsFor(t);setMediaSession(t);
  updateTape();syncRecLamp();
}
function playFromRow(ti){
  tapeSwapFx();
  var ids=filteredTracks(),startUid=state.tracks[ti].uid,pos=ids.indexOf(startUid);
  if(pos>=0){state.queue=ids.slice(pos).map(function(uid){return state.tracks.findIndex(function(t){return t.uid===uid;});});}
  else{state.queue=[ti];}
  ensureGraph();playAt(ti);
}
function addToQueue(ti){
  if(state.queue.indexOf(ti)<0){state.queue.push(ti);renderQueue();toast('已加入播放队列');}
  else{toast('该曲目已在队列中');}
}
function togglePlay(){
  var t=currentTrack();
  if(!t){if(state.tracks.length){playFromRow(0);}else{toast('带舱为空，请先点「载入磁带」选择音乐文件夹');}return;}
  ensureGraph();
  if(audio.paused){audio.play().catch(function(){});}else{audio.pause();}
}
function step(dir){
  if(!state.tracks.length){toast('带舱为空，请先点「载入磁带」选择音乐文件夹');return;}
  if(state.mode===1&&state.current>=0){audio.currentTime=0;audio.play().catch(function(){});return;}
  var next=-1;
  if(state.mode===2){next=Math.floor(Math.random()*state.tracks.length);}
  else if(state.queue.length){
    var qp=state.queue.indexOf(state.current);
    if(dir>0){next=qp+1<state.queue.length?state.queue[qp+1]:state.queue[0];}
    else{next=qp-1>=0?state.queue[qp-1]:state.queue[state.queue.length-1];}
  }else{
    next=state.current<0?0:((state.current+dir)%state.tracks.length+state.tracks.length)%state.tracks.length;
  }
  if(next>=0){tapeSwapFx();playAt(next);}
}
function stopAudio(){
  audio.pause();audio.removeAttribute('src');audio.load();
  state.lrc=null;state.lrcText=null;state.lrcName=null;state.lrcLine=-1;
  if($('lrcName'))$('lrcName').textContent='LOCAL .LRC';
  renderLyric();resetCounter();
}

audio.addEventListener('play',function(){state.stopped=false;setPlayIcon(false);updateLcd();});
audio.addEventListener('pause',function(){setPlayIcon(true);updateLcd();});
audio.addEventListener('timeupdate',function(){if(!seeking){updateSeek();}updateCounter();syncLyric(audio.currentTime);});
audio.addEventListener('loadedmetadata',updateSeek);
audio.addEventListener('ended',function(){step(1);});

/* ---------------- 封面与取色（开盘机没有唱片位，取色用于 VFD/灯光） ---------------- */
function loadCurrentCover(){
  var t=currentTrack();
  if(state.currentObjUrl){URL.revokeObjectURL(state.currentObjUrl);state.currentObjUrl=null;}
  var pc=$('pCover');
  pc.innerHTML='';
  if(!t)return;
  var f=findSameBase(t,function(x){return IMG_EXT.test(x.name);})||findFolderCover(t);
  if(f){
    var url=URL.createObjectURL(f);state.currentObjUrl=url;t.coverUrl=url;
    pc.innerHTML='<img src="'+url+'" alt="cover">';
    if(state.autoColor)extractColorFromUrl(url);
    return;
  }
  t.file.slice(0,2*1024*1024).arrayBuffer().then(function(buf){
    var bytes=new Uint8Array(buf),img=null;
    if(/\.mp3$/i.test(t.name))img=parseID3Image(bytes);
    else if(/\.flac$/i.test(t.name))img=parseFlacImage(bytes);
    if(img&&state.current===state.tracks.indexOf(t)){
      var u=URL.createObjectURL(new Blob([img],{type:mimeFromBytes(img)}));
      state.currentObjUrl=u;t.coverUrl=u;
      pc.innerHTML='<img src="'+u+'" alt="cover">';
      if(state.autoColor)extractColorFromUrl(u);
    }
  }).catch(function(){});
}
function extractColorFromUrl(url){
  var img=new Image();
  img.onload=function(){
    try{
      var c=document.createElement('canvas');c.width=c.height=48;var x=c.getContext('2d');
      x.drawImage(img,0,0,48,48);var d=x.getImageData(0,0,48,48).data;
      var r=0,g=0,b=0,n=0;
      for(var i=0;i<d.length;i+=4){var lum=.299*d[i]+.587*d[i+1]+.114*d[i+2];
        if(lum<235&&lum>25){r+=d[i];g+=d[i+1];b+=d[i+2];n++;}}
      if(n>20){var hsl=rgbToHsl(Math.round(r/n),Math.round(g/n),Math.round(b/n));
        hsl[1]=Math.max(hsl[1],.45);hsl[2]=Math.min(Math.max(hsl[2],.42),.55);
        var base=hslToRgb(hsl[0],hsl[1],hsl[2]);
        var deep=hslToRgb(hsl[0],Math.min(hsl[1],.6),Math.max(hsl[2]-.14,.3));
        setAccent(base[0]+','+base[1]+','+base[2],deep[0]+','+deep[1]+','+deep[2]);}
    }catch(e){}
  };
  img.src=url;
}
function rgbToHsl(r,g,b){r/=255;g/=255;b/=255;var mx=Math.max(r,g,b),mn=Math.min(r,g,b),h=0,s=0,l=(mx+mn)/2;
  if(mx!==mn){var dd=mx-mn;s=l>.5?dd/(2-mx-mn):dd/(mx+mn);
    if(mx===r)h=(g-b)/dd+(g<b?6:0);else if(mx===g)h=(b-r)/dd+2;else h=(r-g)/dd+4;h/=6;}
  return[h,s,l];}
function hslToRgb(h,s,l){var r,g,b;
  if(s===0){r=g=b=l;}else{var q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;
    r=hue2rgb(p,q,h+1/3);g=hue2rgb(p,q,h);b=hue2rgb(p,q,h-1/3);}
  return[Math.round(r*255),Math.round(g*255),Math.round(b*255)];}
function hue2rgb(p,q,t){if(t<0)t+=1;if(t>1)t-=1;if(t<1/6)return p+(q-p)*6*t;
  if(t<1/2)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p;}
var PALETTES=[
  {name:'琥珀',a:'216,96,38',d:'172,62,22'},
  {name:'电子绿',a:'96,214,150',d:'56,168,110'},
  {name:'赤金',a:'228,178,74',d:'186,132,34'},
  {name:'雾蓝',a:'96,140,214',d:'60,100,178'},
  {name:'紫罗兰',a:'150,118,214',d:'110,80,180'},
  {name:'珊瑚红',a:'222,84,84',d:'178,52,52'}
];
function setAccent(a,d){document.documentElement.style.setProperty('--accent-rgb',a);
  document.documentElement.style.setProperty('--accent-deep-rgb',d);}

/* ---------------- 歌词（含编码自动识别） ---------------- */
function decodeLrcBuffer(buf){
  var u8=new Uint8Array(buf),b0=u8[0],b1=u8[1],b2=u8[2];
  if(b0===0xFF&&b1===0xFE)return new TextDecoder('utf-16le').decode(u8);
  if(b0===0xFE&&b1===0xFF)return new TextDecoder('utf-16be').decode(u8);
  if(b0===0xEF&&b1===0xBB&&b2===0xBF)return new TextDecoder('utf-8').decode(u8.subarray(3));
  try{return new TextDecoder('utf-8',{fatal:true}).decode(u8);}catch(e){}
  var gbk=new TextDecoder('gb18030').decode(u8);
  var big5='';
  try{big5=new TextDecoder('big5').decode(u8);}catch(e2){}
  if(big5){var cg=commonRatio(gbk),cb=commonRatio(big5);if(cb>cg+0.15)return big5;}
  return gbk;
}
var _COMMON='的一是不了人我在有他这们中来上个大到时里地为子和你都说好自道看那要下出天么小多想没她文如许行它后然头家成面事都方物长两开手分又作理心美本见而问力起与眼日其民什公己正门去被同边老但些当现前外可对因走如话少义法间此从明无全已合再起信通将放入次期感情歌爱喜欢春夏秋冬风雨云天山水月花树鸟雀窗外';
function commonRatio(s){var cjk=0,hit=0;
  for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);
    if(c>=0x4E00&&c<=0x9FFF){cjk++;if(_COMMON.indexOf(s[i])>=0)hit++;}}
  return cjk?hit/cjk:0;}
function readLrcText(file,cb){
  var r=new FileReader();
  r.onload=function(){var text='';try{text=decodeLrcBuffer(r.result);}catch(e){text='';}cb(null,text);};
  r.onerror=function(){cb(new Error('read fail'));};
  r.readAsArrayBuffer(file);
}
function parseLrc(text){
  var out=[];
  text.split(/\r?\n/).forEach(function(line){
    var tags=line.match(/\[\d{1,2}:\d{1,2}(?:[.:]\d{1,3})?\]/g);if(!tags)return;
    var content=line.replace(/\s*\[\d{1,2}:\d{1,2}(?:[.:]\d{1,3})?\]/g,'').trim();
    tags.forEach(function(tag){var p=tag.match(/(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?/);
      var ms=p[3]?parseInt((p[3]+'00').slice(0,3),10):0;
      var t=parseInt(p[1],10)*60+parseInt(p[2],10)+ms/1000;
      if(content)out.push({t:t,text:content});});
  });
  return out.sort(function(a,b){return a.t-b.t;});
}
/* VFD 歌词走字 */
function fitVfdLrc(force){
  var box=$('vfdLrc'),txt=$('vfdLrcTxt');
  if(!box||!txt)return;
  var over=txt.scrollWidth-box.clientWidth+24;
  var key=over+':'+box.clientWidth;
  if(!force&&txt._fitKey===key)return;
  txt._fitKey=key;
  var wasScroll=txt.classList.contains('scroll');
  txt.classList.remove('scroll');
  txt.style.removeProperty('--shift');txt.style.removeProperty('--dur');
  if(over>6){
    if(wasScroll)void txt.offsetWidth;
    txt.classList.add('scroll');
    txt.style.setProperty('--shift',(-over-6)+'px');
    txt.style.setProperty('--dur',Math.max(9,Math.round((over+box.clientWidth)/70))+'s');
  }
}
function vfdLrcSet(text,dim,animate){
  var txt=$('vfdLrcTxt'),track=$('vfdLrcTrack');
  if(!txt)return;
  var changed=(txt._v!==text);
  txt.textContent=text;txt._v=text;
  txt.classList.toggle('dim',!!dim);
  if(changed&&animate&&track){track.classList.add('fade');
    requestAnimationFrame(function(){requestAnimationFrame(function(){track.classList.remove('fade');});});}
  fitVfdLrc(changed);
}
function updateVfdLrc(animate){
  if(!$('vfdLrcTxt'))return;
  var t=currentTrack();
  if(!t){fitVfdLrc(true);vfdLrcSet('待机 · 装入磁带并按下 PLAY',true,animate);return;}
  if(!state.lrc||!state.lrc.length){
    if(state.lrcText)vfdLrcSet('这段歌词缺少 [mm:ss] 时间轴 · 点此修改',true,animate);
    else vfdLrcSet('暂无歌词 · 点这里添加',true,animate);
    return;
  }
  var idx=state.lrcLine;
  if(idx<0||!state.lrc[idx]){vfdLrcSet('·······',false,animate);return;}
  vfdLrcSet(state.lrc[idx].text,false,animate);
}
function loadLyricsFor(t){
  state.lrcLine=-1;
  var manual=!!(t&&t.lrcData),off=!!(t&&t.lrcOff);
  if(manual){state.lrcText=t.lrcData.text;state.lrcName=t.lrcData.name;state.lrc=parseLrc(t.lrcData.text);}
  else{state.lrc=null;state.lrcText=null;state.lrcName=null;}
  var f=(t&&!off)?findLrcFile(t):null;
  var autoName=f?f.name:'LOCAL .LRC';
  if($('lrcName'))$('lrcName').textContent=manual?('自定义 · '+autoName):(off?'已清除':autoName);
  if(manual||!f){renderLyric();syncLyric(audio.currentTime);return;}
  state.lrcName=f.name;
  var uid=t.uid;
  readLrcText(f,function(err,txt){
    if(!currentTrack()||currentTrack().uid!==uid)return;
    if(err){renderLyric();return;}
    state.lrcText=txt;state.lrc=parseLrc(txt);state.lrcName=f.name;
    renderLyric();syncLyric(audio.currentTime);
  });
}
function renderLyric(){
  var box=$('lyricInner');if(!box)return;
  if(!state.lrc||!state.lrc.length){
    box.style.transform='translateY(0)';
    var msg=state.lrcText?'这段歌词没有时间轴标记，请给每行补上形如 [00:12.30] 的时间'
      :'暂无歌词 —— 自动匹配同目录 .lrc，也可点带舱上的歌词窗粘贴文本';
    box.innerHTML='<div class="lrc-nodata">'+msg+'</div>';
    updateVfdLrc(true);return;
  }
  box.innerHTML=state.lrc.map(function(l,i){return'<div class="lrc-line" data-i="'+i+'">'+escapeHtml(l.text)+'</div>';}).join('');
  updateVfdLrc(true);
}
function syncLyric(time){
  if(!state.lrc||!state.lrc.length)return;
  var idx=-1;
  for(var i=0;i<state.lrc.length;i++){if(time>=state.lrc[i].t)idx=i;else break;}
  if(idx===state.lrcLine)return;state.lrcLine=idx;
  var lines=document.querySelectorAll('#lyricInner .lrc-line');
  lines.forEach(function(el,i){el.classList.toggle('on',i===idx);});
  if(idx>=0&&lines[idx]){var on=lines[idx];
    $('lyricInner').style.transform='translateY('+(-on.offsetTop-on.offsetHeight/2)+'px)';}
  updateVfdLrc(true);
}

/* ---------------- 屏显 ---------------- */
function updateLcd(){
  var t=currentTrack();
  var playing=!!t&&!audio.paused&&!audio.ended&&!state.stopped;
  if($('lcdStatus'))$('lcdStatus').textContent=(t&&!state.stopped)?(playing?'PLAY':'PAUSE'):'STOP';
  if($('lcdTrack'))$('lcdTrack').textContent=t?(t.title+' · '+t.artist):'';
  if($('lcdMode'))$('lcdMode').textContent=['LOOP','1 REP','SHUF'][state.mode];
}
function updateTape(){
  var t=currentTrack();
  if($('tapeTitle'))$('tapeTitle').textContent=t?(t.title+' · '+t.artist):'';
  if($('tapeArtist'))$('tapeArtist').textContent=t?(t.artist+' · '+t.album):'';
}

/* ---------------- 列表渲染 ---------------- */
function filteredTracks(){
  var q=state.query.trim().toLowerCase();
  if(!q)return state.tracks.map(function(t){return t.uid;});
  return state.tracks.filter(function(t){
    return(t.title+' '+t.artist+' '+t.album+' '+t.name).toLowerCase().indexOf(q)>=0;
  }).map(function(t){return t.uid;});
}
function renderList(){
  var box=$('listScroll'),ids=filteredTracks();
  $('cntAll').textContent=ids.length;
  if(!state.tracks.length){
    box.innerHTML='<div class="empty"><div class="big-mu">♪</div>磁带库还是空的<br>点右上「载入磁带」选择文件夹，<br>或直接把音乐文件拖进来</div>';
    return;
  }
  if(!ids.length){box.innerHTML='<div class="empty">没有匹配「'+escapeHtml(state.query)+'」的磁带</div>';return;}
  box.innerHTML=ids.map(function(uid){
    var t=state.tracks.find(function(x){return x.uid===uid;});
    var cur=currentTrack()&&currentTrack().uid===uid;
    var fav=state.favs[uid]?'<span class="t-fav">★</span>':'<span class="t-fav"></span>';
    return'<div class="track-row" data-uid="'+uid+'" aria-current="'+cur+'">'
      +'<div class="t-idx"><span class="num mono">'+String(uid).padStart(2,'0')+'</span>'
      +'<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span></div>'
      +fav
      +'<div class="t-meta"><div class="t-name">'+escapeHtml(t.title)+'</div>'
      +'<div class="t-sub">'+escapeHtml(t.artist)+' · '+escapeHtml(t.album)+'</div></div>'
      +'<span class="t-dur mono">'+fmt(t.dur)+'</span>'
      +'<button class="row-more" title="更多操作" aria-label="更多操作">'
      +'<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg></button></div>';
  }).join('');
}
function renderListMarks(){renderList();updateFooter();}
function renderQueue(){
  var box=$('queueScroll');$('cntQueue').textContent=state.queue.length;
  if(!state.queue.length){box.innerHTML='<div class="empty"><div class="big-mu">≋</div>还没有播放队列<br>双击曲库磁带会自动从该盘排队播放</div>';return;}
  box.innerHTML=state.queue.map(function(ti,i){
    var t=state.tracks[ti];if(!t)return'';
    var cur=state.current===ti;
    return'<div class="q-item" data-ti="'+ti+'" aria-current="'+cur+'">'
      +'<span class="q-dot">'+(i+1)+'</span>'
      +'<div class="q-info"><div class="qn">'+escapeHtml(t.title)+'</div>'
      +'<div class="qa">'+escapeHtml(t.artist)+'</div></div>'
      +'<span class="t-dur mono">'+fmt(t.dur)+'</span>'
      +'<button class="q-x" data-rm="'+ti+'" title="移除" aria-label="移除">×</button></div>';
  }).join('');
}
function renderNow(){
  var t=currentTrack();
  $('nowTitle').textContent=t?t.title:'未选择曲目';
  $('nowArtist').textContent=t?t.artist:'—';
  $('nowAlbum').textContent=t?t.album:'';
  $('pTitle').textContent=t?t.title:'';
  $('pArtist').textContent=t?t.artist:'';
  updateTape();updateLcd();updateSeek();
}
function updateFooter(){
  $('footCount').textContent=(state.current>=0?state.current+1:0)+' / '+state.tracks.length;
}
function renderAll(){
  renderList();renderQueue();renderNow();renderListMarks();updateFooter();
  if($('lrcName'))$('lrcName').textContent='LOCAL .LRC';
}

var seeking=false;
function updateSeek(){
  var d=isFinite(audio.duration)?audio.duration:(currentTrack()&&currentTrack().dur)||0;
  if(!seeking)$('seek').value=d?Math.round(audio.currentTime/d*1000):0;
  $('curT').textContent=fmt(audio.currentTime||0);
  $('durT').textContent=fmt(d);
  var p=d?(audio.currentTime/d):0;
  machine.style.setProperty('--tp',p.toFixed(4));
  /* 左右盘磁带量随走带消长 */
  machine.style.setProperty('--pr',p.toFixed(3));
  machine.style.setProperty('--pl',(1-p).toFixed(3));
}
$('seek').addEventListener('input',function(e){seeking=true;
  var d=isFinite(audio.duration)?audio.duration:(currentTrack()&&currentTrack().dur)||0;
  $('curT').textContent=fmt(d*e.target.value/1000);});
$('seek').addEventListener('change',function(e){
  var d=isFinite(audio.duration)?audio.duration:(currentTrack()&&currentTrack().dur)||0;
  if(d){audio.currentTime=d*e.target.value/1000;countBase=audio.currentTime-Math.floor(audio.currentTime);}
  seeking=false;});

function setPlayIcon(paused){
  document.body.classList.toggle('is-playing',!paused&&!!currentTrack());
  $('playIcon').innerHTML=paused?'<path d="M8 5v14l11-7z"/>':'<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>';
  if(playBtnEl)playBtnEl.classList.toggle('pressed',!paused&&!!currentTrack());
}

/* ---------------- 机械计数器 ---------------- */
var countBase=0;
function resetCounter(){countBase=audio.currentTime||0;updateCounter();}
function updateCounter(){
  var v=0;
  if(currentTrack()){v=Math.max(0,Math.floor((audio.currentTime||0)-countBase));}
  v=Math.min(9999,v);
  var s=('0000'+v).slice(-4);
  $('cnt0').textContent=s[0];$('cnt1').textContent=s[1];$('cnt2').textContent=s[2];$('cnt3').textContent=s[3];
}

/* ---------------- VU 表 ---------------- */
var vuL=0,vuR=0,nL=$('needleL'),nR=$('needleR');
function buildVuFace(svg){
  var NS='http://www.w3.org/2000/svg',cx=46,cy=52,R2=48,R1=42;
  function pt(ang,r){var a=ang*Math.PI/180;return[cx+r*Math.sin(a),cy-r*Math.cos(a)];}
  var dbs=[-20,-10,-7,-5,-3,-1,0,1,2,3];
  dbs.forEach(function(db){
    var ang=-50+(db+20)/23*88;
    var p1=pt(ang,R1),p2=pt(ang,R2);
    var ln=document.createElementNS(NS,'line');
    ln.setAttribute('x1',p1[0]);ln.setAttribute('y1',p1[1]);ln.setAttribute('x2',p2[0]);ln.setAttribute('y2',p2[1]);
    ln.setAttribute('stroke',db>=0?'#7a1206':'#5a2a08');ln.setAttribute('stroke-width',db%5===0||db>=0?1.4:.8);
    svg.appendChild(ln);
    if(db===-20||db===-10||db===-5||db===0||db===3){
      var tp=pt(ang,R2+6);
      var tx=document.createElementNS(NS,'text');
      tx.setAttribute('x',tp[0]);tx.setAttribute('y',tp[1]+2);tx.setAttribute('text-anchor','middle');
      tx.setAttribute('font-size','6');tx.setAttribute('fill',db>=0?'#8a1408':'#4a2206');
      tx.setAttribute('font-family','Arial');
      tx.textContent=db;svg.appendChild(tx);}
  });
  var arc=document.createElementNS(NS,'path');
  var a0=pt(-50,R2-2),a1=pt(38,R2-2);
  arc.setAttribute('d','M'+a0[0]+' '+a0[1]+' A'+(R2-2)+' '+(R2-2)+' 0 0 1 '+a1[0]+' '+a1[1]);
  arc.setAttribute('fill','none');arc.setAttribute('stroke','rgba(90,40,6,.5)');arc.setAttribute('stroke-width','.8');
  svg.insertBefore(arc,svg.firstChild);
}
buildVuFace($('vuL').querySelector('svg'));
buildVuFace($('vuR').querySelector('svg'));
function dbToAngle(v){/* v:0..100 → -50deg..+42deg */return -50+Math.min(100,Math.max(0,v))/100*92;}
function drawVu(){
  var playing=!!currentTrack()&&!audio.paused&&!audio.ended;
  var tl=0,tr=0,beat=0;
  if(analyser&&playing){
    analyser.getByteFrequencyData(freqData);
    var aL=0,cL=0,aR=0,cR=0,used=Math.floor(freqData.length*.7);
    for(var j=1;j<used*.35;j++){aL+=freqData[j];cL++;}
    for(var k=Math.floor(used*.3);k<used*.7;k++){aR+=freqData[k];cR++;}
    tl=cL?aL/cL:0;tr=cR?aR/cR:0;
    beat=(tl+tr)/2/255;
    /* 模拟两路轻微差异与瞬态 */
    tl=tl/255*(90+Math.random()*18);
    tr=tr/255*(86+Math.random()*22);
  }
  vuL+=(tl-vuL)*.28;vuR+=(tr-vuR)*.28;
  if(nL)nL.style.transform='rotate('+(playing?dbToAngle(vuL):-50)+'deg)';
  if(nR)nR.style.transform='rotate('+(playing?dbToAngle(vuR):-50)+'deg)';
  machine.style.setProperty('--beat',beat.toFixed(3));
  requestAnimationFrame(drawVu);
}
drawVu();

/* ---------------- Media Session ---------------- */
function setMediaSession(t){
  if('mediaSession'in navigator){try{
    navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist,album:t.album});
    navigator.mediaSession.setActionHandler('play',function(){audio.play();});
    navigator.mediaSession.setActionHandler('pause',function(){audio.pause();});
    navigator.mediaSession.setActionHandler('previoustrack',function(){step(-1);});
    navigator.mediaSession.setActionHandler('nexttrack',function(){step(1);});
  }catch(e){}}
}

/* ---------------- 模式 ---------------- */
var INK_DARK='#2e3536';
var MODES=[
  {label:'列表循环',icon:'<path d="M17 2l4 4-4 4" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 11v-1a4 4 0 0 1 4-4h14" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round"/><path d="M7 22l-4-4 4-4" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 13v1a4 4 0 0 1-4 4H3" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round"/>'},
  {label:'单曲循环',icon:'<path d="M17 2l4 4-4 4" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 11v-1a4 4 0 0 1 4-4h14" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round"/><path d="M7 22l-4-4 4-4" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 13v1a4 4 0 0 1-4 4H3" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round"/><path d="M10.5 10.5h3v3" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round"/>'},
  {label:'随机播放',icon:'<path d="M16 3h5v5" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 20 21 3" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round"/><path d="M21 16v5h-5" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 15l6 6" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round"/><path d="M4 4l5 5" fill="none" stroke="'+INK_DARK+'" stroke-width="2" stroke-linecap="round"/>'}
];
function renderMode(){
  var md=MODES[state.mode];
  $('modeLabel').textContent=md.label;
  $('modeIcon').innerHTML=md.icon;
  if($('lcdMode'))$('lcdMode').textContent=['LOOP','1 REP','SHUF'][state.mode];
  $('modeBtn').style.transform='rotate('+([0,0,90][state.mode])+'deg)';
}

/* ---------------- 行菜单 ---------------- */
function showMenu(uid,x,y){
  state.menuUid=uid;var m=$('rowMenu');
  m.innerHTML='<button class="rm-item" data-act="play">立即播放</button>'
    +'<button class="rm-item" data-act="add">加入播放队列</button>'
    +'<button class="rm-item" data-act="fav">'+(state.favs[uid]?'取消收藏':'收藏（REC）')+'</button>'
    +'<button class="rm-item" data-act="edit">编辑信息</button>';
  m.classList.add('show');
  m.style.left=Math.min(x,window.innerWidth-m.offsetWidth-8)+'px';
  m.style.top=Math.min(y,window.innerHeight-m.offsetHeight-8)+'px';
}
function hideMenu(){$('rowMenu').classList.remove('show');state.menuUid=null;}

/* ---------------- 编辑 ---------------- */
function openEdit(t){
  if(!t){toast('请先播放或选择一首曲目');return;}
  $('edTitle').value=t.title;
  $('edArtist').value=t.artist==='未知艺人'?'':t.artist;
  $('edAlbum').value=t.album==='未知专辑'?'':t.album;
  $('editMask').classList.add('show');$('editMask')._uid=t.uid;
}
function saveEdit(){
  var t=state.tracks.find(function(x){return x.uid===$('editMask')._uid;});
  if(!t){$('editMask').classList.remove('show');return;}
  t.title=$('edTitle').value.trim()||t.base;
  t.artist=$('edArtist').value.trim()||'未知艺人';
  t.album=$('edAlbum').value.trim()||'未知专辑';
  $('editMask').classList.remove('show');renderList();renderQueue();renderNow();
  if(currentTrack()===t)setMediaSession(t);
  toast('信息已更新（仅本次会话有效）');
}

/* ---------------- 添加歌词 ---------------- */
function fmtLrcTag(s){
  var m=Math.floor(s/60),x=Math.floor(s%60),c=Math.round((s-Math.floor(s))*100);
  return(m<10?'0':'')+m+':'+(x<10?'0':'')+x+'.'+(c<10?'0':'')+c;
}
function openLrcPanel(){
  var t=currentTrack();
  $('lrcFor').textContent=t?(t.title+' · '+t.artist):'未选择曲目 —— 请先载入文件夹并双击一盘磁带';
  $('lrcText').value=(t&&t.lrcData)?t.lrcData.text:(state.lrcText||'');
  $('lrcMask').classList.add('show');
  setTimeout(function(){try{$('lrcText').focus();}catch(e){}},80);
}
function applyLrcText(text,name,quiet){
  var t=currentTrack();
  if(!t){toast('请先播放或选择一首曲目，再添加歌词');return false;}
  if(!text||!text.trim()){toast('歌词内容为空，未做改动');return false;}
  var parsed=parseLrc(text),ok=parsed.length>0;
  state.lrcText=text;state.lrc=parsed;
  state.lrcName=(name||'自定义歌词')+(ok?'':' · 无时间轴');
  state.lrcLine=-1;
  t.lrcData={text:text,name:name||'自定义歌词'};t.lrcOff=false;
  if($('lrcName'))$('lrcName').textContent=state.lrcName;
  renderLyric();syncLyric(audio.currentTime);
  if(!quiet)toast(ok?('已为「'+t.title+'」载入 '+parsed.length+' 行歌词')
    :'已保存，但缺少 [mm:ss] 时间轴，屏上暂不滚动');
  return true;
}
function clearLrc(){
  var t=currentTrack();
  if(t){t.lrcData=null;t.lrcOff=true;}
  state.lrc=null;state.lrcText=null;state.lrcName=null;state.lrcLine=-1;
  if($('lrcName'))$('lrcName').textContent='已清除';
  if($('lrcText'))$('lrcText').value='';
  renderLyric();
  $('lrcMask').classList.remove('show');
  toast(t?'「'+t.title+'」的歌词已清除':'歌词已清除');
}
function readLrcFile(f,label){
  readLrcText(f,function(err,text){
    if(err){toast('这个歌词文件读不出来，请换 .lrc 或 .txt');return;}
    applyLrcText(text,label||'载入的歌词');
  });
}
function importLrcFiles(files){
  if(!currentTrack()){toast('请先播放一首曲目，再把 .lrc 拖进来');return;}
  if(files.length>1)toast('一次载入一个 .lrc，已取第一个');
  var f=files[0];
  readLrcFile(f,f.name.replace(/\.(lrc|txt)$/i,''));
}

/* ---------------- 事件 ---------------- */
$('scanBtn').addEventListener('click',function(){toast('请选择包含音乐的文件夹');$('dirInput').click();});
$('scanBtn2').addEventListener('click',function(){$('dirInput').click();});
$('dirInput').addEventListener('change',function(e){if(e.target.files.length)scanFiles(e.target.files);e.target.value='';});
document.addEventListener('dragover',function(e){e.preventDefault();});
document.addEventListener('drop',function(e){
  e.preventDefault();
  var files=e.dataTransfer&&e.dataTransfer.files;if(!files||!files.length)return;
  var list=[].slice.call(files);
  var lrcF=list.filter(function(f){return /\.lrc$/i.test(f.name);});
  var mus=list.filter(function(f){return AUDIO_EXT.test(f.name);});
  if(lrcF.length&&!mus.length){importLrcFiles(lrcF);return;}
  scanFiles(files);
});
$('search').addEventListener('input',function(e){state.query=e.target.value;renderList();});

$('listScroll').addEventListener('click',function(e){
  var more=e.target.closest('.row-more'),row=e.target.closest('.track-row');
  if(more&&row){var r=more.getBoundingClientRect();
    showMenu(Number(row.dataset.uid),r.left-160,r.bottom+6);e.stopPropagation();}
});
$('listScroll').addEventListener('dblclick',function(e){
  var row=e.target.closest('.track-row');if(!row)return;
  var ti=state.tracks.findIndex(function(t){return t.uid===Number(row.dataset.uid);});
  if(ti>=0)playFromRow(ti);
});
document.addEventListener('click',function(e){
  if(!e.target.closest('.row-menu')&&!e.target.closest('.row-more'))hideMenu();
  var mi=e.target.closest('.rm-item');
  if(mi&&state.menuUid!=null){
    var uid=state.menuUid,ti=state.tracks.findIndex(function(t){return t.uid===uid;}),act=mi.dataset.act;
    hideMenu();
    if(act==='play')playFromRow(ti);
    else if(act==='add')addToQueue(ti);
    else if(act==='fav')toggleFav(uid);
    else if(act==='edit')openEdit(state.tracks[ti]);
  }
});
$('queueScroll').addEventListener('click',function(e){
  var x=e.target.closest('.q-x');
  if(x){var ti=Number(x.dataset.rm),qi=state.queue.indexOf(ti);
    if(qi>=0)state.queue.splice(qi,1);
    if(ti===state.current){state.current=-1;stopAudio();renderNow();renderListMarks();syncRecLamp();}
    renderQueue();e.stopPropagation();return;}
  var item=e.target.closest('.q-item');
  if(item){tapeSwapFx();playAt(Number(item.dataset.ti));}
});
$('qClear').addEventListener('click',function(){
  state.queue=[];state.current=-1;stopAudio();renderQueue();renderListMarks();renderNow();syncRecLamp();toast('队列已清空');});
$('qShuffle').addEventListener('click',function(){
  if(state.queue.length<2){toast('队列里的磁带太少，无需随机');return;}
  for(var i=state.queue.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));
    var tmp=state.queue[i];state.queue[i]=state.queue[j];state.queue[j]=tmp;}
  renderQueue();toast('队列已随机排序');});

$('playBtn').addEventListener('click',togglePlay);
$('pauseBtn').addEventListener('click',function(){if(currentTrack())audio.pause();});
$('prevBtn')||0;
$('nextBtn')||0;
$('stopBtn').addEventListener('click',function(){
  audio.pause();try{audio.currentTime=0;}catch(e){}
  state.stopped=true;
  document.body.classList.remove('is-playing');
  state.lrcLine=-1;updateVfdLrc(true);
  setPlayIcon(true);updateSeek();resetCounter();updateLcd();toast('已停止卸带');
});
$('modeBtn').addEventListener('click',function(){state.mode=(state.mode+1)%3;renderMode();toast(MODES[state.mode].label);});

/* 快进 / 快退：±10 秒，盘片短暂加速 */
function reelBurst(cls){
  document.body.classList.add(cls);
  clearTimeout(reelBurst._h);
  reelBurst._h=setTimeout(function(){document.body.classList.remove(cls);},520);
}
$('rewBtn').addEventListener('click',function(){
  if(!currentTrack()){step(-1);return;}
  audio.currentTime=Math.max(0,audio.currentTime-10);reelBurst('rew');toast('快退 10 秒');});
$('ffBtn').addEventListener('click',function(){
  if(!currentTrack()){step(1);return;}
  var d=isFinite(audio.duration)?audio.duration:(currentTrack()&&currentTrack().dur)||0;
  audio.currentTime=Math.min(d||audio.currentTime+10,audio.currentTime+10);reelBurst('ff');toast('快进 10 秒');});

/* 音量旋钮（拖动 / 滚轮 / 键盘） */
var volKnob=$('volKnob'),volMark=$('volMark'),volDrag=null;
function syncKnob(){
  var v=state.muted?0:state.volume;
  var ang=-135+v/100*270;
  if(volMark)volMark.style.transform='rotate('+ang+'deg)';
  $('vol').value=v;
}
function setVolume(v){
  v=Math.round(Math.min(100,Math.max(0,v)));
  state.volume=v;state.muted=v===0;
  if(!state.muted)state.lastVol=v;
  audio.volume=state.muted?0:state.volume/100;applyGain();syncKnob();applyVolUI();
  $('monTgl').classList.toggle('down',state.muted);
}
volKnob.addEventListener('pointerdown',function(e){
  volDrag={y:e.clientY,v:state.muted?0:state.volume};
  volKnob.setPointerCapture(e.pointerId);e.preventDefault();
});
volKnob.addEventListener('pointermove',function(e){
  if(!volDrag)return;setVolume(volDrag.v+(volDrag.y-e.clientY)*.8);
});
volKnob.addEventListener('pointerup',function(){volDrag=null;});
volKnob.addEventListener('wheel',function(e){e.preventDefault();setVolume((state.muted?0:state.volume)+(e.deltaY<0?4:-4));},
  {passive:false});

/* 音量 UI（隐藏滑杆 + 输出开关联动） */
function applyVolUI(){
  var off=state.muted||state.volume===0;
  $('vol').value=off?0:state.volume;
  syncKnob();
  $('monTgl').classList.toggle('down',!!off);
}
$('vol').addEventListener('input',function(e){setVolume(Number(e.target.value));});
$('muteBtn').addEventListener('click',function(){
  if(state.muted||state.volume===0){state.muted=false;state.volume=state.lastVol||80;}
  else{state.lastVol=state.volume||80;state.muted=true;}
  audio.volume=state.muted?0:state.volume/100;applyGain();applyVolUI();});
/* 面板 OUTPUT 拨动开关：静音 / 恢复 */
$('monTgl').addEventListener('click',function(){$('muteBtn').click();});

$('editBtn').addEventListener('click',function(){openEdit(currentTrack());});
$('edSave').addEventListener('click',saveEdit);

/* 歌词入口：VFD 歌词窗 / 歌词页 / 拖入 .lrc */
$('editLyricBtn').addEventListener('click',openLrcPanel);
$('clearLyricBtn').addEventListener('click',clearLrc);
$('vfdLrc').addEventListener('click',openLrcPanel);
$('lrcSave').addEventListener('click',function(){
  if(applyLrcText($('lrcText').value,'自定义歌词'))$('lrcMask').classList.remove('show');
});
$('lrcFileBtn').addEventListener('click',function(){$('lrcInput').click();});
$('lrcDemoBtn').addEventListener('click',function(){
  var t=currentTrack();
  var d=isFinite(audio.duration)&&audio.duration?audio.duration:((t&&t.dur)||0);
  var n=d?Math.min(9,Math.max(4,Math.round(d/24))):6,step=d?d/(n+1):14;
  var lines=[];
  for(var i=0;i<n;i++){lines.push('['+fmtLrcTag(step*(i+1))+'] 第 '+(i+1)+' 句歌词（示例，请自行替换）');}
  $('lrcText').value='[00:00.00] 前奏\n'+lines.join('\n');
});
$('lrcInput').addEventListener('change',function(e){
  var f=e.target.files&&e.target.files[0];e.target.value='';
  if(f)readLrcFile(f,f.name.replace(/\.(lrc|txt)$/i,''));
});

/* 配色 */
$('colorBtn').addEventListener('click',function(){$('colorMask').classList.add('show');});
$('swatches').addEventListener('click',function(e){
  var s=e.target.closest('.swatch');if(!s)return;
  document.querySelectorAll('.swatch').forEach(function(x){x.classList.remove('sel');});
  s.classList.add('sel');state.autoColor=false;$('autoSwitch').classList.remove('on');
  setAccent(s.dataset.a,s.dataset.d);});
$('autoSwitch').addEventListener('click',function(){
  state.autoColor=!state.autoColor;this.classList.toggle('on',state.autoColor);
  if(state.autoColor){document.querySelectorAll('.swatch').forEach(function(x){x.classList.remove('sel');});
    var t=currentTrack();if(t&&t.coverUrl)extractColorFromUrl(t.coverUrl);else setAccent(PALETTES[0].a,PALETTES[0].d);}});
document.querySelectorAll('[data-close]').forEach(function(b){
  b.addEventListener('click',function(){$(b.dataset.close).classList.remove('show');});});
document.querySelectorAll('.modal-mask').forEach(function(mask){
  mask.addEventListener('click',function(e){if(e.target===mask)mask.classList.remove('show');});});

document.addEventListener('keydown',function(e){
  if(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')return;
  if(e.code==='Space'){e.preventDefault();togglePlay();}
  else if(e.code==='ArrowRight'&&e.shiftKey){step(1);}
  else if(e.code==='ArrowLeft'&&e.shiftKey){step(-1);}
});

/* ---------------- REC 收藏 ---------------- */
function toggleFav(uid){
  var t=state.tracks.find(function(x){return x.uid===uid;});if(!t)return;
  if(state.favs[uid]){delete state.favs[uid];toast('已取消收藏「'+t.title+'」');}
  else{state.favs[uid]=1;toast('REC：已收藏「'+t.title+'」');}
  renderList();syncRecLamp();
}
function syncRecLamp(){
  var uid=currentTrack()?currentTrack().uid:null;
  $('recBtn').classList.toggle('lit',!!(uid&&state.favs[uid]));
}
$('recBtn').addEventListener('click',function(){
  var t=currentTrack();
  if(!t){toast('请先播放一首曲目，再按 REC 收藏');return;}
  toggleFav(t.uid);
});

/* 计数器复位 */
$('countReset').addEventListener('click',function(){resetCounter();toast('计数器已归零');});

/* ---------------- 电源 ---------------- */
function setPower(on){
  machine.classList.toggle('off',!on);
  $('powerLamp').classList.toggle('on',on);
  $('powerTgl').classList.toggle('down',!on);
  if(!on){audio.pause();document.body.classList.remove('is-playing');setPlayIcon(true);}
}
function togglePower(){
  var on=machine.classList.contains('off');
  setPower(on);
  if(!on){audio.pause();setPlayIcon(true);updateLcd();toast('录音机已关机');}
  else toast('录音机已开机');
}
$('powerKey').addEventListener('click',togglePower);
$('powerTgl').addEventListener('click',togglePower);
['playBtn','pauseBtn','stopBtn','rewBtn','ffBtn'].forEach(function(id){
  $(id).addEventListener('click',function(){if(machine.classList.contains('off'))setPower(true);});
});

/* 磁带库收合 + 标签页 */
var wrap=$('machineWrap');
$('rackToggle').addEventListener('click',function(){
  wrap.classList.toggle('rack-collapsed');
  this.textContent=wrap.classList.contains('rack-collapsed')?'▶':'◀';
});
document.querySelectorAll('.rack-tab').forEach(function(tab){
  tab.addEventListener('click',function(){
    var p=tab.dataset.pane;
    document.querySelectorAll('.rack-tab').forEach(function(t){t.classList.toggle('on',t===tab);});
    document.querySelectorAll('.rack-pane').forEach(function(pn){pn.classList.toggle('on',pn.dataset.pane===p);});
  });
});

/* ---------------- 走带路径（连接两盘与磁头） ---------------- */
(function(){
  var p=$('tapePath');if(!p)return;
  p.setAttribute('d','M 372 406 C 386 402, 392 398, 400 399 L 437 402 M 463 402 L 500 399 C 508 398, 514 402, 528 406');
  p.setAttribute('stroke-dasharray','13 13');
})();

/* ---------------- 初始化 ---------------- */
$('swatches').innerHTML=PALETTES.map(function(p){
  return'<div class="swatch" data-a="'+p.a+'" data-d="'+p.d+'" title="'+p.name+'" style="background:linear-gradient(145deg,rgb('+p.a+'),rgb('+p.d+'))"></div>';
}).join('');
audio.volume=state.volume/100;
setPower(true);
setPlayIcon(true);renderMode();applyVolUI();syncKnob();renderAll();updateTape();updateLcd();updateSeek();updateCounter();
fitVfdLrc(false);
setTimeout(function(){fitVfdLrc(true);},300);
})();
