// 3. TOOLS (THE HANDS)
// Returns a reply string, or null so the Gemini brain can handle it.
async function handleTools(text) {
  const t = text.toLowerCase();

  // Translate (checked first, so "translate what time is it" isn't read as a time request)
  if (/^\s*translate\b/.test(t)) {
    const q = text.replace(/^\s*translate\s*(this\b)?\s*/i, '').trim() || 'hello';
    try {
      const r = await fetch('https://api.mymemory.translated.net/get?q=' +
        encodeURIComponent(q) + '&langpair=en|te');
      const d = await r.json();
      if (!r.ok || Number(d.responseStatus) !== 200) throw new Error('Translate failed');
      return 'In Telugu: ' + d.responseData.translatedText;
    } catch (e) {
      return 'Translate error, Boss.';
    }
  }

  // YouTube play
  if (/\b(play|youtube)\b/.test(t)) {
    const q = text.replace(/\b(play|search|(on |in )?youtube)\b/gi, '')
      .replace(/\s+/g, ' ').trim();
    if (q) {
      const win = window.open('https://www.youtube.com/results?search_query=' +
        encodeURIComponent(q));
      return win ? 'Searching YouTube for ' + q + ', Boss.'
                 : 'Please allow pop-ups so I can open YouTube, Boss.';
    }
  }

  // Timer
  if (t.includes('timer') || t.includes('టైమర్')) {
    const m = t.match(/(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)/);
    if (!m) return 'For how long, Boss?';
    const amount = parseInt(m[1], 10);
    const unit = m[2];
    const factor = unit.startsWith('h') ? 3600000 : unit.startsWith('s') ? 1000 : 60000;
    setTimeout(() => speak(`Boss, your ${amount} ${unit} timer is over.`), amount * factor);
    return `Timer set for ${amount} ${unit}, Boss.`;
  }

  // Weather
  if (t.includes('weather') || t.includes('వాతావరణం')) {
    if (!navigator.geolocation) return 'Location is not supported here, Boss.';
    return new Promise(resolve => {
      navigator.geolocation.getCurrentPosition(async p => {
        try {
          const r = await fetch('https://api.open-meteo.com/v1/forecast' +
            `?latitude=${p.coords.latitude}&longitude=${p.coords.longitude}&current_weather=true`);
          const d = await r.json();
          resolve(`It is ${d.current_weather.temperature} degrees Celsius now, Boss.`);
        } catch (e) {
          resolve('Weather service error, Boss.');
        }
      }, () => resolve('I need location permission for weather, Boss.'),
      { timeout: 10000 });
    });
  }

  // Time
  if (/\btime\b/.test(t) || t.includes('సమయం')) {
    return 'The time is ' + new Date().toLocaleTimeString() + ', Boss.';
  }

  return null; // No tool matched: fall through to Gemini
}

// 4. VOICE
function speak(message) {
  addMessage('J.A.R.V.I.S', message);
  if ('speechSynthesis' in window) {
    speechSynthesis.speak(new SpeechSynthesisUtterance(message));
  }
}

// 5. CHAT
function addMessage(who, message) {
  const chat = document.getElementById('chat');
  chat.textContent += `${who}: ${message}\n`;
  chat.scrollTop = chat.scrollHeight;
}

// 6. GEMINI BRAIN
// The key is typed in once and kept in this browser. Never write it in this file: the repo is public.
async function askGemini(text) {
  let key = null;
  try { key = localStorage.getItem('geminiKey'); } catch (e) {}
  if (!key) {
    key = (prompt('Paste your Gemini API key') || '').trim();
    if (!key) return 'I need a Gemini API key for that, Boss.';
    try { localStorage.setItem('geminiKey', key); } catch (e) {}
  }
  try {
    const r = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: 'You are J.A.R.V.I.S. Reply briefly and call the user Boss.' }] },
          contents: [{ role: 'user', parts: [{ text }] }]
        })
      });
    const d = await r.json();
    if (!r.ok) {
      const message = d.error?.message || 'HTTP ' + r.status;
      if (/api key/i.test(message)) {
        try { localStorage.removeItem('geminiKey'); } catch (e) {}
      }
      return 'Gemini error: ' + message;
    }
    return d.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || 'No answer, Boss.';
  } catch (e) {
    return 'I cannot reach Gemini, Boss.';
  }
}

// 7. SEND
async function send() {
  const input = document.getElementById('msg');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  addMessage('You', text);
  const reply = await handleTools(text) ?? await askGemini(text);
  speak(reply);
}

document.getElementById('send').addEventListener('click', send);
document.getElementById('msg').addEventListener('keydown', e => {
  if (e.key === 'Enter') send();
});
