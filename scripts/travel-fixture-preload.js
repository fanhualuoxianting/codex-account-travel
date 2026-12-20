const {contextBridge} = require('electron');
const state = {storeRoot:'fixture-only', current:{email:'primary@example.invalid'}, accountLogin:{state:'idle'}, accounts:[
  {id:'a',displayName:'主账号 · 日常开发',email:'primary@example.invalid',planType:'plus',isActive:true},
  {id:'b',displayName:'备用账号 · 出差电脑',email:'backup@example.invalid',planType:'plus',isActive:false},
  {id:'c',displayName:'项目账号',email:'project@example.invalid',planType:'business',isActive:false}
]};
const offline = process.argv.includes('--fixture-offline');
contextBridge.exposeInMainWorld('codexAuth',{
  getSavedState:async()=>({...state,current:null}),
  getState:async()=>{if(offline)throw new Error('Fixture current state unavailable');return state;}, getBrowserProfiles:async()=>{if(offline)throw new Error('Fixture browser profiles unavailable');return [{id:'default',label:'默认浏览器'},{id:'chrome:Profile 1',label:'Chrome · 工作账号'}];},
  onStateChanged:()=>{}, importCurrent:async()=>state, loginAccount:async()=>{}, openAccountLogin:async()=>{},cancelAccountLogin:async()=>{},
  exportTravel:async()=>({canceled:false,count:2}), selectPortable:async()=>({canceled:false,selectionId:'fixture',count:1}),
  importPortable:async()=>({canceled:false,importedCount:2,skippedCount:0}),cancelPortable:async()=>{},
  updateAccount:async(id,patch)=>{Object.assign(state.accounts.find(a=>a.id===id),patch);}, openPath:async()=>{},
  switchAccount:async(id,options)=>{state.fixtureSwitchRequest={id,options};return state;},
  getFixtureSwitchRequest:async()=>state.fixtureSwitchRequest||null
});
