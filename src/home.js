// The signed-out home page of founder.flisk.si: plain HTML and CSS made here, so it loads fast, reads without JavaScript
// and does not depend on the cabinet bundle (src/app.generated.js). Signed-in people get the cabinet (shell in index.js).
// Every number on the page comes from policy.js, so a promise cannot drift away from what the code does.
import { DEFAULT_CAPS, PUBLISH_KIND } from './policy.js';
import { offlineOnboard } from './brain.js';

const usd = (n) => '$' + Number(n).toFixed(2).replace(/\.00$/, '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const SAMPLE_IDEA = 'A family pizzeria near the train station';
// The plan the product itself drafts when no model is reachable (offlineOnboard in brain.js): the page shows it as it is, so the
// sample cannot drift from the real result. The "put your page online" job is left out; the page says the web page is a draft.
const PLAN = offlineOnboard(SAMPLE_IDEA);
const JOBS = PLAN.tasks.filter((t) => t.kind !== PUBLISH_KIND).map((t) => [t.title, t.body, t.cost_usd]);
const ALL = JOBS.reduce((a, j) => a + j[2], 0);
const CAP_TOTAL = Object.values(DEFAULT_CAPS).reduce((a, c) => a + c, 0);
const job = ([title, body, cost]) => `<li class="job" data-job data-cost="${cost}">
<div class="job-text"><p class="job-title">${esc(title)}</p><p class="job-body">${esc(body)}</p></div>
<p class="job-cost">up to ${usd(cost)}</p>
<div class="job-act" data-act><button type="button" class="btn yes" data-yes aria-label="Yes, ${esc(title)}">Yes</button><button type="button" class="btn no" data-no aria-label="No, ${esc(title)}">No</button></div>
</li>`;

const GITHUB = 'Sign in with GitHub';

// The background: a ribbon of columns, like the bars of a monthly spend chart. Plain SVG as a data URL (the page policy
// allows data: images), made here so there is no extra request and nothing to cache. [top, middle, bottom] fade the columns.
const ribbon = (top, mid, bottom) => {
  let bars = '';
  for (let i = 0; i < 72; i++) {
    const h = Math.round(165 + 85 * Math.sin(i * 0.28) + 50 * Math.sin(i * 0.11 + 1.3) + 22 * Math.sin(i * 0.9));
    bars += `<rect x="${i * 25 + 3}" y="${400 - h}" width="19" height="${h}" rx="3"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="400" viewBox="0 0 1800 400"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><g fill="url(#g)">${bars}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};
export const RIBBON_LIGHT = ribbon('#8fd3b0', '#d3ecdf', '#ffffff');
export const RIBBON_DARK = ribbon('#3fbf8e', '#14684b', '#07120e');

const CSS = `
:root{--ink:#111513;--muted:#58635d;--line:#e4e9e6;--soft:#f4f7f5;--accent:#0b6b4a;--stop:#b42318;--r:16px;--dark:#07120e}
*{box-sizing:border-box}
html{overflow-x:clip;scroll-behavior:smooth}
body{margin:0;background:#fff;color:var(--ink);font:17px/1.5 "Flisk Sans",-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text",ui-sans-serif,system-ui,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;overflow-x:clip}
p{margin:0}
h1,h2{margin:0;font-weight:450;letter-spacing:-.016em;line-height:1.03;text-wrap:balance}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:8px}
.skip{position:absolute;left:12px;top:-60px;background:#fff;padding:8px 14px;border-radius:8px;z-index:20;box-shadow:0 2px 10px #0003}.skip:focus{top:12px}
.wrap{max-width:1120px;margin:0 auto;padding:0 24px}
.btn{font:inherit;font-size:16px;font-weight:600;line-height:1;display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 26px;border-radius:999px;border:1px solid transparent;text-decoration:none;cursor:pointer;color:var(--ink);background:transparent}
.btn.primary{background:var(--accent);color:#fff}.btn.primary:hover{background:#095a3e}
.alert{margin:0 auto 24px;max-width:560px;text-align:left;padding:12px 16px;border-radius:12px;background:#fdf1ef;border:1px solid #f0c7c1;color:#7a1a10;font-size:15px}

/* first screen */
.hero{text-align:center;padding:72px 0 0;background:${RIBBON_LIGHT} center 420px/1800px 700px repeat-x}
.hero h1{font-size:clamp(46px,8vw,112px);max-width:9.5em;margin:0 auto}
.hero .sub{font-size:clamp(19px,2vw,26px);color:var(--muted);letter-spacing:-.015em;max-width:24em;margin:24px auto 0;text-wrap:balance}
.cta{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:32px}
.note{font-size:15px;color:var(--muted);margin-top:16px}

/* the sample window, like a Mac window */
.stage{margin:64px auto 0;max-width:1040px;padding:32px;border-radius:32px;background:linear-gradient(180deg,#f3f9f5d9 0,#dcebe2e6 100%);backdrop-filter:blur(10px);box-shadow:0 1px 0 #fff inset}
.win{background:#fff;border:1px solid #0000001a;border-radius:14px;box-shadow:0 40px 80px -30px #0a3a2a80,0 2px 10px #0a3a2a1f;text-align:left;max-width:900px;margin:0 auto;overflow:hidden;min-height:620px;display:flex;flex-direction:column}
.bar-top{display:grid;grid-template-columns:72px 1fr 72px;align-items:center;padding:14px 18px;background:linear-gradient(#fbfbfb,#f1f2f1);border-bottom:1px solid var(--line);font-size:14px}
.dots{display:flex;gap:8px}.dots i{width:12px;height:12px;border-radius:50%;display:block;background:#ff5f57}.dots i:nth-child(2){background:#febc2e}.dots i:nth-child(3){background:#28c840}
.bar-top b{text-align:center;font-weight:600;font-size:14px;color:#3b4540}
.tag{font-size:12px;font-weight:600;color:var(--accent);background:#e6f2ec;border-radius:999px;padding:2px 9px;margin-left:8px;vertical-align:1px}
.win[data-step=ask] [data-plan],.win[data-step=plan] [data-ask]{display:none}
.ask{flex:1;display:grid;align-content:start;justify-items:center;gap:24px;padding:72px 24px 40px;text-align:center}
.field{min-width:min(560px,100%);border:1px solid #cfd8d3;border-radius:14px;padding:18px 22px;font-size:22px;letter-spacing:-.02em;background:#fff;box-shadow:0 1px 2px #0001 inset;text-align:left}
.field::after{content:"";display:inline-block;width:2px;height:1.1em;background:var(--accent);margin-left:2px;vertical-align:-.18em}
.ask .btn{justify-self:center}
.plan-text{padding:20px 22px 18px;border-bottom:1px solid var(--line)}.plan-text small{display:block;font-size:13px;color:var(--muted)}.plan-text p{font-size:18px;letter-spacing:-.015em;line-height:1.45;margin-top:4px;max-width:34em}
.stats{display:grid;grid-template-columns:repeat(3,1fr);border-bottom:1px solid var(--line)}
.stats>div{padding:14px 22px;border-right:1px solid var(--line)}.stats>div:last-child{border-right:0}
.stats small{display:block;font-size:13px;color:var(--muted)}
.stats b{display:block;font-size:21px;font-weight:600;letter-spacing:-.02em;line-height:1.35}
.q-head{display:flex;align-items:center;gap:12px;padding:12px 22px;background:var(--soft);border-bottom:1px solid var(--line);font-size:15px;min-height:54px}
.q-head strong{font-weight:600}.q-head .sp{flex:1}
.link{font:inherit;font-size:14px;font-weight:600;color:var(--accent);background:none;border:0;padding:6px 4px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.jobs{list-style:none;margin:0;padding:0}
.job{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 18px;align-items:center;padding:16px 22px;border-bottom:1px solid var(--line)}
.job:last-child{border-bottom:0}
.job-title{font-weight:600;font-size:16px;line-height:1.35}
.job-body{font-size:14px;color:var(--muted);line-height:1.5;margin-top:2px}
.job-cost{font-size:14px;color:var(--muted);white-space:nowrap;font-variant-numeric:tabular-nums}
.job-act{display:flex;gap:8px;min-width:132px;justify-content:flex-end}
.job .btn{min-height:36px;padding:0 16px;font-size:14px}
.btn.yes{background:var(--accent);color:#fff}.btn.yes:hover{background:#095a3e}
.btn.no{border-color:var(--line);background:#fff}.btn.no:hover{border-color:#c5d0ca}
.state{font-size:14px;font-weight:600;padding:4px 12px;border-radius:999px;background:#e6f2ec;color:var(--accent);white-space:nowrap}
.job[data-state=no] .state{background:#eef0f1;color:#4f5a63}
.job[data-state=no] .job-title{color:var(--muted);text-decoration:line-through}
.win-foot{margin-top:auto;display:flex;gap:10px;align-items:center;padding:12px 22px;border-top:1px solid var(--line);font-size:14px;color:var(--muted)}
.win-foot .sp{flex:1}

/* three short lines on dark */
.dark{margin-top:140px;background:${RIBBON_DARK} center bottom/1800px 380px repeat-x,var(--dark);color:#fff;padding:120px 0 340px}
.line{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:32px;align-items:center;padding:44px 0;border-top:1px solid #ffffff24}
.line:first-child{border-top:0}
.line h2{font-size:clamp(38px,6vw,88px)}
.vis{display:flex;gap:10px;align-items:center;min-width:240px;justify-content:flex-end}
.vis .btn{min-height:44px}
.vis .yes{background:var(--accent);color:#fff}.vis .no{border-color:#ffffff40;color:#fff;background:transparent}
.meter{display:grid;gap:8px;width:260px;font-size:15px;color:#c3d3ca;font-variant-numeric:tabular-nums}
.meter i{display:block;height:8px;border-radius:99px;background:#ffffff26}
.stopbtn{background:var(--stop);color:#fff;cursor:default}
.end{text-align:center;padding-top:150px}
.end h2{font-size:clamp(40px,6vw,88px)}
.end .btn.primary{background:#fff;color:var(--accent)}.end .btn.primary:hover{background:#e6f2ec}
.end :focus-visible{outline-color:#fff}
.small{font-size:14px;color:#a9bdb2;max-width:36em;margin:22px auto 0}

@media (max-width:900px){
 .dark{margin-top:96px;padding:80px 0 260px}.line{grid-template-columns:1fr;gap:20px;padding:32px 0}.vis{justify-content:flex-start;min-width:0}
 .end{padding-top:96px}.hero{background-size:1400px 520px;background-position:center 560px}
}
@media (max-width:640px){
 .wrap{padding:0 20px}
 .hero{padding-top:44px}.stage{margin-top:40px;padding:12px;border-radius:22px}
 .win{min-height:0}
 .bar-top{grid-template-columns:56px 1fr 0}
 .stats{grid-template-columns:1fr 1fr}.stats>div:nth-child(2){border-right:0}.stats>div:nth-child(3){display:none}
 .job{grid-template-columns:auto minmax(0,1fr);row-gap:10px}.job-text{grid-column:1/-1}
 .job-act{grid-column:1;grid-row:2;min-width:0;justify-content:flex-start}.job-cost{grid-column:2;grid-row:2;justify-self:end}
 .q-head{flex-wrap:wrap;gap:4px 12px}
 .ask{padding:32px 12px}.field{font-size:18px;padding:14px 16px}
 .cta .btn{flex:1 1 100%}
 .meter{width:100%}
}
@media (prefers-reduced-motion:no-preference){
 .win{animation:rise .8s cubic-bezier(.2,.7,.2,1) both}
 @keyframes rise{from{opacity:0;transform:translateY(40px)}to{opacity:1;transform:none}}
 .win [data-plan]{animation:fade .45s ease both}
 @keyframes fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
 .job,.btn{transition:background-color .15s,border-color .15s}
}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`;

export const HOME_JS = `(function(){
  var money=function(n){return '$'+n.toFixed(2).replace(/\\.00$/,'')};
  document.documentElement.className+=' js';
  [].forEach.call(document.querySelectorAll('[data-demo]'),function(box){
    var jobs=[].slice.call(box.querySelectorAll('[data-job]')),count=box.querySelector('[data-count]'),all=box.querySelector('[data-all]'),reset=box.querySelector('[data-reset]'),make=box.querySelector('[data-make]');
    var waiting=function(){return jobs.filter(function(j){return !j.dataset.state})};
    var render=function(){
      var w=waiting(),n=w.length,sum=w.reduce(function(a,j){return a+Number(j.dataset.cost)},0);
      if(count)count.textContent=n?n+(n===1?' job needs':' jobs need')+' your answer':'Nothing needs your answer';
      if(all){all.hidden=n<2;all.textContent='Yes to all (spend up to '+money(sum)+')'}
      if(reset)reset.hidden=n===jobs.length;
    };
    var batch=false;var answer=function(j,s){
      j.dataset.state=s;
      var a=j.querySelector('[data-act]');
      a.innerHTML='';var b=document.createElement('span');b.className='state';b.textContent=s==='yes'?'You said yes':'You said no';b.tabIndex=-1;a.appendChild(b);if(!batch)b.focus();
      render();
    };
    if(make)box.dataset.step='ask';
    box.addEventListener('click',function(e){
      var t=e.target.closest('button');if(!t)return;var j=t.closest('[data-job]');
      if(t===make){box.dataset.step='plan';var f=box.querySelector('[data-yes]');if(f)f.focus({preventScroll:true})}
      else if(t.hasAttribute('data-yes')&&j)answer(j,'yes');
      else if(t.hasAttribute('data-no')&&j)answer(j,'no');
      else if(t===all){batch=true;waiting().forEach(function(x){answer(x,'yes')});batch=false;var l=box.querySelector('[data-state]');if(l)l.querySelector('.state').focus()}
      else if(t===reset){jobs.forEach(function(x){delete x.dataset.state;x.querySelector('[data-act]').innerHTML=x.__act});render();var f2=box.querySelector('[data-yes]');if(f2)f2.focus()}
    });
    jobs.forEach(function(j){j.__act=j.querySelector('[data-act]').innerHTML});
    render();
  });
})();`;

// A short content hash for the script's file name, so it can be cached for a year and changes when the script does.
const hash = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
export const HOME_JS_PATH = `/_home/home.${hash(HOME_JS)}.js`;
export const homeAsset = (path) => path === HOME_JS_PATH
  ? new Response(HOME_JS, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=31536000, immutable' } }) : null;

const TITLE = 'Flisk Founder: your company, in one click';
const DESC = 'Say what you run. Founder drafts a plan, a web page and your first jobs. It does only the jobs you say yes to, within a monthly limit, and one STOP button halts it.';

export function homeHtml({ signinFailed = false } = {}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script defer data-domain="founder.flisk.si" src="https://flisk.sh/a.js"></script>
<title>${esc(TITLE)}</title><meta name="description" content="${esc(DESC)}"><meta name="theme-color" content="#ffffff"><link rel="canonical" href="https://founder.flisk.si/">
<meta property="og:type" content="website"><meta property="og:site_name" content="Founder"><meta property="og:title" content="${esc(TITLE)}"><meta property="og:description" content="${esc(DESC)}"><meta property="og:url" content="https://founder.flisk.si/"><meta property="og:image" content="https://founder.flisk.si/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="robots" content="index, follow"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="service-desc" type="application/openapi+json" href="/openapi.json"><link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=2">
<style>${CSS}</style><noscript><style>.win[data-step] [data-plan]{display:block!important}.win[data-step] [data-ask],[data-demo] button{display:none!important}</style></noscript></head><body>
<script src="https://flisk.si/assets/bar.js" data-product="Founder" data-icon="founder" data-accent="#0b6b4a" data-siblings="Grow,Chat,Fleet" defer></script>
<a class="skip" href="#main">Skip to content</a>
<main id="main">
<div class="hero"><div class="wrap">
${signinFailed ? '<p class="alert" role="alert"><b>Sign-in did not finish.</b> GitHub sent you back without a session, so nothing was changed. Press Sign in with GitHub to start again.</p>' : ''}
<h1>Your company, in one click</h1>
<p class="sub">Say what you run. Get a plan, a web page and your first jobs.</p>
<div class="cta"><a class="btn primary" href="/auth/start">${GITHUB}</a></div>
<p class="note">Free to try. For now you sign in with GitHub.</p>
<div class="stage"><div class="win" data-demo data-step="ask" role="group" aria-label="A sample: a pizzeria asks for a plan and gets its first jobs. Nothing here is sent or paid.">
<div class="bar-top"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><b>Mario's Pizza<span class="tag">Sample</span></b><span></span></div>
<div class="ask" data-ask><div class="field">${esc(SAMPLE_IDEA)}</div><button type="button" class="btn primary" data-flisk-event="sample_plan" data-make>Make my plan</button></div>
<div data-plan>
<div class="plan-text"><small>Your plan</small><p>${esc(PLAN.vision)}</p></div>
<div class="stats"><div><small>Your goal</small><b>${esc(PLAN.north_star)}</b></div><div><small>Web page</small><b>Draft, not online</b></div><div><small>Spent this month</small><b>$0 of ${usd(CAP_TOTAL)}</b></div></div>
<div class="q-head"><strong data-count aria-live="polite">${JOBS.length} jobs need your answer</strong><span class="sp"></span><button type="button" class="link" data-all>Yes to all (spend up to ${usd(ALL)})</button></div>
<ul class="jobs">${JOBS.map((j) => job(j)).join('\n')}</ul>
</div>
<div class="win-foot"><span>A sample. Nothing is sent or paid.</span><span class="sp"></span><button type="button" class="link" data-reset hidden>Start again</button></div>
</div></div>
</div></div>

<section class="dark"><div class="wrap">
<div class="line"><h2>You say yes.</h2><div class="vis" aria-hidden="true"><span class="btn yes">Yes</span><span class="btn no">No</span></div></div>
<div class="line"><h2>You set the limit.</h2><div class="vis"><div class="meter"><span>Assistant: used $0 of ${usd(DEFAULT_CAPS.llm)}</span><i></i></div></div></div>
<div class="line"><h2>You press STOP.</h2><div class="vis" aria-hidden="true"><span class="btn stopbtn">STOP everything</span></div></div>
<div class="end"><h2>Try it.</h2>
<div class="cta"><a class="btn primary" href="/auth/start">${GITHUB}</a></div>
<p class="small">It writes drafts, so check names, prices and numbers yourself. It does not send email, take payments or run ads yet. Sign-in with email is coming soon.</p></div>
</div></section>
</main>
<script src="${HOME_JS_PATH}" defer></script>
<script src="https://flisk.si/assets/footer.js" defer></script>
</body></html>`;
}
