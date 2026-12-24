// node build/flags.mjs <flag-icons/flags/4x3 dir> <Somaliland svg> -> docs/flags.json
import fs from 'fs';
const [,,dir,sol]=process.argv,out={};
for(const {id,iso} of JSON.parse(fs.readFileSync('docs/data.json')).c){
  let s=fs.readFileSync(id=='SOL'?sol:`${dir}/${iso}.svg`,'utf8').replace(/<\?xml.*?\?>|<!--[\s\S]*?-->/g,'').trim();
  if(id=='SOL') s=s.replace('<svg width="1200" height="600"','<svg viewBox="200 0 800 600"');
  out[id]=s.replace('<svg','<svg width="640" height="480"').replace(/\s*\n\s*/g,' ');
}
fs.writeFileSync('docs/flags.json',JSON.stringify(out));
