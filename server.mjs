import http from 'node:http';
import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync, readdirSync, rmSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const pub = path.join(root,'public'), data = path.join(root,'data'), hls = path.join(data,'stream');
mkdirSync(hls,{recursive:true});
for (const name of readdirSync(hls)) rmSync(path.join(hls,name),{recursive:true,force:true});
const port = Number(process.env.PORT || 8080);
const cloudDemo = process.env.SPORTORA_PUBLIC_DEMO === '1';
const bind = process.env.HOST || '127.0.0.1';
if (!cloudDemo && !['127.0.0.1','::1','localhost'].includes(bind)) {
  throw new Error('Public hosting requires SPORTORA_PUBLIC_DEMO=1. Local RTMP must remain private.');
}
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT.');
if (cloudDemo && (!process.env.SPORTORA_ADMIN_TOKEN || process.env.SPORTORA_ADMIN_TOKEN.length < 32)) {
  throw new Error('Set SPORTORA_ADMIN_TOKEN to a private random value of at least 32 characters.');
}
const authFailures = new Map();
setInterval(()=>{const now=Date.now();for(const [key,val] of authFailures)if(now-val.since>60000)authFailures.delete(key);},60000).unref();
function invalidAuth(req,res){
  const key=req.socket.remoteAddress||'unknown',now=Date.now();
  let item=authFailures.get(key);
  if(!item||now-item.since>=60000)item={since:now,count:0};
  item.count++;
  if(authFailures.size<1000||authFailures.has(key))authFailures.set(key,item);
  if(item.count>30){res.setHeader('Retry-After','60');return json(res,429,{error:'Too many unsuccessful requests. Try again shortly.'});}
  return json(res,401,{error:'Invalid admin key.'});
}
const rtmpPort = Number(process.env.RTMP_PORT || 1935);
const rtmpKey = randomBytes(12).toString('hex');
const adminToken = process.env.SPORTORA_ADMIN_TOKEN || randomBytes(24).toString('hex');
const configFile = path.join(data,'settings.json');
let config = {monthly:10,yearly:100,currency:'USD',title:'SPORTORA Test Channel'};
try { config = {...config,...JSON.parse(readFileSync(configFile,'utf8'))}; } catch {}
let mode = 'off', streamID = '', proc = null, generation = 0, message = 'Channel offline.', log = '';
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const localRTMP = 'rtmp://127.0.0.1:'+rtmpPort+'/live/'+rtmpKey; 
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.mp4':'video/mp4','.m4s':'video/iso.segment','.m3u8':'application/vnd.apple.mpegurl','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg'};
function publicState(){
  const manifest = streamID ? path.join(hls,streamID,'index.m3u8') : '';
  return {cloudDemo,mode,ready:!!(proc && manifest && existsSync(manifest)),stream:streamID? '/stream/'+streamID+'/index.m3u8':null,streamID,message,pricing:{monthly:config.monthly,yearly:config.yearly,currency:config.currency},title:mode==='demo'?'SPORTORA Live Test':config.title};
}
function stopProcess(){if(proc){proc.kill('SIGTERM');proc=null;}}
function launch(next){
  if(cloudDemo && next==='rtmp')throw new Error('RTMP is disabled in the hosted demo.');
  generation++;
  const gen = generation;
  stopProcess();
  mode = next; log='';
  if(next==='off'){streamID=''; message='Channel offline.'; return;}
  streamID=randomBytes(8).toString('hex');
  const currentID=streamID;
  const dir=path.join(hls,currentID);
  mkdirSync(dir,{recursive:true});
  // Keep the latest two generations briefly, so viewers can finish outstanding requests.
  setTimeout(()=>{for(const item of readdirSync(hls)){if(item!==streamID && item!==currentID) rmSync(path.join(hls,item),{recursive:true,force:true});}},20000).unref();
  const args=['-hide_banner','-loglevel','warning','-nostdin','-y'];
  if(next==='demo'){
    message='Starting original live test feed…';
    const f="color=c=0x071526:s=1280x720:r="+(cloudDemo?15:25)+",drawgrid=w=80:h=80:t=1:c=0x13334f,drawbox=x=55:y=52:w=1170:h=616:c=0x0d2139:t=fill,drawbox=x=55:y=52:w=1170:h=8:c=0x2587ff:t=fill,drawtext=font=Sans:fontcolor=white:fontsize=70:x=100:y=126:text='SPORTORA',drawtext=font=Sans:fontcolor=0x66b7ff:fontsize=28:x=104:y=213:text='LIVE TEST CHANNEL',drawtext=font=Sans:fontcolor=white:fontsize=56:x=104:y=320:text='%{pts\\:hms}',drawtext=font=Sans:fontcolor=0x9cafc4:fontsize=27:x=104:y=417:text='Original test signal  /  No match footage',drawbox=x=104:y=538:w=1072:h=64:c=0x153451:t=fill,drawbox=x=104:y=538:w=200:h=64:c=0x2587ff:t=fill";
    args.push('-re','-f','lavfi','-i',f,'-f','lavfi','-i','anullsrc=channel_layout=stereo:sample_rate=48000','-map','0:v:0','-map','1:a:0');
    if(cloudDemo)args.push('-vf','scale=640:360','-filter_threads','1');
  }else{
    message='Waiting for an authorised local encoder…';
    args.push('-listen','1','-i',localRTMP,'-map','0:v:0','-map','0:a:0?','-vf','scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=25');
  }
  args.push('-c:v','libx264','-preset','veryfast','-tune','zerolatency','-pix_fmt','yuv420p','-profile:v','baseline','-level:v','3.1','-threads',cloudDemo?'2':'4','-g',cloudDemo?'30':'50','-keyint_min',cloudDemo?'30':'50','-sc_threshold','0','-b:v',cloudDemo?'400k':'1500k','-maxrate',cloudDemo?'500k':'1900k','-bufsize',cloudDemo?'800k':'3000k','-c:a','aac','-b:a','96k','-ar','48000','-f','hls','-hls_time','2','-hls_list_size','7','-hls_delete_threshold','3','-hls_segment_type','fmp4','-hls_fmp4_init_filename','init.mp4','-hls_flags','delete_segments+independent_segments+temp_file','-hls_segment_filename',path.join(dir,'seg_%08d.m4s'),path.join(dir,'index.m3u8'));
  const p = spawn(ffmpeg,args,{stdio:['ignore','ignore','pipe']});
  proc=p;
  p.stderr.on('data',chunk=>{if(gen===generation)log=(log+chunk.toString()).slice(-1500);});
  p.on('error',err=>{if(gen===generation){proc=null;message='Streaming engine unavailable: '+err.message;console.error(message);}});
  p.on('exit',code=>{if(gen===generation){proc=null;message=next==='rtmp'?'Encoder disconnected. Restart receiver in Admin.':'Test signal ended. Restart in Admin.';if(code) console.error('FFmpeg exit:',code,log);}});
}
function json(res,status,body){res.writeHead(status,{'Content-Type':mime['.json'],'Cache-Control':'no-store'});res.end(JSON.stringify(body));}
function isAdmin(req){const a=Buffer.from(req.headers.authorization||'');const b=Buffer.from('Bearer '+adminToken);return a.length===b.length && timingSafeEqual(a,b);}
async function body(req){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Error('JSON required');const chunks=[];let size=0;for await(const c of req){size+=c.length;if(size>8192)throw Error('Request too large');chunks.push(c);}const b=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');if(!b||typeof b!=='object'||Array.isArray(b))throw Error('Invalid JSON');return b;}
function file(req,res,filePath,cache='no-store'){
  if(!existsSync(filePath)||!statSync(filePath).isFile()){res.writeHead(404);res.end('Not found');return;}
  const size=statSync(filePath).size;
  const headers={'Content-Type':mime[path.extname(filePath)]||'application/octet-stream','Content-Length':size,'Cache-Control':cache,'Accept-Ranges':'bytes'};
  let start=0,end=size-1,status=200;
  if(req.headers.range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if(m&&(m[1]||m[2])){
      if(m[1]){start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):size-1;}
      else {start=Math.max(0,size-Number(m[2]));end=size-1;}
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||start>=size){
        res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();
      }
      status=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+size;headers['Content-Length']=end-start+1;
    }else{res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();}
  }
  res.writeHead(status,headers);
  if(req.method==='HEAD'||size===0)return res.end();
  createReadStream(filePath,{start,end}).on('error',()=>res.destroy()).pipe(res);
}
const server = http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    const p=url.pathname;
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    if(cloudDemo)res.setHeader('Strict-Transport-Security','max-age=31536000');
    if(['GET','HEAD'].includes(req.method)&&p==='/health'){res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});return res.end(req.method==='HEAD'?undefined:'ok');}
    if(req.method==='GET'&&p==='/robots.txt'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end(cloudDemo?'User-agent: *\nDisallow: /\n':'User-agent: *\nDisallow: /\n');}
    if(req.method==='GET'&&p==='/api/state') return json(res,200,publicState());
    if(p==='/api/admin'){
      if(!isAdmin(req)) return invalidAuth(req,res);
      if(req.method==='GET')return json(res,200,cloudDemo?publicState():{...publicState(),rtmpURL:localRTMP,rtmpServer:'rtmp://127.0.0.1:'+rtmpPort+'/live',rtmpKey,log});
      if(req.method==='POST'){
        const b=await body(req);
        if(b.action==='price'){
          if(typeof b.monthly!=='number'||typeof b.yearly!=='number'||!Number.isFinite(b.monthly)||!Number.isFinite(b.yearly)||b.monthly<0||b.yearly<0||b.monthly>10000||b.yearly>100000||!['USD','NOK','EUR','GBP'].includes(b.currency))return json(res,400,{error:'Enter valid nonnegative prices and currency.'});
          config={...config,monthly:Math.round(b.monthly*100)/100,yearly:Math.round(b.yearly*100)/100,currency:b.currency};
          writeFileSync(configFile+'.tmp',JSON.stringify(config,null,2));renameSync(configFile+'.tmp',configFile);
        }else if(b.action==='stream'){
          if(!['demo','rtmp','off'].includes(b.mode))return json(res,400,{error:'Invalid mode.'});
          if(cloudDemo&&b.mode==='rtmp')return json(res,403,{error:'Hosted demo accepts only its original test signal.'});
          if(b.mode==='rtmp'&&b.rights!==true)return json(res,400,{error:'Confirm permission to transmit this content.'});
          if(typeof b.title==='string'&&b.title.trim())config.title=b.title.trim().slice(0,80);
          launch(b.mode);
        }else return json(res,400,{error:'Unknown action.'});
        return json(res,200,publicState());
      }
    }
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'});return res.end();}
    if(/^\/stream\/[a-f0-9]{16}\/(?:index\.m3u8|init\.mp4|seg_\d{8}\.m4s)$/.test(p))return file(req,res,path.join(hls,p.slice(8)));
    if(p==='/')return file(req,res,path.join(pub,'index.html'));
    if(['/app.js','/style.css','/manifest.webmanifest','/icon.png'].includes(p))return file(req,res,path.join(pub,p.slice(1)));
    res.writeHead(404);res.end('Not found');
  }catch(e){console.error(e.message);if(!res.headersSent)json(res,400,{error:'Could not process request.'});else res.end();}
});
server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;server.maxHeadersCount=60;
server.listen(port,bind,()=>{
  console.log('SPORTORA listening on port '+port+(cloudDemo?' (public test mode)':' (local mode)'));
  if(!cloudDemo)console.log('Admin key: '+adminToken+'\nKeep this key private.');
  launch(!cloudDemo&&process.argv.includes('--rtmp')?'rtmp':process.argv.includes('--offline')?'off':'demo');
});
function shutdown(){stopProcess();server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),2000).unref();}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
