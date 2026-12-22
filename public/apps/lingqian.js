
(function(){
  var SETS = JSON.parse(document.getElementById('DATA').textContent);
  var el = function(id){ return document.getElementById(id); };
  var state = { view:'home', slug:null, cur:0, filtered:null };

  var CN = ['零','一','二','三','四','五','六','七','八','九','十'];
  function cnNum(n){
    if(n<=10) return CN[n];
    if(n<20) return '十'+(n%10?CN[n%10]:'');
    var t=Math.floor(n/10), r=n%10;
    var head = (t<=10?CN[t]:cnNum(t))+'十';
    return head + (r?CN[r]:'');
  }

  /* ---------- 首页 ---------- */
  function renderHome(){
    var q = (el('q').value||'').trim();
    var list = SETS.filter(function(s){ return !q || s.name.indexOf(q)>=0 || s.slug.indexOf(q.toLowerCase())>=0; });
    el('homeEmpty').style.display = list.length?'none':'block';
    el('setGrid').innerHTML = list.map(function(s){
      var i = SETS.indexOf(s)+1;
      return '<div class="card" data-slug="'+s.slug+'">'
        + '<div class="mark"></div>'
        + '<div class="idx">第 '+i+' 套</div>'
        + '<div class="nm">'+esc(s.name)+'</div>'
        + '<div class="foot"><div class="cnt"><b>'+s.signs.length+'</b>签</div><div class="go">→</div></div>'
        + '</div>';
    }).join('');
    Array.prototype.forEach.call(el('setGrid').children, function(c){
      c.addEventListener('click', function(){ openSet(c.getAttribute('data-slug')); });
    });
  }
  function esc(s){ return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }

  /* ---------- 签种页 ---------- */
  function openSet(slug){
    state.slug = slug;
    var s = getSet();
    el('viewHome').style.display='none';
    el('viewSet').style.display='block';
    el('crumb').classList.add('show');
    el('crumbName').textContent = s.name;
    el('setName').textContent = s.name;
    el('setMeta').textContent = '共 '+s.signs.length+' 签 · 点击任意签查看，或点右上「抽签」';
    el('signGrid').innerHTML = s.signs.map(function(x,i){
      return '<div class="sc" data-i="'+i+'">'
        + '<div class="n">'+x.no+'<small>签</small></div>'
        + '<div class="g">'+esc(x.grade||'')+'</div>'
        + '</div>';
    }).join('');
    Array.prototype.forEach.call(el('signGrid').children, function(c){
      c.addEventListener('click', function(){ showSign(parseInt(c.getAttribute('data-i'),10)); });
    });
    window.scrollTo({top:0,behavior:'smooth'});
  }
  function getSet(){ return SETS.filter(function(s){return s.slug===state.slug;})[0]; }
  function backHome(){
    state.slug=null;
    el('viewSet').style.display='none';
    el('viewHome').style.display='block';
    el('crumb').classList.remove('show');
    window.scrollTo({top:0,behavior:'smooth'});
  }

  /* ---------- 详情 ---------- */
  function showSign(i, opts){
    var s = getSet(); var x = s.signs[i]; if(!x) return;
    state.cur = i;
    var h = '';
    h += '<button class="close-x" id="pClose">✕</button>';
    h += '<div class="p-head">';
    h += '<div class="sys">'+esc(s.name)+'</div>';
    h += '<h3>第 '+cnNum(x.no)+' 签</h3>';
    h += '<div class="sub">'+(x.title? esc(x.title): '签号 '+x.no) +'</div>';
    if(x.grade) h += '<div class="grade">'+esc(x.grade)+'</div>';
    h += '</div>';
    if(x.poem && x.poem.length){
      h += '<div class="p-title">签 诗</div><div class="poem">';
      h += x.poem.map(function(l){return '<div>'+esc(l)+'</div>';}).join('');
      h += '</div>';
    }
    var ik = x.items? Object.keys(x.items):[];
    if(ik.length){
      h += '<div class="blk"><h4>签 解</h4><div class="kv">';
      h += ik.map(function(k){ return '<div class="row"><b>'+esc(k)+'</b>'+esc(x.items[k])+'</div>'; }).join('');
      h += '</div></div>';
    }
    if(x.sections && x.sections.length){
      h += '<div class="blk"><h4>释 义</h4>';
      h += x.sections.map(function(sec){
        return '<div class="sec"><div class="sl">'+esc(sec.label)+'</div><div class="txt">'+esc(sec.text)+'</div></div>';
      }).join('');
      h += '</div>';
    }
    if(x.prose && x.prose.length){
      h += '<div class="blk"><h4>原 文</h4>';
      h += x.prose.map(function(p){
        var m = p.match(/^[【〖](.+?)[】〗]$/);
        if(m) return '<div class="sec"><div class="sl">'+esc(m[1])+'</div></div>';
        var m2 = p.match(/^[【〖](.+?)[】〗]\s*(.*)$/);
        if(m2) return '<div class="txt"><span class="lab">'+esc(m2[1])+'</span>'+esc(m2[2])+'</div>';
        return '<div class="txt">'+esc(p)+'</div>';
      }).join('');
      h += '</div>';
    }
    h += '<div class="p-actions">';
    h += '<button id="pPrev">← 上一签</button>';
    h += '<button class="primary" id="pAgain">再抽一签</button>';
    h += '<button id="pNext">下一签 →</button>';
    h += '</div>';
    el('paper').innerHTML = h;
    el('result').classList.add('show');
    document.body.classList.add('locked');
    el('result').scrollTop = 0;

    el('pClose').onclick = closeResult;
    el('pPrev').onclick = function(){ showSign((state.cur-1+s.signs.length)%s.signs.length); };
    el('pNext').onclick = function(){ showSign((state.cur+1)%s.signs.length); };
    el('pAgain').onclick = function(){ closeResult(); setTimeout(draw, 120); };
    if(opts && opts.draw) el('result').scrollTop = 0;
  }
  function closeResult(){
    el('result').classList.remove('show');
    document.body.classList.remove('locked');
  }

  /* ---------- 抽签 ---------- */
  var drawing = false;
  function draw(){
    var s = getSet(); if(!s || drawing) return;
    drawing = true;
    el('veil').classList.add('show');
    el('shuffle').classList.add('on');
    var n = s.signs.length;
    var t0 = Date.now(), dur = 1500;
    var tick = setInterval(function(){
      el('shuffleNo').textContent = 1 + Math.floor(Math.random()*n);
    }, 55);
    setTimeout(function(){
      clearInterval(tick);
      // 用时间戳做随机源
      var r = (Date.now() ^ (Math.random()*1e9)) % n;
      var pick = Math.abs(r) % n;
      el('shuffleNo').textContent = s.signs[pick].no;
      el('shuffle').classList.remove('on');
      setTimeout(function(){
        el('veil').classList.remove('show');
        drawing = false;
        showSign(pick, {draw:true});
      }, 420);
    }, dur);
  }

  /* ---------- 事件 ---------- */
  el('brand').onclick = backHome;
  el('btnBack').onclick = backHome;
  el('btnDraw').onclick = draw;
  el('q').addEventListener('input', renderHome);
  document.addEventListener('keydown', function(e){
    if(e.key==='Escape'){ if(el('result').classList.contains('show')) closeResult(); }
    if(el('result').classList.contains('show')){
      if(e.key==='ArrowLeft') el('pPrev') && el('pPrev').click();
      if(e.key==='ArrowRight') el('pNext') && el('pNext').click();
    }
  });
  el('result').addEventListener('click', function(e){ if(e.target===el('result')) closeResult(); });

  renderHome();

  /* 支持直链：#s=lvzu&i=1 */
  (function(){
    var h = decodeURIComponent(location.hash.replace(/^#/,''));
    if(!h) return;
    var p = {}; h.split('&').forEach(function(kv){ var a=kv.split('='); p[a[0]]=a[1]; });
    if(p.s && SETS.some(function(s){return s.slug===p.s;})){
      openSet(p.s);
      if(p.i){ var idx = parseInt(p.i,10)-1; if(!isNaN(idx)) showSign(idx); }
    }
  })();
})();
