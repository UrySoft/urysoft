import {DatabaseSync} from 'node:sqlite';
export function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec('PRAGMA foreign_keys=ON;CREATE TABLE comment_limits(bucket TEXT PRIMARY KEY,count INTEGER,expires INTEGER)');
 function prepare(sql,args=[]){
  const stmt=()=>db.prepare(sql);
  return {bind:(...a)=>prepare(sql,a),first:async()=>stmt().get(...args),all:async()=>({results:stmt().all(...args)}),run:async()=>stmt().run(...args)};
 }
 const store={prepare,batch:async ops=>{
  db.exec('BEGIN');try{const results=[];for(const op of ops)results.push(await op.run());db.exec('COMMIT');return results}
  catch(e){db.exec('ROLLBACK');throw e}
 }};
 const env={COMMENTS_DB:store,COMMENTS_ADMIN_KEY:'fixture',GOOGLE_CLIENT_ID:'example.test',COMMENTS_ADMIN_EMAIL:'dashboard@example.test'};
 return {env,db};
}
