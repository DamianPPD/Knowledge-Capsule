// Copyright (C) 2026 DamianPPD
// SPDX-License-Identifier: GPL-3.0-or-later
import {cardCode} from './card';
import { READER_HTML } from './reader';
import { PLUGIN_VERSION } from './version';

// Reuse the standalone reader's audited formatter, artwork, layout, and annotation
// interactions. The active reader has its own data and preference adapters.
function section(source: string, start: string, end: string): string {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error('Standalone reader section missing: ' + start);
  return source.slice(from, to);
}

function replaceSection(source: string, start: string, end: string, replacement: string): string {
  return source.replace(section(source, start, end), () => replacement);
}

const styles = `
[hidden]{display:none!important}
.kc-tools{display:grid;grid-template-columns:minmax(210px,1fr) minmax(185px,1fr) auto;gap:12px;align-items:start;margin-top:12px}
.kc-tools label,.kc-tools small{display:block;font-size:12px;line-height:1.35}
.kc-tools label{font-weight:700;margin-bottom:4px}
.kc-tools #kcScope button{padding:1px 5px;font-size:11px}
.kc-tools select{width:100%;min-width:0}
.kc-tools .searchgroup{width:100%;max-width:none;min-width:0;padding:0}
.kc-tools .searchdetails{height:auto;min-height:0;grid-template-rows:auto auto}
.kc-tools .searchnav{justify-content:flex-start}
.kc-tools .searchnav label{margin:0;font-weight:400}
.kc-tools .searchnav button{line-height:1;height:auto;padding:3px 8px}
.kc-tools .searchinputrow #search{width:100%;min-width:0}
.kc-tools #kcBackup{font-weight:750;border-color:var(--accent);width:100%}
.kc-tools #kcBackup:not(:disabled){background:var(--accent);color:var(--bg)}
.kc-tools #kcBackupHelp{max-width:250px;margin-top:4px}
.kc-tools .snapshothelp{margin-top:4px}
.kc-stats{display:flex;flex-wrap:wrap;gap:5px 16px;margin:9px 0 0;font-size:12px;color:var(--muted)}
.kc-stats strong{color:var(--text);font-variant-numeric:tabular-nums}
.kc-header-status{font-size:12px;line-height:1.5;margin:5px 0 0;overflow-wrap:anywhere}
.kc-header-status:empty{display:none}
.kc-header-status[data-error="true"],#kcIndexStatus[data-error="true"]{font-weight:750}
#kcSourceStatus:not([hidden]){display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
#kcSourceStatus button{font-size:12px;padding:3px 8px}
#kcIndexProgress{display:block;width:min(100%,320px);height:9px;margin:4px 0 0;accent-color:var(--accent)}
.kc-page{display:flex;align-items:center;justify-content:center;gap:8px;margin:10px 0 3px;font-size:12px}
.kc-page button{font-size:12px;padding:4px 7px}
.kc-detail{border:1px solid var(--line);border-radius:8px;background:var(--panel);margin:7px 0}
.kc-detail>summary{cursor:pointer;padding:7px 9px;font-size:12px;font-weight:650}
.kc-detail>div{padding:0 9px 9px}
.kc-detail .kc-controls{display:flex;flex-wrap:wrap;gap:5px}
.kc-detail .kc-controls>*{font-size:12px}
.kc-detail p,.kc-detail dl{font-size:12px;margin:6px 0}
.kc-detail dt{color:var(--muted);margin-top:5px}
.kc-detail dd{margin:0;font-weight:630;overflow-wrap:anywhere;white-space:pre-wrap}
#kcExport .kc-controls{align-items:center}
#kcExport .printgroup{padding:3px;border:0;background:transparent}
#kcExport #printSize{min-width:0}
#kcExport #print{background:var(--panel);color:var(--text);border:1px solid var(--line)}
#kcExport .toolhint{display:none}
#kcExport button{min-height:0}
#kcExport .exportgroup{width:auto;display:inline-flex}
.kc-badges{display:flex;align-items:baseline;gap:5px;flex-wrap:wrap;margin-top:4px;color:var(--muted);font-size:11px}
.kc-badge{border:1px solid var(--line);border-radius:4px;padding:0 5px}
.kc-badge.live{border-color:var(--accent);color:var(--text)}
.kc-active-origin{font-size:12px;overflow-wrap:anywhere}
#kcHistory{margin:0 0 10px;border-color:var(--line);background:var(--panel)}
#kcHistory .kc-version{display:block;text-align:left;width:100%;margin:5px 0;overflow-wrap:anywhere}
#kcHistory .kc-version span{display:block}
#kcHistory .kc-version[aria-current="true"]{border-color:var(--accent)}
#kcSnapshotPicker{color:var(--text);background:var(--panel);border:1px solid var(--line);border-radius:12px;width:min(540px,calc(100% - 24px));max-height:85dvh;padding:14px}
#kcSnapshotPicker::backdrop{background:#0009}
#kcSnapshotPicker h2{margin:0;font-size:18px}
#kcSnapshotPicker p{margin:5px 0;font-size:13px}
#kcSnapshotPicker input{width:100%;margin:7px 0}
#kcSnapshotList{display:grid;gap:5px;max-height:45dvh;overflow:auto}
#kcSnapshotList button{text-align:left}
.kc-dialog-head{display:flex;justify-content:space-between;align-items:center;gap:6px}
#kcEmpty{padding:18px 0}
#kcEmpty h2{font-size:20px;margin-top:0}
@media screen{
 #list .chatitem{grid-template-columns:minmax(0,1fr) 59px}
 #list .chaticons{display:grid;grid-template-columns:repeat(2,27px);gap:2px;align-content:center;justify-content:center}
 body.ui-narrow>main{grid-template-rows:minmax(0,42%) minmax(0,1fr)}
 body.ui-narrow>header{max-height:44dvh;overflow:auto}
 body.ui-narrow .kc-tools{grid-template-columns:minmax(0,1fr);gap:7px;margin-top:8px}
 body.ui-narrow .kc-backup{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:8px}
 body.ui-narrow .brand{grid-template-columns:38px minmax(0,1fr) auto;gap:5px 8px}
 body.ui-narrow .brand .logo{width:38px;height:38px}
 body.ui-narrow .brand h1{font-size:16px}
 body.ui-narrow .brand small{font-size:11px;line-height:1.3}
 body.ui-narrow .brand small span{display:none!important}
 body.ui-narrow .header-right{display:contents}
 body.ui-narrow .header-controls{grid-column:1/-1;grid-row:2;gap:4px}
 body.ui-narrow .kc-stats{gap:2px 11px;margin-top:6px}
 body.ui-narrow .searchinputrow{min-height:36px}
}
@media screen {
 body>header{padding:9px 16px}
 .brand h1{font-size:19px;line-height:1.25}
 .brand .logo{width:44px;height:44px}
 .brand small{font-size:11px}
 .kc-tools{gap:7px;margin-top:8px;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr) minmax(0,180px)}
 .kc-tools label{margin-bottom:2px}
 .kc-tools select,.kc-tools input,.kc-tools #kcBackup{padding:5px 8px;min-height:31px;font-size:13px;border-radius:6px}
 .kc-stats{gap:3px 8px;line-height:1.3;margin-top:6px}
 .kc-stats>span{display:flex;align-items:baseline;gap:4px;padding:3px 5px;border:1px solid var(--line);border-radius:5px;background:var(--panel)}
 .kc-stats strong{font-size:13px}
 .kc-header-status{margin-top:3px;line-height:1.3}
 .kc-detail{margin:5px 0}
 .kc-detail>summary{padding:5px 8px;font-size:12px}
 .kc-detail>div{padding:0 7px 7px;min-width:0}
 .kc-detail button,.kc-detail select,.librarybackup button{font-size:12px;padding:4px 6px;max-width:100%;min-width:0;border-radius:6px;line-height:1.3}
 #kcExport .kc-export-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:6px}
 #kcExport p{margin:0;color:var(--muted);font-size:11px}
 .kc-scope-count{font-size:11px;color:var(--muted);margin:3px 0}
 .kc-scope-count button{font-size:11px;padding:2px 6px;line-height:1.3;margin-inline-start:4px}
 aside,.chatselect,.kc-active-origin,.kc-version{overflow-wrap:anywhere}
 aside .chatnav{gap:4px}
 aside .chatnav button{line-height:1.1;min-width:0;padding:5px 4px;font-size:11px}
 aside #list .chatitem{margin:3px 0}
 aside #list .chatselect .chatlabel{font-size:12px;line-height:1.35}
 aside .librarybackup .librarytools{display:flex;flex-wrap:wrap;gap:4px}
 article#view{max-width:none;padding:14px 20px;min-width:0}
 #view .kwdock:has(.notepanel[open]){position:relative}
 #view .kwdock .notepanel[open]{flex:1 1 100%;width:100%}
 #view .kwdock .notepanel[open] .metaedit{position:static;width:100%;max-height:none;box-shadow:none;padding:7px;gap:4px}
 #view .kwdock .metaedit textarea{min-height:62px;padding:7px;font-size:13px}
 #view .kwdock .notebar button{padding:4px 8px;font-size:12px}
 #view .metaedit>label{display:flex;align-items:center;gap:6px;max-width:100%;font-size:12px;margin:4px 0}
 #view .metaedit>label input{width:min(100%,240px);min-width:0;padding:3px 6px;font-size:12px}
 #kcConflicts ul{padding-inline-start:15px}
 #kcConflicts li{overflow-wrap:anywhere;margin:6px 0}
 #kcConflicts pre{font-size:11px;max-height:140px;overflow:auto;white-space:pre-wrap}
 body.ui-narrow>header{max-height:38dvh;padding:7px 10px}
 body.ui-narrow>main{grid-template-rows:minmax(0,40%) minmax(0,1fr)}
 body.ui-narrow .kc-tools{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:4px}
 body.ui-narrow .kc-backup{grid-column:1/-1}
 body.ui-narrow .kc-tools #kcBackup{width:auto}
 body.ui-narrow article#view{padding:9px 10px}
}
@media print {
 @page{margin:14mm}
 #view{padding:0!important;overflow:visible!important}
 #view pre{white-space:pre-wrap!important;overflow:visible!important;overflow-wrap:anywhere;break-inside:auto!important}
 #view .msg{break-inside:auto!important}
 #view h2,#view .role{break-after:avoid}
 #view h2,#view .msg,#view pre,#view code{color:#111!important;background:#fff!important}
 #view .kc-print-note{display:block;color:#111;white-space:pre-wrap;font-size:var(--print-size,10px)}
}
@media screen{#view .kc-print-note{display:none}}

@media screen {
 body{max-width:2160px}
 body>header{overflow:visible;padding:8px clamp(10px,1.15vw,24px);z-index:35}
 body>header .brand{display:flex;align-items:center;justify-content:flex-start;gap:8px 18px;min-width:0;margin:0}
 body>header .brand .logo{width:37px;height:37px;flex:none}
 body>header .brand h1{font-size:clamp(15px,1.35vw,21px);line-height:1.2}
 body>header .brand small{font-size:11px;line-height:1.2;margin:2px 0 0}
 body>header .brand small span{display:none!important}
 body>header .header-right{display:flex;justify-content:flex-end;min-width:0;gap:4px;padding:0;margin-inline-start:auto}
 body>header .header-controls{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:5px;max-width:100%}
 body>header .header-controls svg{width:15px;height:15px;flex:none;stroke:currentColor}
 body>header .header-controls button{min-width:27px;min-height:28px;width:auto;height:auto;padding:4px 6px;line-height:1.15;font-size:12px}
 body>header .header-controls .theme-switch button{width:27px}
 body>header .kc-header-access{display:inline-flex;gap:3px;align-items:center;margin-inline-start:auto}
 body>header .header-controls #help{display:grid;place-items:center;min-width:29px}
 body>header .header-controls :is(.theme-switch,.language-switch,.screen-control,.scale-control,.kc-print-tools){display:inline-flex;align-items:center;gap:4px;min-width:0;max-width:100%}
 body>header .header-controls :is(.theme-switch,.language-switch){gap:2px}
 body>header .header-controls select{width:auto;min-width:0;padding:4px 20px 4px 5px;min-height:28px;font-size:12px}
 body>header .kc-print-tools{padding-inline-start:5px;border-inline-start:1px solid var(--line)}
 #print{display:inline-flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap}
 #print .toolhint{display:none}
 body{--kc-control:32px;--kc-gap:8px;--kc-radius:8px;--kc-icon:17px;--kc-stroke:1.7;
  --kc-surface:var(--panel);--kc-raised:color-mix(in srgb,var(--panel) 87%,var(--accent));
  --kc-focus:var(--accent);--kc-selected:color-mix(in srgb,var(--accent) 14%,var(--panel));
  --kc-action:#294967;--kc-on-action:#f4f8fc;--kc-border:#648daf;--kc-alert:#e5a597}
 body.light{--kc-action:#315a84;--kc-on-action:#fff;--kc-border:#355f88;--kc-alert:#9f391e}
 body>header .brand small span{display:inline!important;margin-inline-start:6px}
 body>header .header-controls button,body>header .header-controls select{min-height:var(--kc-control);border-radius:var(--kc-radius)}
 body>header .kc-header-access{gap:5px}
 body>header .kc-print-tools{border:1px solid var(--line);border-radius:var(--kc-radius);background:var(--kc-surface);gap:0;padding:0}
 body>header .kc-print-tools #print{border:0;background:transparent;color:var(--text);border-radius:var(--kc-radius) 0 0 var(--kc-radius);padding-inline:8px;font-weight:700}
 body>header .kc-print-tools #print:not(:disabled):hover{background:var(--kc-raised)}
 .kc-print-tools #print .toolhint{display:none}
 body>header .kc-print-tools label{display:inline-flex;align-items:center;gap:4px;border-inline-start:1px solid var(--line);padding:0 5px;font-size:11px;color:var(--muted);white-space:nowrap}
 body>header .kc-print-tools label select{border:0;background-color:transparent;padding-inline:3px 15px}
 body>header .kc-tools{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:var(--kc-gap);margin-top:8px}
 .kc-library{display:grid;min-width:0;gap:5px}
 .kc-library-fields{display:grid;grid-template-columns:minmax(180px,340px) minmax(140px,1fr);align-items:start;gap:var(--kc-gap)}
 .kc-source,.kc-library .searchgroup{min-width:0}
 .kc-source>label{display:flex;align-items:center;gap:5px;font-size:12px;line-height:1.3;margin:0 0 4px;color:var(--text)}
 .kc-source>label svg{width:15px;height:15px;color:var(--accent)}
 .kc-tools .kc-source select{display:block;width:100%;border-radius:var(--kc-radius);min-height:var(--kc-control);font-size:13px}
 @supports (appearance: base-select) and selector(::picker(select)) {
  .kc-source #snapshot,.kc-source #snapshot::picker(select){appearance:base-select}
  .kc-source #snapshot::picker(select){border:1px solid var(--line);border-radius:var(--kc-radius);background:var(--panel);color:var(--text);
   padding:4px;box-shadow:0 8px 25px #0004;max-width:calc(100vw - 20px)}
  .kc-source #snapshot::picker-icon{color:var(--accent)}
  .kc-source #snapshot option{padding:5px 7px;min-height:30px;border-radius:5px;white-space:normal;font-weight:500}
  .kc-source #snapshot option:hover,.kc-source #snapshot option:focus-visible{background:var(--kc-selected)}
  .kc-source #snapshot optgroup label{color:var(--muted);font-size:11px;padding:5px 7px 2px}
 }
 .kc-sr-only{position:absolute!important;width:1px;height:1px;padding:0!important;margin:-1px!important;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
 .kc-tools #kcScope:not(:empty){margin-top:3px;white-space:normal;overflow-wrap:anywhere}
 .kc-tools #kcScope:empty{display:none}
 .kc-library .searchgroup{margin-top:19px;border-radius:var(--kc-radius)}
 .kc-tools .searchgroup .searchinputrow{height:var(--kc-control);min-height:var(--kc-control);padding-block:0;align-items:center}
 .kc-tools .searchgroup .searchdetails[hidden],.kc-tools .searchgroup #searchClear[hidden]{display:none!important}
 .kc-tools .searchinputrow #search{flex:1 1 0;min-width:0;width:100%;padding:4px 1px;border:0;background:transparent;border-radius:0;box-shadow:none;outline:none}
 .kc-tools .searchinputrow #searchClear{box-sizing:border-box;flex:none;width:24px;min-width:24px;height:24px;min-height:24px;padding:0;line-height:1;display:grid;place-items:center}
 .kc-library .kc-stats{margin:0;gap:4px 6px}
 .kc-library .kc-stats .kc-folder-count{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;font-size:12px;line-height:1.3;
  background:var(--panel);border:1px solid var(--line);border-radius:5px;cursor:pointer}
 .kc-library .kc-stats .kc-folder-count:hover{border-color:var(--kc-cyan)}
 .kc-folder-count .kc-glyph{width:12px;height:12px;color:var(--kc-cyan)}
 body.ui-narrow .kc-library .kc-stats .kc-folder-count{font-size:10px;padding:1px 3px}
 .kc-library .kc-stats>span{padding:2px 6px;background:var(--kc-surface);border-radius:5px}
 body>header .kc-tools .kc-backup{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:4px 9px;
  width:max-content;max-width:100%;padding:6px 8px;border:1px solid var(--line);border-radius:var(--kc-radius);background:var(--kc-surface)}
 body>header .kc-backup #kcBackup{display:inline-flex;justify-content:center;align-items:center;gap:6px;min-height:var(--kc-control);
  width:auto;padding:5px 10px;white-space:nowrap;border-radius:var(--kc-radius)}
 body>header .kc-backup #kcBackup:not(:disabled){background:var(--kc-action);color:var(--kc-on-action);border-color:var(--kc-border)}
 body>header .kc-backup #kcBackup:not(:disabled):hover{background:color-mix(in srgb,var(--kc-action) 77%,var(--kc-border))}
 body>header .kc-backup #kcBackup[data-busy="true"]{opacity:.8}
 #kcBackup svg{width:var(--kc-icon);height:var(--kc-icon)}
 body>header .kc-backup .latestcopy{display:grid;width:auto;margin:0;max-width:100%;height:auto;min-height:0;padding:0;font-size:11px;
  text-align:left;background:transparent;border:0;line-height:1.3}
 body>header .kc-backup .latestcopy strong{font-size:12px;line-height:1.3;white-space:normal;font-variant-numeric:tabular-nums}
 #kcProtection{grid-column:1/-1;margin:0;color:var(--muted);font-size:11px;line-height:1.25;max-width:34ch;overflow-wrap:anywhere}
 #kcProtection:empty,.kc-statusbar:empty{display:none}
 body>header .kc-statusbar{display:flex;gap:3px 12px;flex-wrap:wrap;align-items:center}
 .kc-statusbar :is(#kcSourceStatus,#kcIndexStatus){margin:2px 0 0}
 .kc-statusbar #kcIndexProgress{flex:0 1 130px;height:7px;margin:0}
 main>#kcSidebar{display:flex;flex-direction:column;gap:4px;min-height:0;max-height:none;overflow:hidden;padding:7px 8px;position:relative}
 #kcSidebar .kc-nav-group{flex:none;padding:0;margin:0}
 #kcSidebar .chatnav{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:0;min-width:0;gap:4px;padding:0;background:transparent;border:0}
 #kcSidebar .chatnav button{display:grid;grid-template-rows:16px minmax(2.35em,auto) 1.25em;justify-items:center;align-content:center;align-items:center;
  gap:3px;min-height:70px;min-width:0;text-align:center;padding:5px 2px;font-size:11px;font-weight:670;line-height:1.12;border-radius:var(--kc-radius);background:var(--kc-surface)}
 #kcSidebar .chatnav button[aria-pressed=true]{background:var(--kc-selected);border-color:color-mix(in srgb,var(--accent) 70%,var(--line));color:var(--text)}
 #kcSidebar .chatnav button:hover{background:var(--kc-raised)}
 #kcSidebar .chatnav button span{min-width:0;overflow-wrap:anywhere;text-align:center;justify-self:stretch}
 #kcSidebar .chatnav button svg{width:16px;height:16px;color:var(--accent)}
 #kcSidebar:not(.light) #favFilter svg{color:#c9a66d}
 body.light #kcSidebar #favFilter svg{color:#876019}
 #kcSidebar .chatnav button b{background:transparent;border:0;padding:0;color:var(--text);line-height:1.1;font-size:12px;font-variant-numeric:tabular-nums}
 #kcSidebar #notice:not(:empty){max-height:3.5em;overflow:auto;font-size:11px;line-height:1.35;padding:4px 6px;border-left:2px solid var(--accent)}
 #kcSidebar #notice:empty{display:none}
 #kcSidebar #kcSidebarTools{flex:0 1 auto;max-height:52%;min-height:38px;overflow:auto;overscroll-behavior:contain;padding-right:3px;scrollbar-gutter:stable}
 #kcSidebar #kcListTop{display:flex;align-items:center;justify-content:space-between;gap:4px;min-width:0;flex:none}
 #kcSidebar #kcListHeading{flex:none;padding:0 3px;margin:0;font-size:12px;border:0}
 #kcSidebar #kcListTop #kcResults{flex:1;text-align:right;overflow-wrap:anywhere;margin:0}
 #kcSidebar #kcListScroll{flex:1 1 85px;min-height:58px;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;padding:0 3px 1px 0}
 #kcSidebar #kcListPages{padding-bottom:2px}
 #kcSidebar :is(#kcResults,#kcFilterHint){margin:1px 0}
 #kcSidebar .kc-detail{margin:0 0 4px;padding:0;border:1px solid var(--line);border-radius:var(--kc-radius);background:var(--kc-surface)}
 #kcSidebar .kc-detail>summary{display:flex;align-items:center;gap:7px;padding:5px 8px;line-height:1.2;min-height:var(--kc-control);
  list-style:none;color:var(--text);font-size:12px;font-weight:680;cursor:pointer}
 #kcSidebar .kc-detail>summary::-webkit-details-marker{display:none}
 #kcSidebar .kc-detail>summary::before{display:none}
 #kcSidebar .kc-detail>summary::after{content:"";width:6px;height:6px;border-right:1.5px solid var(--muted);border-bottom:1.5px solid var(--muted);
  transform:rotate(45deg);margin-inline-start:auto;flex:none}
 #kcSidebar .kc-detail[open]>summary::after{transform:rotate(225deg)}
 #kcSidebar .kc-detail[open]>summary{background:var(--kc-selected);border-radius:7px 7px 0 0;border-bottom:1px solid var(--line)}
 #kcSidebar .kc-detail>summary:hover{background:var(--kc-raised)}
 #kcSidebar .kc-detail>summary svg{width:16px;height:16px;color:var(--accent);flex:none}
 #kcSidebar .kc-detail>div{padding:8px;min-width:0}
 #kcSidebar .kc-detail :is(p,small){font-size:11px;line-height:1.35;color:var(--muted)}
 #kcSidebar .kc-detail p:empty{display:none}
 .kc-action-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
 #kcSidebar .kc-action{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;
  min-height:57px;min-width:0;width:100%;padding:6px 4px;border:1px solid var(--line);border-radius:var(--kc-radius);background:var(--bg);
  color:var(--text);font:inherit;font-size:12px;font-weight:660;text-align:center;line-height:1.25;cursor:pointer;text-decoration:none;overflow-wrap:anywhere}
 #kcSidebar .kc-action small{font-weight:450}
 #kcSidebar .kc-action:hover{background:var(--kc-raised)}
 #kcSidebar :is(.kc-action,.kc-drop,.kc-meta-coverage) svg{width:var(--kc-icon);height:var(--kc-icon);flex:none;color:var(--accent)}
 #kcSidebar .kc-action.kc-primary-action{flex-direction:row;min-height:var(--kc-control);background:var(--kc-selected);border-color:color-mix(in srgb,var(--accent) 54%,var(--line))}
 #kcSidebar .kc-action.kc-wide-action{min-height:59px;margin-bottom:6px;background:var(--kc-selected)}
 #kcSidebar .kc-action:disabled{cursor:default;opacity:.55}
 #kcManual #kcDropZone{min-height:108px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;
  margin:7px 0 0;padding:6px;border:1px dashed color-mix(in srgb,var(--accent) 60%,var(--line));border-radius:var(--kc-radius);
  background:var(--bg);text-align:center;font-size:12px;font-weight:670;color:var(--text)}
 #kcManual #kcDropZone svg{width:23px;height:23px}
 #kcManual[data-drag=true] #kcDropZone{border-color:var(--accent);background:var(--kc-selected)}
 #kcExport fieldset{padding:0;border:0;margin:0;min-width:0}
 #kcExport :is(label,legend){font-size:12px;color:var(--text)}
 #kcExport legend{padding:0 0 4px}
 #kcExportScope{width:100%;min-height:var(--kc-control)}
 #kcExport label.kc-format{position:relative}
 #kcExport label.kc-format input{position:absolute;width:1px;height:1px;opacity:0}
 #kcExport label.kc-format:has(:checked){background:var(--kc-selected);border-color:var(--accent)}
 #kcExport label.kc-format:focus-within{outline:2px solid var(--kc-focus);outline-offset:2px}
 .kc-disk-summary{display:grid;grid-template-columns:1fr 1fr;gap:5px 7px}
 .kc-disk-item{min-width:0}
 .kc-disk-item dt{font-size:11px;line-height:1.25;margin:2px 0}
 .kc-disk-item dd{font-size:12px;line-height:1.3}
 .kc-subdetail{border-top:1px solid var(--line);margin:6px 0 0}
 #kcSidebar .kc-subdetail summary{display:list-item;font-size:11px;padding:4px 0;cursor:pointer}
 #kcSidebar .kc-subdetail summary::before{display:none}
 .kc-meta-coverage{display:grid;grid-template-columns:1fr 1fr;list-style:none;gap:4px;padding:0;margin:8px 0}
 .kc-meta-coverage li{display:flex;align-items:center;gap:5px;font-size:11px;overflow-wrap:anywhere}
 .kc-inline-status{background:var(--kc-selected);border-radius:5px;padding:4px}
 #view :is(.msg,.kwdock,.kwmarks,.kc-detail,.kc-active-origin),#view>details{max-width:1100px;margin-inline:auto}
 #view .msg{padding:14px clamp(12px,1.6vw,24px);border-radius:var(--kc-radius)}
 #view .role{margin-bottom:7px;gap:7px}
 #view .role .kc-role-icon{width:var(--kc-icon);height:var(--kc-icon);stroke-width:var(--kc-stroke)}
 #view .msg .content{max-width:92ch}
 :is(#kcSidebar,body>header) :is(button,select,summary,a):focus-visible{outline:2px solid var(--kc-focus);outline-offset:2px}
 #kcHistory .kc-original-actions,.kc-active-origin{display:flex;align-items:center;gap:4px 7px;flex-wrap:wrap;min-width:0}
 .kc-active-origin>span{min-width:0;overflow-wrap:anywhere}
 #kcHistory .kc-original-actions .kc-version{flex:1 1 180px;width:auto;min-width:0}
 #view .kc-file-button{display:inline-flex;align-items:center;justify-content:center;width:25px;min-width:25px;height:24px;padding:3px;border-radius:5px}
 .kc-file-button svg{width:15px;height:15px;stroke:currentColor;pointer-events:none}
 #kcPathDialog{max-width:min(500px,calc(100% - 22px));border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:9px}
 #kcPathDialog input{display:block;width:100%;margin:7px 0}
 body.ui-compact>header .kc-library-fields{grid-template-columns:minmax(145px,1fr) minmax(100px,1fr);gap:5px}
 body.ui-compact>header .brand small span{display:none!important}
 body.ui-compact>header .brand{gap:6px 10px}
 body.ui-narrow>main{grid-template-rows:minmax(180px,45%) minmax(0,1fr)}
 body.ui-narrow>header{padding:6px 8px;overflow:visible;max-height:none}
 body.ui-narrow>header .brand{flex-wrap:wrap;gap:4px 6px}
 body.ui-narrow>header .brand .logo{width:28px;height:28px}
 body.ui-narrow>header .brand small{display:none}
 body.ui-narrow>header .header-right{display:contents}
 body.ui-narrow>header .header-controls{gap:3px;justify-content:flex-start;width:100%}
 body.ui-narrow>header .header-controls button{font-size:11px;padding:3px 4px;min-width:22px;min-height:25px}
 body.ui-narrow>header .header-controls .theme-switch button{width:22px}
 body.ui-narrow>header .header-controls select{font-size:11px;padding:3px 4px;min-height:25px}
 body.ui-narrow>header .header-controls :is(.screen-control,.scale-control)>:not(select){display:none}
 body.ui-narrow>header .kc-print-tools label{font-size:10px;padding-inline:3px;gap:2px}
 body.ui-narrow>header .kc-print-tools #print{padding-inline:4px}
 body.ui-narrow>header .kc-tools{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}
 body.ui-narrow>header .kc-library{width:100%;gap:3px}
 body.ui-narrow>header .kc-library-fields{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:5px}
 body.ui-narrow>header .kc-source>label{font-size:10px;min-height:13px;align-items:flex-start;gap:3px}
 body.ui-narrow>header .kc-source>label svg{width:12px;height:12px}
 body.ui-narrow>header .kc-library .searchgroup{margin-top:17px}
 body.ui-narrow>header .kc-source select{padding-inline:4px;font-size:11px}
 body.ui-narrow>header .kc-library .kc-stats{gap:2px 4px}
 body.ui-narrow>header .kc-library .kc-stats>span{padding:1px 2px;font-size:10px}
 body.ui-narrow>header .kc-library .kc-stats strong{font-size:11px}
 body.ui-narrow>header .kc-tools .kc-backup{width:100%;grid-template-columns:auto auto minmax(0,1fr);gap:4px 7px;padding:3px 5px}
 body.ui-narrow>header .kc-backup #kcBackup{font-size:11px;padding-inline:5px;white-space:normal}
 body.ui-narrow>header .kc-backup .latestcopy strong{font-size:10px}
 body.ui-narrow>header #kcProtection{grid-column:3;margin:0;font-size:10px}
 body.ui-narrow #kcSidebar{display:grid;grid-template-rows:auto auto auto minmax(31px,1fr) auto minmax(52px,2fr);gap:2px}
 body.ui-narrow #kcSidebar .kc-nav-group{grid-row:1}
 body.ui-narrow #kcSidebar #notice{grid-row:2}
 body.ui-narrow #kcSidebar #kcFilterHint{grid-row:3}
 body.ui-narrow #kcSidebar #kcSidebarTools{grid-row:4;max-height:none;min-height:0}
 body.ui-narrow #kcSidebar #kcListTop{grid-row:5}
 body.ui-narrow #kcSidebar #kcListScroll{grid-row:6;min-height:0}
 body.ui-narrow #kcSidebar .chatnav button{min-height:45px;grid-template:1fr / auto 1fr auto;gap:3px;padding:4px;text-align:left}
 body.ui-narrow>header .brand{position:relative;min-height:29px}
 body.ui-narrow>header .brand .kc-identity{max-width:calc(100% - 119px);min-width:0}
 body.ui-narrow>header .brand h1{max-width:100%;overflow-wrap:normal;white-space:normal;font-size:15px}
 body.ui-narrow>header .header-controls{justify-content:flex-start}
 body.ui-narrow>header .kc-header-access{position:absolute;inset-inline-end:0;top:0}
 body.ui-narrow>header .kc-library-fields{align-items:end}
 body.ui-narrow>header .kc-library .searchgroup{margin:0;align-self:end;gap:2px}
 body.ui-narrow>header .kc-tools .kc-backup{grid-template-columns:auto minmax(0,1fr)}
 body.ui-narrow>header #kcProtection{grid-column:1/-1;max-width:none;line-height:1.25;min-width:0}
 body.ui-narrow #kcSidebar .chatnav button{grid-template:14px 2.15em 1.15em / minmax(0,1fr);justify-items:center;
  gap:1px;text-align:center;min-height:55px}
 body.ui-narrow #kcSidebar .chatnav button svg{width:14px;height:14px}
 body.ui-narrow .kc-library .searchgroup .searchdetails{height:auto;grid-template-rows:auto;line-height:1;min-width:0;max-width:100%}
 body.ui-narrow .kc-library .searchdetails #searchSummary,body.ui-narrow .kc-library .searchnav label{display:none}
 body.ui-narrow .kc-library .searchgroup .searchnav{height:auto;min-height:0}
 body.ui-narrow>header .header-controls :is(.theme-switch,.screen-control,.scale-control){height:auto;min-height:0;padding:0 2px}
 body.ui-narrow>header .header-controls .kc-print-tools select{background-image:none}
 body.ui-narrow>header .header-controls :is(.language-switch,#help){height:auto;min-height:28px;padding-block:0}
 body.ui-narrow>header .header-controls .kc-print-tools :is(button,select){min-height:24px}
 body.ui-narrow>header .kc-tools .kc-backup{padding-block:3px}
 body.ui-narrow>header .kc-backup #kcBackup{min-height:28px}
 body.ui-narrow #kcSidebar #kcListHeading{font-size:11px}
 body.ui-narrow #kcSidebar #kcListScroll{min-height:40px}
 body.ui-narrow .kc-library .searchnav{display:flex;flex-wrap:wrap;max-width:100%;min-width:0;gap:2px}
 body.ui-narrow .kc-library .searchnav label{white-space:normal;min-width:0}
 body.ui-narrow .kc-library #searchSummary{overflow-wrap:anywhere}
 body.ui-narrow #view .kwdockrow,body.ui-narrow #view .kwmarks,body.ui-narrow #view .marknav{min-width:0;max-width:100%;flex-wrap:wrap}
 body.ui-narrow main>#view{width:100%;min-width:0;overflow-x:hidden}
 body.ui-narrow #view .tablewrap{max-width:100%;overflow-x:auto}
 @media(max-height:740px){
  body.ui-narrow>header{max-height:calc(43dvh / var(--ui-zoom));overflow:auto;scrollbar-width:thin}
  body.ui-narrow>main{grid-template-rows:minmax(160px,59%) minmax(0,1fr)}
  body.ui-narrow #kcSidebar{grid-template-rows:auto auto auto minmax(24px,1fr) auto minmax(40px,2fr)}
 }
}

`;

const symbols: Record<string,string> = {
 chat:'<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Z"/><path d="M9 11.5h6"/>',
 star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>',
 hidden:'<path d="M3 3l18 18M10.3 10.3a2.4 2.4 0 0 0 3.4 3.4M8.1 6.2A9.9 9.9 0 0 1 12 5.5c5.4 0 9 6.5 9 6.5a14 14 0 0 1-2.4 3.1M6 7.3A15 15 0 0 0 3 12s3.6 6.5 9 6.5a9 9 0 0 0 4.1-1"/>',
 file:'<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h6"/>',
 upload:'<path d="M12 17V4m-4 4 4-4 4 4M4 15v5h16v-5"/>',
 refresh:'<path d="M19 8a8 8 0 1 0 1 7m-1-2 1.5 2 2-1.4M19 3v5h-5"/>',
 clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l3 2"/>',
 pencil:'<path d="m4 20 1-5L16 4l4 4L9 19Zm9-13 4 4"/>',
 highlight:'<path d="m7 15 8-10 4 4-8 10H7zm0 0 4 4M3 21h18"/>',
 settings:'<path d="M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-5 2v4"/>',
 shield:'<path d="M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Z"/><path d="m9 12 2 2 4-4"/>',
 folder:'<path d="M3 19V5h6l2 3h10v11Z"/><path d="M3 12h18"/>',
 save:'<path d="M12 3v11m-4-4 4 4 4-4M4 16v4h16v-4"/>',
 archive:'<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M3 4h18v4H3m6 4h6"/>',
 notes:'<path d="M5 3h14v18H5Zm3 5h8m-8 4h8m-8 4h5"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
};
const icon = (name:string) => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+symbols[name]+'</svg>';

const label = (key: string, text: string) => '<span data-kc="'+key+'">'+text+'</span>';
const action = (id: string, symbol: string, key: string, text: string, description = '') =>
 '<button type="button" class="kc-action" id="'+id+'">'+icon(symbol)+label(key,text)+description+'</button>';
const panelHeading = (symbol: string, key: string, text: string) =>
 '<summary><span class="kc-panel-icon">'+icon(symbol)+'</span>'+label(key,text)+'</summary>';
const sourcePicker = `<div class="kc-source">
<label for="snapshot">${icon('archive')}${label('source','Źródło rozmów i kopii zapasowych')}</label>
<select id="snapshot">
<optgroup label="Biblioteka" data-kc-group="sourceLibrary"><option value="combined" data-kc="combined">Wszystkie dostępne rozmowy</option>
<option value="live" data-kc="live">Aktualne rozmowy LM Studio</option>
</optgroup><optgroup label="Archiwum" data-kc-group="sourceArchive"><option value="archives" data-kc="archives">Wszystkie kopie zapasowe</option>
<option value="latest" data-kc="latest">Najnowsza kopia zapasowa</option>
<option value="last10" data-kc="last10">Ostatnie 10 kopii</option>
<option value="last30" data-kc="last30">Ostatnie 30 kopii</option>
<option value="snapshot" data-kc="snapshot">Wybierz kopię według daty i godziny…</option>
</optgroup><option value="manual" id="kcManualOption" data-kc="manual" hidden>Ręcznie wczytane</option>
</select><small class="snapshothelp" id="kcScope"></small></div>`;

const headerCounts = `<div class="kc-stats" aria-live="polite">
<button id="kcSourceFolder" class="kc-folder-count" type="button"><span class="kc-count-folder"></span><span data-kc="liveCount">Aktualne rozmowy</span> <strong id="kcLiveCount">—</strong></button>
<span><span data-kc="archiveCount">Archiwum</span> <strong id="kcArchiveCount">—</strong></span>
<span><span data-kc="availableCount">Cała biblioteka</span> <strong id="kcAvailableCount">—</strong></span>
<button id="kcBackupsFolder" class="kc-folder-count" type="button"><span class="kc-count-folder"></span><span data-kc="copyCount">Kopie</span> <strong id="kcCopyCount">—</strong></button>
</div>`;
const headerStatus = `<div class="kc-header-status" id="kcIndexStatus" role="status"></div><progress id="kcIndexProgress" hidden></progress>
<div class="kc-header-status" id="kcSourceStatus" hidden><span id="kcSourceMessage" role="status"></span> <button id="kcOpenArchives" data-kc="openArchives">Przeglądaj zapisane rozmowy</button></div>
`;
const archiveDetails = `<details class="kc-detail kc-tone" id="kcArchiveDetails">${panelHeading('archive','diskDetails','Dane i archiwum')}
<div><a href="./offline" download class="kc-action kc-wide-action">${icon('save')}${label('offline','Pobierz czytnik offline')}
<small data-kc="offlineMini">Działa bez LM Studio.</small></a>
<div class="kc-action-pair">
${action('kcOpenFolder','folder','openFolder','Otwórz archiwum')}
${action('kcRebuild','refresh','rebuild','Odbuduj indeks')}
</div><p id="kcDiskStatus" role="status"></p><dl class="kc-disk-summary" id="kcDisk"></dl>
<details class="kc-subdetail"><summary data-kc="diskSizes">Szczegółowe rozmiary danych</summary><dl class="kc-disk-summary" id="kcDiskSizes"></dl></details>
<details class="kc-subdetail"><summary data-kc="diskLocations">Lokalizacje plików i folderów</summary><dl id="kcDiskLocations"></dl></details>
<p data-kc="transferNote"></p></div></details>`;

const snapshotDialog = `<dialog id="kcSnapshotPicker" aria-labelledby="kcSnapshotHeading">
<div class="kc-dialog-head"><h2 id="kcSnapshotHeading" data-kc="pickSnapshot">Wybierz kopię zapasową</h2><button id="kcSnapshotClose" type="button" data-kc="close">Zamknij</button></div>
<label for="kcSnapshotQuery" data-kc="findDate">Data kopii (RRRR-MM-DD)</label>
<input id="kcSnapshotQuery" type="search" inputmode="numeric" maxlength="64">
<p id="kcSnapshotStatus" role="status"></p><div id="kcSnapshotList"></div><div class="kc-page" id="kcSnapshotPages" hidden></div></dialog>`;

const manualPanel = `<details class="kc-detail kc-tone" id="kcManual">${panelHeading('folder','manualTitle','Wczytaj rozmowy')}
<div><div class="kc-action-pair">
${action('kcManualFiles','file','manualFiles','Wybierz pliki')}
${action('kcManualFolder','folder','manualFolder','Wybierz folder')}
</div>
<input id="kcManualFileInput" type="file" accept=".json,application/json" multiple hidden>
<input id="kcManualFolderInput" type="file" webkitdirectory multiple hidden>
<div class="kc-drop" id="kcDropZone">${icon('upload')}${label('manualDrop','Przeciągnij pliki tutaj')}<small data-kc="manualDropHint">Jeden lub wiele plików JSON</small></div>
<p data-kc="manualReadOnly">Oryginalne pliki pozostają bez zmian.</p>
<p id="kcManualStatus" class="kc-inline-status" role="status"></p><button type="button" id="kcManualClear" data-kc="manualClear" hidden>Wyczyść tę sesję</button></div></details>`;

const metadataPanel = `<details class="librarybackup kc-detail kc-tone" id="kcMetaPanel">${panelHeading('notes','metaHeading','Kopia notatek i ustawień')}
<div><p data-kc="metaHelp"></p><div class="kc-action-pair">
${action('metaExport','save','metaExportAction','Eksportuj','<small data-kc="metaSaveCaption">Zapisz ustawienia</small>')}
${action('metaImport','upload','metaImportAction','Importuj','<small data-kc="metaReadCaption">Przywróć ustawienia</small>')}
</div><input id="metaFile" type="file" accept=".json" hidden>
<ul class="kc-meta-coverage">${[
 ['star','metaFavorites','Ulubione'],['notes','metaNotes','Notatki'],['pencil','metaTitles','Własne tytuły'],
 ['highlight','metaHighlights','Zakreślenia'],['hidden','metaHidden','Ukryte rozmowy'],['settings','metaPreferences','Ustawienia czytnika'],
].map(([symbol,key,text])=>'<li>'+icon(symbol)+label(key,text)+'</li>').join('')}</ul>
<p data-kc="metaScope"></p></div></details>`;

const filters = `<nav class="chatnav" aria-label="Library views / Widoki biblioteki">${[
 ['allFilter','chat','filterAll','Wszystkie','countAll',true],['favFilter','star','filterFav','Ulubione','countFav',false],
 ['hiddenFilter','hidden','filterHidden','Ukryte','countHidden',false],
].map(([id,symbol,key,text,count,current])=>'<button type="button" id="'+id+'" aria-pressed="'+current+'">'+
 icon(String(symbol))+label(String(key),String(text))+'<b id="'+count+'">—</b></button>').join('')}</nav>`;

const pathDialog = `<dialog id="kcPathDialog" aria-labelledby="kcPathHeading">
<strong id="kcPathHeading" data-kc="pathFallback">Skopiuj zaznaczoną ścieżkę</strong>
<input id="kcPathText" readonly aria-labelledby="kcPathHeading">
<button type="button" id="kcPathClose" data-kc="close">Zamknij</button></dialog>`;

function shell(): string {
  let html = section(READER_HTML, '<!doctype html>', '<script id="backup-data"');
  const search = section(html, '<div class="searchgroup">', '<div class="exportgroup">').replace('<input id="search"', '<input id="search" maxlength="500"');
  const toolbar = section(html, '<div class="header-controls">', '<div class="latestcopy"');
  const latest = section(html, '<div class="latestcopy"', '</strong></div>') + '</strong></div>';
  const printSize = section(html, '<select id="printSize"', '</div><button id="print"');
  const printButton = section(html, '<button id="print"', '</button></div><div class="exportgroup archive-export">') + '</button>';
  const printTop = printButton.replace(/Drukuj \/ PDF<span[\s\S]*?<\/span>/, label('printPdf','Drukuj / PDF'));
  const printModule = '<div class="kc-print-tools">'+printTop+'<label for="printSize">'+label('printFont','Tekst wydruku')+printSize+'</label></div>';
  const access = toolbar.replace('<div id="langSwitch"',() =>
    printModule+'<div class="kc-header-access"><div id="langSwitch"')
    .replace(/<\/button><\/div>$/, '</button></div></div>');
  html = html.replace(latest,'').replace(toolbar,() => access).replace('</div><div><h1>','</div><div class="kc-identity"><h1>');
  const exportTools = `<label for="kcExportScope" data-kc="exportScope">Zakres zapisu</label>
    <select id="kcExportScope">
    <option value="active" data-kc="exportActive">Otwarta rozmowa</option><option value="list" data-kc="exportList">Wyniki listy</option>
    <option value="favorites" data-kc="exportFavorites">Ulubione w bibliotece</option><option value="library" data-kc="exportLibrary">Cała biblioteka</option>
    </select>
    <fieldset><legend data-kc="exportFormat">Format pliku</legend>
    <div class="kc-action-pair">${[['txt','TXT','plain','Zwykły tekst'],['md','MD','markdown','Markdown']].map(([value,name,key,caption])=>
    '<label class="kc-action kc-format"><input type="radio" name="kcFormat" value="'+value+'"'+(value==='txt'?' checked':'')+'>'+
    icon('file')+'<strong>'+name+'</strong><small data-kc="'+key+'">'+caption+'</small></label>').join('')}</div></fieldset>
    <label id="kcExportHiddenRow"><input type="checkbox" id="kcExportHidden"><span data-kc="exportHidden">Uwzględnij ukryte</span></label>
    <button type="button" id="export" class="kc-action kc-primary-action" disabled>${icon('save')}Zapisz rozmowę</button>
    <p id="kcExportInfo"></p>`;
  html = html.replace('</style>', () => styles + '</style>');
  html = replaceSection(html, '<div class="tools">', '</header>', `<div class="kc-tools">
    <div class="kc-library"><div class="kc-library-fields">${sourcePicker}${search}</div>${headerCounts}</div>
    <div class="kc-backup"><button type="button" id="kcBackup" aria-describedby="kcBackupHelp" disabled>${icon('shield')}<span data-kc="backup">Utwórz kopię</span></button>
    ${latest}<p id="kcProtection" role="status"></p><small class="kc-sr-only" id="kcBackupHelp" data-kc="backupHelp">Wszystkie aktualne rozmowy LM Studio.</small></div>
    </div><div class="kc-statusbar">${headerStatus}</div>`);
  html = html.replace('<aside>','<aside id="kcSidebar">');
  html = replaceSection(html, '<details class="importbox">', '<div class="kc-list-heading"', `<section class="kc-nav-group" aria-label="Library navigation / Nawigacja biblioteki">${filters}</section>
    <div id="notice" role="status"></div><p class="kc-scope-count" id="kcFilterHint" hidden></p><div id="kcSidebarTools" tabindex="0">
    ${manualPanel}<details class="kc-detail kc-tone" id="kcExport">${panelHeading('save','exportTools','Zapis rozmów')}<div class="kc-export-grid">${exportTools}</div></details>
    ${archiveDetails}${metadataPanel}
    <details class="kc-detail" id="kcConflicts" hidden>${panelHeading('notes','conflicts','Konflikty danych użytkownika')}<div id="kcConflictsBody"></div></details>`);
  const heading = '<div class="kc-list-heading" id="kcListHeading">Lista rozmów</div>';
  html = html.replace(heading, '</div><div id="kcListTop" class="kc-list-top"><div class="kc-list-caption">'+icon('chat')+heading+
   '</div><p class="kc-scope-count" id="kcResults" role="status"></p></div>');
  html = html.replace('<div id="list"></div>', '<div id="kcListScroll" tabindex="0" aria-labelledby="kcListHeading"><div id="list" aria-busy="true"></div><div id="kcListPages" class="kc-page" hidden></div></div>');
  html = replaceSection(html, '<article id="view">', '</article>', '<article id="view" tabindex="0"><div id="kcEmpty"><p data-kc="loadingLive">Wczytywanie aktualnych rozmów…</p></div>');
  return html + snapshotDialog + pathDialog;
}

const browserSupport = [
  section(READER_HTML, "'use strict';", "/* KC_SHARED_START */").replace(
    "let uiLang='en';try{uiLang=localStorage.getItem('kw-language')==='pl'?'pl':'en'}catch(e){};",
    "let uiLang=navigator.language.toLowerCase().startsWith('pl')?'pl':'en';"
  ),
  "const $=id=>document.getElementById(id);let active=null,renderedChat=null,renderedQuery='',searchIndex=-1;" +
    section(READER_HTML, 'const roles=', 'async function load(files)'),
  section(READER_HTML, 'function node(tag', 'const searchCache').trimEnd(),
  section(READER_HTML, 'function searchFields', 'function searchParts'),
  section(READER_HTML, 'function countIn', 'function searchCount'),
  section(READER_HTML, 'function searchHits', 'function clearSearch'),
  'function renderChatBody(v,q){' + section(READER_HTML, "v.append(node('h2',displayTitle(active),'printtitle')", 'function chatText'),
  section(READER_HTML, 'function chatText', 'function saveText'),
  section(READER_HTML, 'function kwIcon', 'function quickActions'),
  section(READER_HTML, 'function displayTitle', "$('help').onclick=")
    .replace("function marksFor(c){return cleanMarks(meta(c).marks).filter(mark=>!mark.rawVersion||mark.rawVersion===c.kcRawHash)}",
      "function marksFor(c){return visibleMarks(c)}")
    .replace("function findMark(text,m){if(text.slice(m.start,m.start+m.text.length)===m.text)return m.start;",
      "function findMark(text,m){if(m.version&&text.slice(m.start,m.start+m.text.length)===m.text)return m.start;if(!m.before&&!m.after)return -1;")
    .replaceAll("(!m.before||text.slice(Math.max(0,pos-m.before.length),pos)===m.before)",
      "(m.before?text.slice(Math.max(0,pos-m.before.length),pos)===m.before:pos===0)")
    .replaceAll("(!m.after||text.slice(pos+m.text.length,pos+m.text.length+m.after.length)===m.after)",
      "(m.after?text.slice(pos+m.text.length,pos+m.text.length+m.after.length)===m.after:pos+m.text.length===text.length)")
    .replace("mark.onclick=e=>", "mark.onclick=async e=>")
    .replace('mark.title=tr("Kliknij, aby usunąć to zakreślenie");',
      'mark.title=r.m.version?tr("Kliknij, aby usunąć to zakreślenie"):tx("legacyHighlight");')
    .replace("let old=marksFor(c);if(old.length>=1000)", "let old=marksFor(c).filter(mark=>mark.version);if((meta(c).marks||[]).length>=1000)")
    .replace("clear.disabled=!marksFor(c).length", "clear.disabled=!marksFor(c).some(mark=>mark.version)")
    .replace('e.preventDefault();e.stopPropagation();if(await kcDialog', 'e.preventDefault();e.stopPropagation();if(!r.m.version)return;if(await kcDialog')
    .replace("kcOfflineMarks(c,marksFor(c).filter((_,i)=>i!==r.i));", "if(!await updateMarks(c,marksFor(c).filter((_,i)=>i!==r.i)))return;")
    .replace("b.onclick=()=>{let m=remembered", "b.onclick=async()=>{let m=remembered")
    .replace("kcOfflineMarks(c,[...old,{...m,color,...(c.kcRawHash?{rawVersion:c.kcRawHash}:{})}]);window.getSelection()?.removeAllRanges();", "if(!await updateMarks(c,[...old,{...m,color,version:c.contentKey}]))return;window.getSelection()?.removeAllRanges();")
    .replace("kcOfflineMarks(c,[]);render();", "if(!await updateMarks(c,[]))return;render();")
    .replaceAll("render();$('view').scrollTop=scroll", "if(active===c){render();$('view').scrollTop=scroll}"),
  section(READER_HTML, "$('help').onclick=", 'let archiveLoadErrors'),
  section(READER_HTML, 'function mdEscape', "for(const id of ['formatChat','formatArchive'])"),
].join('\n');

const commonUI = section(READER_HTML, '/* KC_SHARED_START */', '/* KC_SHARED_END */');

const browserApp = 'const pluginVersion = ' + JSON.stringify(PLUGIN_VERSION) + ';\nconst fileIcons = ' +
  JSON.stringify({folder:icon('folder'),copy:icon('copy'),notes:icon('notes')}) + ';\n' + String.raw`
const words = {
  manual: ['Ręcznie wczytane','Manually loaded'],
  manualFavorites: ['Ulubione z wczytanych','Favorites from loaded files'],
  manualScope: ['Pliki wybrane na czas sesji.','Files selected for this session.'],
  manualTitle: ['Wczytaj rozmowy','Load conversations'],
  manualFiles: ['Wybierz pliki','Choose files'],
  manualFolder: ['Wybierz folder','Choose folder'],
  manualClear: ['Wyczyść tę sesję','Clear this selection'],
  manualDrop: ["Przeciągnij pliki tutaj", "Drag files here"],
  manualBadge: ['Ręcznie wczytana','Manually loaded'],
  manualEmpty: ['Wskaż pliki lub folder, aby wrócić do ręcznie wczytanych rozmów.', 'Choose the files or folder to return to manually loaded chats.'],
  manualProgress: ['Wczytywanie: {done} / {total}','Loading: {done} / {total}'],
  manualResult: ['Dodano: {added} · Powtórzone: {duplicate} · Błędne: {invalid} · Pominięte przez limit: {limited}',
    'Added: {added} · Duplicates: {duplicate} · Invalid: {invalid} · Over limit: {limited}'],
  manualNoFiles: ['Nie znaleziono plików rozmów JSON.','No conversation JSON files found.'],
  printPdf: ['Drukuj / PDF','Print / PDF'],
  showOriginal: ['Pokaż plik w folderze','Show file in folder'],
  copyOriginal: ['Kopiuj ścieżkę pliku','Copy file path'],
  originalShown: ['Wybrano plik w Eksploratorze.','File selected in Explorer.'],
  originalCopied: ['Skopiowano ścieżkę pliku.','File path copied.'],
  originalUnavailable: ['Ścieżka pliku jest niedostępna albo plik się zmienił.','The path is unavailable or the file has changed.'],
  explorerUnavailable: ['Nie udało się wskazać pliku w Eksploratorze.','File Explorer could not select the file.'],
  manualPath: ['Przeglądarka nie udostępnia pełnej ścieżki ręcznie wybranego pliku.','The browser does not expose the full path of a manually selected file.'],
  pathFallback: ['Zaznaczona ścieżka jest gotowa do skopiowania.','The selected path is ready to copy.'],
  titleCustom: ['Własny tytuł','Custom title'],
  titleSource: ['Tytuł zapisany w pliku','Title saved in the file'],
  titleFallback: ['Tytuł zastępczy','Fallback title'],

  availableCount: ['Cała biblioteka','All available'],
  results: ['Wyniki: {count}', 'Results: {count}'],
  favoriteRatio: ['Ulubione: {shown} z {total}', 'Favorites: {shown} of {total}'],
  hiddenRatio: ['Ukryte: {shown} z {total}', 'Hidden: {shown} of {total}'],
  outsideFilter: ['Pozostałe są poza zakresem lub wyszukiwaniem.', 'The others are outside the current scope or search.'],
  openLibrary: ['Cała biblioteka','Full library'],
  missingSelection: ['W tym widoku poprzednia rozmowa lub wersja jest niedostępna.', 'The previous chat or version is unavailable in this view.'],
  missingSnapshot: ['Wybrana kopia jest niedostępna. Pokazano całą bibliotekę.', 'The selected backup is unavailable. Showing the full library.'],
  untitled: ['Rozmowa bez tytułu','Untitled conversation'],
  notes: ['Notatka','Note'],
  category: ['Kategoria','Category'],
  noCategory: ['Opcjonalna kategoria','Optional category'],
  storedNote: ['Obecna zapisana notatka','Current saved note'],
  continueDraft: ['Zachowaj szkic i przyjmij aktualny stan','Keep draft and use the current baseline'],
  annotationChanged: ['Inna karta zmieniła ten wpis. Sprawdź najnowszą wersję przed zapisem.', 'Another tab changed this entry. Review the latest values before saving.'],
  legacyHighlight: ['Dawne zakreślenie bez identyfikatora wersji','Legacy highlight without a version identifier'],
  readerOptions: ['Ustawienia i pomoc','Settings and help'],
  exportActive: ['Otwarta rozmowa','Open conversation'],
  exportList: ['Wyniki listy','Current results'],
  exportFavorites: ['Ulubione w bibliotece','Library favorites'],
  exportLibrary: ['Cała biblioteka','Full library'],
  exportHidden: ['Uwzględnij ukryte','Include hidden chats'],
  exportExcluded: ['Ukryte są pomijane, o ile zakres ich nie obejmuje.', 'Hidden chats are omitted unless the scope includes them.'],
  exportHiddenOnly: ['Lista obejmuje tylko ukryte rozmowy.', 'The list includes hidden chats only.'],
  exportSelected: ["Zapis obejmuje otwartą wersję.", "Export uses the open version."],
  exportStarted: ['Pobieranie eksportu uruchomione.','Export download started.'],
  printFont: ['Tekst wydruku','Print size'],
  originals: ['Oryginalne zapisy ({count})','Original records ({count})'],
  uniqueVersions: ['Wersje treści','Content versions'],
  storedCopies: ['Zapisy: {count}','Records: {count}'],
  titleVariants: ['Tytuły źródłowe: {count}','Source titles: {count}'],
  originVariants: ['Niezależne rozmowy: {count}','Independent chats: {count}'],
  metadataBytes: ['Notatki, oznaczenia i ustawienia','Notes, annotations and preferences'],
  transferNote: ["Kopie na tym samym dysku nie chronią przed jego awarią.", "Backups on the same disk do not protect against drive failure."],
  conflicts: ['Konflikty danych użytkownika','Annotation conflicts'],
  conflictIncoming: ['Wpis do rozpatrzenia','Pending entry'],
  conflictCurrent: ['Obecny wpis','Current entry'],
  conflictNoTarget: ['Brak zgodnej rozmowy. Wpis pozostaje dostępny w eksporcie metadanych.','No matching chat. The entry remains in metadata exports.'],
  conflictKeep: ['Zachowaj obecne','Keep current'],
  conflictMerge: ['Połącz notatki i zakreślenia','Merge notes and highlights'],
  conflictUse: ['Zastosuj importowane','Use imported'],
  conflictConfirm: ['Zastosować wybraną decyzję do tego konfliktu?', 'Apply this decision to the conflict?'],
  sourceLibrary: ["Biblioteka", "Library"],
  sourceArchive: ["Archiwum", "Archive"],
  filterAll: ["Wszystkie", "All"],
  filterFav: ["Ulubione", "Favorites"],
  filterHidden: ["Ukryte", "Hidden"],
  dismiss: ["Zamknij", "Dismiss"],
  diagnosticDetails: ["Szczegóły diagnostyczne", "Diagnostic details"],
  diskSizes: ["Szczegółowe rozmiary danych", "Detailed data sizes"],
  diskLocations: ["Lokalizacje plików i folderów", "File and folder locations"],
  offlineMini: ["Działa bez LM Studio.", "Works without LM Studio."],
  manualDropHint: ["Jeden lub wiele plików JSON", "One or more JSON files"],
  manualReadOnly: ["Oryginalne pliki pozostają bez zmian.", "Original files stay intact."],
  exportScope: ["Zakres zapisu", "Export scope"],
  exportFormat: ["Format pliku", "File format"],
  plain: ["Zwykły tekst", "Plain text"],
  markdown: ["Markdown", "Markdown"],
  exportNoBackup: ["Eksport do pliku nie tworzy kopii zapasowej.", "Exporting to a file does not create a backup."],
  metaExportAction: ["Eksportuj", "Export"],
  metaImportAction: ["Importuj", "Import"],
  metaSaveCaption: ["Zapisz ustawienia", "Save settings"],
  metaReadCaption: ["Przywróć ustawienia", "Restore settings"],
  metaFavorites: ["Ulubione", "Favorites"],
  metaNotes: ["Notatki", "Notes"],
  metaTitles: ["Własne tytuły", "Custom titles"],
  metaHighlights: ["Zakreślenia", "Highlights"],
  metaHidden: ["Ukryte rozmowy", "Hidden chats"],
  metaPreferences: ["Ustawienia czytnika", "Reader preferences"],
  metaScope: ["Obejmuje też kategorie i nierozstrzygnięte konflikty. Ścieżki i zgoda wtyczki są zapisywane osobno.", "Includes categories and unresolved conflicts. Plugin paths and consent are stored separately."],
  source: ["Źródło rozmów i kopii zapasowych", "Chat and backup source"],
  live: ["Aktualne rozmowy LM Studio", "Current LM Studio conversations"],
  combined: ["Wszystkie dostępne rozmowy", "All available conversations"],
  archives: ["Wszystkie kopie zapasowe", "All archive backups"],
  latest: ["Najnowsza kopia zapasowa", "Latest backup"],
  last10: ['Ostatnie 10 kopii', 'Last 10 backups'],
  last30: ['Ostatnie 30 kopii', 'Last 30 backups'],
  snapshot: ["Wybierz kopię według daty i godziny…", "Choose a backup by date and time…"],
  liveScope: ['Przeglądasz rozmowy zapisane obecnie przez LM Studio.', 'You are viewing chats currently saved by LM Studio.'],
  combinedScope: ['Najnowsza dostępna treść każdej rozmowy, także rozmów usuniętych z LM Studio.', 'Latest available content for each chat, including chats deleted from LM Studio.'],
  archivesScope: ['Najnowsza zapisana treść każdej rozmowy ze wszystkich kopii.', 'Latest saved content for each chat across all backups.'],
  latestScope: ['Stan rozmów w najnowszej pełnej kopii.', 'Conversation state in the latest full backup.'],
  last10Scope: ['Najnowsza treść każdej rozmowy z ostatnich 10 kopii.', 'Latest content for each chat in the last 10 backups.'],
  last30Scope: ['Najnowsza treść każdej rozmowy z ostatnich 30 kopii.', 'Latest content for each chat in the last 30 backups.'],
  snapshotScope: ['Przeglądasz kopię z {date}.', 'You are viewing the backup from {date}.'],
  backup: ['Utwórz kopię', 'Create backup'],
  backupMini: ['Całe źródło LM Studio','Entire LM Studio source'],
  backupHelp: ['Wszystkie aktualne rozmowy LM Studio, niezależnie od filtra.', 'All current LM Studio conversations, across filters.'],
  liveCount: ['Aktualne rozmowy', 'Current chats'],
  archiveCount: ['Archiwum', 'Archived'],
  copyCount: ['Kopie', 'Backups'],
  capsuleSize: ['Dane Kapsuły', 'Capsule data'],
  latestCopy: ['Ostatnia kopia', 'Latest backup'],
  noCopy: ['Brak kopii', 'No backups'],
  openArchives: ['Przeglądaj zapisane rozmowy', 'Browse saved chats'],
  folderUnavailable: ['Skonfigurowany folder jest niedostępny.', 'The configured folder is unavailable.'],
  openFolder: ["Otwórz archiwum", "Open archive"],
  diskDetails: ["Dane i archiwum", "Data and archive"],
  rebuild: ['Odbuduj indeks', 'Rebuild index'],
  offline: ['Pobierz czytnik offline', 'Download offline reader'],
  offlineHelp: ['Otwórz pobrany HTML i wczytaj zapisany folder kopii. Czytnik offline umożliwia wyszukiwanie i eksport zapisanych rozmów bez uruchamiania wtyczki.', 'Open the downloaded HTML and select a saved backup folder. The offline reader searches and exports saved chats without the plugin running.'],
  pickSnapshot: ['Wybierz kopię zapasową', 'Choose a backup'],
  findDate: ['Data kopii (RRRR-MM-DD)', 'Backup date (YYYY-MM-DD)'],
  pickAgain: ['Zmień datę kopii', 'Change backup date'],
  close: ['Zamknij', 'Close'],
  prev: ['Wstecz', 'Previous'],
  next: ['Dalej', 'Next'],
  page: ['Strona {page} z {pages}', 'Page {page} of {pages}'],
  list: ['Lista rozmów', 'Conversation list'],
  selectConversation: ['Wybierz rozmowę', 'Choose a conversation'],
  selectHelp: ['Wybierz rozmowę z listy po lewej.', 'Select a conversation from the list.'],
  empty: ['Brak rozmów w tym widoku', 'No chats in this view'],
  noResults: ['Brak wyników', 'No results'],
  clearSearch: ['Zmień wyszukiwaną frazę lub wybierz inne źródło.', 'Change the search query or select another source.'],
  emptyHelp: ['Wybierz inne źródło lub zmień filtr biblioteki.', 'Choose another source or change the library filter.'],
  chatsFound: ['Pasujące rozmowy: {count}', 'Matching chats: {count}'],
  noSnapshots: ['Nie znaleziono zapisanych kopii.', 'No saved backups found.'],
  loadingLive: ['Wczytywanie aktualnych rozmów…', 'Loading current chats…'],
  loading: ['Wczytywanie rozmów…', 'Loading chats…'],
  loadingChat: ['Wczytywanie rozmowy…', 'Loading conversation…'],
  loadingSnapshots: ['Wczytywanie kopii…', 'Loading backups…'],
  indexing: ['Porządkowanie archiwum – przetworzono {processed} z {total} kopii.', 'Organizing the archive – processed {processed} of {total} backups.'],
  indexingUnknown: ['Przygotowywanie indeksu archiwum…', 'Preparing the archive index…'],
  indexingWait: ['Lista będzie dostępna po zakończeniu indeksowania.', 'The list will be available when indexing is complete.'],
  indexError: ['Indeks archiwum jest niedostępny. Odbuduj go w sekcji „Dane i archiwum”.', 'The archive index is unavailable. Rebuild it under “Data and archive”.'],
  rebuildConfirm: ['Odbudować indeks z zapisanych plików? Czas operacji zależy od liczby kopii.', 'Rebuild the index from saved files? The time required depends on the number of backups.'],
  rebuildDone: ['Indeks archiwum został odbudowany.', 'The archive index was rebuilt.'],
  sourceUnavailable: ['Folder aktualnych rozmów LM Studio jest niedostępny. Możesz przeglądać zapisane rozmowy.', 'The current LM Studio conversation folder is unavailable. You can browse saved chats.'],
  partialSource: ['Nie udało się odczytać wszystkich rozmów z folderu LM Studio.', 'Some chats in the LM Studio folder could not be read.'],
  partialArchive: ['Nie udało się odczytać wszystkich zapisanych danych. Widoki archiwalne mogą być niepełne.', 'Some saved data could not be read. Archive views may be incomplete.'],
  archiveUnavailable: ['Folder archiwum jest niedostępny. Sprawdź jego lokalizację w ustawieniach wtyczki.', 'The archive folder is unavailable. Check its location in the plugin settings.'],
  currentUnavailable: ['Status aktualnych rozmów jest niedostępny.', 'The status of current chats is unavailable.'],
  statsUnavailable: ['Nie udało się odczytać bieżących informacji o danych.', 'Unable to read current data information.'],
  unprotected: ['Do zabezpieczenia · nowe rozmowy: {new}, zmienione rozmowy: {changed}.', 'Needs backup · new chats: {new}, changed chats: {changed}.'],
  protected: ['Wszystkie aktualne rozmowy posiadają zapisaną kopię treści.', 'All current chats have a saved copy of their content.'],
  emptySource: ['W aktualnym folderze LM Studio nie ma rozmów.', 'The current LM Studio folder contains no chats.'],
  diskHelp: ['Kopie lokalne znajdują się na wskazanym dysku.', 'Local backups are stored on the indicated drive.'],
  backupWorking: ['Tworzenie kopii zapasowej…', 'Creating backup…'],
  backupDone: ['Kopia zapasowa została utworzona · {date}.', 'Backup created · {date}.'],
  backupIdentical: ['Aktualny stan rozmów jest już zapisany. Nie utworzono dodatkowej kopii.', 'The current state of your chats is already saved. No additional backup was created.'],
  historicalReadChange: ['Plik wcześniejszej kopii zmienił się podczas odczytu.', 'A previous backup file changed while being read.'],
  stagedUnstable: ['Metadane pliku tymczasowego nie ustabilizowały się.', 'Temporary file metadata did not stabilize.'],
  stagedChanged: ['Zmieniła się tożsamość lub właściwości pliku tymczasowego.', 'The temporary file identity or attributes changed.'],
  stagedMismatch: ['Zapisane bajty różnią się od danych źródłowych.', 'Written bytes differ from the source data.'],
  finalVerificationFailed: ['Końcowa weryfikacja kopii nie powiodła się.', 'Final backup verification failed.'],
  backupIndexFailed: ['Zapis kopii zakończył się pomyślnie. Nie udało się zaktualizować indeksu.', 'The backup was saved, but the index could not be updated.'],
  backupIdenticalIndexFailed: ['Stan bez zmian. Aktualizacja indeksu nie powiodła się.', 'The data is unchanged. The index update failed.'],
  backupFailed: ["Nie udało się utworzyć kopii.", "Backup could not be created."],
  backupUnconfirmed: ['Nie potwierdzono wyniku zapisu kopii.', 'The backup result could not be confirmed.'],
  backupReconnect: ['Otwórz Kapsułę ponownie z LM Studio i sprawdź licznik kopii przed ponowieniem.', 'Open Knowledge Capsule again from LM Studio and check the backup count before trying again.'],
  noSpace: ['Za mało wolnego miejsca na dysku docelowym.', 'There is not enough free space on the destination drive.'],
  readOnly: ['Brak uprawnień do zapisu w folderze archiwum.', 'The archive folder is not writable.'],
  busy: ['Inna operacja jest w toku. Spróbuj ponownie po jej zakończeniu.', 'Another operation is in progress. Try again once it has finished.'],
  invalidJson: ['Co najmniej jeden plik JSON jest nieprawidłowy.', 'At least one JSON file is invalid.'],
  readChange: ["Źródło zmieniało się podczas weryfikacji. Uruchom DIAGNOSTYKA-WINDOWS.cmd.", "The source changed during verification. Run DIAGNOSTYKA-WINDOWS.cmd."],
  fileTooLarge: ['Plik przekracza rozmiar obsługiwany przez import.', 'The file exceeds the supported import size.'],
  notAuthorized: ['Sesja wygasła lub jest niedostępna. Otwórz Kapsułę ponownie z LM Studio.', 'The session expired or is unavailable. Open Knowledge Capsule again from LM Studio.'],
  connection: ['Brak połączenia z czytnikiem lokalnym. Uruchom Kapsułę ponownie z LM Studio lub otwórz zapisany czytnik offline.', 'The local reader is disconnected. Open Knowledge Capsule again from LM Studio or use a saved offline reader.'],
  unexpected: ['Nie udało się wykonać operacji. Spróbuj ponownie.', 'The operation failed. Try again.'],
  detailUnavailable: ['Nie udało się odczytać tej wersji rozmowy. Odśwież czytnik, aby pobrać aktualny stan.', 'This version could not be read. Reload the reader to fetch the latest state.'],
  versionHistory: ['Historia i źródła rozmowy ({count})', 'Conversation history and sources ({count})'],
  versionExplain: ['Każdy wpis wskazuje oryginalny plik. Ta sama treść może występować w kilku kopiach lub plikach.', 'Each entry identifies an original file. The same content can appear in several backups or files.'],
  versionResult: ['Dopasowanie może być w notatce, innej wersji lub szczegółach pliku.', 'The match may be in a note, another version, or the file details.'],
  liveBadge: ['LM Studio · aktualna', 'LM Studio · current'],
  archiveBadge: ['Archiwum · {date}', 'Archive · {date}'],
  newBadge: ['Nowa', 'New'],
  changedBadge: ['Zmieniona', 'Changed'],
  savedBadge: ['Treść zapisana', 'Content saved'],
  sourcePath: ['Folder źródłowy LM Studio', 'LM Studio source folder'],
  archivePath: ['Folder archiwum', 'Archive folder'],
  snapshotBytes: ['Pełne kopie JSON', 'Full JSON backups'],
  diskReading: ['Trwa pomiar wszystkich plików…', 'Measuring all files…'],
  diskEstimate: ['Widoczne wartości obejmują zindeksowane kopie i dane poza folderem kopii.', 'Displayed values cover indexed backups and data outside the backups folder.'],
  matchVersion: ['Otwórz pasującą wersję', 'Open matching version'],
  indexBytes: ['Indeks', 'Index'],
  readerBytes: ['Czytnik', 'Reader'],
  otherBytes: ['Pozostałe dane', 'Other data'],
  totalBytes: ['Łączny rozmiar plików', 'Total file size'],
  allocatedBytes: ['Miejsce zajęte na dysku', 'Allocated disk space'],
  freeBytes: ['Wolne miejsce na dysku docelowym', 'Free space on destination drive'],
  latestBytes: ['Rozmiar ostatniej kopii', 'Latest backup size'],
  unknown: ['Niedostępne', 'Unavailable'],
  folderOpened: ['Otwarto folder archiwum.', 'Archive folder opened.'],
  metaHeading: ['Kopia notatek i ustawień', 'Notes and settings backup'],
  metaHelp: ["Notatki są w tym profilu przeglądarki. Eksportuj osobny plik JSON przed zmianą profilu lub usunięciem danych witryny.", "Notes stay in this browser profile. Export a separate JSON file before switching profiles or clearing site data."],
  exportTools: ['Zapis rozmów', 'Save conversations'],
  save: ['Zapisz', 'Save'],
  saving: ['Zapisywanie…', 'Saving…'],
  noteSaved: ['Zapisano notatkę.', 'Note saved.'],
  metaFailure: ['Nie udało się zapisać ustawienia lub metadanych.', 'The preference or metadata could not be saved.'],
  metaUnavailable: ['Nie udało się odczytać notatek i ustawień.', 'Notes and preferences could not be read.'],
  importConfirm: ['Zaimportować notatki i ustawienia? Import uzupełni bibliotekę metadanych.', 'Import notes and settings? This adds the data to your library metadata.'],
  importInvalid: ['Nie udało się zaimportować pliku. Wybierz JSON wyeksportowany przez czytnik Kapsuły.', 'Import failed. Choose a JSON file exported by the Capsule reader.'],
  importDone: ['Zaimportowane wpisy: {count}. Wpisy do zachowania na później: {unresolved}.', 'Imported entries: {count}. Unapplied entries: {unresolved}.'],
  unresolved: ['Wpisy do zachowania na później: {count}. Eksport obejmuje również te wpisy.', 'Unapplied entries: {count}. These entries are included in export.'],
  savedChat: ['Przywrócono rozmowę.', 'Chat restored.'],
  hiddenChat: ['Rozmowę przeniesiono do widoku „Ukryte rozmowy”.', 'Chat moved to “Hidden chats”.'],
  local: ['Lokalna biblioteka rozmów AI z LM Studio', 'Local AI chat library for LM Studio'],
  subhead: ['Przeglądaj, porządkuj i zabezpieczaj rozmowy', 'Read, organize and back up your chats'],
};

const errorKeys = {
  SOURCE_UNAVAILABLE: 'sourceUnavailable', INDEX_UNAVAILABLE: 'indexError', INDEXING: 'indexingUnknown',
  BUSY: 'busy', NO_SPACE: 'noSpace', INVALID_JSON: 'invalidJson', NOT_AUTHORIZED: 'notAuthorized',
  CONNECTION: 'connection', READ_ONLY: 'readOnly', ARCHIVE_LOCATION_REJECTED: 'archiveUnavailable',
  FILE_LOCATION_UNAVAILABLE:'originalUnavailable', EXPLORER_UNAVAILABLE:'explorerUnavailable',
  FILE_CHANGED: 'detailUnavailable', DETAIL_UNAVAILABLE: 'detailUnavailable',
  EACCES: 'readOnly', EPERM: 'readOnly', EROFS: 'readOnly', REQUEST_TOO_LARGE: 'fileTooLarge',
  FOLDER_UNAVAILABLE: 'folderUnavailable',
  SOURCE_CHANGED_DURING_READ: 'readChange', ARCHIVE_CHANGED_DURING_READ: 'historicalReadChange',
  STAGED_METADATA_UNSTABLE: 'stagedUnstable', STAGED_FILE_CHANGED: 'stagedChanged',
  STAGED_CONTENT_MISMATCH: 'stagedMismatch', BACKUP_FINAL_VERIFICATION_FAILED: 'finalVerificationFailed',
  METADATA_CHANGED: 'annotationChanged', INDEX_UPDATE_FAILED: 'indexError', ARCHIVE_UNAVAILABLE: 'archiveUnavailable',
};

const state = {
  range: 'combined', snapshot: '', view: 'all', page: 1, total: 0, pageSize: 1, rows: [], counts: null,
  connectionIssue: '', status: null, progress: {state: 'idle'}, sourceFailed: false, statusFailed: false, backupBusy: false,
  manualCount:0, manualBusy:false, pending: true, listError: null, detailLoading: false, detailError: null, detail: null, historyOpen: false, notesOpen: false, originals: false, globalFlags: null,
  selected: null, selectedVersion: null, notice: null, metadataReady: false, unresolved: 0,
  snapshotPage: 1, snapshotItems: [], snapshotTotal: 0, snapshotPageSize: 1, snapshotError: null, snapshotBusy: false,
};
let listGeneration = 0, detailGeneration = 0, snapshotGeneration = 0, progressTask = null;
let listController, detailController, snapshotController, searchTimer, snapshotTimer;
let metadata = Object.create(null), preferences = Object.create(null), positions = Object.create(null);
let zoomValue = '100', sidebarWidth = 320, dragging = null, readingTimer;
const metadataWrites = new Set();
const writingPreferences = new Map();
let printSize = '6';

const workspaceKey = 'kc-card-workspace-v1';
let resume = null, restoring = true;
const panelIds = ['kcManual','kcArchiveDetails','kcExport','kcConflicts','kcMetaPanel'];
function readWorkspace() {
  if(card)return;
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem(workspaceKey) || 'null'); } catch { return; }
  if (!saved || typeof saved !== 'object') return;
  if (['combined','live','archives','latest','last10','last30','snapshot','manual'].includes(saved.range)) state.range = saved.range;
  if (state.range === 'snapshot') {
    if (/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/.test(saved.snapshot)) state.snapshot = saved.snapshot;
    else state.range = 'combined';
  }
  if (['all','favorites','hidden'].includes(saved.view)) state.view = saved.view;
  if (Number.isSafeInteger(saved.page) && saved.page > 0) state.page = saved.page;
  if (typeof saved.q === 'string') $('search').value = saved.q.slice(0,500);
  state.notesOpen = saved.notes === true;
  state.historyOpen = saved.history === true;
  state.originals = saved.originals === true;
  for (const id of panelIds) $(id).open = Array.isArray(saved.panels) && saved.panels.includes(id);
  if (['active','list','favorites','library'].includes(saved.exportScope)) $('kcExportScope').value = saved.exportScope;
  $('kcExportHidden').checked = saved.exportHidden === true;
  if (/^[a-f0-9]{64}$/.test(saved.entity)) resume = {
    entity:saved.entity, content:saved.content, original:saved.original, top:Number(saved.top) || 0,
    listTop:Number(saved.listTop) || 0, page:Number(saved.historyPage) || 1,
  };
}
function saveWorkspace() {
  if(card)return;
  if (restoring) return;
  try {
    const view = $('view');
    const data = {
      range:state.range, snapshot:state.snapshot, view:state.view, page:state.page, q:$('search').value,
      entity:active?.entityId || state.selected?.entityId, content:active?.contentKey, original:active?.id,
      top:active ? view.scrollTop : 0, listTop:$('kcListScroll').scrollTop,
      history:state.historyOpen, notes:state.notesOpen, originals:state.originals, historyPage:state.detail?.versionPage,
      panels:panelIds.filter(id=>$(id).open), exportScope:$('kcExportScope').value, exportHidden:$('kcExportHidden').checked,
    };
    sessionStorage.setItem(workspaceKey,JSON.stringify(data));
  } catch { /* The reader works when browser session storage is disabled. */ }
}
function markInView(mark, chat) {
 return mark.version ? mark.version === chat.contentKey : mark.rawVersion ? mark.rawVersion===chat.rawHash : Boolean(mark.before || mark.after);
}
function visibleMarks(chat) {
 const entries = Array.isArray(meta(chat).marks) ? meta(chat).marks.filter(mark=>markInView(mark,chat)) : [];
 return entries.map(mark => ({...cleanMarks([mark])[0],version:mark.version || (mark.rawVersion ? chat.contentKey : undefined)}));
}
function updateMarks(chat, replacements) {
 const stored = Array.isArray(meta(chat).marks) ? meta(chat).marks : [];
 return setMeta(chat,{marks:[...stored.filter(mark=>mark.version !== chat.contentKey && !(mark.rawVersion&&mark.rawVersion===chat.rawHash)),
   ...replacements.filter(mark=>mark.version === chat.contentKey)]});
}

function tx(key, vals = {}) {
  return (words[key]?.[uiLang === 'en' ? 1 : 0] || key).replace(/\{(\w+)\}/g, (_, field) => String(vals[field] ?? ''));
}
function number(n) {
  return Number.isFinite(n) ? new Intl.NumberFormat(uiLang).format(n) : '—';
}
function date(name) {
  const match = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})$/.exec(name || '');
  if (!match) return String(name || '—');
  const [,y,m,d,h,mi,s] = match;
  const day = uiLang === 'pl' ? d+'.'+m+'.'+y : y+'-'+m+'-'+d;
  return day+' · '+h+':'+mi+':'+s;
}
function bytes(n) {
  if (!Number.isFinite(n) || n < 0) return tx('unknown');
  const units = ['B','KiB','MiB','GiB','TiB','PiB'];
  let value = n, unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return new Intl.NumberFormat(uiLang, {maximumFractionDigits: 2}).format(value)+' '+units[unit];
}
function errorMessage(code) {
  return tx(errorKeys[code] || 'unexpected');
}
function recordConnectionIssue(code) {
  if (state.connectionIssue === code) return;
  state.connectionIssue = code;
  renderStatus();
}
async function api(route, options){
 if(!card)return online(route,options);
 try{return await card.api(route,options)}catch(e){if(e.code&&e.name==='MetadataError')throw Error(e.code);throw e}
}
async function online(route, {body, signal, keepalive} = {}) {
  const options = {headers: {'X-KC-Request': '1'}, credentials: 'same-origin', cache: 'no-store', signal, keepalive};
  if (body !== undefined) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  let response;
  try { response = await fetch('./api/'+route, options); }
  catch (error) {
    if (error.name === 'AbortError') throw error;
    recordConnectionIssue('CONNECTION');
    throw new Error('CONNECTION');
  }
  let result;
  try { result = await response.json(); }
  catch {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (response.status === 401 || response.status === 403) {
      recordConnectionIssue('NOT_AUTHORIZED');
      throw new Error('NOT_AUTHORIZED');
    }
    throw new Error('SERVER_ERROR');
  }
  if (!response.ok || !result.ok) {
    if (result.code === 'NOT_AUTHORIZED') recordConnectionIssue(result.code);
    throw new Error(result.code || 'SERVER_ERROR');
  }
  recordConnectionIssue('');
  return result;
}
function operation(key, values, error) {
  if(key==='backupWorking'){renderStatus();return;}
  if(error) {
    const message = key === 'backupUnconfirmed' ? tx('backupReconnect') : errorMessage(error);
    kcToast('error',tx(key,values),message,error,'archive');
    return;
  }
  const kind=key==='backupDone'?'success':key==='backupIndexFailed'||key==='backupIdenticalIndexFailed'?'warning':'info';
  const message=key==='backupDone'?kcText('Wszystkie aktualne rozmowy zostały zabezpieczone.','All current conversations were backed up.'):
    key==='backupIdentical'?kcText('Nie utworzono dodatkowej kopii.','No additional backup was created.'):'';
  kcToast(kind,tx(key,values),message,'','archive');
}
function notice(key, values, error) {
  if(['missingSelection','missingSnapshot','unresolved'].includes(key)){state.notice={key,values,error};renderStatus();return;}
  const failure=error||['importInvalid','metaFailure','metaUnavailable','unexpected'].includes(key);
  kcToast(failure?'error':['hiddenChat','savedChat','fileCopied','fileRevealed'].includes(key)?'info':'success',
   tx(key,values),error ? errorMessage(error) : '',error || '');
}
function noticeText(value) {
  if (!value) return '';
  const message = tx(value.key, value.values);
  if (!value.error) return message;
  const code = value.key === 'backupFailed' ? ' [' + value.error + ']' : '';
  return message + ' ' + errorMessage(value.error) + code;
}
function chatId(chat) { return chat.entityId; }
function meta(chat) { return metadata[chatId(chat)] || {}; }
async function setMeta(chat, patch, original = {}) {
  const entityId = chatId(chat);
  if (!state.metadataReady || metadataWrites.has(entityId)) { notice('metaFailure', {}, state.metadataReady ? 'BUSY' : undefined); return false; }
  metadataWrites.add(entityId);
  try {
    const previous = meta(chat);
    const expected = Object.fromEntries(Object.keys(patch).map(key=>[key,Object.hasOwn(original,key)?original[key]:previous[key]??null]));
    const result = await api('metadata', {body: {entityId, patch, expected}});
    metadata[entityId] = result.metadata?.[entityId] ?? {...meta(chat), ...patch};
    refreshNoteIcons(chat);
    return true;
  } catch (error) {
    if (error.message === 'METADATA_CHANGED') await loadMetadata().catch(()=>undefined);
    notice('metaFailure', {}, error.message);
    return false;
  } finally {
    metadataWrites.delete(entityId);
  }
}

function savePreference(key, value, quiet = false) {
  value = String(value);
  if (!state.metadataReady || preferences[key] === value) return;
  preferences[key] = value;
  const pending = writingPreferences.get(key) || Promise.resolve();
  const write = pending.then(() => api('preferences', {body: {key,value}, keepalive: quiet})).catch(error => {
    if (preferences[key] === value) delete preferences[key];
    if (!quiet) notice('metaFailure', {}, error.message);
  });
  writingPreferences.set(key, write);
  void write.then(() => { if (writingPreferences.get(key) === write) writingPreferences.delete(key); });
}
function saveReading() {
  if (!renderedChat) return;
  const key = renderedChat.entityId+'~'+renderedChat.contentKey, top = Math.round($('view').scrollTop);
  if (positions[key] === top || !(top || positions[key])) return;
  delete positions[key];
  positions[key] = top;
}
function flushReading() {
  window.clearTimeout(readingTimer);
  saveReading();
  const recent = Object.fromEntries(Object.entries(positions).slice(-60));
  const value = JSON.stringify(recent);
  if (value !== '{}') savePreference('kw-reading-positions-v1', value, true);
}
function restoreReading() {
  $('view').scrollTop = Number(positions[renderedChat?.entityId+'~'+renderedChat?.contentKey] ?? positions[renderedChat?.id] ?? positions[renderedChat?.legacyId]) || 0;
}
function applyTheme(theme) {
  for (const value of ['light','navy','amoled']) document.body.classList.toggle(value, value === theme);
  for (const btn of document.querySelectorAll('[data-theme]')) btn.setAttribute('aria-pressed', String(btn.dataset.theme === theme));
}
function applySize(id, value, variable) {
  $(id).value = value;
  document.documentElement.style.setProperty(variable, value+'px');
}
function zoomFactor() { return Number(zoomValue)/100; }
function sidebarMax() { return Math.max(220, Math.min(600, document.querySelector('main').clientWidth-340)); }
function setSidebar(value, save = false) {
  const actual = Math.round(Math.max(220, Math.min(sidebarMax(), value)));
  document.documentElement.style.setProperty('--sidebar-width', actual+'px');
  $('sidebarGrip').setAttribute('aria-valuenow', String(actual));
  $('sidebarGrip').setAttribute('aria-valuemax', String(sidebarMax()));
  if (save) { sidebarWidth = actual; savePreference('kw-sidebar-width', actual); }
  return actual;
}
function applyScale() {
  const logical = window.innerWidth/zoomFactor();
  document.documentElement.style.setProperty('--ui-zoom', String(zoomFactor()));
  $('uiScale').value = zoomValue;
  document.body.classList.toggle('ui-narrow', logical <= 700 || window.innerWidth <= 700);
  document.body.classList.toggle('ui-compact', logical <= 1000 || window.innerWidth <= 850);
  setSidebar(sidebarWidth);
}
function preference(key, choices, fallback) {
  return choices.includes(preferences[key]) ? preferences[key] : fallback;
}
function applyPreferences() {
  uiLang = preference('kw-language', ['pl','en'], uiLang);
  applyTheme(preference('kw-theme', ['', 'light', 'navy', 'amoled'], ''));
  applySize('readingSize', preference('kw-reading-size', ['14','16','18','20'], '16'), '--reading-size');
  printSize = preference('kw-print-size', ['6','8','10','12','14'], '6');
  applySize('printSize', printSize, '--print-size');
  zoomValue = preference('kw-ui-scale', ['80','90','100','110','125','150'], '100');
  sidebarWidth = Number(preferences['kw-sidebar-width']) || 320;
  document.querySelector('input[name=kcFormat][value='+preference('kw-formatChat',['md','txt'],'txt')+']').checked=true;
  try {
    const values = JSON.parse(preferences['kw-reading-positions-v1'] || '{}');
    if (values && typeof values === 'object') Object.assign(positions, values);
  } catch {}
  applyScale();
  localize();
}
async function loadMetadata() {
  const data = await api('metadata');
  metadata = Object.assign(Object.create(null), data.metadata);
  preferences = Object.assign(Object.create(null), data.preferences);
  state.unresolved = data.legacyCount || 0;
  state.metadataReady = true;
  applyPreferences();
}

function renderStatus() {
  const stats = state.status?.stats;
  const disk = state.fullDisk || state.status?.disk;
  const ready = state.progress.state === 'ready';
  const unavailable = state.sourceFailed || sourceMissing(stats);
  $('latestcopy').querySelector('span').textContent = tx('latestCopy');
  $('latestcopy').querySelector('strong').textContent = ready && stats ? (stats.latest ? date(stats.latest) : tx('noCopy')) : '—';
  $('latestcopy').removeAttribute('title');
  $('kcLiveCount').textContent = unavailable ? tx('unknown') : number(stats?.liveCount);
  $('kcArchiveCount').textContent = ready && !stats?.archiveError ? number(stats?.archiveChats) : '—';
  $('kcCopyCount').textContent = ready && !stats?.archiveError ? number(stats?.snapshotCount) : '—';
  $('kcAvailableCount').textContent = ready && !stats?.archiveError ? number(stats?.combinedChats) : '—';
  $('kcConflicts').hidden = !state.unresolved;
  const protection = $('kcProtection');
  if (state.connectionIssue) protection.textContent = errorMessage(state.connectionIssue);
  else if (state.statusFailed) protection.textContent = tx('statsUnavailable');
  else if (stats?.archiveError) protection.textContent = tx('partialArchive') + ' [' + stats.archiveError + ']';
  else if (stats?.sourceError && !unavailable) protection.textContent = tx('partialSource') + ' [' + stats.sourceError + ']';
  else if (!ready || unavailable || !Number.isFinite(stats?.liveCount)) protection.textContent = '';
  else if (stats.liveCount === 0) protection.textContent = tx('emptySource');
  else if (!Number.isFinite(stats.newCount) || !Number.isFinite(stats.changedCount)) protection.textContent = tx('currentUnavailable');
  else protection.textContent = stats.newCount || stats.changedCount
    ? tx('unprotected', {new: number(stats.newCount), changed: number(stats.changedCount)}) : tx('protected');
  const index = $('kcIndexStatus');
  const progress = $('kcIndexProgress');
  $('kcManualOption').hidden = !state.manualCount && state.range!=='manual';
  $('kcManualClear').hidden = !state.manualCount;
  $('kcManualFiles').disabled = $('kcManualFolder').disabled = $('kcManualClear').disabled = state.manualBusy;
  const working = state.progress.state === 'indexing';
  const total = state.progress.total;
  const failed = state.progress.state === 'error';
  index.dataset.error = String(failed);
  index.textContent = working ? tx(total > 0 ? 'indexing' : 'indexingUnknown', {processed: number(state.progress.processed), total: number(total)})
    : failed ? (state.progress.error === 'CONNECTION' || state.progress.error === 'NOT_AUTHORIZED' ? errorMessage(state.progress.error) : tx('indexError') + (state.progress.error ? ' [' + state.progress.error + ']' : '')) : '';
  progress.hidden = !working || !(total > 0);
  if (!progress.hidden) {
    progress.max = total;
    progress.value = state.progress.processed;
    progress.setAttribute('aria-label', index.textContent);
  }
  $('kcSourceStatus').hidden = !unavailable;
  $('kcSourceMessage').textContent = unavailable ? tx('sourceUnavailable') : '';
  $('kcOpenArchives').hidden = !['live','combined'].includes(state.range);
  $('kcBackup').dataset.busy = String(state.backupBusy);
  $('kcBackup').title=tx('backupHelp');
  $('kcBackup').querySelector('[data-kc]').textContent = tx(state.backupBusy?'saving':'backup');
  $('kcBackup').disabled = state.backupBusy || unavailable || (!state.status && !state.statusFailed);
  $('kcRebuild').disabled = working || !!progressTask;
  $('kcOpenFolder').disabled = !disk?.archive;
  $('kcSourceFolder').disabled=unavailable;
  $('kcBackupsFolder').disabled=!disk?.archive;
  $('notice').textContent = noticeText(state.notice) || (state.unresolved ? tx('unresolved', {count: number(state.unresolved)}) : '');
  if ($('kcArchiveDetails').open) renderDisk();
  if(card)card.banner();
  updateExport();
}
function sourceMissing(stats) {
  return !!stats?.sourceError && !Number.isFinite(stats.liveCount);
}
function renderDisk() {
  const stats=state.status?.stats, disk=state.fullDisk || state.status?.disk;
  $('kcDiskStatus').textContent=!disk ? tx('statsUnavailable') : !state.fullDisk ? tx(state.diskBusy ? 'diskReading' : 'diskEstimate') : '';
  for (const id of ['kcDisk','kcDiskSizes','kcDiskLocations']) $(id).replaceChildren();
  if (!disk) return;
  const rows = (id, pairs) => {
   for (const [key,value] of pairs) {
    const pair=node('div',null,'kc-disk-item');
    pair.append(node('dt',tx(key)),node('dd',value || tx('unknown')));
    $(id).append(pair);
   }
  };
  rows('kcDisk',[
   ['copyCount',state.progress.state==='ready' ? number(stats?.snapshotCount) : '—'],
   ['totalBytes',bytes(disk.totalBytes)],['snapshotBytes',bytes(disk.snapshotBytes)],
   ['latestCopy',stats?.latest ? date(stats.latest) : tx('noCopy')],
   ['latestBytes',stats?.latest ? bytes(disk.latestBytes) : '—'],['freeBytes',bytes(disk.freeBytes)],
  ]);
  rows('kcDiskSizes',['metadataBytes','indexBytes','readerBytes','otherBytes','allocatedBytes'].map(key=>[key,bytes(disk[key])]));
  rows('kcDiskLocations',[['sourcePath',disk.source],['archivePath',disk.archive]]);
}

async function loadFullDisk() {
  const generation = (state.diskGeneration || 0) + 1;
  state.diskGeneration = generation;
  state.diskBusy = true; state.fullDisk = null; renderDisk();
  try { const result = await api('disk'); if (generation === state.diskGeneration) state.fullDisk = result.disk; }
  catch { /* Keep marked indexed figures available. */ }
  finally { if (generation === state.diskGeneration) { state.diskBusy = false; renderStatus(); } }
}
async function loadStatus() {
  try { state.status = await api('status'); state.manualCount=state.status.manualCount||0; state.statusFailed = false; }
  catch { state.status = null; state.statusFailed = true; }
  renderStatus();
}
function sourceLabel(chat) {
  return chat.manual ? tx('manualBadge') : chat.snapshot ? tx('archiveBadge', {date: date(chat.snapshot)}) : tx('liveBadge');
}
function renderScope() {
  const el = $('kcScope');
  el.textContent = ['snapshot','latest','manual'].includes(state.range)
    ? tx(state.range+'Scope', {date: date(state.snapshot)}) : '';
  if (state.range === 'latest' && state.status?.stats?.latest) el.append(' · '+date(state.status.stats.latest));
  const selector = $('snapshot');
  selector.value = state.range;
  if (state.range === 'snapshot') {
    const again = node('button', tx('pickAgain'));
    again.type = 'button'; again.className = 'kc-picker-again'; again.onclick = showPicker;
    el.append(' ', again);
  }
}
function updateFilters() {
  for (const [id, view, count] of [['allFilter','all','countAll'], ['favFilter','favorites','countFav'], ['hiddenFilter','hidden','countHidden']]) {
    $(id).setAttribute('aria-pressed', String(state.view === view));
    const local = state.counts?.[view], global = state.globalFlags?.[view];
    $(count).textContent = number(local);
    $(id).title = $(id).querySelector('[data-kc]').textContent + (Number.isFinite(global) && local < global ? ' · '+number(local)+' / '+number(global) : '');
  }
  $('kcResults').textContent = state.pending || state.listError ? '' : tx('results',{count:number(state.total)});
  const hint = $('kcFilterHint'), count = state.counts?.[state.view], total = state.globalFlags?.[state.view];
  hint.hidden = state.pending || !Number.isFinite(total) || !(count < total);
  hint.replaceChildren();
  if (!hint.hidden) {
    hint.append(tx(state.view === 'hidden' ? 'hiddenRatio' : 'favoriteRatio',{shown:number(count),total:number(total)}),
      ' · '+tx('outsideFilter'));
    const open = node('button',tx('openLibrary'));
    open.type='button'; open.onclick=()=>{ $('search').value=''; changeSource('combined'); };
    hint.append(open);
  }
}
function pagination(el, page, pages, change) {
  const focused = el.contains(document.activeElement) ? document.activeElement.dataset.direction : '';
  el.replaceChildren();
  el.hidden = pages <= 1;
  if (el.hidden) return;
  const previous = node('button', tx('prev'));
  const next = node('button', tx('next'));
  previous.type = next.type = 'button';
  previous.dataset.direction = 'prev'; next.dataset.direction = 'next';
  previous.disabled = page <= 1; next.disabled = page >= pages;
  previous.onclick = () => change(page-1);
  next.onclick = () => change(page+1);
  const current = node('span', tx('page', {page: number(page), pages: number(pages)}));
  current.setAttribute('aria-live', 'polite');
  el.append(previous, current, next);
  if (focused && document.hasFocus()) (focused === 'prev' && !previous.disabled || next.disabled ? previous : next).focus();
}
function renderList() {
  const list = $('list');
  list.setAttribute('aria-busy', String(state.pending));
  updateFilters();
  const q = $('search').value.trim().toLocaleLowerCase();
  $('searchDetails').hidden = !q;
  $('searchClear').hidden = !$('search').value;
  $('searchSummary').textContent = q && !state.pending && !state.listError ? tx('chatsFound', {count: number(state.total)}) : '';
  const focus = list.contains(document.activeElement) ? document.activeElement : null;
  const previousId = focus?.closest('.chatitem')?.dataset.chatid;
  const previousAction = focus?.dataset.action;
  let restore = null;
  list.replaceChildren();
  const rows = state.pending ? [] : state.rows;
  for (const chat of rows) {
    const item = node('div', null, 'chatitem');
    const annotations = meta(chat);
    item.classList.add(annotations.hidden ? 'is-hidden' : annotations.favorite ? 'is-favorite' : 'is-normal');
    item.dataset.chatid = chatId(chat);
    const choose = node('button', null, 'chatselect');
    choose.type = 'button'; choose.dataset.action = 'open';
    if (annotations.favorite) choose.classList.add('favoritechat');
    if (state.selected?.id === chat.id) { choose.classList.add('active'); choose.setAttribute('aria-current','true'); }
    const title = node('span', null, 'chatlabel');
    highlighted(title, displayTitle(chat) || tx('untitled'), q);
    const badges = node('span', null, 'kc-badges');
    badges.append(node('span', sourceLabel(chat), 'kc-badge '+(chat.snapshot ? '' : 'live')));
    if (annotations.category) badges.append(node('span',annotations.category,'kc-badge'));
    const protection = {new:'newBadge',changed:'changedBadge',saved:'savedBadge'}[chat.backupStatus];
    if (!chat.snapshot && protection) badges.append(node('span', tx(protection), 'kc-badge'));
    const marks = marksFor(chat);
    if (marks.length) {
      const counts = node('span', null, 'kwcounts');
      for (const [color, label] of [['yellow','Żółte'],['mint','Turkusowe'],['pink','Różowe']]) {
        const amount = marks.filter(mark => mark.color === color).length;
        if (!amount) continue;
        const badge = node('span', number(amount), 'kwmarkcount '+color);
        badge.title = tr(label)+tr(' zakreślenia: ')+number(amount);
        badge.setAttribute('aria-label', badge.title);
        counts.append(badge);
      }
      badges.append(counts);
    }
    choose.append(title, badges);
    choose.onclick = () => { void selectChat(chat, {remember: true}); };
    const actions = chatActions(chat);
    item.append(choose, actions);
    list.append(item);
    if (previousId === item.dataset.chatid) restore = [...item.querySelectorAll('button')].find(button => button.dataset.action === previousAction);
  }
  const pages = state.pending || state.listError ? 0 : Math.ceil(state.total / state.pageSize);
  const nav = $('kcListPages');
  pagination(nav, state.page, pages, page => {
    state.listTurnFocus = page > state.page ? 'next' : 'prev';
    state.page = page;
    void loadList();
  });
  if (!state.pending && state.listTurnFocus) {
    focusPage(nav, state.listTurnFocus, list.querySelector('.chatselect'));
    state.listTurnFocus = null;
  }
  if (restore && document.hasFocus()) restore.focus({preventScroll: true});
}
function chatActions(chat) {
  const annotations = meta(chat);
  const controls = node('div', null, 'chaticons');
  const star = node('button', annotations.favorite ? '★' : '☆', 'quickstar'+(annotations.favorite ? ' starred' : ''));
  star.type = 'button';
  star.title = tr(annotations.favorite ? 'Usuń z ulubionych' : 'Dodaj do ulubionych');
  star.setAttribute('aria-label', star.title+' · '+displayTitle(chat));
  star.setAttribute('aria-pressed', String(!!annotations.favorite));
  star.onclick = async () => { if (await setMeta(chat, {favorite: !annotations.favorite})) void loadList(); };
  const rename = iconButton('pencil', tr('Zmień tytuł rozmowy'), async () => {
    const value = await kcDialog({title:kcText('Zmień tytuł rozmowy','Rename conversation'),
      body:kcText('Puste pole przywraca tytuł źródłowy.','Clear the field to restore the original title.'),
      accept:tx('save'),value:annotations.customTitle || chat.title});
    if (value !== null && await setMeta(chat, {customTitle: value.trim().slice(0,200)})) { render(); if ($('search').value) void loadList(); }
  });
  const hide = iconButton(annotations.hidden ? 'eye' : 'hidden', annotations.hidden ? kcText('Przywróć widoczność','Restore visibility') : tr('Ukryj rozmowę'), async () => {
    if (await setMeta(chat, {hidden: !annotations.hidden})) { notice(annotations.hidden ? 'savedChat' : 'hiddenChat'); void loadList(); }
  });
  const note = iconButton('note', tr('Otwórz notatki rozmowy'), async () => {
    if (state.selected?.id !== chat.id || !active) await selectChat(chat, {remember: true});
    const panel = $('view').querySelector('.notepanel');
    if (panel && state.selected?.id === chat.id) { panel.open = true; panel.querySelector('textarea').focus(); }
  });
  hide.classList.toggle('kc-is-hidden',!!annotations.hidden);
  note.classList.add('noteindicator');
  updateNoteIcon(note, chat);
  for (const [button, action] of [[star,'favorite'],[rename,'rename'],[hide,'hide'],[note,'note']]) {
    button.dataset.action = action;
    button.disabled = !state.metadataReady;
    controls.append(button);
  }
  return controls;
}
const noteDrafts = new Map();
const noteSavedAt = new Map();
function editMeta(chat) {
  const entry=meta(chat), id=chatId(chat), draft=noteDrafts.get(id);
  const panel=node('details',null,'notepanel noprint');
  panel.open=state.notesOpen;
  panel.ontoggle=()=>{if(panel.isConnected){state.notesOpen=panel.open;saveWorkspace();}};
  const summary=node('summary',null,'notesummary');
  const wrapper=node('section',null,'metaedit');
  const area=node('textarea'),category=node('input');
  const categoryLabel=node('label',tx('category'));
  category.type='text';category.maxLength=80;category.placeholder=tx('noCategory');categoryLabel.append(category);
  area.maxLength=50000;area.placeholder=tr('Wpisz własne uwagi…');area.setAttribute('aria-label',tr('Notatka własna'));
  area.value=draft?.note ?? entry.note ?? '';
  category.value=draft?.category ?? entry.category ?? '';
  const bar=node('div',null,'notebar'),status=node('span',null,'notestatus');
  const save=node('button',tx('save'),'metaclear'),clear=node('button',tr('Wyczyść'),'metaclear');
  const actual=()=>({note:meta(chat).note??null,category:meta(chat).category??null});
  const dirty=()=>area.value!==(actual().note??'') || category.value.trim()!==(actual().category??'');
  let pending=false;
  let failed=false;
  let stale=false;
  function recordDraft(baseline=noteDrafts.get(id)?.original??actual()){
    if(dirty())noteDrafts.set(id,{note:area.value,category:category.value,original:baseline});
    else noteDrafts.delete(id);
  }
  function paint() {
    const note=actual().note;
    summary.textContent=tr(note?'▤ Notatki •':'▤ Notatki');
    summary.classList.toggle('hasnote',Boolean(note));
    area.disabled=category.disabled=(!state.metadataReady&&!card)||pending;
    save.disabled=stale||!state.metadataReady||pending||!dirty();
    clear.disabled=stale||!state.metadataReady||pending||!(note||area.value);
    const since=noteSavedAt.get(id);
    const saved=since!==undefined&&performance.now()-since<3000;
    kcUpdateNoteStatus(status,pending?'pending':failed?'error':dirty()?'dirty':saved?'success':note?'stored':'empty');
    if(saved)window.setTimeout(()=>{if(panel.isConnected)paint();},Math.max(1,3001-(performance.now()-since)));
  }
  area.oninput=category.oninput=()=>{failed=false;recordDraft();paint();};
  async function update(clearOnly=false){
    if(pending||(!clearOnly&&!dirty()))return;
    const before=noteDrafts.get(id)?.original??actual();
    const value=clearOnly?'':area.value, label=category.value.trim(), patch={};
    if(value!==(before.note??''))patch.note=value;
    if(!clearOnly&&label!==(before.category??''))patch.category=label;
    if(!Object.keys(patch).length){if(clearOnly){area.value='';recordDraft();paint();}return;}
    pending=true;failed=false;paint();
    const ok=await setMeta(chat,patch,before);
    pending=false;
    if(!ok){failed=true;paint();if(card&&noteDrafts.has(id)&&active?.entityId===id&&(before.note!==actual().note||before.category!==actual().category))renderDetail();return;}
    if(clearOnly)area.value='';
    if(!clearOnly)category.value=label;
    recordDraft(actual());
    if(clearOnly)noteSavedAt.delete(id);else noteSavedAt.set(id,performance.now());
    paint();
    if($('search').value.trim()||Object.hasOwn(patch,'category'))void loadList({keepSelection:true});
  }
  save.onclick=()=>{void update();};
  clear.onclick=async()=>{
    if(actual().note && !await kcDialog({title:kcText('Wyczyść notatkę','Clear note'),
     body:kcText('Zapisaną treść tej notatki usuniesz po potwierdzeniu.','This will remove the saved note text.'),
     accept:tr('Wyczyść'),kind:'error'}))return;
    await update(true);
  };
  kcNoteActions(status,clear,save,bar);wrapper.append(area,categoryLabel,bar);
  if(card){
    const txt=node('button',kcText('Pobierz TXT','Download TXT'),'metaclear');
    txt.onclick=()=>card.download('Note.txt','\uFEFF'+area.value);
    bar.insertBefore(txt,clear.parentElement===bar?clear:null);
  }
  if(draft&&(draft.original.note!==(entry.note??null)||draft.original.category!==(entry.category??null))){
    const current=node('p',tx('storedNote')+': '+(entry.note||tr('Brak notatki.')));
    const rebase=node('button',tx('continueDraft'),'metaclear');
    rebase.type='button';
    rebase.onclick=()=>{recordDraft(actual());failed=false;paint();current.remove();rebase.remove();area.focus();};
    if(card){
     stale=true;save.disabled=true;
     save.onclick=()=>{};
     clear.disabled=true;clear.onclick=()=>{};
     const warn=node('strong',kcText('Zapis zmienił się w innej karcie. Pobierz szkic przed zastąpieniem.','The saved text changed in another tab. Download your draft before replacing it.'));
     rebase.textContent=kcText('Wczytaj zapis zamiast szkicu','Replace draft with saved text');
     rebase.onclick=async()=>{
      if(await kcDialog({title:kcText('Zastąpić szkic?','Replace draft?'),body:kcText('Szkic tej notatki zostanie usunięty.','This draft will be discarded.'),accept:kcText('Wczytaj','Load')})){
       await loadMetadata();noteDrafts.delete(id);renderDetail();
      }
     };
     wrapper.append(warn);
    }
    wrapper.append(current,rebase);
  }
  panel.append(summary,wrapper);paint();return panel;
}

function renderHistory() {
  const detail = state.detail;
  if (!detail || (detail.versionCount <= 1 && !detail.versions.some(version=>version.copies > 1))) return;
  const panel = node('details', null, 'kc-detail noprint');
  panel.id = 'kcHistory'; panel.open = state.historyOpen;
  panel.ontoggle = () => { if (panel.isConnected) { state.historyOpen = panel.open; saveWorkspace(); } };
  panel.append(node('summary', tx('versionHistory', {count: number(detail.versionCount)})));
  const body = node('div');
  const total = detail.originalCount || detail.versionCount;
  const toggle = node('button', detail.grouped ? tx('originals',{count:number(total)}) : tx('uniqueVersions'));
  toggle.type = 'button';
  toggle.onclick = async () => {
    state.originals = detail.grouped;
    if (await selectVersion(state.selectedVersion,1,true)) $('view').querySelector('#kcHistory button')?.focus({preventScroll:true});
  };
  body.append(toggle,node('p', tx('versionExplain')));
  for (const version of detail.versions) {
    const selector = node('button', null, 'kc-version');
    selector.type = 'button';
    selector.append(node('strong', sourceLabel(version)), node('span', version.title || tx('untitled')));
    if (detail.grouped) {
      const flags = [tx('storedCopies',{count:number(version.copies)})];
      if (version.titles > 1) flags.push(tx('titleVariants',{count:number(version.titles)}));
      if (version.origins > 1) flags.push(tx('originVariants',{count:number(version.origins)}));
      selector.append(node('small',flags.join(' · ')));
    }
    if (!detail.grouped && version.sourceFile) selector.append(node('small', version.sourceFile));
    if (version.id === state.selectedVersion) selector.setAttribute('aria-current','true');
    selector.onclick = async () => {
      if (await selectVersion(version.id, detail.versionPage, true)) {
        $('view').querySelector('.kc-version[aria-current="true"]')?.focus({preventScroll: true});
      }
    };
    if (!detail.grouped && version.sourceFile && !version.manual) {
      const row = node('div',null,'kc-original-actions');
      row.append(selector,...fileActions(version));
      body.append(row);
    } else body.append(selector);
  }
  const nav = node('div', null, 'kc-page');
  const pageSize = detail.versionPageSize || state.historyPageSize || detail.versions.length || 1;
  pagination(nav, detail.versionPage || 1, Math.ceil(detail.versionCount/pageSize), async page => {
    if (await selectVersion(state.selectedVersion, page, true)) $('view').querySelector('#kcHistory .kc-page button:not(:disabled)')?.focus({preventScroll: true});
  });
  body.append(nav); panel.append(body);
  const view = $('view');
  const dock = view.querySelector('.kwdock');
  if (dock) dock.after(panel); else view.prepend(panel);
}
async function downloadOriginal(chat) {
 if(card)return card.original(chat);
 try {
  const response=await fetch('./api/original-json',{
   method:'POST',credentials:'same-origin',cache:'no-store',
   headers:{'X-KC-Request':'1','Content-Type':'application/json'},body:JSON.stringify({id:chat.id}),
  });
  if(!response.ok) {
   const {code}=await response.json();
   throw new Error(code || 'DETAIL_UNAVAILABLE');
  }
  const disposition=response.headers.get('Content-Disposition') || '';
  const encoded=disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const name=encoded ? decodeURIComponent(encoded) : '';
  if(!name || !/\.json$/i.test(name) || /[\\/]/.test(name)) throw new Error('DETAIL_UNAVAILABLE');
  kcSaveOriginal(await response.blob(),name);
 } catch(error) {
  kcToast('error',kcText('Nie można pobrać oryginalnego pliku JSON','Could not download the original JSON file'),
   errorMessage(error.message),errorKeys[error.message]?error.message:'DETAIL_UNAVAILABLE');
 }
}
function fileNotice(key) {
 notice(key);
 const current=state.notice;
 window.setTimeout(()=>{
  if(state.notice===current){state.notice=null;renderStatus();}
 },3800);
}
function fileActions(chat) {
 const actions = [];
 for (const [action,key,icon] of [['show','showOriginal','folder'],['path','copyOriginal','copy']]) {
  const button = node('button',null,'kc-file-button noprint');
  button.type='button'; button.dataset.fileAction=action;
  button.setAttribute('aria-label',tx(key)); button.title=tx(key);
  button.innerHTML=fileIcons[icon];
  button.onclick=async()=>{
   if(card&&!card.manage)return card.diskGuide();
   button.disabled=true;
   try {
    const result=await api('original',{body:{id:chat.id,action}});
    if (action==='show') fileNotice('originalShown');
    else {
     try { await navigator.clipboard.writeText(result.path); fileNotice('originalCopied'); }
     catch {
      const dialog=$('kcPathDialog'), input=$('kcPathText');
      input.value=result.path; dialog.showModal(); input.focus(); input.select();
     }
    }
   } catch (error) { notice(error.message==='EXPLORER_UNAVAILABLE'?'explorerUnavailable':'originalUnavailable'); }
   finally { button.disabled=false; }
  };
  actions.push(button);
 }
 return actions;
}

function renderDetail() {
  saveReading();
  const view = $('view');
  const wasOpen = active && renderedChat?.id === active.id && view.querySelector('.notepanel')?.open;
  view.replaceChildren();
  searchIndex = -1;
  renderedChat = active;
  renderedQuery = $('search').value.trim().toLocaleLowerCase();
  view.setAttribute('aria-busy', String(state.detailLoading));
  updateExport();
  searchNavUpdate();
  if (active) {
    renderChatBody(view, renderedQuery);
    updatePrintNote();
    const heading = view.querySelector('.kwdock h2');
    if (heading) {
      const source = node('div',sourceLabel(active),'muted kc-active-origin');
      if (active.sourceFile) {
        const originalName=node('span',active.sourceFile);
        const data=state.detail?.document;
        const originTitle=typeof data?.name==='string' && data.name.trim() || typeof data?.title==='string' && data.title.trim();
        originalName.title=tx(meta(active).customTitle?'titleCustom':originTitle?'titleSource':'titleFallback')+
         (originTitle?' · '+originTitle:'');
        source.append(originalName);
        if (active.manual) source.append(node('span',tx('manualPath'),'noprint'));
        else source.append(...fileActions(active));
      }
      heading.after(source);
      const matching = state.selected?.matchVersionId;
      if (renderedQuery && matching && matching!==state.selectedVersion) {
        const openMatch = node('button',tx('matchVersion'),'noprint kc-match-version');
        openMatch.type='button';
        openMatch.onclick=async()=>{ if (await selectVersion(matching,1,true)) $('view').focus({preventScroll:true}); };
        source.after(openMatch);
      } else if (renderedQuery && !searchHits().length) source.after(node('p', tx('versionResult'), 'muted noprint kc-active-origin'));
    }
    if (wasOpen && view.querySelector('.notepanel')) view.querySelector('.notepanel').open = true;
    renderHistory();
    restoreReading();
    return;
  }
  view.scrollTop = 0;
  const placeholder = node('div'); placeholder.id = 'kcEmpty';
  const line = (head, text) => placeholder.append(node('h2', head), node('p', text, 'muted'));
  if (state.detailLoading) line(tx('loadingChat'), '');
  else if (state.detailError) line(tx('selectConversation'), errorMessage(state.detailError));
  else if (state.listError) line(tx('empty'), errorMessage(state.listError));
  else if (state.progress.state === 'indexing') line(tx('indexingUnknown'), tx('indexingWait'));
  else if (state.pending) line(tx(state.range === 'live' ? 'loadingLive' : 'loading'), '');
  else if (renderedQuery && !state.rows.length) line(tx('noResults'), tx('clearSearch'));
  else if (!state.rows.length) line(tx('empty'),tx(state.range==='manual'?'manualEmpty':'emptyHelp'));
  else line(tx('selectConversation'), tx('selectHelp'));
  view.append(placeholder);
}
function render() { renderList(); renderDetail(); }
function resetDetail() {
  saveReading();
  detailGeneration++;
  detailController?.abort();
  active = null; renderedChat = null;
  state.selected = state.selectedVersion = state.detail = null;
  state.detailLoading = false; state.detailError = null;
  state.historyPageSize = null;
}
async function selectVersion(id, page = 1, showHistory = false, restore = null) {
  saveReading();
  const previous = active;
  const generation = ++detailGeneration;
  detailController?.abort();
  detailController = new AbortController();
  state.detailLoading = true;
  state.detailError = null;
  if (!showHistory) { active = null; renderedChat = null; renderDetail(); }
  else $('view').setAttribute('aria-busy', 'true');
  try {
    const query = new URLSearchParams({id, page: String(page),grouped:state.originals?'0':'1'});
    if (restore?.content && /^[a-f0-9]{64}$/.test(restore.content)) query.set('content',restore.content);
    const {detail} = await api('chat?'+query, {signal: detailController.signal});
    if (generation !== detailGeneration) return false;
    state.detail = detail;
    if ((detail.versionPage || 1) === 1) state.historyPageSize = detail.versions.length;
    state.selectedVersion = detail.item.id;
    if (showHistory) state.historyOpen = true;
    if (previous?.id === detail.item.id) active = previous;
    else {
      const sourceFile = detail.item.sourceFile || detail.versions.find(version => version.id === id)?.sourceFile || detail.item.legacyId || detail.item.title;
      const name = detail.item.snapshot ? detail.item.snapshot+'/conversations/'+sourceFile : sourceFile;
      active = {...parse(detail.document, name), ...detail.item, title:detail.item.title || tx('untitled')};
      if (restore?.content && restore.content !== detail.item.contentKey) notice('missingSelection');
      if (restore?.top != null && (!restore.content || restore.content === detail.item.contentKey)) {
        positions[active.entityId+'~'+active.contentKey] = restore.top;
      }
    }
    return true;
  } catch (error) {
    if (generation === detailGeneration && error.name !== 'AbortError') {
      if (showHistory && previous) notice('selectConversation', {}, error.message);
      else state.detailError = error.message;
    }
    return false;
  } finally {
    if (generation === detailGeneration) { state.detailLoading = false; renderDetail(); saveWorkspace(); }
  }
}
async function selectChat(chat, {remember = false, restore = null} = {}) {
  if (active && state.selected?.id === chat.id && state.selectedVersion === chat.id) return true;
  resetDetail();
  state.selected = chat;
  renderList();
  const originalParts = typeof restore?.original === 'string' ? restore.original.split('.') : [];
  const anchorParts = chat.id.split('.');
  const oldId = !chat.manual && originalParts[0]==='kc1' && originalParts[1] !== anchorParts[1] && /^[a-f0-9]{64}$/.test(originalParts[1])
    ? ['kc1',originalParts[1],anchorParts[1],anchorParts[3],anchorParts[4]].join('.') : '';
  let selected = oldId ? await selectVersion(oldId,restore.page || 1,state.historyOpen,restore) : false;
  if (state.selected?.id !== chat.id) return false;
  if (!selected) selected = await selectVersion(chat.id,restore?.page || 1,state.historyOpen,restore);
  if (selected && remember) savePreference('kapsula-wiedzy-last-chat', chat.entityId, true);
  return selected;
}
function listPending() {
  state.pending = true;
  state.listError = null;
  renderList();
  if (!active) renderDetail();
}
async function loadList({selectFirst = true, keepSelection = false} = {}) {
  const generation = ++listGeneration;
  listController?.abort();
  listController = new AbortController();
  const body = {range: state.range, view: state.view, page: state.page, q: $('search').value.trim()};
  if (state.range === 'snapshot') body.snapshot = state.snapshot;
  const target = resume || (keepSelection && state.selected ? {
    entity:active?.entityId || state.selected.entityId, content:active?.contentKey, original:active?.id, top:$('view').scrollTop,
    page:state.detail?.versionPage,
  } : null);
  if (target) body.focus = target.entity;
  listPending();
  try {
    const result = await api('list', {body, signal: listController.signal});
    if (generation !== listGeneration) return;
    if (body.range === 'live' && !sourceMissing(state.status?.stats)) state.sourceFailed = false;
    const lastPage = Math.max(1, Math.ceil(result.total / (result.pageSize || 1)));
    if (result.page > lastPage) { state.page = lastPage; void loadList({selectFirst,keepSelection}); return; }
    state.rows = result.items; state.total = result.total; state.page = result.page;
    state.pageSize = result.pageSize || 1; state.counts = result.counts || null; state.globalFlags=result.globalFlags;
    state.pending = false;
    const selected = state.rows.find(row => row.id === state.selected?.id);
    const match = target && state.rows.find(row => row.entityId === target.entity);
    const initial = restoring;
    resume = null;
    if (!selected || (match && selected.id !== match.id)) resetDetail();
    if (target && !match) notice('missingSelection');
    renderStatus();
    renderList();
    if (match && (!selected || selected.id !== match.id || !active)) await selectChat(match,{restore:target});
    else if (!selected && state.rows.length && selectFirst) {
      const preferred = preferences['kapsula-wiedzy-last-chat'];
      await selectChat(state.rows.find(row => row.entityId === preferred || row.legacyId === preferred) || state.rows[0]);
    } else if (!state.detailLoading) renderDetail();
    if (initial && target) $('kcListScroll').scrollTop = target.listTop || 0;
    restoring = false;
    saveWorkspace();
  } catch (error) {
    if (generation !== listGeneration || error.name === 'AbortError') return;
    if (error.message === 'SOURCE_UNAVAILABLE') {
      state.sourceFailed = true;
      renderStatus();
      if (state.range === 'live' || state.range === 'combined') { changeSource('archives'); return; }
    }
    if (error.message === 'INDEXING') { void monitor(); return; }
    resetDetail();
    state.pending = false; state.rows = []; state.total = 0; state.counts = null;
    state.listError = error.message;
    restoring = false;
    render();
  }
}
function changeSource(range, snapshot = '') {
  kcClearSourceToasts();
  state.range = range;
  state.snapshot = snapshot;
  state.page = 1;
  state.counts = null;
  state.listTurnFocus = null;
  renderScope(); renderStatus(); saveWorkspace(); void loadList({keepSelection:true});
}
function onSnapshotOptions() {
  if ($('snapshot').value === 'snapshot') { $('snapshot').value = state.range; showPicker(); }
  else changeSource($('snapshot').value);
}
function renderPicker() {
  const list = $('kcSnapshotList');
  const status = $('kcSnapshotStatus');
  list.replaceChildren();
  status.textContent = state.snapshotBusy ? tx('loadingSnapshots') : state.snapshotError ? errorMessage(state.snapshotError)
    : state.snapshotItems.length ? '' : tx('noSnapshots');
  list.setAttribute('aria-busy', String(state.snapshotBusy));
  if (!state.snapshotBusy && !state.snapshotError) for (const name of state.snapshotItems) {
    const button = node('button', date(name));
    button.type = 'button';
    if (name === state.snapshot) button.setAttribute('aria-current','true');
    button.onclick = () => { $('kcSnapshotPicker').close(); changeSource('snapshot', name); };
    list.append(button);
  }
  pagination($('kcSnapshotPages'), state.snapshotPage, Math.ceil(state.snapshotTotal/state.snapshotPageSize), page => {
    state.snapshotTurnFocus = page > state.snapshotPage ? 'next' : 'prev';
    state.snapshotPage = page;
    void readPicker();
  });
  if (!state.snapshotBusy && state.snapshotTurnFocus) {
    focusPage($('kcSnapshotPages'), state.snapshotTurnFocus, list.querySelector('button') || $('kcSnapshotQuery'));
    state.snapshotTurnFocus = null;
  }
}
function focusPage(nav, direction, fallback) {
  const preferred = nav.querySelector('[data-direction="'+direction+'"]:not(:disabled)');
  (preferred || nav.querySelector('button:not(:disabled)') || fallback)?.focus({preventScroll: true});
}
async function readPicker() {
  const generation = ++snapshotGeneration;
  snapshotController?.abort();
  snapshotController = new AbortController();
  state.snapshotBusy = true; state.snapshotError = null;
  renderPicker();
  try {
    const query = new URLSearchParams({q: $('kcSnapshotQuery').value.trim(), page: String(state.snapshotPage)});
    const data = await api('snapshots?'+query, {signal: snapshotController.signal});
    if (generation !== snapshotGeneration) return;
    state.snapshotItems = data.items; state.snapshotTotal = data.total;
    state.snapshotPage = data.page; state.snapshotPageSize = data.pageSize || 1;
  } catch (error) {
    if (generation !== snapshotGeneration || error.name === 'AbortError') return;
    state.snapshotError = error.message; state.snapshotTotal = 0;
  } finally {
    if (generation === snapshotGeneration) { state.snapshotBusy = false; renderPicker(); }
  }
}
function showPicker() {
  $('kcSnapshotPicker').showModal();
  state.snapshotPage = 1;
  $('kcSnapshotQuery').focus();
  void readPicker();
}
function wait(ms) { return new Promise(resolve => window.setTimeout(resolve, ms)); }
async function followIndex(progress) {
  for (;;) {
    state.progress = progress || {state: 'error'};
    renderStatus();
    if (state.progress.state !== 'indexing') return;
    if (!active) renderDetail();
    await wait(600);
    progress = (await api('progress')).progress;
  }
}
async function monitor(route, {reload = true} = {}) {
  if (progressTask) return progressTask;
  const result = (async () => {
    try {
      const data = route ? await api(route, {body: {}}) : await api('progress');
      await followIndex(data.progress);
    } catch (error) {
      state.progress = {state: 'error', error: error.message};
    }
    await loadStatus();
    if (state.range === 'live' && sourceMissing(state.status?.stats)) {
      state.sourceFailed = true; state.range = 'combined'; state.page = 1;
    }
    if (state.range === 'snapshot' && state.progress.state === 'ready') {
      const result = await api('snapshots?'+new URLSearchParams({name:state.snapshot})).catch(()=>null);
      if (result && !result.exists) {
        state.range='combined'; state.snapshot=''; state.page=1; notice('missingSnapshot');
      }
    }
    renderScope();
    return state.progress.state === 'ready';
  })();
  progressTask = result;
  const ready = await result;
  progressTask = null;
  renderStatus();
  if (reload) void loadList({keepSelection:true});
  return ready;
}
async function backup() {
  if (state.backupBusy) return;
  state.backupBusy = true;
  operation('backupWorking');
  try {
    const data = await api('backup', {body: {}});
    if (data.result.state === 'identical') operation(data.indexUpdated ? 'backupIdentical' : 'backupIdenticalIndexFailed');
    else if (data.indexUpdated) operation('backupDone', {date: date(data.result.snapshot)});
    else operation('backupIndexFailed');
    state.fullDisk=null;
    await monitor();
    if ($('kcArchiveDetails').open) void loadFullDisk();
  } catch (error) {
    operation(error.message === 'CONNECTION' ? 'backupUnconfirmed' : 'backupFailed', {}, error.message);
    if (error.message === 'SOURCE_UNAVAILABLE') await loadStatus();
  } finally { state.backupBusy = false; renderStatus(); }
}

const helpCopy = {
  start: [
    ['Pierwsze kroki', 'Każde otwarcie pobiera aktualny stan zapisanych rozmów. Po zakończeniu sesji nadal możesz czytać, wyszukiwać i dodawać notatki. F5 przerwie widok. Wybierz Kopiuj polecenie i wklej je do LM Studio, aby otworzyć nową kartę.'],
    ['Getting started', 'Each new tab loads the latest saved chats. Read, search and annotate after the session ends. F5 interrupts this view. Select Copy command and paste it into LM Studio to open a fresh tab.'],
  ],
  copies: [
    ['Kopie archiwum', 'Kopie i pliki pokazują polecenie manage_knowledge_capsule. Wklej je w LM Studio, a w nowej karcie wybierz Utwórz kopię. Operacja obejmuje cały folder źródłowy. Identyczny zestaw nie tworzy drugiej kopii. Zakończ zarządzanie po pracy.'],
    ['Archive backups', 'Backups & files shows a command for manage_knowledge_capsule. Paste it in LM Studio and click Create backup in the new tab. This covers the entire source. Identical sets are skipped. Finish managing when done.'],
  ],
  library: [
    ['Rozmowy i ikony', 'Wyszukiwarka obejmuje cały wybrany zakres, także rozmowy z innych stron listy. Strzałki obok licznika przechodzą pomiędzy wynikami w aktualnie otwartej treści. Enter przechodzi do następnego wyniku, Shift+Enter do poprzedniego, a Esc czyści frazę.', 'Gwiazdka dodaje rozmowę do ulubionych, ołówek zmienia tytuł, oko ukrywa lub przywraca rozmowę, a kartka otwiera notatki. Kafelki nad listą przełączają wszystkie rozmowy, ulubione i ukryte. Sylwetka oznacza użytkownika, a mózg asystenta. Obok ikony asystenta znajduje się rozpoznana nazwa modelu.'],
    ['Chats and icons', 'Search covers the entire selected source, including chats on other pages. The arrows beside the counter move between matches in the open content. Enter goes to the next match, Shift+Enter to the previous, and Esc clears the query.', 'Use the star for favorites, the pencil to rename, the eye to hide or restore, and the note icon to open notes. The tiles above the list switch between all chats, favorites and hidden chats. The person icon marks the user and the brain marks the assistant. The identified model appears beside the assistant icon.'],
  ],
  notes: [
    ['Notatki', 'Kliknij Zapisz. Notatki są przechowywane w tym profilu przeglądarki. Użyj Kopii notatek i ustawień przed zmianą profilu lub komputera. Starsza karta nie nadpisze zmienionej notatki. Pobierz szkic jako TXT przed jego zastąpieniem.'],
    ['Notes', 'Click Save. Notes are kept in this browser profile. Export notes and preferences before switching profiles or computers. Stale edits are blocked. Download a draft as TXT before replacing it.'],
  ],
  export: [
    ['Druk i eksport', 'W „Zapis rozmów” wybierz otwartą wersję, wyniki listy, ulubione lub całą bibliotekę. Eksport TXT i Markdown pomija ukryte według wskazanego zakresu. Przycisk „Drukuj / PDF” na górnym pasku dotyczy otwartej wersji. Obok ustawisz rozmiar tekstu na papierze.', 'Ikona obok sekcji Oryginalny JSON pobiera plik aktualnie otwartej wersji.', 'Ustaw rozmiar tekstu, skalę, język i motyw na górnym pasku. Uchwyt między panelami obsługuje przeciąganie, dwuklik oraz strzałki po ustawieniu fokusu.'],
    ['Printing and export', 'In “Save conversations”, select the open chat, current results, favorites or the whole library. TXT and Markdown follow the selected hidden-chat option. The top-bar “Print / PDF” prints the open version. Adjust print text size beside it.', 'Use the icon beside Original JSON to download the file for the open version.', 'Choose text size, zoom, language and theme in the top toolbar. Drag or double-click the handle between the panels to adjust their widths, or focus it and use the arrow keys.'],
  ],
  backup: [
    ['Zabezpieczenie danych', 'Kopie rozmów i eksport notatek to dwie osobne czynności. Chroń oba zbiory. Nowy zapis notatek wymaga danych tej witryny i lokalnego pliku klucza. Zachowaj osobną kopię JSON notatek.'],
    ['Protecting your data', 'Chat backups and notes exports are separate. Protect both. Saved annotations require the site data and a local key file. Keep a separate notes JSON export.'],
  ],
  issues: [
    ['Rozwiązywanie problemów', 'Brak połączenia po F5 oznacza, że adres wygasł. Poproś LM Studio o ponowne wywołanie open_knowledge_capsule. Przy niepełnym odczycie sprawdź foldery i dostępne miejsce.'],
    ['Troubleshooting', 'A connection error after F5 means the address expired. Ask LM Studio to call open_knowledge_capsule again. Check folders and free space if a transfer is incomplete.'],
  ],
};
function localize() {
  translateStatic();
  document.querySelector('.brand .version').textContent = pluginVersion;
  kcMode(false);
  document.querySelector('.creditproduct .creditversion').textContent =
    kcText('Knowledge Capsule · wersja wtyczki ','Knowledge Capsule · plugin version ') + pluginVersion;
  $('kwhelp').querySelector('.helphead h2').textContent = (uiLang === 'pl' ? 'Pomoc · Kapsuła Wiedzy' : 'Help · Knowledge Capsule')+' · '+pluginVersion;
  for(const [id,pl,en] of [
   ['kcSourceFolder','Otwórz folder rozmów LM Studio','Open the LM Studio conversations folder'],
   ['kcBackupsFolder','Otwórz folder kopii zapasowych','Open the backups folder'],
  ]){
   const button=$(id);
   button.title=kcText(pl,en);button.setAttribute('aria-label',button.title);
   button.querySelector('.kc-count-folder').replaceChildren(kcGlyph('folder'));
  }
  for (const el of document.querySelectorAll('[data-kc]')) el.textContent = tx(el.dataset.kc);
  $('kcListHeading').textContent = tx('list');
  for (const group of document.querySelectorAll('[data-kc-group]')) group.label=tx(group.dataset.kcGroup);
  for (const [section, languages] of Object.entries(helpCopy)) {
    const [title, ...body] = languages[uiLang === 'en' ? 1 : 0];
    $('help-'+section).replaceChildren(node('h3', title), ...body.map(text => node('p', text)));
  }
  roles.user = roles.human = tr('Użytkownik'); roles.tool = roles.function = tr('Narzędzie');
  renderStatus(); renderScope(); render();
  if ($('kcSnapshotPicker').open) renderPicker();
}
function changeLanguage(language) {
  flushReading(); uiLang = language; savePreference('kw-language', language); localize();
}
function applySearch(immediate = false) {
  window.clearTimeout(searchTimer);
  listGeneration++; listController?.abort();
  state.page = 1;
  state.listTurnFocus = null;
  saveWorkspace();
  listPending();
  if (immediate) void loadList();
  else searchTimer = window.setTimeout(loadList, 250);
}
function clearSearch() { $('search').value = ''; applySearch(true); $('search').focus(); }

$('snapshot').onchange = onSnapshotOptions;
$('kcOpenArchives').onclick = () => changeSource('archives');
$('kcBackup').onclick = ()=>card&&!card.manage?card.diskGuide():backup();
$('kcArchiveDetails').ontoggle = () => {
 saveWorkspace();
 if (!$('kcArchiveDetails').open) return;
 const tools=$('kcSidebarTools'), panel=$('kcArchiveDetails');
 const summary=panel.querySelector('summary'), actions=panel.querySelector('.kc-action-pair');
 if (document.activeElement===summary && actions.getBoundingClientRect().bottom>tools.getBoundingClientRect().bottom) {
  tools.scrollTop += (summary.getBoundingClientRect().top-tools.getBoundingClientRect().top)/zoomFactor();
 }
 void loadFullDisk();
};
$('kcConflicts').ontoggle = () => { saveWorkspace(); if ($('kcConflicts').open) void loadConflicts(); };
$('kcExport').ontoggle = $('kcManual').ontoggle = $('kcMetaPanel').ontoggle = saveWorkspace;
for (const [id,kind] of [['kcOpenFolder','archive'],['kcSourceFolder','source'],['kcBackupsFolder','backups']]) {
 $(id).onclick=async()=>{
  if(card&&!card.manage)return card.diskGuide();
  $(id).disabled=true;
  try { await api('folder',{body:{kind}}); }
  catch(error) { kcToast('error',kcText('Nie udało się otworzyć folderu','Could not open the folder'),errorMessage(error.message),error.message); }
  finally { renderStatus(); }
 };
}
$('kcRebuild').onclick = async () => {
  if(card&&!card.manage)return card.diskGuide();
  if (progressTask || !await kcDialog({title:tx('rebuild'),body:tx('rebuildConfirm'),accept:tx('rebuild'),kind:'warning'})) return;
  state.progress = {state: 'indexing', total: 0, processed: 0};
  listPending();
  renderStatus();
  const ready = await monitor('rebuild');
  if (ready) notice('rebuildDone');
};
$('kcSnapshotClose').onclick = () => $('kcSnapshotPicker').close();
$('kcSnapshotPicker').onclose = () => { window.clearTimeout(snapshotTimer); snapshotGeneration++; snapshotController?.abort(); };
$('kcSnapshotQuery').oninput = () => {
  window.clearTimeout(snapshotTimer);
  state.snapshotPage = 1; state.snapshotBusy = true; state.snapshotTotal = 0;
  snapshotGeneration++; snapshotController?.abort();
  renderPicker();
  snapshotTimer = window.setTimeout(readPicker, 220);
};
for (const [id, filter] of [['allFilter','all'],['favFilter','favorites'],['hiddenFilter','hidden']]) {
  $(id).onclick = () => { state.view = filter; state.page = 1; saveWorkspace(); void loadList(); };
}
$('searchPrev').onclick = () => searchJump(-1);
$('searchNext').onclick = () => searchJump(1);
$('searchClear').onclick = clearSearch;
$('search').oninput = () => applySearch();
$('search').onkeydown = event => {
  if (event.key === 'Escape') { event.preventDefault(); clearSearch(); }
  else if (event.key === 'Enter') { event.preventDefault(); if (!state.pending) searchJump(event.shiftKey ? -1 : 1); }
};
$('langPL').onclick = () => changeLanguage('pl');
$('langEN').onclick = () => changeLanguage('en');
for (const button of document.querySelectorAll('[data-theme]')) button.onclick = () => {
  applyTheme(button.dataset.theme); savePreference('kw-theme', button.dataset.theme);
};
$('readingSize').onchange = () => {
  applySize('readingSize', $('readingSize').value, '--reading-size');
  savePreference('kw-reading-size', $('readingSize').value);
};
$('uiScale').onchange = () => {
  flushReading(); zoomValue = $('uiScale').value; applyScale(); savePreference('kw-ui-scale', zoomValue);
};
for (const choice of document.querySelectorAll('input[name=kcFormat]')) {
 choice.onchange=()=>{ if (choice.checked) savePreference('kw-formatChat',choice.value); };
}

$('printSize').onchange = () => {
  printSize = $('printSize').value; applySize('printSize', printSize, '--print-size'); savePreference('kw-print-size', printSize);
};
function updateExport() {
  const scopeSelect = $('kcExportScope');
  scopeSelect.querySelector('[value="favorites"]').textContent = tx(state.range==='manual'?'manualFavorites':'exportFavorites');
  const scope = scopeSelect.value;
  const label = [...$('export').childNodes].find(child=>child.nodeType===3 && child.textContent.trim());
  if (label) label.textContent = scope === 'active' ? (uiLang==='pl'?'Zapisz rozmowę':'Save chat') : (uiLang==='pl'?'Zapisz rozmowy':'Save chats');
  $('export').disabled = state.exportBusy === true || state.progress.state !== 'ready' || (scope==='active' && !active);
  $('print').disabled = !active;
  $('kcExportHiddenRow').hidden = scope==='active' || scope==='list' && state.view==='hidden';
  $('kcExportInfo').textContent = tx('exportNoBackup') + (scope==='active' ? '' :
   ' '+tx(scope==='list' && state.view==='hidden'?'exportHiddenOnly':'exportExcluded'));
}
function updatePrintNote() {
  const view = $('view');
  view.querySelector('.kc-print-note')?.remove();
  if (active && meta(active).note) view.append(node('div',tx('notes')+': '+meta(active).note,'kc-print-note'));
}
$('print').onclick = () => { if (active) { updatePrintNote(); window.print(); } };
$('kcExportScope').onchange = () => { updateExport(); saveWorkspace(); };
$('kcExportHidden').onchange = saveWorkspace;
$('export').onclick = async () => {
  const scope = $('kcExportScope').value;
  state.exportBusy = true; updateExport();
  try {
    const body = {scope,format:document.querySelector('input[name=kcFormat]:checked').value,language:uiLang,hidden:$('kcExportHidden').checked,
      range:state.range,view:state.view,q:$('search').value.trim()};
    if (scope === 'active') body.id=active?.id;
    if (state.range === 'snapshot') body.snapshot=state.snapshot;
    if(card){card.exportFile(body);notice('exportStarted');return}
    const {ticket} = await api('prepare-export',{body});
    const link = node('a');
    link.href='./download?ticket='+encodeURIComponent(ticket); link.download='';
    document.body.append(link); link.click(); link.remove();
    notice('exportStarted');
  } catch (error) { notice('unexpected',{},error.message); }
  finally { state.exportBusy=false; updateExport(); }
};
let conflictPage = 1;
async function loadConflicts() {
  const body = $('kcConflictsBody');
  try {
    const result = await api('conflicts?page='+conflictPage);
    state.unresolved = result.total;
    if (result.page > 1 && !result.entries.length) { conflictPage--; return loadConflicts(); }
    const list = node('ul');
    for (const entry of result.entries) {
      const item = node('li');
      const target = node('select');
      for (const value of entry.targets) {
        const option = node('option',value.title || tx('untitled')); option.value=value.id; target.append(option);
      }
      const current = node('pre');
      const changes = ['customTitle','note','favorite','hidden','category','marks'];
      const entryText = value => changes.filter(key=>Object.hasOwn(value||{},key))
        .map(key=>key+' — '+(key==='marks' ? value[key].length : String(value[key]))).join('\n');
      const update = () => { current.textContent=entryText(entry.targets.find(value=>value.id===target.value)?.current); };
      target.onchange = update; update();
      item.append(node('strong',tx('conflictIncoming')),node('pre',entryText(entry.incoming)));
      if (entry.targets.length) {
        target.setAttribute('aria-label',tx('selectConversation'));
        item.append(target,node('p',tx('conflictCurrent')),current);
        for (const [choice,key] of [['keep','conflictKeep'],['merge','conflictMerge'],['use','conflictUse']]) {
          const button = node('button',tx(key));
          button.type='button';
          button.onclick=async()=>{
            if (!await kcDialog({title:tx('conflicts'),body:tx('conflictConfirm'),accept:kcText('Zastosuj wybór','Apply choice'),kind:'warning'})) return;
            button.disabled=true;
            try {
              await api('conflicts',{body:{key:entry.key,id:target.value,choice}});
              await loadMetadata(); await loadConflicts(); void loadList({keepSelection:true});
            } catch (error) { notice('metaFailure',{},error.message); button.disabled=false; }
          };
          item.append(button,' ');
        }
      } else item.append(node('p',tx('conflictNoTarget')));
      list.append(item);
    }
    const nav = node('div',null,'kc-page');
    pagination(nav,result.page,Math.ceil(result.total/result.size),page=>{ conflictPage=page; void loadConflicts(); });
    body.replaceChildren(list,nav); renderStatus();
  } catch (error) { body.textContent=errorMessage(error.message); }
}
$('kcPathClose').onclick=()=>$('kcPathDialog').close();
$('kcPathDialog').onclose=()=>$('kcPathText').value='';
$('kcManualFiles').onclick=()=>$('kcManualFileInput').click();
$('kcManualFolder').onclick=()=>$('kcManualFolderInput').click();
$('kcManualFileInput').onchange=$('kcManualFolderInput').onchange=event=>{
 const files=[...event.target.files]; event.target.value=''; void importFiles(files);
};
$('kcManualClear').onclick=async()=>{
 if(state.manualBusy||!await kcDialog({title:tx('manualClear'),
  body:kcText('Czy chcesz opróżnić ręcznie wczytaną sesję? Oryginalne pliki pozostaną bez zmian.','Clear the manually loaded session? Its original files stay intact.'),
  accept:kcText('Wyczyść sesję','Clear session'),kind:'warning'}))return;
 try {
  await api('manual-clear',{body:{}});
  state.manualCount=0;
  $('kcManualStatus').textContent=tx('manualEmpty');
  if(state.range==='manual'){resetDetail();void loadList();}
  kcToast('info',tx('manualEmpty'));
  renderStatus();
 } catch(error){notice('unexpected',{},error.message);}
};
const dropPanel=$('kcManual');
dropPanel.addEventListener('dragover',event=>{
 if(![...event.dataTransfer.types].includes('Files'))return;
 event.preventDefault();dropPanel.dataset.drag='true';
});
dropPanel.addEventListener('dragleave',event=>{
 if(!dropPanel.contains(event.relatedTarget))dropPanel.dataset.drag='false';
});
dropPanel.addEventListener('drop',event=>{
 event.preventDefault();dropPanel.dataset.drag='false';
 if(state.manualBusy)return;
 const items=[...event.dataTransfer.items].map(item=>item.webkitGetAsEntry?.()).filter(Boolean);
 const files=[...event.dataTransfer.files];
 if(items.some(item=>item.isDirectory))void importFiles(filesFromDrop(items));
 else void importFiles(files);
});
async function filesFromDrop(items){
 const files=[];
 const queue=[...items];
 for(let index=0;index<queue.length && files.length<5000 && queue.length<10000;index++){
  const entry=queue[index];
  if(entry.isFile && /\.json$/i.test(entry.name)) {
   const file=await new Promise(resolve=>entry.file(resolve,()=>resolve(null)));
   if(file)files.push(file);
  } else if(entry.isDirectory && !entry.name.startsWith('.')){
   const reader=entry.createReader();
   while(queue.length<10000){
    const children=await new Promise(resolve=>reader.readEntries(resolve,()=>resolve([])));
    if(!children.length)break;
    queue.push(...children);
   }
  }
 }
 return files;
}
function chatCandidate(file){
 if(!/\.json$/i.test(file.name))return false;
 const folders=(file.webkitRelativePath||'').split('/');
 if(folders.some(part=>part.startsWith('.')))return false;
 if(folders.some(part=>/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/.test(part)))
  return folders.includes('conversations') && /\.conversation\.json$/i.test(file.name);
 return !/^(?:kc-reader-metadata-v1|manifest|package(?:-lock)?|tsconfig)\.json$/i.test(file.name);
}
async function importFiles(input){
 if(state.manualBusy)return;
 state.manualBusy=true; renderStatus();
 const log=$('kcManualStatus');
 let stopped=false;
 try{
  const files=(await input).filter(chatCandidate);
  if(!files.length){log.textContent=tx('manualNoFiles');return;}
  const stats={added:0,duplicate:0,invalid:0,limited:Math.max(0,files.length-5000)};
  const total=Math.min(files.length,5000);
  log.textContent=tx('manualProgress',{done:0,total});
  for(let i=0;i<total;i++){
   const file=files[i];
   if(file.size>8*1024*1024){stats.limited++;continue;}
   const q=new URLSearchParams({name:file.name,modified:String(file.lastModified)});
   let response;
   try {
    response=card?await card.add(file):await fetch('./api/manual-file?'+q,{method:'POST',headers:{'X-KC-Request':'1','Content-Type':'application/octet-stream'},body:file});
   } catch {stopped=true;break;}
   if(response.status===403 || response.status===404){stopped=true;break;}
   if(response.status===413){stats.limited++;continue;}
   const result=await response.json().catch(()=>({}));
   if(!result.ok){stats.invalid++;continue;}
   if(Object.hasOwn(stats,result.result))stats[result.result]++;
   state.manualCount=result.count;
   if(i%10===0)log.textContent=tx('manualProgress',{done:i+1,total});
  }
  log.textContent=tx('manualResult',stats)+(stopped?' '+tx('connection'):'');
  if(stats.added || stats.duplicate) {
   state.view='all';$('search').value='';resetDetail();changeSource('manual');
  }
  const kind=stopped?'error':stats.invalid||stats.duplicate||stats.limited?'warning':'success';
  kcToast(kind,kcText('Wczytywanie rozmów','Loading conversations'),log.textContent);
 } catch {log.textContent=tx('invalidJson');kcToast('error',log.textContent);}
 finally{state.manualBusy=false;renderStatus();}
}

$('metaExport').onclick = async () => {
  try {
    const {data} = await api('export-metadata?portable=1');
    downloadExport('Knowledge-Capsule-Metadata.json', JSON.stringify(data, null, 2), false);
    kcToast('success',kcText('Wyeksportowano metadane','Metadata exported'));
  } catch (error) { notice('unexpected', {}, error.message); }
};
$('metaImport').onclick = () => $('metaFile').click();
$('metaFile').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  $('metaImport').disabled = true;
  try {
    let input;
    try { input = JSON.parse((await file.text()).replace(/^\uFEFF/,'')); }
    catch { throw new Error('INVALID_JSON'); }
    if (!input || !['kapsula-wiedzy-1','kapsula-wiedzy-2','kapsula-wiedzy-10'].includes(input.format) || !input.metadata) throw new Error('INVALID_JSON');
    if (!await kcDialog({title:kcText('Import notatek i ustawień','Import notes and preferences'),body:tx('importConfirm'),
      detail:kcText('Import uzupełni metadane. Oryginalne pliki rozmów pozostaną bez zmian.','This adds to your metadata. Original conversation files stay intact.'),
      accept:kcText('Importuj','Import')})) return;
    const result = await api('import', {body: input});
    notice('importDone', {count: number(result.imported), unresolved: number(result.unresolved)});
    try { await loadMetadata(); }
    catch (error) { notice('metaUnavailable', {}, error.message); }
    void loadList();
  } catch (error) { notice('importInvalid', {}, error.message === 'INVALID_JSON' ? undefined : error.message); }
  finally { $('metaImport').disabled = false; $('metaImport').focus({preventScroll:true}); }
};
const grip = $('sidebarGrip');
grip.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  event.preventDefault();
  dragging = {id: event.pointerId, x: event.clientX, width: document.querySelector('main>aside').offsetWidth};
  grip.setPointerCapture(event.pointerId);
  document.body.classList.add('resizing-sidebar');
});
grip.addEventListener('pointermove', event => {
  if (dragging?.id === event.pointerId) setSidebar(dragging.width+(event.clientX-dragging.x)/zoomFactor());
});
for (const type of ['pointerup','pointercancel','lostpointercapture']) grip.addEventListener(type, event => {
  if (dragging?.id !== event.pointerId) return;
  dragging = null; document.body.classList.remove('resizing-sidebar');
  setSidebar(Number(grip.getAttribute('aria-valuenow')), true);
});
grip.ondblclick = () => setSidebar(320, true);
grip.onkeydown = event => {
  const width = Number(grip.getAttribute('aria-valuenow'));
  const sizes = {ArrowLeft: width-20, ArrowRight: width+20, Home: 220, End: sidebarMax(), Enter: 320};
  if (!(event.key in sizes)) return;
  event.preventDefault(); setSidebar(sizes[event.key], true);
};
window.addEventListener('resize', applyScale);
$('view').addEventListener('scroll', () => {
  saveReading();
  saveWorkspace();
  window.clearTimeout(readingTimer); readingTimer = window.setTimeout(flushReading, 400);
}, {passive: true});
window.addEventListener('pagehide', () => { saveWorkspace(); flushReading(); });
$('kcListScroll').addEventListener('scroll',saveWorkspace,{passive:true});

async function boot(){
if(card){
 document.querySelector('main').inert=true;
 try{await card.capture(true)}
 catch(e){
  $('cardState').textContent=kcText('Odczyt przerwany. Otwórz Kapsułę ponownie w LM Studio.','Transfer interrupted. Reopen Knowledge Capsule from LM Studio.');
  $('cardCopy').textContent=kcText('Kopiuj polecenie','Copy command');
  $('cardCopy').onclick=()=>navigator.clipboard.writeText('Call open_knowledge_capsule now to open a fresh tab.');
  $('kcEmpty').textContent=$('cardState').textContent;
  void online('finish',{body:{}}).catch(()=>{});
  return;
 }
 document.querySelector('main').inert=false;
}
readWorkspace(); applyScale(); localize();
const startupIndex = monitor('refresh', {reload: false});
const startupMetadata = loadMetadata().catch(error => notice('metaUnavailable', {}, error.message));
void Promise.all([startupIndex, startupMetadata]).then(async () => {
  if (state.unresolved) await loadMetadata().catch(error => notice('metaUnavailable', {}, error.message));
  if ($('kcConflicts').open) void loadConflicts();
  await loadList();
});
}
void boot();
`;

const cardHeader=`<section class="noprint" id="cardStatus" aria-live="polite">
 <div><strong id="cardState">Wczytywanie… / Loading…</strong><span id="cardHint"></span><strong id="cardWarning"></strong></div>
 <button type="button" id="cardEnd" hidden></button><button type="button" id="cardCopy">LM Studio</button></section>`;
const cardStyle=`#cardStatus{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:7px 0 0;border-top:1px solid var(--line);margin-top:5px;font-size:12px}
#cardStatus>div{flex:1 1 270px}#cardState{color:var(--accent);margin-right:12px}#cardWarning:not(:empty){display:block;color:var(--text);font-weight:bold}
#cardStatus button{padding:6px 11px;font-size:12px}#cardCopy{background:var(--accent);color:var(--bg);font-weight:700}
#view .notepanel .notebar{align-self:stretch;flex-wrap:wrap}#view .notepanel .notestatus{margin-right:auto}
@media print{#cardStatus{display:none!important}}`;
const scripts=(code:string)=>'<script>\n'+browserSupport+'\n'+commonUI+'\n'+code+'\n'+browserApp+'\n</script></html>';
export const ACTIVE_HTML=shell()+scripts('const card=null;');
export const CARD_HTML=shell().replace('</header>',cardHeader+'</header>').replace('</style>',cardStyle+'</style>')+scripts(cardCode);
