const MODELS=['gemini-3.8-flash','gemini-3.5-flash-lite','gemini-flash-latest'];
const chat=document.getElementById('chat');
const input=document.getElementById('msg');
const sendBtn=document.getElementById('send');

let memory=[];
const memoryStatus = document.getElementById('memoryStatus'); try { localStorage.setItem('memory_test', 'ok'); localStorage.removeItem('memory_test'); memoryStatus.innerText = 'ONLINE'; memoryStatus.className = 'on'; } catch(e) { memoryStatus.innerText = 'LOCKED'; memoryStatus.className = 'off'; }
try{ memory=JSON.parse(localStorage.getItem('jarvis_memory'))||[]; }catch(e){}

function add(text,who){function speak(text) { const speech = new SpeechSynthesisUtterance(text); speech.lang = 'en-US'; speech.rate = 1; window.speechSynthesis.speak(speech); }
  const d=document.createElement('div');
  d.className=who;
  d.innerText=text;
  chat.appendChild(d);
  chat.scrollTop=chat.scrollHeight;
  return d;
}
memory.forEach(m=>add((m.role==='user'?'YOU: ':'J.A.R.V.I.S: ')+m.text, m.role==='user'?'user':'ai'));

function getKey(){
  let k=localStorage.getItem('gkey');
  if(!k){
    k=(prompt('Paste Gemini API key')||'').trim();
    if(k) localStorage.setItem('gkey',k);
  }
  return k;
}

async function callGemini(parts){
  const key=getKey();
  if(!key) throw new Error('No API key');
  const history=memory.slice(-12).map(m=>({ role:m.role==='model'?'model':'user', parts:[{text:m.text}] }));
  const body=JSON.stringify({
    system_instruction:{parts:[{text:'You are Jarvis. Answer briefly. Current date and time: '+new Date().toString()}]},
    contents:[...history,{role:'user',parts}]
  });
  let lastErr;
  for(const m of MODELS){
    try{
      const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+m+':generateContent',
        {method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body});
      const data=await res.json();
      if(data.error){
        if(/api key/i.test(data.error.message)) localStorage.removeItem('gkey');
        throw new Error(data.error.message);
      }
      return data.candidates[0].content.parts.map(p=>p.text||'').join('');
    }catch(e){ lastErr=e; }
  }
  throw lastErr;
}

async function ask(text,parts){
  const msg=add('J.A.R.V.I.S: Thinking...','ai');
  try{
    const reply=await callGemini(parts||[{text}]);
    msg.innerText='J.A.R.V.I.S: '+reply;
    memory.push({role:'user',text},{role:'model',text:reply});
    memory=memory.slice(-40);
    try{ localStorage.setItem('jarvis_memory',JSON.stringify(memory)); }catch(e){}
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
  ask(t);
}
sendBtn.onclick=send;
input.onkeydown=e=>{ if(e.key==='Enter') send(); };
