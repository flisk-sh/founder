// The signed-out home page of founder.flisk.si: plain HTML and CSS made here, so it loads fast, reads without JavaScript
// and does not depend on the cabinet bundle (src/app.generated.js). Signed-in people get the cabinet (shell in index.js).
// Every number on the page comes from policy.js, so a promise cannot drift away from what the code does.
import { DEFAULT_CAPS } from './policy.js';

const usd = (n) => '$' + Number(n).toFixed(2).replace(/\.00$/, '');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The first jobs of the offline plan in brain.js (offlineOnboard), as the cabinet shows them while they wait for an answer.
const JOBS = [
  ['Describe your best customers', 'Who they are, when they come, and where they hear about places like yours.', 0.5],
  ['Look at 4 places people compare you with', 'Their prices, what guests praise and complain about, and what makes you different.', 0.5],
  ['Write 3 posts for Facebook and Instagram', 'Only written for you. You read them and post them yourself.', 0.3],
  ['Choose your first prices', 'A simple price list to start with, and why. Nothing is charged.', 0.2],
];
const ALL = JOBS.reduce((a, j) => a + j[2], 0);

const job = ([title, body, cost]) => `<li class="job" data-job data-cost="${cost}">
<div class="job-text"><p class="job-title">${esc(title)}</p><p class="job-body">${esc(body)}</p></div>
<p class="job-cost">up to ${usd(cost)}</p>
<div class="job-act" data-act><button type="button" class="btn yes" data-yes aria-label="Yes, ${esc(title)}">Yes</button><button type="button" class="btn no" data-no aria-label="No, ${esc(title)}">No</button></div>
</li>`;

const LIMITS = [['Assistant', DEFAULT_CAPS.llm], ['Web page', DEFAULT_CAPS.infra], ['Advertising', DEFAULT_CAPS.ads], ['Emails', DEFAULT_CAPS.mail]];
const limit = ([name, cap]) => `<li><span>${name}</span><span class="bar" aria-hidden="true"><i></i></span><span class="lim">${cap ? 'used $0 of ' + usd(cap) : 'off'}</span></li>`;
const GITHUB = 'Sign in with GitHub';

// The background: a ribbon of columns, like the bars of a monthly spend chart. Plain SVG as a data URL (the page policy allows
// data: images), made here so there is no extra request and nothing to cache. [top, middle, bottom] are the colours of the fade.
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
export const RIBBON_SOFT = ribbon('#c4e5d3', '#e0efe7', '#f3f7f4');
export const RIBBON_DARK = ribbon('#3fbf8e', '#14684b', '#0a3f2e');

const CSS = `
:root{--ink:#14181b;--muted:#4f5a63;--line:#e2e8e4;--soft:#f3f7f4;--accent:#0b6b4a;--accent-ink:#fff;--stop:#b42318;--r:14px}
*{box-sizing:border-box}
html{overflow-x:clip;scroll-behavior:smooth}
body{margin:0;background:#fff;color:var(--ink);font:17px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased;overflow-x:clip}
a{color:inherit}
p{margin:0}
h1,h2,h3{text-wrap:balance;margin:0;font-weight:500;letter-spacing:-.025em;line-height:1.08}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:6px}
.skip{position:absolute;left:12px;top:-60px;background:#fff;padding:8px 14px;border-radius:8px;z-index:20;box-shadow:0 2px 10px #0003}.skip:focus{top:12px}
.wrap{max-width:1120px;margin:0 auto;padding:0 24px}
.btn{font:inherit;font-size:15px;font-weight:600;line-height:1;display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 20px;border-radius:999px;border:1px solid transparent;text-decoration:none;cursor:pointer;color:var(--ink);background:transparent}
.btn.primary{background:var(--accent);color:var(--accent-ink)}
.btn.primary:hover{background:#095a3e}
.btn.quiet{border-color:var(--line);background:#fff}.btn.quiet:hover{border-color:#c5d0ca}
.alert{margin:0 auto 24px;max-width:560px;text-align:left;padding:12px 16px;border-radius:12px;background:#fdf1ef;border:1px solid #f0c7c1;color:#7a1a10;font-size:15px}

/* first screen */
.hero{text-align:center;padding:56px 0 0;background:${RIBBON_LIGHT} center 340px/1800px 700px repeat-x}
.hero h1{font-size:clamp(38px,4.8vw,64px);max-width:12em;margin:0 auto;text-wrap:balance}
.hero .sub{font-size:clamp(18px,1.6vw,21px);color:var(--muted);max-width:33em;margin:20px auto 0;text-wrap:balance}
.cta{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:28px}
.note{font-size:15px;color:var(--muted);max-width:36em;margin:16px auto 0;text-wrap:balance}

/* the sample window */
.stage{margin:44px auto 0;max-width:1020px;padding:28px;border-radius:28px;background:linear-gradient(180deg,#f3f9f5d9 0,#dcebe2e6 100%);backdrop-filter:blur(10px);box-shadow:0 1px 0 #fff inset}
.win{background:#fff;border:1px solid var(--line);border-radius:var(--r);box-shadow:0 30px 60px -30px #0a3a2a66,0 2px 8px #0a3a2a14;text-align:left;max-width:940px;margin:0 auto;overflow:hidden}
.win-top{display:flex;align-items:center;gap:10px;padding:14px 20px;border-bottom:1px solid var(--line);font-size:15px}
.win-top b{font-weight:650}
.tag{font-size:13px;font-weight:600;color:var(--accent);background:#e6f2ec;border-radius:999px;padding:2px 10px;line-height:1.5}
.win-top .sp{flex:1}
.stats{display:grid;grid-template-columns:repeat(3,1fr);border-bottom:1px solid var(--line)}
.stats>div{padding:14px 20px;border-right:1px solid var(--line)}.stats>div:last-child{border-right:0}
.stats small{display:block;font-size:13px;color:var(--muted)}
.stats b{display:block;font-size:22px;font-weight:600;letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1.3}
.stats span{font-size:13px;color:var(--muted)}
.q-head{display:flex;align-items:center;gap:12px;padding:12px 20px;background:var(--soft);border-bottom:1px solid var(--line);font-size:15px;min-height:56px}
.q-head strong{font-weight:650}.q-head .sp{flex:1}
.link{font:inherit;font-size:14px;font-weight:600;color:var(--accent);background:none;border:0;padding:6px 4px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.jobs{list-style:none;margin:0;padding:0}
.job{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 18px;align-items:center;padding:16px 20px;border-bottom:1px solid var(--line)}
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
.job[data-state=done] .state{background:#e6f2ec}
.win-foot{display:flex;gap:10px;align-items:center;padding:12px 20px;border-top:1px solid var(--line);font-size:14px;color:var(--muted);background:#fff}
.proof{padding:40px 0 0;background:#fff}
.proof ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:24px;max-width:940px;margin:0 auto}
.proof b{display:block;font-size:30px;font-weight:500;letter-spacing:-.03em;line-height:1.2}
.proof span{font-size:15px;color:var(--muted)}

/* sections */
section{padding:128px 0 0}
h2{font-size:clamp(30px,3.6vw,46px)}
.lead{font-size:19px;color:var(--muted);max-width:30em;margin-top:18px}
.how{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:72px;align-items:start}
.how-intro{position:sticky;top:96px}
.steps{list-style:none;margin:0;padding:0;counter-reset:s;display:grid;gap:72px}
.steps>li{counter-increment:s;display:grid;gap:12px}
.steps h3{font-size:clamp(24px,2.4vw,30px);display:flex;gap:14px;align-items:baseline}
.steps h3::before{content:counter(s);font-size:15px;font-weight:600;color:var(--accent);background:#e6f2ec;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;flex:none;transform:translateY(-3px)}
.steps p{color:var(--muted);max-width:32em}
.mini{margin-top:12px;border:1px solid var(--line);border-radius:var(--r);background:#fff;box-shadow:0 18px 40px -24px #0a3a2a40;overflow:hidden}
.mini .jobs .job{border-bottom:0}
.say{padding:18px 20px;display:grid;gap:14px}
.say div{border:1px solid var(--line);border-radius:10px;padding:12px 14px;font-size:16px;background:#fff;min-height:48px}
.say .btn{justify-self:start;min-height:40px}
.good{padding:0 20px 16px;font-size:14px;color:var(--muted)}
.good b{color:var(--ink)}
.log{list-style:none;margin:0;padding:12px 20px 16px;border-top:1px solid var(--line);display:grid;gap:6px;font-size:14px;color:var(--muted)}
.log li{display:flex;gap:12px}.log b{color:var(--ink);font-weight:600;min-width:104px}

.controls{margin-top:128px;background:${RIBBON_SOFT} center bottom/1800px 320px repeat-x,var(--soft);padding:120px 0 200px}
.controls h2{max-width:12em}
.bento{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:20px;margin-top:56px}
.cell{background:#fff;border:1px solid var(--line);border-radius:20px;padding:32px}
.cell h3{font-size:26px}
.cell>p{color:var(--muted);margin-top:10px;max-width:28em}
.cell.big{grid-row:span 2;display:flex;flex-direction:column}
.limits{list-style:none;margin:40px 0 0;padding:0;display:grid;gap:0}
.limits li{display:grid;grid-template-columns:110px 1fr 128px;gap:16px;align-items:center;padding:22px 0;border-top:1px solid var(--line);font-size:15px}
.limits .lim{text-align:right;color:var(--muted);font-variant-numeric:tabular-nums}
.bar{height:6px;border-radius:99px;background:#e6ece8;display:block;overflow:hidden}.bar i{display:block;height:100%;width:0}
.stop{margin-top:22px;display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.btn.stopbtn{background:var(--stop);color:#fff;min-height:40px;font-size:14px;cursor:default}
.stop span{font-size:14px;color:var(--muted)}
.cell .log{padding:0;border:0;margin-top:20px}

.today{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:72px;align-items:start}
.today ul{list-style:none;margin:0;padding:0;display:grid;gap:0}
.today li{padding:18px 0;border-top:1px solid var(--line);color:var(--muted)}
.today li:last-child{border-bottom:1px solid var(--line)}
.today li b{color:var(--ink);font-weight:600}

.final{padding:128px 0 112px}
.final .panel{text-align:center;border-radius:28px;padding:96px 24px 220px;color:#fff;background:${RIBBON_DARK} center bottom/1800px 360px repeat-x,#0a3f2e}
.final h2{max-width:12em;margin:0 auto}
.final .lead{margin:18px auto 0;color:#d4e8de}
.final .cta{margin-top:32px}
.final .btn.primary{background:#fff;color:var(--accent)}.final .btn.primary:hover{background:#e6f2ec}
.final .note{color:#bcd6ca}
.final :focus-visible{outline-color:#fff}

/* phone and tablet */
@media (max-width:900px){
 section{padding-top:88px}.controls{margin-top:88px;padding:80px 0}
 .how,.today{grid-template-columns:1fr;gap:40px}.how-intro{position:static}
 .bento{grid-template-columns:1fr}.cell.big{grid-row:auto}.cell{padding:24px}
 .final{padding:88px 0 72px}.final .panel{padding:64px 20px 160px;border-radius:22px;background-size:1400px 280px,auto}
 .hero{background-size:1400px 480px;background-position:center 560px}
}
@media (max-width:640px){
 .wrap{padding:0 20px}
 .hero{padding-top:40px}.stage{margin-top:32px;padding:12px;border-radius:20px}
 .stats{grid-template-columns:1fr 1fr}.stats>div:nth-child(2){border-right:0}.stats>div:nth-child(3){display:none}
 .job{grid-template-columns:auto minmax(0,1fr);row-gap:10px}.job-text{grid-column:1/-1}
 .job-act{grid-column:1;grid-row:2;min-width:0;justify-content:flex-start}.job-cost{grid-column:2;grid-row:2;justify-self:end}
 .win-top .sp,.win-top .url{display:none}
 .q-head{flex-wrap:wrap;gap:4px 12px}
 .proof ul{grid-template-columns:1fr;gap:16px;text-align:left}
 .proof b{font-size:26px}
 .limits li{grid-template-columns:84px 1fr;row-gap:2px}.limits .lim{grid-column:1/-1;text-align:left}
 .cta .btn{flex:1 1 100%}
}
@media (prefers-reduced-motion:no-preference){
 .win{animation:rise .8s cubic-bezier(.2,.7,.2,1) both}
 @keyframes rise{from{opacity:0;transform:translateY(40px)}to{opacity:1;transform:none}}
 .job,.btn{transition:background-color .15s,border-color .15s}
}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`;

export const HOME_JS = `(function(){
  var money=function(n){return '$'+n.toFixed(2).replace(/\\.00$/,'')};
  document.documentElement.className+=' js';
  [].forEach.call(document.querySelectorAll('[data-demo]'),function(box){
    var jobs=[].slice.call(box.querySelectorAll('[data-job]')),count=box.querySelector('[data-count]'),all=box.querySelector('[data-all]'),reset=box.querySelector('[data-reset]');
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
    box.addEventListener('click',function(e){
      var t=e.target.closest('button');if(!t)return;var j=t.closest('[data-job]');
      if(t.hasAttribute('data-yes')&&j)answer(j,'yes');
      else if(t.hasAttribute('data-no')&&j)answer(j,'no');
      else if(t===all){batch=true;waiting().forEach(function(x){answer(x,'yes')});batch=false;var l=box.querySelector('[data-state]');if(l)l.querySelector('.state').focus()}
      else if(t===reset){jobs.forEach(function(x){delete x.dataset.state;x.querySelector('[data-act]').innerHTML=x.__act});render();var f=box.querySelector('[data-yes]');if(f)f.focus()}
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

const FAV = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='#0b6b4a'/><text x='16' y='23' font-family='system-ui,sans-serif' font-size='20' font-weight='700' text-anchor='middle' fill='#ffffff'>F</text></svg>";
const TITLE = 'Founder: a helper that always asks first';
const DESC = 'For cafés, restaurants and small shops. It suggests jobs and shows what each one costs. It does only the jobs you say yes to, within a monthly limit you set, and one STOP button halts it.';

export function homeHtml({ signinFailed = false } = {}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><script defer data-domain="founder.flisk.si" src="https://flisk.sh/a.js"></script>
<title>${esc(TITLE)}</title><meta name="description" content="${esc(DESC)}"><meta name="theme-color" content="#ffffff"><link rel="canonical" href="https://founder.flisk.si/">
<meta property="og:type" content="website"><meta property="og:site_name" content="Founder"><meta property="og:title" content="${esc(TITLE)}"><meta property="og:description" content="${esc(DESC)}"><meta property="og:url" content="https://founder.flisk.si/">
<meta name="robots" content="index, follow"><link rel="icon" href="data:image/svg+xml,${encodeURIComponent(FAV)}"><link rel="service-desc" type="application/openapi+json" href="/openapi.json">
<style>${CSS}</style><noscript><style>[data-demo] button{pointer-events:none}</style></noscript></head><body>
<script src="https://flisk.si/assets/bar.js" data-product="Founder" data-icon="founder" data-accent="#0b6b4a" data-siblings="Grow,Chat,Fleet" defer></script>
<a class="skip" href="#main">Skip to content</a>
<main id="main">
<div class="hero"><div class="wrap">
${signinFailed ? '<p class="alert" role="alert"><b>Sign-in did not finish.</b> GitHub sent you back without a session, so nothing was changed. Press Sign in with GitHub to start again.</p>' : ''}
<h1>A helper that always asks first</h1>
<p class="sub">Tell it about your café, restaurant or shop. It suggests jobs and shows the price of each. It does only the ones you say yes to.</p>
<div class="cta"><a class="btn primary" href="/auth/start">${GITHUB}</a><a class="btn quiet" href="#how">See how it works</a></div>
<p class="note">Free to try. For now you sign in with a free GitHub account. Email sign-in is coming soon.</p>
<div class="stage"><div class="win" data-demo role="group" aria-label="A sample job list for a pizzeria. Nothing here is sent or paid.">
<div class="win-top"><b>Mario's Pizza</b><span class="tag">Sample</span><span class="sp"></span><span class="url">A family pizzeria near the train station</span></div>
<div class="stats"><div><small>Your goal</small><b>Customers</b><span>each week</span></div><div><small>Spent this month</small><b>$0</b><span>limit ${usd(Object.values(DEFAULT_CAPS).reduce((a, c) => a + c, 0))}</span></div><div><small>Jobs done</small><b>0</b><span>of ${JOBS.length}</span></div></div>
<div class="q-head"><strong data-count aria-live="polite">${JOBS.length} jobs need your answer</strong><span class="sp"></span><button type="button" class="link" data-all>Yes to all (spend up to ${usd(ALL)})</button></div>
<ul class="jobs">${JOBS.map((j) => job(j)).join('\n')}</ul>
<div class="win-foot"><span>A sample. Press Yes or No to try it. Nothing is sent or paid.</span><span class="sp" style="flex:1"></span><button type="button" class="link" data-reset hidden>Start again</button></div>
</div></div>
</div></div>
<div class="proof"><div class="wrap"><ul>
<li><b>${usd(DEFAULT_CAPS.llm)} a month</b><span>The starting limit for the assistant. You can change it.</span></li>
<li><b>${usd(DEFAULT_CAPS.ads)}</b><span>Advertising and emails start switched off.</span></li>
<li><b>One STOP</b><span>One button stops every job you said yes to.</span></li>
</ul></div></div>

<section id="how"><div class="wrap how">
<div class="how-intro"><h2>How a job goes</h2><p class="lead">Four short steps. You are in charge of each one.</p></div>
<ol class="steps">
<li><h3>Say what you run</h3><p>One sentence is enough, like “a family pizzeria near the train station”. You get a short plan, a simple web page and the first jobs.</p>
<div class="mini say"><div>A family pizzeria near the train station</div><span class="btn quiet" aria-hidden="true">Make my plan</span></div></li>
<li><h3>See the jobs and the price</h3><p>Each job says what it will do and the most it can cost. Nothing has started yet.</p>
<div class="mini" data-demo><ul class="jobs">${job(JOBS[2])}</ul></div></li>
<li><h3>Say yes or no</h3><p>Nothing is done, paid, sent or put online until you say yes. A yes covers that one job, once.</p>
<div class="mini" data-demo><ul class="jobs">${job(JOBS[3])}</ul></div></li>
<li><h3>See what happened</h3><p>The job tells you what it really checked. Everything is kept in a list you can read.</p>
<div class="mini"><ul class="jobs"><li class="job" data-state="done"><div class="job-text"><p class="job-title">Write 3 posts for Facebook and Instagram</p></div><p class="job-cost">up to $0.30</p><div class="job-act"><span class="state">Done</span></div></li></ul>
<p class="good"><b>Good to know:</b> Written by the assistant. It cannot look things up online, so please check names, prices and numbers yourself.</p>
<ul class="log"><li><b>You said yes</b><span>Write 3 posts for Facebook and Instagram</span></li><li><b>Done</b><span>Write 3 posts for Facebook and Instagram</span></li></ul></div></li>
</ol></div></section>

<div class="controls"><div class="wrap">
<h2>You hold the controls</h2>
<div class="bento">
<div class="cell big"><h3>A monthly limit</h3><p>You set how much it may spend each month. A job that would go over the limit cannot start. A limit of 0 means never.</p>
<ul class="limits">${LIMITS.map((l) => limit(l)).join('')}</ul></div>
<div class="cell"><h3>One STOP button</h3><p>It stops the jobs you said yes to and frees their money. Nothing new starts until you start again.</p>
<div class="stop"><span class="btn stopbtn" aria-hidden="true">STOP everything</span></div></div>
<div class="cell"><h3>A list of everything</h3><p>Every yes, no and result is written down. You can download all of it as a file, or delete it for good.</p>
<ul class="log"><li><b>You said yes</b><span>Choose your first prices</span></li><li><b>You said no</b><span>Describe your best customers</span></li><li><b>Done</b><span>Choose your first prices</span></li></ul></div>
</div></div></div>

<section><div class="wrap today">
<div><h2>What to expect today</h2><p class="lead">It is early. Here is what works and what does not yet.</p></div>
<ul>
<li><b>It writes.</b> Plans, posts, price lists and answers, in plain words. You read them and use them yourself.</li>
<li><b>It makes a simple web page.</b> It goes online only when you say yes, with a form for people to leave their email.</li>
<li><b>It cannot look things up online.</b> Check names, prices and numbers yourself.</li>
<li><b>Not yet:</b> sending email, taking payments, running ads and building apps. It never posts or emails on its own.</li>
</ul></div></section>

<section class="final"><div class="wrap"><div class="panel">
<h2>Try it with your own business</h2>
<p class="lead">Free to try. Sign in with a free GitHub account, say what you run, and decide what happens next.</p>
<div class="cta"><a class="btn primary" href="/auth/start">${GITHUB}</a></div>
<p class="note">Signing in with email is coming soon.</p>
</div></div></section>
</main>
<script src="${HOME_JS_PATH}" defer></script>
<script src="https://flisk.si/assets/footer.js" defer></script>
</body></html>`;
}
