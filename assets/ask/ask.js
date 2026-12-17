/* 想問林醫師：顯示已公開的問答，收下新的提問。
 * 後端連不上時整個區塊不顯示，不影響閱讀。 */
(function(){
  var box=document.getElementById("ask"); if(!box||!window.fetch) return;
  var page=box.dataset.page, base=document.currentScript.src.replace(/ask\.js.*$/,"");
  var API=/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "http://localhost:8787" : "https://he-qa.dissertlin.workers.dev";
  var $=function(s){return box.querySelector(s)};
  var form=$("form"), ta=$("textarea"), agree=$(".ck input"), send=$("button.p"), chk=$(".chk"), msg=$(".msg"), list=$(".list");
  function el(t,c,x){var e=document.createElement(t); if(c)e.className=c; if(x!=null)e.textContent=x; return e}

  fetch(API+"/q?p="+page,{cache:"no-store"}).then(function(r){return r.ok?r.json():null}).then(function(d){
    if(!d||!d.items) return;
    d.items.forEach(function(it){
      var c=el("div","qa"); c.append(el("p","q","問："+it.q),el("p","a",it.a),
        el("p","by","林祐賸醫師回答・"+new Date(it.pub*1000).toLocaleDateString("zh-TW"))); list.append(c);
    });
    box.hidden=false;
    document.querySelectorAll(".toask").forEach(function(a){a.hidden=false});
    if(location.hash==="#ask") box.scrollIntoView();
  }).catch(function(){});

  /* 這些字眼代表可能是急症，先請讀者確認 */
  var SOS=/吐血|咳血|黑便|血便|昏倒|昏厥|昏迷|暈倒|意識(不清|模糊|改變)|(單側|一邊|半邊|左邊|右邊|手腳|左手|右手|左腳|右腳)[^，。？]{0,4}(無力|沒力|麻)|嘴歪|臉歪|口齒不清|(說話|講話)不清|撞到頭|頭部撞|血流不止|止不住血|流血不止|(劇烈|突然)[^，。？]{0,3}頭痛|胸(口)?[^，。？]{0,3}(痛|悶)|喘不過氣|吸不到(氣|空氣)|呼吸困難|吞嚥(困難|疼痛)|不想活|自殺/;

  /* 與語音版互動問答同一套比對：2、3 字詞的涵蓋率，加上人工同義詞 */
  var KB=null, SW={};
  "可以 什麼 怎麼 要怎 如何 請問 我的 會不 不會 需要 應該 是不 有沒 沒有 哪些 多少 一下 的話 時候 可不 比較 這個 那個 要吃 麼辦 麼時 麼樣 麼好 怎麼辦 什麼時 麼時候 可以嗎 要注意 比較好 吃什麼 是什麼 有什麼 為什麼 要不要 需不需 可不可 會不會 該怎麼 怎麼樣 注意什".split(" ").forEach(function(w){SW[w]=1});
  ["focus","input"].forEach(function(ev){ta.addEventListener(ev,loadKB)});
  function loadKB(){
    if(KB===null){KB=[]; fetch(base+"kb-"+page+".json").then(function(r){return r.json()}).then(function(d){
      d.forEach(function(i){i.ks=new Set(i.k);i.xs=new Set(i.x)}); KB=d}).catch(function(){})}
  }
  function score(q,it){
    var s=q.replace(/[^一-鿿]/g,""); if(!s) return 0;
    var cov=new Set(), kx=false, n, i, j, w;
    for(n=2;n<4;n++) for(i=0;i+n<=s.length;i++){ w=s.slice(i,i+n); if(SW[w]) continue;
      if(it.xs.has(w)) kx=true;
      if(it.ks.has(w)) for(j=0;j<n;j++) cov.add(i+j); }
    var run=0,best=0; for(i=0;i<s.length;i++){run=cov.has(i)?run+1:0; if(run>best)best=run}
    if(cov.size<Math.min(4,s.length)) return 0;
    var r=cov.size/s.length; if(!kx&&best<3&&r<.4) return 0;
    return r+(kx?.4:0);
  }
  function match(q){
    /* 長句逐句比，取最高分 */
    var parts=q.split(/[，。？！；\s,.?!;]+/).filter(function(x){return x.length>3}); parts.push(q);
    return (KB||[]).map(function(it){return {it:it,s:Math.max.apply(null,parts.map(function(p){return score(p,it)}))}})
      .filter(function(x){return x.s>=.45}).sort(function(a,b){return b.s-a.s}).slice(0,2).map(function(x){return x.it});
  }

  function say(t){msg.textContent=t}
  function panel(nodes,goText,sos){
    chk.className="chk"+(sos?" sos":""); chk.replaceChildren.apply(chk,nodes);
    var go=el("button","",goText); go.type="button"; go.onclick=function(){chk.hidden=true; next(sos?"sos":"kb")}; chk.append(go);
    chk.hidden=false; send.hidden=true; chk.setAttribute("tabindex","-1"); chk.focus();
  }
  function next(done){
    var q=ta.value.trim();
    if(!done && SOS.test(q)){
      var p=el("p"); p.append(el("b",null,"如果這些症狀是現在發生的，請不要等回覆，立刻撥打 119 或到急診。"));
      return panel([p,el("p",null,"這裡不是即時諮詢，提問可能好幾天後才會看到。")],"不是現在發生的，繼續",true);
    }
    var hit=done==="kb"?[]:match(q);
    if(hit.length){
      var ul=el("ul"); hit.forEach(function(it){var li=el("li"),a=el("a",null,it.q); a.href="#"+it.h; li.append(a); ul.append(li)});
      return panel([el("p",null,"這一頁可能已經寫到了，先看看這裡："),ul],"沒有回答到，送出我的問題");
    }
    post(q);
  }
  ta.addEventListener("input",function(){chk.hidden=true; send.hidden=false; say("")});
  form.addEventListener("submit",function(e){
    e.preventDefault(); say("");
    var q=ta.value.trim();
    if(q.length<5){say("請再多寫幾個字，讓林醫師知道您想問什麼。"); return ta.focus()}
    if(!agree.checked){say("請先勾選上面的確認事項。"); return agree.focus()}
    next();
  });
  function post(q){
    send.hidden=false; send.disabled=true; say("送出中…");
    fetch(API+"/ask",{method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({page:page,q:q,agree:agree.checked,website:$(".hp input").value})})
    .then(function(r){return r.json().then(function(d){if(!r.ok)throw new Error(d.error)})})
    .then(function(){ta.value="";agree.checked=false;say("已經送出，謝謝您的提問。林醫師審核並回答後，會公開在這一頁。")})
    .catch(function(e){say(e instanceof TypeError||!e.message?"目前連線不穩，請稍後再試。您寫的內容還在。":e.message)})
    .then(function(){send.disabled=false});
  }
})();
