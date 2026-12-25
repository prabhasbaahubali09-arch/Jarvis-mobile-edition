<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>J.A.R.V.I.S.</title>
<style>
  :root { color-scheme: dark; --bg:#071a24; --panel:#0e2a38; --line:#1f4c60; --text:#e6f6fb; --arc:#6fd6f2; --warn:#ffb86b; }
  * { box-sizing: border-box; }
  body { margin:0; height:100vh; height:100dvh; display:flex; flex-direction:column; background:var(--bg); color:var(--text); font:16px/1.5 system-ui, sans-serif; }
  header, footer { padding:12px; display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  header { border-bottom:1px solid var(--line); }
  h1 { margin:0 auto 0 0; font-size:20px; color:var(--arc); }
  #status { width:100%; font-size:13px; color:var(--warn); }
  #chat { flex:1; overflow-y:auto; padding:12px; display:flex; flex-direction:column; gap:10px; }
  .user, .ai { max-width:85%; padding:10px 14px; border-radius:14px; white-space:pre-wrap; overflow-wrap:anywhere; }
  .user { align-self:flex-end; background:var(--line); }
  .ai { align-self:flex-start; background:var(--panel); border-left:3px solid var(--arc); }
  input { flex:1; min-width:0; padding:12px; border-radius:10px; border:1px solid var(--line); background:var(--panel); color:var(--text); font:inherit; }
  button { padding:10px 14px; border-radius:10px; border:1px solid var(--arc); background:transparent; color:var(--arc); font:inherit; cursor:pointer; }
  button.live { background:var(--arc); color:var(--bg); }
  button:disabled { opacity:.4; }
</style>
</head>
<body>
<header>
  <h1>J.A.R.V.I.S.</h1>
  <button id="voice">Voice on</button>
  <button id="keyBtn">Change key</button>
  <button id="clear">Clear</button>
  <div id="status"></div>
</header>
<main id="chat" aria-live="polite"></main>
<footer>
  <button id="mic">Talk</button>
  <input id="msg" placeholder="Ask something" autocomplete="off">
  <button id="send">Send</button>
</footer>

<script>
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const $ = id => document.getElementById(id);
const chat = $('chat'), input = $('msg'), mic = $('mic'), statusEl = $('status');

// Storage that never crashes the app
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};

let memory = [];
try { memory = JSON.parse(store.get('jarvis_memory')) || []; } catch {}
let sessionKey = store.get('gkey') || '';
let voiceOn = true;
let busy = false;

function add(text, who) {
  const d = document.createElement('div');
  d.className = who;
  d.textContent = text;
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
  return d;
}
memory.forEach(m => add(m.text, m.role === 'user' ? 'user' : 'ai'));

// ---------- Voice output ----------
const synth = window.speechSynthesis;
let unlocked = false;

// iPhone only allows speech after it has been started by a tap
function unlockVoice() {
  if (!synth || unlocked) return;
  synth.speak(new SpeechSynthesisUtterance(' '));
  unlocked = true;
}

function speak(text) {
  if (!synth || !voiceOn) return;
  synth.cancel();
  const clean = text.replace(/```[\s\S]*?```/g, ' code shown on screen ').replace(/[*_#`>]/g, '');
  // Short chunks stop long replies cutting off in some browsers
  (clean.match(/[^.!?\n]+[.!?]*/g) || []).forEach(part => {
    const u = new SpeechSynthesisUtterance(part.trim());
    u.lang = 'en-US';
    synth.speak(u);
  });
}

// ---------- Voice input ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false;

if (Recognition) {
  rec = new Recognition();
  rec.lang = 'en-IN';
  rec.interimResults = true;
  rec.onstart = () => { listening = true; mic.textContent = 'Stop'; mic.classList.add('live'); statusEl.textContent = 'Listening...'; };
  rec.onresult = e => {
    input.value = Array.from(e.results).map(r => r[0].transcript).join('');
    if (e.results[e.results.length - 1].isFinal) send();
  };
  rec.onerror = e => { statusEl.textContent = 'Mic error: ' + e.error + '. Check microphone permission.'; };
  rec.onend = () => {
    listening = false; mic.textContent = 'Talk'; mic.classList.remove('live');
    if (statusEl.textContent === 'Listening...') statusEl.textContent = '';
  };
} else {
  mic.disabled = true;
  statusEl.textContent = 'Voice input is not supported here. Try Chrome, Edge or Safari.';
}

mic.onclick = () => {
  unlockVoice();
  if (listening) return rec.stop();
  if (synth) synth.cancel();
  try { rec.start(); } catch {}
};

// ---------- Gemini ----------
function getKey() {
  if (!sessionKey) {
    sessionKey = (prompt('Paste Gemini API key') || '').trim();
    if (sessionKey) store.set('gkey', sessionKey);
  }
  return sessionKey;
}

function forgetKey() { sessionKey = ''; store.del('gkey'); }

async function callGemini(text) {
  const key = getKey();
  if (!key) throw new Error('No API key');

  const history = memory.slice(-12).map(m => ({ role: m.role, parts: [{ text: m.text }] }));
  const body = JSON.stringify({
    system_instruction: { parts: [{ text: 'You are JARVIS. Answer briefly, in plain text.' }] },
    contents: [...history, { role: 'user', parts: [{ text }] }]
  });

  let lastErr;
  for (const model of MODELS) {
    try {
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
        { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body }
      );
      const data = await res.json();
      if (data.error) {
        if (/api key/i.test(data.error.message)) forgetKey();
        throw new Error(data.error.message);
      }
      const reply = data.candidates?.[0]?.content?.parts
        ?.filter(p => !p.thought).map(p => p.text || '').join('');
      if (!reply) throw new Error('Empty Gemini response');
      return reply;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

async function send() {
  const text = input.value.trim();
  if (!text || busy) return;
  busy = true;
  input.value = '';
  add(text, 'user');
  const msg = add('Thinking...', 'ai');
  try {
    const reply = await callGemini(text);
    msg.textContent = reply;
    memory = [...memory, { role: 'user', text }, { role: 'model', text: reply }].slice(-40);
    store.set('jarvis_memory', JSON.stringify(memory));
    speak(reply);
  } catch (e) {
    msg.textContent = 'Error: ' + e.message;
  }
  busy = false;
  chat.scrollTop = chat.scrollHeight;
}

// ---------- Buttons ----------
$('send').onclick = () => { unlockVoice(); send(); };
input.onkeydown = e => { if (e.key === 'Enter') { unlockVoice(); send(); } };
$('voice').onclick = () => {
  voiceOn = !voiceOn;
  $('voice').textContent = voiceOn ? 'Voice on' : 'Voice off';
  if (!voiceOn && synth) synth.cancel();
};
$('keyBtn').onclick = () => { forgetKey(); getKey(); };
$('clear').onclick = () => { memory = []; store.del('jarvis_memory'); chat.textContent = ''; if (synth) synth.cancel(); };
</script>
</body>
</html>
