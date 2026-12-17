# -*- coding: utf-8 -*-
"""把「想問林醫師」裝進詳細版，並產生送出前比對用的小型知識庫。

    python3 tools/qa/build.py            # 全部 17 個主題
改過詳細版內容後重跑一次即可；重跑不會重複插入。
開放新主題：在 PAGES 加上 slug，worker.js 的 PAGES 也要加。
"""
import importlib, io, json, os, re, sys
TOOLS = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(TOOLS)
sys.path.insert(0, TOOLS)
from voice_faq import extract
from voice_scripts.old_aliases import ALIASES

PAGES = ["mi", "angina", "cath", "af-intro", "af-meds", "anticoag", "af", "svt", "ep",
         "brady", "pacemaker", "bp", "oh", "dm", "lipid", "hf", "gout"]

SECTION = '''<!-- 想問林醫師 begin -->
<section class="ask" id="ask" data-page="{slug}" hidden>
<h2>想問林醫師</h2>
<p>看完還有疑問，可以寫在這裡。我會挑選常見的問題回答，公開在這一頁，讓有同樣困擾的人也看得到；沒辦法逐一回覆，請見諒。</p>
<div class="list"></div>
<div class="sos"><b>這裡不是即時諮詢。</b>胸痛、喘不過氣、單側無力、說話不清、大量出血，請立刻打 119。要不要停藥或改藥，請直接問您的主治醫師。</div>
<form novalidate>
<label for="askq">您的問題</label>
<textarea id="askq" rows="4" maxlength="300" aria-describedby="askh"></textarea>
<p class="hint" id="askh">300 字以內。請不要寫姓名、電話、身分證字號或病歷號。</p>
<div class="hp" aria-hidden="true"><label>網站<input type="text" tabindex="-1" autocomplete="off"></label></div>
<label class="ck"><input type="checkbox"><span>我了解回答是一般衛教，不是個人診療；我的問題經醫師審核、修整後，可能公開在這一頁。</span></label>
<div class="chk" role="alert" hidden></div>
<button class="p">送出問題</button>
<p class="msg" role="status"></p>
</form>
</section>
<script src="../assets/ask/ask.js" defer></script>
<!-- 想問林醫師 end -->

'''
PILL = '<a class="tovoice toask" href="#ask" hidden>想問林醫師</a>'

def read(p): return io.open(p, encoding="utf-8").read()
def write(p, s): io.open(p, "w", encoding="utf-8").write(s)

def kb(slug, s):
    extra = ALIASES.get(slug) or importlib.import_module("voice_scripts." + slug).TOPIC.get("faq_keywords")
    anchors = {re.sub(r"<[^>]+>", "", t): i for i, t in
               re.findall(r'<h2 id="(s\d+)"[^>]*><span class="num">\d+</span>(.*?)</h2>', s)}
    out = []
    for it in extract(slug, extra):
        h = anchors.get(it["src"])
        if not h:
            sys.exit(f"{slug}：找不到「{it['src']}」的錨點")
        if it["src"] == "常見問題":          # 每一題給自己的錨點
            h = "q" + str(1 + sum(1 for o in out if o["h"].startswith("q")))
        out.append({"q": it["q"], "h": h, "k": it["k"], "x": it["kx"]})
    return out

for slug in PAGES:
    p = os.path.join(ROOT, slug, "index.html"); s = read(p)
    s = re.sub(r"<!-- 想問林醫師 begin -->.*?<!-- 想問林醫師 end -->\n*", "", s, flags=re.S)
    s = s.replace(PILL, "")

    # 常見問題的每個 h3 補上錨點
    m = re.search(r'<h2 id="s\d+"[^>]*><span class="num">\d+</span>常見問題</h2>', s)
    end = s.index('<div class="drnote">', m.end())
    n = [0]
    def num(_): n[0] += 1; return f'<h3 id="q{n[0]}">'
    faq = re.sub(r'<h3(?: id="q\d+")?>', num, s[m.end():end])
    s = s[:m.end()] + faq + s[end:]

    # 區塊放在「醫師的話」之後
    i = s.index('<div class="drnote">'); j = s.index("</div>\n", i) + 7
    s = s[:j] + "\n" + SECTION.format(slug=slug) + s[j:].lstrip("\n")
    # 頁首入口，接在「聽語音版」後面
    v = re.search(r'<a class="tovoice" href.*?</a>', s, re.S)
    s = s[:v.end()] + PILL + s[v.end():]
    css = '<link rel="stylesheet" href="../assets/ask/ask.css">'
    if css not in s: s = s.replace("</head>", css + "\n</head>", 1)
    write(p, s)

    k = kb(slug, s)
    faqs = [o for o in k if o["h"].startswith("q")]
    assert len(faqs) == n[0], f"{slug}：問答 {len(faqs)} 則，錨點 {n[0]} 個，對不上"
    write(os.path.join(ROOT, "assets", "ask", f"kb-{slug}.json"), json.dumps(k, ensure_ascii=False, separators=(",", ":")))
    print(f"{slug:10s} 知識庫 {len(k)} 則，常見問題錨點 {n[0]} 個")
