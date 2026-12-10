const fs=require('fs'),path=require('path');
const dir=process.argv[2];const out={};
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.html'))){
 let t=fs.readFileSync(path.join(dir,f),'utf8');
 t=t.replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/g,' ').replace(/<[^>]+>/g,' ')
  .replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&rsquo;/g,"'").replace(/&ldquo;|&rdquo;|&quot;/g,'"').replace(/&mdash;/g,'-').replace(/&[a-z#0-9]+;/g,' ')
  .replace(/\s+/g,' ').replace(/GraviPoint The Centre of Productivity/,'').trim();
 out[f.replace('.html','.png')]=t;
}
fs.writeFileSync(process.argv[3],JSON.stringify(out,null,1));
console.log(Object.keys(out).length);
