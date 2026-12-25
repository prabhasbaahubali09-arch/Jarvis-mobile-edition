const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
const $ = id => document.getElementById(id);
const chat = $('chat'), input = $('msg');

// Add a Talk button and a status line to the existing page
const mic = document.createElement('button');
mic.textContent = 'TALK';
$('send').before(mic);
const statusEl = document.createElement('div');
chat.before(statusEl);

// Update the status panel
function setStatus(el, ok) {
  if (!el) return;
  el.textContent = ok ? ' ONLINE' : ' LOCKED';
  el.className = ok ? 'on' : 'off';
}
const row = name => [...document.querySelectorAll('.row')]
  .find(r => r.textContent.includes(name))?.querySelector('b');
setStatus(row('VOICE'), 'speechSynthesis' in window);
try { localStorage.setItem('t', '1'); localStorage.removeItem('t'); setStatus($('memoryStatus'), true); } catch {}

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
  rec.onstart = () => { listening = true; mic.textContent = 'STOP'; mic.classList.add('live'); statusEl.textContent = 'Listening...'; };
  rec.onresult = e => {
    input.value = Array.from(e.results).map(r => r[0].transcript).join('');
    if (e.results[e.results.length - 1].isFinal) send();
  };
  rec.onerror = e => { statusEl.textContent = 'Mic error: ' + e.error + '. Check microphone permission.'; };
  rec.onend = () => {
    listening = false; mic.textContent = 'TALK'; mic.classList.remove('live');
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
// Clear all memory
const clearBtn = document.createElement('button');
clearBtn.textContent = 'CLEAR ALL';
clearBtn.style.margin = '12px 0';
document.querySelector('.input-area').after(clearBtn);

clearBtn.onclick = () => {
  if (busy) return;
  if (!confirm('Clear all chat memory?')) return;
  memory = [];
  store.del('jarvis_memory');
  chat.textContent = '';
  if (synth) synth.cancel();
};
