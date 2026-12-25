const MODELS=['gemini-3.8-flash','gemini-3.5-flash-lite','gemini-flash-latest'];
const chat=document.getElementById('chat');
const input=document.getElementById('msg');
const sendBtn=document.getElementById('send');

function add(text,who){
  const d=document.createElement('div');
  d.className=who;
  d.innerText=text;
  chat.appendChild(d);
  chat.scrollTop=chat.scrollHeight;
  return d;
}

function getKey(){
  let k=localStorage.getItem('gkey');
  if(!k){
    k=(prompt('Paste Gemini API key')||'').trim();
    if(k) localStorage.setItem('gkey',k);
  }
  return k;
}

async function callGemini(p){
  const key=getKey();
  if(!key) throw new Error('No API key');
  let lastErr;
  for(const m of MODELS){
    try{
      const res=await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/'+m+':generateContent',
        {method:'POST',
         headers:{'Content-Type':'application/json','x-goog-api-key':key},
         body:JSON.stringify({system_instruction:{parts:[{text:'You are Jarvis. Answer briefly. Current date and time: '+new Date().toString()}]},contents:[{parts:[{text:p}]}]})});
      const data=await res.json();
      if(data.error){
        if(/api key/i.test(data.error.message)) localStorage.removeItem('gkey');
        throw new Error(data.error.message);
      }
      return data.candidates[0].content.parts[0].text;
    }catch(e){ lastErr=e; }
  }
  throw lastErr;
}

async function askGemini(p){
  const msg=add('J.A.R.V.I.S: Thinking...','ai');
  try{
    const reply=await callGemini(p);
    msg.innerText='J.A.R.V.I.S: '+reply;
    speak(reply);
  }catch(e){
    msg.innerText='J.A.R.V.I.S: ERROR - '+e.message;
  }
}

function send(){
  const t=input.value.trim();
  if(!t) return;
  input.value='';
  add('YOU: '+t,'user');
  unlockVoice();
  askGemini(t);
}
sendBtn.onclick=send;
input.onkeydown=e=>{ if(e.key==='Enter') send(); };

// speaking
function unlockVoice(){
  if(window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
}

function speak(t){
  if(!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(t.replace(/[*#`_]/g,''));
  u.lang='en-US';
  u.rate=1;
  u.pitch=0.85;
  speechSynthesis.speak(u);
}

// listening
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
if(SR){
  const mic=document.createElement('button');
  mic.innerText='🎤 SPEAK';
  chat.after(mic);
  const rec=new SR();
  rec.lang='en-US';
  rec.onresult=e=>{
    const t=e.results[0][0].transcript;
    add('YOU: '+t,'user');
    askGemini(t);
  };
  rec.onerror=e=>add('MIC ERROR - '+e.error,'ai');
  rec.onend=()=>{mic.innerText='🎤 SPEAK';};
  mic.onclick=()=>{unlockVoice();mic.innerText='LISTENING...';rec.start();};
}
const oldCall=callGemini;
callGemini=p=>oldCall('You are Jarvis. Answer briefly. Current date and time: '+new Date().toString()+'. User says: '+p);
unlockVoice=()=>{};
speak=t=>{
  speechSynthesis.cancel();
  const v=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith('en'));
  t.replace(/[*#`_]/g,'').split(/(?<=[.!?])\s+/).forEach(s=>{
    const u=new SpeechSynthesisUtterance(s);
    u.lang='en-US';
    if(v) u.voice=v;
    speechSynthesis.speak(u);
  });
};
unlockVoice=()=>{};
speak=t=>{
  speechSynthesis.cancel();
  const v=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith('en'));
  t.replace(/[*#`_]/g,'').split(/(?<=[.!?])\s+/).forEach(s=>{
    const u=new SpeechSynthesisUtterance(s);
    u.lang='en-US';
    if(v) u.voice=v;
    speechSynthesis.speak(u);
  });
};
unlockVoice=()=>{};
speak=t=>{
  speechSynthesis.cancel();
  const v=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith('en'));
  t.replace(/[*#`_]/g,'').split(/(?<=[.!?])\s+/).forEach(s=>{
    const u=new SpeechSynthesisUtterance(s);
    u.lang='en-US';
    if(v) u.voice=v;
    speechSynthesis.speak(u);
  });
};
