// All auth files below are synthetic and all OS vault/dialog adapters are stubbed.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const vm=require('node:vm');
const {createRequire}=require('node:module');
const {decryptTravelFile}=require('../src/travel-bundle');
function auth(name,revision='original') {
  const claims={sub:`fixture-${name}`,email:`${name}@example.invalid`,'https://api.openai.com/auth':{chatgpt_account_id:`fixture-workspace-${name}`}};
  return JSON.stringify({auth_mode:'chatgpt',last_refresh:'2026-10-13T00:00:00Z',tokens:{access_token:`fixture-${name}-${revision}`,refresh_token:`fixture-refresh-${name}-${revision}`,id_token:`e30.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.fixture`}});
}
async function main(){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'travel-storage-test-'));
  const home=path.join(root,'home');await fs.mkdir(home);
  const file=path.resolve(__dirname,'../src/main.js'),requireReal=createRequire(file),transfer=path.join(root,'travel.codexbag');
  const sandbox=vm.createContext({require:name=>name==='electron'?{
    app:{requestSingleInstanceLock:()=>false,quit(){},on(){},getPath:()=>root},
    dialog:{showSaveDialog:async()=>({canceled:false,filePath:transfer}),showOpenDialog:async()=>({canceled:false,filePaths:[transfer]})}
  }:requireReal(name),__dirname:path.dirname(file),process:{...process,env:{...process.env,CODEX_HOME:home,CODEX_TRAVEL_STORE_ROOT:path.join(root,"store")}},Buffer,console,setTimeout,clearTimeout,setInterval,clearInterval});
  try{
    vm.runInContext(await fs.readFile(file,'utf8'),sandbox);
    sandbox.protectText=async s=>'fixture-encrypted:'+Buffer.from(s).toString('base64');
    sandbox.unprotectText=async s=>Buffer.from(s.trim().slice('fixture-encrypted:'.length),'base64').toString();
    sandbox.currentState=async()=>({accounts:(await sandbox.readIndex()).accounts});
    sandbox.showAppMessageBox=async()=>({response:1});
    await sandbox.ensureStoreDirs();
    const authFile=path.join(home,'auth.json'),configFile=path.join(home,'config.toml');
    await fs.writeFile(configFile,'# preserve fixture config\n');
    for(const name of ['A','B']) {await fs.writeFile(authFile,auth(name));await sandbox.importCurrentAccountLocked(name);}
    await fs.writeFile(authFile,auth('B','latest'));
    const accounts=(await sandbox.readIndex()).accounts;
    const password='fixture-storage-password';
    assert.equal((await sandbox.exportTravelCredentials(password,accounts.map(a=>a.id))).count,2);
    const payloads=await decryptTravelFile(await fs.readFile(transfer,'utf8'),password);
    assert.equal(payloads.length,2);
    assert(payloads.find(p=>p.displayName==='B').auth.includes('fixture-B-latest'));
    assert.equal(await fs.readFile(configFile,'utf8'),'# preserve fixture config\n');
    await fs.writeFile(authFile,auth('C'));
    const selection=await sandbox.selectPortableCredentials();
    const before=await fs.readFile(authFile,'utf8');
    await assert.rejects(sandbox.importPortableCredentials('wrong-fixture-password',selection.selectionId));
    assert.equal(await fs.readFile(authFile,'utf8'),before);
    const result=await sandbox.importPortableCredentials(password,selection.selectionId);
    assert.equal(result.importedCount,2);
    assert.equal(await fs.readFile(authFile,'utf8'),before,'import must not activate migrated accounts');
    assert.equal(await fs.readFile(configFile,'utf8'),'# preserve fixture config\n');
    const selected=await sandbox.exportTravelCredentials(password,[accounts[0].id]);
    assert.equal(selected.count,1);
    assert.equal((await decryptTravelFile(await fs.readFile(transfer,'utf8'),password)).length,1);
    console.log('Travel storage passed: selected/all bundle export, freshest live credential, multi-account import, wrong password, current auth/config preservation. Synthetic accounts only.');
  }finally{
    // The path is the fresh mkdtemp directory owned by this test, never a user profile.
    if(path.dirname(path.resolve(root))!==path.resolve(os.tmpdir())||!path.basename(root).startsWith('travel-storage-test-'))throw new Error('Unsafe cleanup path');
    await fs.rm(root,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
