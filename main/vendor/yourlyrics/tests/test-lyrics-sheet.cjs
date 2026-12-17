'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const root = path.resolve(__dirname, '..');
async function run() {
  const {app, BrowserWindow} = require('electron');
  app.setPath('userData', process.env.LYRICS_SHEET_PROFILE);
  await app.whenReady();
  const win = new BrowserWindow({show:false,width:420,height:740,useContentSize:true,
    webPreferences:{sandbox:true,backgroundThrottling:false}});
  const js = source => win.webContents.executeJavaScript(source);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const url = file => pathToFileURL(path.join(root,'src/renderer',file)).href;
  try {
    const fixture = path.join(process.env.LYRICS_SHEET_PROFILE,'fixture.html');
    fs.writeFileSync(fixture,`<!doctype html>
      <link rel="stylesheet" href="${url('styles/styles.css')}">
      <link rel="stylesheet" href="${url('ui/sheetview.css')}">
      <link rel="stylesheet" href="${url('solarium/sheetview.css')}">
      <style>body{margin:0}#app{height:100vh;background:#424246}</style>
      <div id="app"></div>`);
    await win.loadFile(fixture);
    await js(`(async()=>{
      const {createLyricsSheetContent}=await import(${JSON.stringify(url('ui/lyrics-sheet.js'))});
      const {SheetView}=await import(${JSON.stringify(url('solarium/sheetview.js'))});
      const {SheetView:StandardSheet}=await import(${JSON.stringify(url('ui/sheetview.js'))});
      window.createLyricsSheetContent=createLyricsSheetContent;window.Sheet=SheetView;window.StandardSheet=StandardSheet;
      window.opened=[];window.fileOpens=0;window.dismissals=0;
      window.actions={dismiss(){dismissals++}};
      window.options={sheet:actions,source:'LyricsFlow Community',syncer:'A contributor with a long display name',
        syncerUrl:'https://trylyricsflow.com/u/123',uploader:'Community Uploader',uploaderUrl:'https://trylyricsflow.com/u/456',
        discord:{name:'LyricsFlow',url:'https://discord.gg/zXb7sTJrrq'},
        onOpenFile:()=>fileOpens++,onOpenExternal:url=>opened.push(url)};
    })()`);
    for (const theme of ['dark','light']) {
      await js(`(async()=>{
        window.sheet=new Sheet({page:'#app',maxWidth:420,fitContent:true,title:'Lyrics',theme:${JSON.stringify(theme)}});
        sheet.setContent(createLyricsSheetContent(options));await sheet.present();
      })()`);
      await wait(450);
      const geometry = await js(`(() => {
        const content=document.querySelector('.lyrics-sheet');
        const box=content.getBoundingClientRect();
        return {groups:content.querySelectorAll('.sheet-group').length,
          source:content.querySelector('.lyrics-sheet__provider').textContent,
          heading:getComputedStyle(content.querySelector('.lyrics-sheet__title')).display,
          overflow:content.scrollWidth>content.clientWidth,
          narrow:[...content.querySelectorAll('.lyrics-sheet__name')].some(el=>el.scrollWidth>el.clientWidth+1)};
      })()`);
      assert.equal(geometry.groups,3);assert.equal(geometry.source,'LyricsFlow Community');
      assert.equal(geometry.heading,'none','Solarium supplies the only visible sheet title');
      assert.equal(geometry.overflow,false);assert.equal(geometry.narrow,false);
      if(process.env.LYRICS_SHEET_SCREENSHOTS) fs.writeFileSync(`/tmp/lyrics-sheet-${theme}.png`,(await win.webContents.capturePage()).toPNG());
      await js('sheet.dismiss()');
    }
    await js(`(() => {
      const root=createLyricsSheetContent(options);document.querySelector('#app').append(root);
      for(const button of root.querySelectorAll('button'))button.click();
    })()`);
    assert.deepEqual(await js('opened'),['https://trylyricsflow.com/u/123','https://trylyricsflow.com/u/456','https://discord.gg/zXb7sTJrrq']);
    assert.equal(await js('fileOpens'),1);assert.equal(await js('dismissals'),4);
    await js(`document.querySelector('#app').replaceChildren()`);
    win.setContentSize(340,640);
    await js(`(async()=>{
      window.sheet=new Sheet({page:'#app',maxWidth:420,fitContent:true,title:'Lyrics',theme:'dark'});
      sheet.setContent(createLyricsSheetContent({...options,syncer:'A_very_long_contributor_name_without_spaces_that_should_wrap',uploaderUrl:''}));
      await sheet.present();
    })()`);
    assert.equal(await js(`(() => {
      const root=document.querySelector('.lyrics-sheet');
      return root.scrollWidth<=root.clientWidth && [...root.querySelectorAll('.lyrics-sheet__name')].every(el=>el.scrollWidth<=el.clientWidth+1)
        && root.querySelectorAll('.lyrics-sheet__credit button').length===0
        && root.querySelectorAll('button.lyrics-sheet__credit').length===1;
    })()`),true,'Narrow windows wrap names and keep unlinked contributors as text');
    await js('sheet.dismiss()');
    await js(`(async()=>{
      window.sheet=new StandardSheet({page:'#app',maxWidth:420,grabber:true,title:'Lyrics'});
      sheet.setContent(createLyricsSheetContent({...options,local:true,source:'My lyrics.lrc'}));await sheet.present();
    })()`);
    assert.equal(await js(`document.querySelectorAll('.lyrics-sheet__credits').length`),0);
    assert.equal(await js(`document.querySelectorAll('.lyrics-sheet button').length`),1);
    assert.equal(await js(`getComputedStyle(document.querySelector('.lyrics-sheet__title')).display`),'none');
    assert.equal(await js(`document.querySelector('.sheetview__title').textContent`),'Lyrics');
    await js(`sheet.setContent(createLyricsSheetContent({sheet:actions}))`);
    assert.equal(await js(`document.querySelector('.lyrics-sheet__provider').textContent`),'No lyrics available');
    assert.equal(await js(`document.querySelectorAll('.lyrics-sheet button').length`),1);
    await js('sheet.dismiss()');
    console.log('Lyrics sheet: native light/dark layout, narrow windows, contributor links, file/community actions, local and empty states passed.');
  } finally {win.destroy();}
  app.exit(0);
}
if(process.versions.electron)run().catch(error=>{console.error(error);require('electron').app.exit(1);});
else {
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'lyrics-sheet-'));
  try {
    const env={...process.env,LYRICS_SHEET_PROFILE:profile};delete env.ELECTRON_RUN_AS_NODE;delete env.NODE_OPTIONS;
    const result=require('node:child_process').spawnSync(require('electron'),[__filename],{env,stdio:'inherit',timeout:30000});
    process.exitCode=result.status??2;
  } finally {fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
}
