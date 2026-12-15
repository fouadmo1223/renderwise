export const CSS = `
:host { all: initial; }
.rl { --bg:#0e0f12; --panel:#15171c; --panel2:#1b1e25; --line:#262932; --text:#e7e9ee; --muted:#8b90a0; --accent:#7c8cff; --good:#3ecf8e; --warn:#f5a524; --bad:#ff5d6c; --hi:#ff8a5c;
  position: fixed; z-index: 2147483647; font: 13px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--text); }
.rl.light { --bg:#ffffff; --panel:#f5f6f8; --panel2:#eceef2; --line:#e3e5ea; --text:#15171c; --muted:#656b7a; --accent:#4658e8; }
.rl[data-pos="bottom-right"]{ right:16px; bottom:16px } .rl[data-pos="bottom-left"]{ left:16px; bottom:16px }
.rl[data-pos="top-right"]{ right:16px; top:16px } .rl[data-pos="top-left"]{ left:16px; top:16px }
.rl.dragging .pill { cursor:grabbing; box-shadow:0 10px 32px rgba(0,0,0,.5); } .rl.dragging { user-select:none }
*, *::before, *::after { box-sizing: border-box; }
.pill { display:flex; gap:10px; align-items:center; background:var(--bg); border:1px solid var(--line); border-radius:999px; padding:7px 14px; cursor:grab; touch-action:none; user-select:none; box-shadow:0 6px 24px rgba(0,0,0,.35); }
.pill:hover { border-color: var(--accent); }
.alert { color: var(--bad); font-weight:600 }
.dot { width:8px; height:8px; border-radius:50%; background: var(--good); } .dot.paused { background: var(--warn); }
.num { font-variant-numeric: tabular-nums; }
.small { font-size:11px } .spread { display:flex; justify-content:space-between }
.pill.enter { animation: fadein .15s ease-out; }
.card.enter { animation: pop .18s ease-out; }
.body.fade { animation: fadein .14s ease-out; }
@keyframes fadein { from { opacity:0 } to { opacity:1 } }
.bar[hidden] { display:none }
.dd-menu:not([hidden]) { animation: pop .12s ease-out; }
.row, .hb, .prob, .tab, button { transition: background-color .12s, border-color .12s, color .12s; }
.win { width: 600px; max-width: calc(100vw - 32px); height: min(78vh, 720px); display:flex; flex-direction:column; background:var(--bg); border:1px solid var(--line); border-radius:14px; box-shadow:0 16px 48px rgba(0,0,0,.5); overflow:hidden; animation: pop .14s ease-out; }
@keyframes pop { from { opacity:0; transform: translateY(6px) } to { opacity:1; transform:none } }
@media (prefers-reduced-motion: reduce) { .win, .pill, .card, .body, .dd-menu { animation:none !important } }
.hd { display:flex; align-items:center; gap:8px; padding:10px 12px; border-bottom:1px solid var(--line); user-select:none; }
.hd:active { cursor:grabbing } .title { font-weight:700; letter-spacing:.2px; font-size:14px } .sp { flex:1 }
button { font: inherit; color: var(--text); background: var(--panel); border:1px solid var(--line); border-radius:7px; padding:4px 10px; cursor:pointer; }
button:hover { border-color: var(--accent); }
button:focus-visible, .dd-btn:focus-visible, .row:focus-visible, .row-i:focus-visible, .hb:focus-visible { outline:2px solid var(--accent); outline-offset:1px; }
.tabs { display:flex; gap:4px; padding:6px 12px 0; border-bottom:1px solid var(--line); }
.tab { border:none; background:none; border-radius:6px 6px 0 0; padding:7px 12px; color:var(--muted); border-bottom:2px solid transparent; font-weight:600; }
.tab[aria-selected="true"] { color:var(--text); border-bottom-color:var(--accent); }
.count { display:inline-block; min-width:18px; padding:0 5px; border-radius:999px; background:var(--panel2); font-size:11px; text-align:center; color:var(--muted); }
.count.alert { background: color-mix(in srgb, var(--bad) 22%, transparent); color: var(--bad); }
.bar { display:flex; align-items:center; gap:10px; padding:8px 12px; color:var(--muted); }
.body { overflow:auto; padding:6px 12px 14px; flex:1; min-height:120px; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
.body::-webkit-scrollbar { width:8px; height:8px } .body::-webkit-scrollbar-thumb { background:var(--line); border-radius:8px } .body::-webkit-scrollbar-thumb:hover { background:var(--muted) } .body::-webkit-scrollbar-track { background:transparent }

/* Overview */
.hero { display:flex; flex-direction:column; gap:2px; padding:12px 14px; border-radius:12px; margin-top:6px; border:1px solid var(--line); background:var(--panel); }
.hero b { font-size:16px } .hero span { color:var(--muted) }
.hero.bad { border-color: color-mix(in srgb, var(--bad) 55%, var(--line)); background: color-mix(in srgb, var(--bad) 10%, var(--panel)); } .hero.bad b { color: var(--bad) }
.hero.warn { border-color: color-mix(in srgb, var(--warn) 55%, var(--line)); background: color-mix(in srgb, var(--warn) 10%, var(--panel)); } .hero.warn b { color: var(--warn) }
.hero.ok { border-color: color-mix(in srgb, var(--good) 55%, var(--line)); background: color-mix(in srgb, var(--good) 10%, var(--panel)); } .hero.ok b { color: var(--good) }
.tiles { display:grid; grid-template-columns: repeat(3, 1fr); gap:8px; margin-top:10px; }
.tile { background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:9px 10px; display:flex; flex-direction:column; gap:1px; min-width:0; }
.tile b { font-size:20px; line-height:1.2 } .tile b small { font-size:11px; font-weight:500; color:var(--muted) }
.tile span { color:var(--muted); font-size:11.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.tile.bad b, .bad-t { color: var(--bad) } .tile.warn b { color: var(--warn) }
.card.cmp { margin-top:8px } .cmp p { margin:0 0 8px } .btnrow { display:flex; gap:8px; margin-top:8px }
.cmp-l { margin-bottom:8px } .cmp-l b { display:block; margin-bottom:2px } .good-t { color:var(--good) }
.cmp-row { display:flex; align-items:center; gap:10px; padding:3px 0 } .cmp-row .name { flex:1 }
.chg { font-weight:700; font-size:11.5px } .chg.better { color:var(--good) } .chg.worse { color:var(--bad) } .chg.new, .chg.gone { color:var(--warn) }
.sech { margin:16px 0 6px; font-weight:700; font-size:12.5px } .sech .muted { font-weight:400 }
.prob { display:flex; align-items:center; gap:10px; width:100%; text-align:left; padding:8px 10px; margin-bottom:6px; background:var(--panel); border-radius:9px; }
.prob .pt { flex:1; min-width:0 } .prob .go { color:var(--accent); white-space:nowrap }
.hb { padding:6px 8px; border-radius:8px; cursor:pointer; } .hb:hover { background:var(--panel) }
.bar-top { display:flex; justify-content:space-between; gap:10px; margin-bottom:3px }
.track { height:7px; background:var(--panel2); border-radius:6px; overflow:hidden }
.fill { height:100%; background:var(--accent); border-radius:6px; } .fill.bad { background:var(--bad) } .fill.unk { background:var(--muted) }
.bar-row { margin:7px 0 }
.guide { margin-top:16px; background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:8px 12px; }
.guide summary { cursor:pointer; font-weight:600 } .guide ul { margin:8px 0 2px; padding-left:18px } .guide li { margin:4px 0; color:var(--muted) } .guide b { color:var(--text) }

/* Components table */
.row { position:relative; display:grid; grid-template-columns: minmax(150px,1.8fr) 56px 56px minmax(96px,1fr) 56px 64px; gap:8px; padding:7px 8px; border-radius:8px; cursor:pointer; align-items:center; }
.row > span { position:relative; z-index:1 }
.row .bg { position:absolute; left:0; top:0; bottom:0; background: color-mix(in srgb, var(--accent) 12%, transparent); border-radius:8px; z-index:0 }
.row:hover, .row[aria-selected="true"] { background: var(--panel); }
.row.head { color:var(--muted); cursor:default; font-size:11px; text-transform:uppercase; letter-spacing:.4px; position:sticky; top:-6px; background:var(--bg); z-index:3; border-bottom:1px solid var(--line); border-radius:0; padding-top:8px }
.row.head:hover { background:var(--bg) } .row.head span { cursor:help }
.name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:600 } .r { text-align:right }
.st { display:inline-block; width:9px; height:9px; border-radius:50%; margin-right:7px; background:var(--good) } .st.warn { background:var(--warn) } .st.bad { background:var(--bad) }
.chip { display:inline-block; white-space:nowrap; font-size:11px; padding:1px 8px; border-radius:999px; background:var(--panel2); border:1px solid var(--line); }
.c-parent { color:var(--warn) } .c-props { color:var(--accent) } .c-state { color:var(--good) } .c-context { color:#c58cff } .c-unknown { color:var(--muted) }
.badge { display:inline-block; font-size:10px; padding:0 6px; border-radius:999px; border:1px solid var(--line); color:var(--muted); margin-left:6px; font-weight:400 }
.sev { font-size:10.5px; font-weight:700; text-transform:uppercase; letter-spacing:.3px; padding:2px 7px; border-radius:5px; white-space:nowrap }
.sev.high,.sev.critical { background: color-mix(in srgb, var(--bad) 22%, transparent); color: var(--bad); } .sev.medium { background: color-mix(in srgb, var(--hi) 22%, transparent); color: var(--hi); }
.sev.low,.sev.info { background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent); }

/* Detail + issue cards */
.card { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:12px; margin-top:10px; }
.card h4 { margin:0; font-size:14px } .card p { margin:4px 0; color:var(--text) }
.d-head { display:flex; align-items:center; gap:4px } .x { padding:0 8px; font-size:16px; line-height:1.3 }
.verdict { font-weight:600 } .verdict.bad { color:var(--bad) }
.stats { display:grid; grid-template-columns: repeat(4, 1fr); gap:8px; margin:10px 0 2px; }
.stats div { background:var(--bg); border:1px solid var(--line); border-radius:8px; padding:6px 8px; display:flex; flex-direction:column }
.stats b { font-size:16px } .stats span { color:var(--muted); font-size:11px }
.lbl { color:var(--muted); font-size:11px; text-transform:uppercase; letter-spacing:.5px; margin-top:12px; font-weight:600 }
.spark { display:flex; align-items:flex-end; gap:2px; height:42px; margin-top:6px; padding:4px; background:var(--bg); border:1px solid var(--line); border-radius:8px }
.spark i { flex:1; background:var(--line); border-radius:2px; min-height:2px } .spark i.on { background:var(--accent) }
.muted { color: var(--muted) } .ev { display:flex; flex-wrap:wrap; gap:4px; margin-top:6px } .ev .badge { margin-left:0 } a { color: var(--accent) }
.empty { padding:36px 12px; color:var(--muted); text-align:center; line-height:1.6 } .empty b { color:var(--text); font-size:14px }
table { width:100%; border-collapse:collapse; margin-top:4px } td, th { text-align:left; padding:5px 6px; border-bottom:1px solid var(--line); font-weight:400; vertical-align:top } th { color:var(--muted); font-size:11px } th.r, td.r { text-align:right }
td.bad { color:var(--bad) } td.warn { color:var(--warn) } td.ok { color:var(--good) }
code { font-family: ui-monospace, "Cascadia Code", Consolas, monospace; font-size:12px; background:var(--bg); padding:0 4px; border-radius:4px }
.link-issue, .link { display:block; text-align:left; width:100%; margin-top:6px; background:none; border:none; color:var(--accent); padding:4px 0 }
.link-issue { background:var(--bg); border:1px solid var(--line); padding:6px 8px; color:var(--text); border-radius:8px }
.link { display:inline; width:auto; margin-left:8px }
.row-i { cursor:pointer; display:flex; flex-wrap:wrap; align-items:center; gap:6px } .row-i h4 { flex-basis:100%; margin-top:6px } .row-i .badge { margin-left:0 } .chev { color:var(--muted); margin-left:auto }
.clamp { flex-basis:100%; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; margin:0 !important }
.issue.open { border-color: var(--accent) }
.sec { margin-top:4px } .sec.fix { background: color-mix(in srgb, var(--good) 10%, var(--bg)); border:1px solid color-mix(in srgb, var(--good) 40%, var(--line)); border-radius:8px; padding:2px 10px 6px; margin-top:10px }
.links { margin-top:12px !important }

/* Render history */
.rlist { margin-top:6px; border:1px solid var(--line); border-radius:10px; overflow:hidden; background:var(--bg); max-height:340px; overflow-y:auto; scrollbar-width: thin; scrollbar-color: var(--line) transparent; }
.rlist::-webkit-scrollbar { width:8px } .rlist::-webkit-scrollbar-thumb { background:var(--line); border-radius:8px } .rlist::-webkit-scrollbar-track { background:transparent }
.rwrap + .rwrap { border-top:1px solid var(--line) } .rwrap.open { background:var(--panel2) }
.rrow { display:grid; grid-template-columns: 40px 56px 1fr 70px 16px; gap:8px; align-items:center; padding:7px 10px; cursor:pointer; }
.rrow:hover { background:var(--panel) } .rrow:focus-visible { outline:2px solid var(--accent); outline-offset:-2px }
.rc { display:flex; gap:4px; flex-wrap:wrap } .rrow .chev { margin-left:0; text-align:right }
.rbody { padding:2px 12px 12px 12px; border-top:1px dashed var(--line); } .rbody.enter { animation: pop .16s ease-out }
.why-block { margin-top:8px } .why-h { display:flex; align-items:center; gap:8px } .why-h .badge { margin-left:0 }
.conf-confirmed { color:var(--good); border-color:color-mix(in srgb, var(--good) 45%, var(--line)) } .conf-probable { color:var(--warn); border-color:color-mix(in srgb, var(--warn) 45%, var(--line)) }
.chip.c-mount { color:var(--muted) }

.src-row { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin-top:6px; padding:6px 8px; background:var(--bg); border:1px solid var(--line); border-radius:8px }
.lbl-inline { color:var(--muted); font-size:11px; text-transform:uppercase; letter-spacing:.5px; font-weight:600; cursor:help }
.tl { display:flex; align-items:flex-end; gap:2px; height:110px; padding:8px; background:var(--panel2); border:1px solid var(--line); border-radius:10px }
.tlb { flex:1; min-width:3px; padding:0; border:none; border-radius:3px 3px 0 0; background:color-mix(in srgb, var(--accent) 55%, transparent) }
.tlb:hover { background:var(--accent) } .tlb.peak { background:color-mix(in srgb, var(--bad) 70%, transparent) } .tlb.sel { background:var(--accent); outline:2px solid var(--text); outline-offset:1px }
.chips { display:flex; flex-wrap:wrap; gap:6px; margin:6px 0 10px }
.chipbtn { padding:3px 10px; font-size:12px; border-radius:999px }
.chipbtn.sel { background:var(--accent); color:var(--bg, #0b0d12); border-color:var(--accent) }
.flame { position:relative; background:var(--panel2); border:1px solid var(--line); border-radius:10px; padding:2px; margin-bottom:8px }
.fb { position:absolute; height:22px; box-sizing:border-box; padding:0 6px; border:1px solid var(--panel2); border-radius:4px; background:color-mix(in srgb, var(--accent) 45%, transparent); overflow:hidden; white-space:nowrap; font-size:11px; line-height:20px; cursor:default }
.fb[data-gocomp] { cursor:pointer } .fb[data-gocomp]:hover { background:var(--accent) }
.fb.mount { background:color-mix(in srgb, var(--good, #3ecf8e) 40%, transparent) }
.fb.slow { background:color-mix(in srgb, var(--bad) 60%, transparent) }
.tree { background:var(--panel2); border:1px solid var(--line); border-radius:10px; padding:4px 0; max-height:260px; overflow:auto; scrollbar-width: thin; scrollbar-color: var(--line) transparent }
.tree::-webkit-scrollbar { width:8px; height:8px } .tree::-webkit-scrollbar-thumb { background:var(--line); border-radius:8px } .tree::-webkit-scrollbar-track { background:transparent }
.trow { display:flex; align-items:center; gap:4px; padding:2px 6px; cursor:pointer; font-size:12.5px; line-height:1.7 }
.trow:hover { background:color-mix(in srgb, var(--accent) 12%, transparent) } .trow[aria-selected=true] { background:color-mix(in srgb, var(--accent) 24%, transparent) }
.tcol { width:16px; padding:0; border:none; background:transparent; color:var(--muted); font-size:11px; line-height:1; flex:none }
.tname { font-family: ui-monospace, "Cascadia Code", Consolas, monospace }
.tdot { width:6px; height:6px; border-radius:50%; background:var(--hi); flex:none }
.vrow { display:flex; align-items:center; gap:10px; padding:4px 0; border-bottom:1px solid var(--line); font-size:12.5px }
.vname { flex:0 0 38%; color:var(--muted); font-family: ui-monospace, "Cascadia Code", Consolas, monospace; overflow:hidden; text-overflow:ellipsis }
.vval { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.edit { flex:0 0 38%; min-width:0; box-sizing:border-box; padding:3px 8px; font:inherit; color:var(--text); background:var(--bg); border:1px solid var(--line); border-radius:7px }
.edit:focus { outline:none; border-color:var(--accent) }
.tl-axis { display:flex; justify-content:space-between; margin:4px 2px 0 }
a.src { cursor:pointer; font-family: ui-monospace, "Cascadia Code", Consolas, monospace; font-size:12px; text-decoration:none; border-bottom:1px dashed var(--accent) } a.src:hover { background: color-mix(in srgb, var(--accent) 16%, transparent) }
.mini { padding:0 8px; font-size:11px; line-height:1.7 }

/* Custom dropdown */
.src-row .dd-btn { padding:2px 8px; font-size:12px }
.dd { position:relative } .dd-btn { display:flex; gap:8px; align-items:center; } .dd-btn::after { content:""; width:6px; height:6px; border-right:1.5px solid var(--muted); border-bottom:1.5px solid var(--muted); transform:rotate(45deg) translateY(-2px); }
.dd-menu { position:absolute; z-index:5; top:calc(100% + 4px); left:0; min-width:190px; background:var(--bg); border:1px solid var(--line); border-radius:9px; padding:4px; list-style:none; margin:0; box-shadow:0 8px 24px rgba(0,0,0,.4) }
.dd-menu[hidden] { display:none } .dd-opt { padding:6px 10px; border-radius:6px; cursor:pointer; color:var(--text) } .dd-opt:hover, .dd-opt[aria-selected="true"] { background:var(--panel) }
`;
