import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect,it } from 'vitest'

const files=readdirSync('migrations').filter(name=>name.endsWith('.sql')).sort()
function migrate(db:DatabaseSync) {
  db.exec('PRAGMA foreign_keys=ON')
  for(const file of files)db.exec(readFileSync('migrations/'+file,'utf8'))
}

it('applies all migrations while preserving a legacy D1 record',()=>{
  const db=new DatabaseSync(':memory:')
  try {
    db.exec(`CREATE TABLE demo_records (id TEXT PRIMARY KEY,session TEXT,kind TEXT,title TEXT,amount REAL,status TEXT,created INTEGER);
      INSERT INTO demo_records VALUES ('old','old-session','finance','Legacy expense',3.5,'Expense',100)`)
    migrate(db)
    expect(db.prepare('SELECT amount FROM demo_records WHERE id=?').get('old')).toMatchObject({amount:3.5})
    expect(db.prepare("SELECT count(*) total FROM sqlite_schema WHERE name LIKE 'v4_%' AND type='table'").get()).toMatchObject({total:30})
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  } finally {db.close()}
})
it('enforces tenant foreign keys and cascades expired workspace data only',()=>{
  const db=new DatabaseSync(':memory:')
  try {
    migrate(db)
    db.exec(`INSERT INTO v4_workspaces(id,token_hash,csrf,expires_at) VALUES
      ('expired','hash1','a',unixepoch()-1),('active','hash2','b',unixepoch()+3600);
      INSERT INTO v4_departments(workspace_id,id,name) VALUES ('expired','one','Expiring'),('active','two','Active');
      INSERT INTO v4_members(workspace_id,id,name,department_id,role) VALUES ('expired','staff','Staff','one','staff');`)
    expect(()=>db.exec(`INSERT INTO v4_members(workspace_id,id,name,department_id,role)
      VALUES ('active','staff','Staff','one','staff');`)).toThrow(/FOREIGN KEY/)
    db.exec(`DELETE FROM v4_workspaces WHERE id IN (
      SELECT id FROM v4_workspaces WHERE expires_at<=unixepoch() ORDER BY expires_at LIMIT 25)`)
    expect(db.prepare('SELECT id FROM v4_departments').all()).toEqual([{id:'two'}])
    expect(db.prepare('SELECT id FROM v4_members').all()).toEqual([])
  } finally {db.close()}
})
