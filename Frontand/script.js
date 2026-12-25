function getKey(){
  let k=localStorage.getItem('gkey');
  if(!k){
    k=(prompt('Paste Gemini API key')||'').trim();
    localStorage.setItem('gkey',k);
  }
  return k;
}

async function callGemini(p){
  const key=getKey();
  let lastErr=new Error('No model available');
  for(const m of MODELS){
    try{
      const res=await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/'+m+':generateContent',
        {method:'POST',
         headers:{'Content-Type':'application/json','x-goog-api-key':key},
         body:JSON.stringify({contents:[{parts:[{text:p}]}]})});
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
  add('J.A.R.V.I.S: Thinking...','ai');
  const msg=chat.lastChild;
  try{
    const reply=await callGemini(p);
    msg.innerText='J.A.R.V.I.S: '+reply;
    speak(reply);
  }catch(e){
    msg.innerText='J.A.R.V.I.S: ERROR - '+e.message;
  }
}

function speak(t){
  speechSynthesis.cancel();
  const u=new SpeechSynthesisUtterance(t);
  u.lang='en-US';
  u.rate=1.05;
  u.pitch=0.85;
  speechSynthesis.speak(u);
}

let talkBtn=document.getElementById('micBtn');
if(!talkBtn){
  talkBtn=document.createElement('button');
  talkBtn.innerText='🎤 SPEAK';
  chat.after(talkBtn);
}
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
if(SR){
  const rec=new SR();
  rec.lang='en-US'; // Telugu: 'te-IN'
  rec.onresult=e=>{
    const t=e.results[0][0].transcript;
    add('YOU: '+t,'user');
    askGemini(t);
  };
  rec.onend=()=>{talkBtn.innerText='🎤 SPEAK';};
  talkBtn.onclick=()=>{rec.start();talkBtn.innerText='LISTENING...';};
}
