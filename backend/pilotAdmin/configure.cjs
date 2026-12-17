'use strict';
// Local operator command; reads only existing account identity, never creates or promotes one.
const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');
const readline=require('node:readline/promises');const {stdin,stdout}=require('node:process');
const pilot=require('./policy.cjs');
async function main(){
 const file=process.argv[2];if(!file||!path.isAbsolute(file))throw Error('Absolute config path required');
 const env=require('dotenv').parse(fs.readFileSync(path.join(__dirname,'..','.env.test')));
 if(process.env.DATABASE_URL||process.env.NODE_ENV==='production'||fs.existsSync(path.join(__dirname,'..','.env'))||env.DATABASE_URL?.trim()||env.NODE_ENV==='production'||env.NOACARE_ISOLATED_TEST_MODE==='true'||env.NOACARE_PILOT_CONFIG||env.NOACARE_PILOT_MODE)throw Error('Unsafe test configuration');
 const safe={...env,NODE_ENV:'test',NOACARE_TEST_MODE:'true',NOACARE_DEPLOYMENT_SCOPE:'india-only'};
 if(!pilot.safeEnvironment(safe)||!env.JWT_SECRET||!env.DB_USER)throw Error('Synthetic test database configuration required');
 for(const key of ['DB_HOST','DB_PORT','DB_NAME','DB_USER','DB_PASSWORD','DATABASE_URL','NOACARE_ISOLATED_TEST_MODE','NOACARE_TEST_MODE','NOACARE_DEPLOYMENT_SCOPE','NODE_ENV','PORT']){delete process.env[key];if(safe[key]!==undefined)process.env[key]=safe[key];}
 const pool=require('../config/db');const rl=readline.createInterface({input:stdin,output:stdout});
 try{
  let c;
  if(fs.existsSync(file)){
   c=pilot.validateConfig(JSON.parse(fs.readFileSync(file,'utf8')));
   if((await rl.question('Rotate pilot code and retain the same Super Admin/hospital/wards? Type ROTATE: '))!=='ROTATE')throw Error('Cancelled');
  }else{
   const username=(await rl.question('Existing ACTIVE synthetic account username to assign as the only Super Admin: ')).trim().toLowerCase();
   if(!/^[a-z0-9._-]{4,30}$/.test(username))throw Error('Invalid username');
   const result=await pool.query("SELECT id,username,account_status FROM healthcare_professionals WHERE lower(username)=$1 AND account_status='active'",[username]);
   if(result.rowCount!==1)throw Error('Exactly one existing active account is required');
   const hospital=(await rl.question('Pilot hospital name: ')).trim();
   const wards=(await rl.question('Departments, comma separated: ')).split(',').map(v=>v.trim()).filter(Boolean);
   if((await rl.question(`Assign ${username} (ID ${result.rows[0].id}) as the only Super Admin? Type CONFIRM: `))!=='CONFIRM')throw Error('Cancelled');
   c={version:1,ownerId:String(result.rows[0].id),ownerUsername:username,namespace:crypto.randomBytes(16).toString('hex'),hospital,wards};
  }
  const owner=await pool.query('SELECT id,username,account_status FROM healthcare_professionals WHERE id=$1',[c.ownerId]);
  if(owner.rowCount!==1||!pilot.isOwner(c,owner.rows[0]))throw Error('Owner is not an active existing account');
  const days=Number((await rl.question('Code validity in days (1–90; 0 closes enrollment): ')).trim());
  if(!Number.isInteger(days)||days<0||days>90)throw Error('Invalid expiry');
  const code=crypto.randomBytes(24).toString('hex');
  c={...c,codeHash:pilot.hash(code),expiresAt:Date.now()+days*86400000};pilot.validateConfig(c);
  const tmp=file+'.'+crypto.randomBytes(8).toString('hex')+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(c,null,2)+'\n',{mode:0o600,flag:'wx'});
  try{fs.renameSync(tmp,file);}catch(error){fs.unlinkSync(tmp);throw error;}
  console.log('Pilot configuration saved. Start/restart U94 backend to activate it.');
  if(days)console.log('Share privately with eligible pilot participants. Access code (shown once): '+code);else console.log('Enrollment closed; existing participant accounts unchanged.');
  console.log('No account role or database schema was changed.');
 }finally{rl.close();await pool.end();}
}
main().catch(error=>{console.error('Pilot configuration stopped:',error.message);process.exitCode=1;});
