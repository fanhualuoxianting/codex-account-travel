// Simulated Mac adapters only: never reads real credentials, stops a process,
// opens a browser, or accesses a Keychain.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const vm=require('node:vm');
const {createRequire}=require('node:module');
const file=path.resolve(__dirname,'../src/main.js');const requireReal=createRequire(file);
let available=true;
const calls=[];
const mockSafeStorage={isEncryptionAvailable:()=>available,encryptString:text=>Buffer.from('MOCK:'+text),decryptString:bytes=>bytes.toString().slice(5)};
const sandbox=vm.createContext({require:name=>{
 if(name==='electron')return {app:{requestSingleInstanceLock:()=>false,quit(){},on(){}},safeStorage:mockSafeStorage};
 if(name==='node:fs/promises')return {...fs,access:async p=>{calls.push(['access',p]);if(!p.replaceAll('\\','/').endsWith('/Codex.app/Contents/Resources/codex'))throw new Error('not found');}};
 return requireReal(name);
},__dirname:path.dirname(file),process:{...process,platform:'darwin',env:{...process.env}},Buffer,console,setTimeout,clearTimeout,setInterval,clearInterval});
(async()=>{
 vm.runInContext(await fs.readFile(file,'utf8'),sandbox);
 const encrypted=await sandbox.protectText('MAC_SYNTHETIC_ONLY');
 assert.equal(await sandbox.unprotectText(encrypted),'MAC_SYNTHETIC_ONLY');
 available=false;
 await assert.rejects(sandbox.protectText('MAC_SYNTHETIC_ONLY'),/Keychain/);
 available=true;
 sandbox.runProcess=async(executable,args)=>{calls.push([executable,args]);return '';};
 const result=await sandbox.startCodexAppMac();
 assert(result.application.replaceAll('\\','/').endsWith('/Applications/Codex.app'));
 assert(calls.some(call=>call[0]==='/usr/bin/open'));
 console.log('Mac adapter tests passed: Keychain adapter round-trip/unavailable refusal and Codex-capable app launch selection. All OS operations mocked; not Mac runtime acceptance.');
})().catch(error=>{console.error(error);process.exitCode=1});
