#!/usr/bin/env node
/* 영문판(en/index.html) 만들기. Node.js 만 있으면 됩니다(설치할 것 없음).

   실행: node tools/build-en.js

   index.html(한글판)을 읽어서
   1) data-i="이름" 이 붙은 글자를 index.html 안의 EN 영어 문구로 바꾸고
   2) 제목·설명·대표 주소·공유 정보를 영어로 바꾸고
   3) 파일 주소를 한 단계 위(../)로 고쳐서
   en/index.html 로 저장한다. 번역이 빠진 곳이 있으면 저장하지 않고 알려 준다. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const P = (f) => path.join(path.resolve(__dirname, ".."), f);
const SITE = "https://skadnrwhd-web.github.io/arcade/";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* 정확히 한 번 나오는 글자만 바꾼다. 원본 모양이 달라졌으면 조용히 넘어가지 않고 멈춘다 */
function swap(html, from, to) {
  const n = html.split(from).length - 1;
  if (n !== 1) throw new Error("바꿀 자리를 정확히 하나 찾지 못했습니다(" + n + "개): " + from.slice(0, 80));
  return html.replace(from, () => to);
}

/* index.html 안의 var EN={...} 를 꺼낸다 */
function readEN(html) {
  const a = html.indexOf("var EN={"), b = html.indexOf("};", a);
  if (a < 0 || b < 0) throw new Error("index.html 에서 EN 문구를 못 찾았습니다.");
  return vm.runInNewContext("(" + html.slice(a + 7, b + 1) + ")");
}

function build() {
  let h = fs.readFileSync(P("index.html"), "utf8").replace(/\r\n/g, "\n");
  const EN = readEN(h), missing = [];
  const cut = h.indexOf("var EN={"), at = h.lastIndexOf("<script>", cut);   // 화면 부분(at 앞)과 스크립트 부분(at 뒤)
  let body = h.slice(0, at), script = h.slice(at);

  /* 1) 글자 번역 */
  body = body.replace(/(<(\w+)\b[^>]*\bdata-i="([^"]+)"[^>]*>)([^<]*)(<\/\2>)/g, (m, open, tag, key, text, close) => {
    if (EN[key] == null) { missing.push(key); return m; }
    return open + esc(EN[key]) + close;
  });
  if (missing.length) throw new Error("영어 문구가 없는 이름: " + [...new Set(missing)].join(", "));

  /* 2) 태그 속성에 든 한글 */
  for (const [ko, en] of [
    ['title="오늘 방문자 수"', 'title="Visitors today"'],
    ['aria-label="새로고침" title="새로고침"', 'aria-label="Refresh" title="Refresh"'],
    ['aria-label="게임 분류"', 'aria-label="Game categories"'],
    ['placeholder="게임 이름으로 검색" aria-label="게임 검색"', 'placeholder="Search games" aria-label="Search games"'],
    ['aria-label="게임 정렬"', 'aria-label="Sort games"'],
    ['aria-label="장르 필터"', 'aria-label="Genre filter"'],
    ['title="신고"', 'title="Report"'],
    ['<span class="rt" id="pRepT"> 신고</span>', '<span class="rt" id="pRepT"> Report</span>'],
    ['↻ 새로고침</button>', '↻ Refresh</button>'],
  ]) body = swap(body, ko, en);
  body = body.split('title="도전장 보내기"').join('title="Send a challenge"');

  /* 3) 머리 정보: 언어·제목·설명·대표 주소 */
  const title = "UJ ARCADE | Free browser games made with AI";
  const desc = "Free browser games you can play right away. No install, no login. A collection built together with AI.";
  body = swap(body, '<html lang="ko">', '<html lang="en">\n<!-- 자동으로 만든 파일입니다. 직접 고치지 말고 index.html 을 고친 뒤 node tools/build-en.js 를 실행하세요. -->');
  body = body.replace(/<title>[^<]*<\/title>/, "<title>" + title + "</title>")
    .replace(/(<meta name="description" content=")[^"]*/, "$1" + desc)
    .replace(/(<meta property="og:title" content=")[^"]*/, "$1" + title)
    .replace(/(<meta property="og:description" content=")[^"]*/, "$1" + desc);
  body = swap(body, '<meta property="og:url" content="' + SITE + '">', '<meta property="og:url" content="' + SITE + 'en/">');
  body = swap(body, '<link rel="canonical" href="' + SITE + '">', '<link rel="canonical" href="' + SITE + 'en/">');

  /* 4) 검색용 목록(JSON-LD): 게임 이름은 영문 카드의 제목을 쓴다 */
  const names = {};
  for (const m of body.matchAll(/<a class="game[^"]*" href="([^"]+)" data-play="[^"]+"[\s\S]*?<h3[^>]*>([^<]*)<\/h3>/g))
    names[new URL(m[1], SITE).href] = m[2].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  body = body.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (m, o, json, c) => {
    const d = JSON.parse(json);
    d["@graph"].forEach((g) => {
      if (g["@type"] === "WebSite") { g["@id"] = SITE + "en/#site"; g.url = SITE + "en/"; g.inLanguage = "en"; g.description = desc; }
      if (g["@type"] === "ItemList") { g.name = "UJ ARCADE games"; g.itemListElement.forEach((x) => { if (names[x.url]) x.name = names[x.url]; }); }
    });
    return o + JSON.stringify(d) + c;
  });

  /* 5) 언어 링크와 파일 주소 */
  body = swap(body, '<a href="./" data-lang="ko" hreflang="ko" lang="ko" aria-label="한국어" aria-current="true">', '<a href="../" data-lang="ko" hreflang="ko" lang="ko" aria-label="한국어">');
  body = swap(body, '<a href="en/" data-lang="en" hreflang="en" lang="en" aria-label="English">', '<a href="./" data-lang="en" hreflang="en" lang="en" aria-label="English" aria-current="true">');
  body = body.replace(/<div class="lang-tip"[\s\S]*?<\/div>\n*/, "");          // 영문 안내 띠는 한글판에만 필요하다
  body = body.replace(/\bhref="(games\/|icons\/|manifest\.webmanifest|favicon\.ico)/g, 'href="../$1');
  script = swap(script, '<script src="rank.js">', '<script src="../rank.js">');
  script = swap(script, '<script src="install.js">', '<script src="../install.js">');
  script = swap(script, 'serviceWorker.register("sw.js")', 'serviceWorker.register("../sw.js")');

  /* 6) 화면에 한글이 남았는지 마지막 점검(주석·검색용 스타일 제외) */
  const left = body.replace(/<!--[\s\S]*?-->|<style>[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, "").replace(/aria-label="한국어"/g, "").match(/[^\n<>"]*[가-힣][^\n<>"]*/g);
  if (left) throw new Error("영문판에 한글이 남아 있습니다: " + left.slice(0, 10).join(" / "));
  return body + script;
}
function write() { fs.mkdirSync(P("en"), { recursive: true }); fs.writeFileSync(P("en/index.html"), build()); }
function isFresh() { try { return fs.readFileSync(P("en/index.html"), "utf8").replace(/\r\n/g, "\n") === build(); } catch (e) { console.log("  " + e.message); return false; } }

module.exports = { build, write, isFresh };
if (require.main === module) {
  try { write(); console.log("영문판을 만들었습니다: en/index.html"); }
  catch (e) { console.error("영문판을 만들지 못했습니다.\n" + e.message); process.exit(1); }
}
