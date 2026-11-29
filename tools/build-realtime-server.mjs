import fs from 'fs';
import path from 'path';
const dir='realtime/server/modules';
const man=JSON.parse(fs.readFileSync(path.join(dir,'modules.json'),'utf8'));
let body='/** GENERATED from realtime/server/modules */\n';
for (const row of man) body += fs.readFileSync(path.join(dir,row.file),'utf8')+'\n';
fs.writeFileSync('realtime/server/server.js', body);
console.log('built', body.split('\n').length);
