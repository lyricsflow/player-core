'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
async function run() {
  const {app,BrowserWindow,ipcMain,session,nativeTheme} = require('electron');
  app.setPath('userData',process.env.SETTINGS_SHEET_PROFILE);
  await app.whenReady();
  const noop=()=>({ok:true});
  const handlers={
    'now-playing:get':()=>({title:'Example',artist:'Artist',playing:false,positionSeconds:1,durationSeconds:20}),
    'now-playing:refresh':noop,'now-playing:set-artwork-fallback':noop,
    'lyrics:get':()=>({text:'[00:00]First line\n[00:10]Second line',source:'lrclib'}),
    'animated-art:get':()=>null,'theme:set':(_e,value)=>{nativeTheme.themeSource=value;return {ok:true};},
    'discord:status':()=>({state:'disabled'}),'discord:set-settings':noop,
    'updates:check':()=>({}),'updates:version':()=>'0.5.0',
    'window:set-ui-style':noop,'window:set-ui-scale':()=>({scale:1}),'window:get-ui-scale':()=>({scale:1}),
    'window:is-pinned':()=>({alwaysOnTop:false}),'window:get-state':()=>({maximized:false,fullscreen:false,alwaysOnTop:false})
  };
  for(const [name,handler]of Object.entries(handlers))ipcMain.handle(name,handler);
  const isolated=session.fromPartition(`settings-sheet-${process.pid}`,{cache:false});
  isolated.webRequest.onBeforeRequest((details,callback)=>callback({cancel:!/^(file|data|blob):/.test(details.url)}));
  const win=new BrowserWindow({show:false,width:900,height:800,
    webPreferences:{session:isolated,preload:path.join(root,'src/preload/index.js'),sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const js=code=>win.webContents.executeJavaScript(code);
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const until=async code=>{for(let i=0;i<100;i++){if(await js(code))return;await wait(50);}throw new Error(`Timed out: ${code}`);};
  const errors=[];
  win.webContents.on('console-message',event=>{if(event.level==='error')errors.push(event.message);});
  const capture=async name=>{if(process.env.SETTINGS_SHEET_SCREENSHOTS)fs.writeFileSync(`/tmp/settings-sheet-${name}.png`,(await win.webContents.capturePage()).toPNG());};
  const open=async()=>{
    await until(`!document.body.hidden && document.querySelector('.metadata-menu')`);
    await wait(700);
    await js(`document.querySelector('.metadata-menu').click()`);
    await until(`[...document.querySelectorAll('.menuview button')].some(button=>button.textContent.trim()==='Settings')`);
    await js(`[...document.querySelectorAll('.menuview button')].find(button=>button.textContent.trim()==='Settings').click()`);
    await until(`Boolean(document.querySelector('.settings-sheet'))`);
    await wait(550);
  };
  try {
    await win.loadFile(path.join(root,'src/renderer/index.html'));
    for(const theme of ['dark','light']){
      nativeTheme.themeSource=theme;
      if(theme==='light'){
        const reload=new Promise(resolve=>win.webContents.once('did-finish-load',resolve));win.reload();await reload;
      }
      await open();
      const layout=await js(`(() => {
        const root=document.querySelector('.settings-sheet');
        const headings=[...root.querySelectorAll(':scope > .sheet-heading')];
        const typography=headings.find(el=>el.textContent==='Typography').nextElementSibling;
        const appearance=headings.find(el=>el.textContent==='Appearance').nextElementSibling;
        return {native:root.closest('.sheetview').classList.contains('solarium-sheetview'),
          headings:headings.map(el=>({text:el.textContent,display:getComputedStyle(el).display})),
          typography:typography.textContent,appearance:appearance.textContent,
          glass:appearance.querySelector('[role="switch"]').getAttribute('aria-checked')};
      })()`);
      assert.equal(layout.native,true);
      assert.ok(layout.headings.every(h=>h.display!=='none'));
      assert.match(layout.typography,/Font weight/);assert.match(layout.typography,/Line spacing/);
      assert.doesNotMatch(layout.appearance,/Font weight/);assert.match(layout.appearance,/Liquid Glass/);
      assert.equal(layout.glass,'true');
      const fadeSwitch = `[...document.querySelectorAll('.settings-sheet .sheet-row')].find(row=>row.firstElementChild?.textContent==='Line fade transition').querySelector('[role="switch"]')`;
      assert.equal(await js(`${fadeSwitch}.getAttribute('aria-checked')`), theme === 'dark' ? 'true' : 'false',
        'Line fading defaults on and restores an explicitly disabled choice after reload');
      if(theme==='dark'){
        await js(`${fadeSwitch}.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))`);
        await until(`JSON.parse(localStorage.getItem('yourlyrics:settings')).lineFadeTransition === false`);
      }
      const contrastSwitch = `document.querySelector('.settings-sheet [aria-label="Enhanced Line Contrast"]')`;
      assert.equal(await js(`${contrastSwitch}.getAttribute('aria-checked')`), theme === 'dark' ? 'true' : 'false');
      assert.equal(await js(`${contrastSwitch}.closest('.sheet-row').textContent`), 'Enhanced Line Contrast');
      if(theme==='dark'){
        await js(`${contrastSwitch}.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}))`);
        await until(`JSON.parse(localStorage.getItem('yourlyrics:settings')).enhancedLineContrast === false`);
      }
      await capture(theme);
      // Menu anchors continue to open the original Solarium picker.
      await js(`[...document.querySelectorAll('.settings-sheet .sheet-menu-row')].find(row=>row.firstElementChild.textContent==='UI scale').click()`);
      await until(`Boolean(document.querySelector('.solarium-menuview'))`);
      await js(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`);
      await until(`!document.querySelector('.menuview')`);
      // Lyric font weights do not change the player's original title weight.
      for (const [label, expected] of [['Heavy','500'],['Bold','500']]) {
        await js(`[...document.querySelectorAll('.settings-sheet .sheet-menu-row')].find(row=>row.firstElementChild.textContent==='Font weight').click()`);
        await until(`[...document.querySelectorAll('.menuview button')].some(button=>button.textContent.trim()===${JSON.stringify(label)})`);
        await js(`[...document.querySelectorAll('.menuview button')].find(button=>button.textContent.trim()===${JSON.stringify(label)}).click()`);
        await until(`getComputedStyle(document.querySelector('.title')).fontWeight===${JSON.stringify(expected)}`);
        await until(`!document.querySelector('.menuview')`);
      }
      if(theme==='dark'){
        await js(`document.querySelector('.sheetview__scroll').scrollTop=0`);
        win.setContentSize(360,680);
        await wait(300);
        const sliders=await js(`(() => {
          const root=document.querySelector('.settings-sheet');
          return [...root.querySelectorAll('.sheet-row--slider')].map(row=>{
            const label=row.firstElementChild.getBoundingClientRect();
            const slider=row.querySelector('.solarium-slider-host').getBoundingClientRect();
            return {below:slider.top>=label.bottom,width:slider.width,rowWidth:row.clientWidth};
          });
        })()`);
        assert.ok(sliders.length>=4);
        assert.ok(sliders.every(slider=>slider.below&&slider.width>200&&slider.width<slider.rowWidth));
        assert.equal(await js(`document.querySelector('.settings-sheet').scrollWidth<=document.querySelector('.settings-sheet').clientWidth`),true);
        await capture('narrow');
        win.setContentSize(900,800);
      }
    }
    // Standard controls retain the same section layout and positive glass toggle.
    await js(`localStorage.setItem('yourlyrics:settings',JSON.stringify({disableSolarium:true,lyricsWeight:800}));`);
    const reload=new Promise(resolve=>win.webContents.once('did-finish-load',resolve));win.reload();await reload;
    await open();
    assert.equal(await js(`document.querySelector('.settings-sheet').closest('.sheetview').classList.contains('solarium-sheetview')`),false);
    assert.equal(await js(`getComputedStyle(document.querySelector('.title')).fontWeight`),'500','Saved Heavy lyrics leave the title at its original weight');
    const standardFade = `[...document.querySelectorAll('.settings-sheet .sheet-row')].find(row=>row.firstElementChild?.textContent==='Line fade transition').querySelector('input')`;
    assert.equal(await js(`${standardFade}.checked`),true,'Existing settings without a fade preference default on');
    await js(`${standardFade}.click()`);
    await until(`JSON.parse(localStorage.getItem('yourlyrics:settings')).lineFadeTransition === false`);
    await js(`${standardFade}.click()`);
    await until(`JSON.parse(localStorage.getItem('yourlyrics:settings')).lineFadeTransition === true`);
    const standardContrast = `document.querySelector('.settings-sheet input[aria-label="Enhanced Line Contrast"]')`;
    assert.equal(await js(`${standardContrast}.checked`),true);
    await js(`${standardContrast}.click()`);
    await until(`JSON.parse(localStorage.getItem('yourlyrics:settings')).enhancedLineContrast === false`);
    assert.equal(await js(`getComputedStyle(document.querySelector('.settings-sheet__title')).display`),'none');
    assert.equal(await js(`document.querySelector('.sheetview__title').textContent`),'Settings');
    assert.equal(await js(`getComputedStyle(document.querySelector('.sheetview')).borderTopLeftRadius`),'38px');
    assert.equal(await js(`getComputedStyle(document.querySelector('.settings-sheet .sheet-group')).borderTopLeftRadius`),'26px');
    assert.equal(await js(`document.querySelectorAll('.sheetview canvas').length`),0,'Standard sheets must not allocate glass surfaces');
    assert.equal(await js(`([...document.querySelectorAll('.settings-sheet .sheet-row')].find(row=>row.firstElementChild?.textContent==='Liquid Glass')).querySelector('input').checked`),false);
    for (const theme of ['dark','light']) {
      nativeTheme.themeSource=theme;await wait(200);await capture(`standard-${theme}`);
    }
    await js(`document.querySelector('.sheetview__close').click()`);
    await until(`!document.querySelector('.settings-sheet')`);
    assert.deepEqual(errors.filter(message=>!/ERR_BLOCKED_BY_CLIENT|Autofill/.test(message)),[]);
    console.log('Settings sheet: real light/dark and standard controls, visible sections, typography grouping, menus and narrow slider layout passed.');
  }finally{win.destroy();}
  app.exit(0);
}
if(process.versions.electron)run().catch(error=>{console.error(error);require('electron').app.exit(1);});
else{
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'settings-sheet-'));
  try{const env={...process.env,SETTINGS_SHEET_PROFILE:profile};delete env.ELECTRON_RUN_AS_NODE;delete env.NODE_OPTIONS;
    const result=require('node:child_process').spawnSync(require('electron'),[__filename],{env,stdio:'inherit',timeout:40000});process.exitCode=result.status??2;
  }finally{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
}
