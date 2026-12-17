'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
async function run(){
  const {app,BrowserWindow,ipcMain,session,nativeTheme,nativeImage}=require('electron');
  app.setPath('userData',process.env.SHARE_LYRICS_PROFILE);
  await app.whenReady();
  const copied=[],saved=[];
  const noop=()=>({ok:true});
  const lyrics='[00:00]First synthetic line\n[00:06]Second synthetic line\n[00:12]Third synthetic line\n[00:18]'+ 'Long '.repeat(70);
  const handlers={
    'now-playing:get':()=>({title:'Example Song',artist:'Test Artist',playing:false,positionSeconds:1,durationSeconds:60}),
    'now-playing:refresh':noop,'now-playing:set-artwork-fallback':noop,
    'lyrics:get':()=>({text:lyrics,source:'lrclib'}),'animated-art:get':()=>null,
    'theme:set':(_e,value)=>{nativeTheme.themeSource=value;return {ok:true};},
    'discord:status':()=>({state:'disabled'}),'discord:set-settings':noop,
    'updates:check':()=>({}),'updates:version':()=>'0.5.0',
    'window:set-ui-style':noop,'window:set-ui-scale':()=>({scale:1}),'window:get-ui-scale':()=>({scale:1}),
    'window:is-pinned':()=>({alwaysOnTop:false}),'window:get-state':()=>({maximized:false,fullscreen:false,alwaysOnTop:false}),
    'share:copy-image':async(_event,data)=>{copied.push(data);await new Promise(resolve=>setTimeout(resolve,300));return {ok:true};},
    'share:save-image':(_event,data,filename)=>{saved.push({data,filename});return {ok:true};},
  };
  for(const [name,handler]of Object.entries(handlers))ipcMain.handle(name,handler);
  const isolated=session.fromPartition(`share-lyrics-${process.pid}`,{cache:false});
  isolated.webRequest.onBeforeRequest((details,callback)=>callback({cancel:!/^(file|data|blob):/.test(details.url)}));
  const win=new BrowserWindow({show:false,width:900,height:800,webPreferences:{session:isolated,
    preload:path.join(root,'src/preload/index.js'),sandbox:true,contextIsolation:true,backgroundThrottling:false}});
  const js=code=>win.webContents.executeJavaScript(code);
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const until=async code=>{for(let i=0;i<160;i++){if(await js(code))return;await wait(50);}throw new Error(`Timed out: ${code}`);};
  const errors=[];win.webContents.on('console-message',event=>{if(event.level==='error')errors.push(event.message);});
  const capture=async name=>{if(process.env.SHARE_LYRICS_SCREENSHOTS)fs.writeFileSync(`/tmp/share-lyrics-${name}.png`,(await win.webContents.capturePage()).toPNG());};
  const open=async()=>{
    await until(`Boolean(document.querySelector('.lyrics-line:not(.is-credit)'))`);
    await wait(600);
    await js(`(() => {
      const line=document.querySelector('.lyrics-line:not(.is-credit)');const r=line.getBoundingClientRect();
      line.dispatchEvent(new PointerEvent('pointerdown',{pointerId:42,pointerType:'mouse',isPrimary:true,button:0,buttons:1,clientX:r.left+20,clientY:r.top+20,bubbles:true}));
    })()`);
    await until(`Boolean(document.querySelector('.share-lyrics-root'))`);await wait(850);
  };
  try{
    await win.loadFile(path.join(root,'src/renderer/index.html'));
    await until(`!document.body.hidden`);
    for(const theme of ['dark','light']){
      nativeTheme.themeSource=theme;await open();
      assert.equal(await js(`document.querySelector('.share-lyrics-title').textContent`),'Example Song');
      assert.equal(await js(`document.querySelector('.share-lyrics-subtitle').textContent`),'Test Artist');
      assert.equal(await js(`document.querySelectorAll('.share-lyrics-line').length`),4,'Provider credits are excluded');
      assert.equal(await js(`document.querySelectorAll('.share-lyrics-line[aria-pressed="true"]').length`),1);
      assert.match(await js(`document.querySelector('.share-lyrics-characters').textContent`),/\/ 300 characters$/);
      await js(`document.querySelectorAll('.share-lyrics-line')[1].click()`);await wait(300);
      assert.equal(await js(`document.querySelector('.share-lyrics-count').textContent`),'2 lines selected');
      assert.equal(await js(`document.querySelectorAll('.share-lyrics-line[aria-pressed="true"]').length`),2);
      await js(`document.querySelectorAll('.share-lyrics-line')[3].click()`);
      assert.equal(await js(`document.querySelector('.share-lyrics-count').textContent`),'2 lines selected');
      assert.match(await js(`document.querySelector('.share-lyrics-limit-toast').textContent`),/300 characters/);
      await wait(1700);await capture(theme);
      if(theme==='dark'){
        win.setContentSize(360,640);await wait(450);
        const narrow=await js(`(() => {
          const root=document.querySelector('.share-lyrics-root');
          const stage=document.querySelector('.share-lyrics-stage');const b=document.querySelector('.share-lyrics-actions').getBoundingClientRect();
          return {overflow:root.scrollWidth>root.clientWidth,top:b.top,bottom:b.bottom,height:innerHeight,
            scrolling:stage.scrollHeight>stage.clientHeight,stageHeight:stage.clientHeight};
        })()`);
        assert.equal(narrow.overflow,false);assert.equal(narrow.scrolling,true);
        assert.ok(narrow.top>=0&&narrow.bottom<=narrow.height&&narrow.stageHeight>=100,JSON.stringify(narrow));
        await capture('narrow');
        await js(`document.querySelector('.share-lyrics-btn:not(.is-primary)').click()`);
        await until(`Boolean(document.querySelector('.share-lyrics-btn[aria-busy="true"]'))`);
        assert.equal(await js(`[...document.querySelectorAll('.share-lyrics-btn')].every(button=>button.disabled)`),true);
        await until(`document.querySelector('.share-lyrics-btn:not(.is-primary)').textContent==='Copied!'`);
        assert.equal(copied.length,1);assert.equal(nativeImage.createFromDataURL(copied[0]).getSize().width,1024);
        await js(`document.querySelector('.share-lyrics-btn.is-primary').click()`);
        await until(`!document.querySelector('.share-lyrics-root')`);
        assert.equal(saved.length,1);assert.match(saved[0].filename,/\.png$/);
        assert.equal(nativeImage.createFromDataURL(saved[0].data).getSize().width,1024);
        if(process.env.SHARE_LYRICS_SCREENSHOTS)fs.writeFileSync('/tmp/share-lyrics-card.png',nativeImage.createFromDataURL(saved[0].data).toPNG());
        win.setContentSize(900,800);
      }else{
        win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});
        win.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});
        await until(`!document.querySelector('.share-lyrics-root')`);
      }
    }
    // Reduced motion and the standard-control path use the same bounded layout.
    win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await js(`localStorage.setItem('yourlyrics:settings',JSON.stringify({disableSolarium:true}));`);
    const reload=new Promise(resolve=>win.webContents.once('did-finish-load',resolve));win.reload();await reload;
    await open();
    assert.equal(await js(`document.querySelectorAll('.solarium-share-btn__glass').length`),0);
    assert.equal(await js(`document.querySelector('.share-lyrics-heading').textContent`),'Share Lyrics');
    assert.equal(await js(`getComputedStyle(document.querySelector('.share-lyrics-heading')).display`),'none');
    assert.equal(await js(`document.querySelector('.sheetview__title').textContent`),'Share Lyrics');
    await capture('standard');
    win.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});
    await until(`!document.querySelector('.share-lyrics-root')`);
    assert.equal(await js(`document.querySelectorAll('.share-lyrics-flyer').length`),0);
    assert.deepEqual(errors.filter(message=>!/ERR_BLOCKED_BY_CLIENT|Autofill/.test(message)),[]);
    console.log('Share Lyrics: native light/dark layout, contiguous selection, 300-character cap, narrow fixed actions, real PNG copy/save, reduced motion and cleanup passed.');
  }finally{win.destroy();}
  app.exit(0);
}
if(process.versions.electron)run().catch(error=>{console.error(error);require('electron').app.exit(1);});
else{const profile=fs.mkdtempSync(path.join(os.tmpdir(),'share-lyrics-'));try{
  const env={...process.env,SHARE_LYRICS_PROFILE:profile};delete env.ELECTRON_RUN_AS_NODE;delete env.NODE_OPTIONS;
  const result=require('node:child_process').spawnSync(require('electron'),[__filename],{env,stdio:'inherit',timeout:45000});process.exitCode=result.status??2;
}finally{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});}}
