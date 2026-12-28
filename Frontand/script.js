// 3. TOOLS (THE HANDS)
// Returns a reply string, or null so the Gemini brain can handle it.
async function handleTools(text) {
  const t = text.toLowerCase();
  const rm = text.match(/remind me (?:in|after) (\d+) ?(seconds?|minutes?|mins?|hours?)(?: to)? (.+)/i);
  if (rm) return addReminder(rm[1], rm[2], rm[3]);

  if (/^bitcoin( price)?( today)?$/.test(t)) return getBitcoin();
  if (t === 'morning briefing') {
    const [weather, bitcoin, news] = await Promise.all([handleTools('weather'), getBitcoin(), getNews()]);
    return `Good morning, Boss!\n\n${weather}\n${bitcoin}\n\nAI news:\n${news}`;
  }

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

  const openSite = async (url, name) => {
    if (window.open(url)) return `Opening ${name}, Boss.`;
    await runTool('open_link', { url, label: 'Open ' + name });
    return `Tap the button to open ${name}, Boss.`;
  };
  const clean = text.trim().replace(/^jack[, ]+/i, '').replace(/[.!?]+$/, '');
  const c = clean.toLowerCase().replace(/\byou tube\b/g, 'youtube');
  let m;

  // Open apps and sites
  const sites = {
    youtube: 'https://www.youtube.com', google: 'https://www.google.com',
    whatsapp: 'https://web.whatsapp.com', instagram: 'https://www.instagram.com',
    facebook: 'https://www.facebook.com', gmail: 'https://mail.google.com',
    spotify: 'https://open.spotify.com', github: 'https://github.com'
  };
  m = c.match(/^(?:please )?open (?:the )?(\w+)(?: app)?(?: please)?$/);
  if (m && Object.hasOwn(sites, m[1])) return openSite(sites[m[1]], m[1]);

  // Google search
  m = clean.match(/^(?:search(?: for)?|google) (.+)/i);
  if (m && !/youtube/i.test(c)) {
    return openSite('https://www.google.com/search?q=' + encodeURIComponent(m[1]), 'Google');
  }

  // Maps
  m = clean.match(/^(?:navigate to|directions to|map of) (.+)/i);
  if (m) {
    return openSite('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(m[1]), 'Maps');
  }

  // Phone call
  m = c.match(/^call (\+?[\d\s-]{3,})$/);
  if (m) {
    window.location.href = 'tel:' + m[1].replace(/[\s-]/g, '');
    return 'Opening the dialer, Boss.';
  }

  // Calculator (only digits and operators get through)
  m = c.match(/^(?:(?:calculate|what is|what's) )?([\d\s+\-*/().]+)$/);
  if (m && /\d\s*[+\-*/]/.test(m[1])) {
    try {
      const result = Function('"use strict"; return (' + m[1] + ')')();
      return Number.isFinite(result) ? `The answer is ${+result.toFixed(6)}, Boss.`
                                     : 'I cannot calculate that, Boss.';
    } catch (e) {
      return 'I cannot calculate that, Boss.';
    }
  }

  // Name (saved in this browser, so it survives a reload)
  m = clean.match(/^(?:remember (?:that )?)?my name is ([^,.!?]{1,40})$/i);
  if (m) {
    try { localStorage.setItem('userName', m[1].trim()); }
    catch (e) { return 'I could not save your name, Boss.'; }
    return `Nice to meet you, ${m[1].trim()}. I will remember that.`;
  }
  if (/^(what('s| is) my name|do you (know|remember) my name|who am i)$/.test(c)) {
    const name = getName();
    return name ? `Your name is ${name}.` : 'You have not told me yet. Say "my name is" and your name.';
  }

  // Notes
  m = clean.match(/^(?:take a note|note|remember)[:,]? (.+)/i);
  if (m) {
    try {
      const notes = JSON.parse(localStorage.getItem('notes') || '[]');
      localStorage.setItem('notes', JSON.stringify([...notes, m[1]]));
      return 'Noted, Boss.';
    } catch (e) {
      return 'I could not save that note, Boss.';
    }
  }
  if (/^(read|show)( my)? notes$/.test(c)) {
    try {
      const notes = JSON.parse(localStorage.getItem('notes') || '[]');
      return notes.length ? 'Your notes: ' + notes.join('; ') : 'You have no notes, Boss.';
    } catch (e) {
      return 'I could not read your notes, Boss.';
    }
  }

  // Date
  if (/^(what('s| is) )?(the |today's )?(date|day)( is it)?( today)?$/.test(c)) {
    return 'Today is ' + new Date().toLocaleDateString('en-IN',
      { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ', Boss.';
  }

  // Battery (not supported on every phone)
  if (/^(check )?(my )?battery( level| status)?$/.test(c)) {
    if (!navigator.getBattery) return 'This browser does not share battery level, Boss.';
    const battery = await navigator.getBattery();
    return `Battery is at ${Math.round(battery.level * 100)} percent, Boss.`;
  }

  // Coin and dice
  if (/^(flip|toss) a coin$/.test(c)) {
    return (Math.random() < 0.5 ? 'Heads' : 'Tails') + ', Boss.';
  }
  if (/^roll (a |the )?(dice|die)$/.test(c)) {
    return `You rolled ${1 + Math.floor(Math.random() * 6)}, Boss.`;
  }

  // YouTube play
  if (/^(play|youtube|search (on |in )?youtube)\b/.test(c) || /\b(on|in) youtube$/.test(c)) {
    const q = clean.replace(/^(play|youtube|search (on |in )?youtube( for)?)\b/i, '')
      .replace(/\b(on|in) youtube$/i, '')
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
    const forecast = async (lat, lon, place) => {
      try {
        const r = await fetch('https://api.open-meteo.com/v1/forecast' +
          `?latitude=${lat}&longitude=${lon}&current_weather=true`);
        const d = await r.json();
        return `It is ${d.current_weather.temperature} degrees Celsius ${place}, Boss.`;
      } catch (e) {
        return 'Weather service error, Boss.';
      }
    };
    const hyderabad = () => forecast(17.3858, 78.4867, 'in Hyderabad');
    if (!navigator.geolocation) return hyderabad();
    return new Promise(resolve => navigator.geolocation.getCurrentPosition(
      p => resolve(forecast(p.coords.latitude, p.coords.longitude, 'now')),
      () => resolve(hyderabad()),
      { timeout: 10000 }));
  }

  // Time
  if (/^((what('s| is)|tell me)( the)? time( is it)?|what time is it|(the )?time)( now)?( please)?$/.test(c)
      || t.includes('సమయం')) {
    return 'The time is ' + new Date().toLocaleTimeString() + ', Boss.';
  }

  return null; // No tool matched: fall through to Gemini
}

function getName() {
  try { return localStorage.getItem('userName'); } catch (e) { return null; }
}

// 4. VOICE
let lastSpoken = ''; // reply already read aloud while streaming
function speak(message) {
  addMessage('JACK', message);
  say(message);
}
function say(message) {
  if ('speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(message);
    u.lang = /[\u0C00-\u0C7F]/.test(message) ? 'te-IN' : 'en-IN';
    // Use a male voice if the phone lists one; the lower pitch helps when it does not.
    const male = speechSynthesis.getVoices().find(v =>
      /^en/i.test(v.lang) && /\bmale\b|david|daniel|ravi|rishi|prabhat/i.test(v.name));
    if (male && u.lang === 'en-IN') u.voice = male;
    // Telugu: use the phone's Telugu voice at normal pitch (low pitch distorts it).
    const telugu = u.lang === 'te-IN' && speechSynthesis.getVoices().find(v => /^te/i.test(v.lang));
    if (telugu) u.voice = telugu;
    u.pitch = u.lang === 'te-IN' || male ? 1 : 0.6;
    u.onstart = () => mood('speaking');
    u.onend = u.onerror = () => {
      mood('');
      if (talking) awakeUntil = Date.now() + 30000; // follow up without "Hey Jack"
    };
    try { u.rate = Number(localStorage.getItem('rate')) || 1; } catch (e) {}
    speechSynthesis.speak(u);
  }
}

// 5. CHAT
function addMessage(who, message) {
  const chat = document.getElementById('chat');
  const bubble = document.createElement('div');
  bubble.className = who === 'You' ? 'msg you' : 'msg';
  bubble.textContent = message;
  chat.appendChild(bubble);
  document.getElementById('welcome').hidden = true;
  const scroll = document.getElementById('scroll');
  scroll.scrollTop = scroll.scrollHeight;
}

// 6. GEMINI BRAIN
const chatHistory = []; // recent turns, kept until CLEAR CHAT
try { chatHistory.push(...JSON.parse(localStorage.getItem('history') || '[]')); } catch (e) {}
// The key is typed in once and kept in this browser. Never write it in this file: the repo is public.
async function askGemini(text, image) {
  if (!navigator.onLine) return 'I am offline, Boss. That needs the internet.';
  let key = null;
  try { key = localStorage.getItem('geminiKey'); } catch (e) {}
  if (!key) {
    key = (prompt('Paste your Gemini API key') || '').trim();
    if (!key) return 'I need a Gemini API key for that, Boss.';
    try { localStorage.setItem('geminiKey', key); } catch (e) {}
  }
  try {
    const contents = [...chatHistory, { role: 'user', parts: [{ text }, ...(image ? [{ inlineData: image }] : [])] }];
    // Agent loop: Gemini asks for a tool, we run it, send back the result, repeat.
    let model = 'gemini-flash-lite-latest';
    for (let step = 0; step < 6; step++) {
    const request = () => fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
      { method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: 'You are JACK, a warm and friendly assistant. Call the user Boss. Talk naturally. ' +
            'Speak like a real person, calm and a little witty, like Jarvis. Your replies are read aloud, so use plain sentences with no markdown, stars or lists. ' +
            'Reply in the language the user uses, such as Telugu, Hindi or English. Always write Telugu in Telugu script, never in English letters, in simple spoken Telugu. ' +
            'You already have a camera, live vision, voice, web search, reminders, notes and calling. Never suggest these as new features. ' +
            'When greeted, reply warmly and ask how they are. Keep other answers short unless asked for details. ' +
            'When a task needs several independent tools, call them all at once. ' +
            'For news, release dates, scores, prices or anything current, use web_search. If it fails, say so and offer a search button. Never guess.' +
            (getName() ? ` The user's name is ${getName()}.` : '') +
            ' When the user tells you a lasting fact about themselves, use save_note.' +
            ` Saved notes: ${getNotes().join('; ') || 'none'}.` }] },
          contents,
          // Least thinking = fastest reply. The backup model does not accept MINIMAL.
          generationConfig: { thinkingConfig: { thinkingLevel: model.includes('lite') ? 'MINIMAL' : 'LOW' } },
          tools: [{ functionDeclarations: agentTools }]
        })
      });
    let r = await request();
    // Busy (503): wait and retry, then try the other Flash model before any tool has run.
    if (r.status === 503) {
      await new Promise(done => setTimeout(done, 2000));
      r = await request();
      if (r.status === 503 && step === 0) {
        model = 'gemini-flash-latest';
        r = await request();
      }
    }
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      const message = d.error?.message || 'HTTP ' + r.status;
      if (/api key/i.test(message)) {
        try { localStorage.removeItem('geminiKey'); } catch (e) {}
      }
      return 'Gemini error: ' + message;
    }
    const content = await readStream(r);
    const calls = content.parts.filter(p => p.functionCall);
    if (calls.length) {
      contents.push(content);
      // Run all requested tools at the same time.
      const parts = await Promise.all(calls.map(async ({ functionCall: f }) => {
        const result = await runTool(f.name, f.args || {});
        return { functionResponse: { name: f.name, ...(f.id && { id: f.id }), response: { result } } };
      }));
      contents.push({ role: 'user', parts });
      continue;
    }
    const answer = content.parts.filter(p => !p.thought).map(p => p.text || '').join('');
    if (!answer) return 'No answer, Boss.';
    chatHistory.push({ role: 'user', parts: [{ text }] }, { role: 'model', parts: [{ text: answer }] });
    chatHistory.splice(0, chatHistory.length - 10);
    try { localStorage.setItem('history', JSON.stringify(chatHistory)); } catch (e) {}
    return answer;
    }
    return 'That task took too many steps, Boss.';
  } catch (e) {
    return 'I cannot reach Gemini, Boss.';
  }
}

// 7. SEND
async function send() {
  const input = document.getElementById('msg');
  let image = pendingImage;
  const text = input.value.trim() || (image ? 'What is in this photo?' : '');
  if (!text) return;
  if (!image && /\b(what (do|can) you see|look at (this|that)|what('s| is) (this|that|in front of me))\b/i.test(text)) {
    if (!(await openEyes())) return speak('I cannot open the camera, Boss. Please allow it.');
  }
  pendingImage = null;
  input.placeholder = 'Message JACK...';
  input.value = '';
  document.getElementById('actions').textContent = ''; // drop old buttons
  addMessage('You', image ? '📷 ' + text : text);
  const speed = text.match(/^(?:speak|talk) (slower|faster|normal)[.!]?$/i);
  if (speed) {
    let rate = 1;
    try {
      const old = Number(localStorage.getItem('rate')) || 1;
      const way = speed[1].toLowerCase();
      rate = way === 'slower' ? Math.max(0.6, old - 0.2) : way === 'faster' ? Math.min(1.6, old + 0.2) : 1;
      localStorage.setItem('rate', rate);
    } catch (e) {}
    return speak('Okay, Boss. Is this speed good?');
  }
  mood('thinking');
  lastSpoken = '';
  // Single commands run directly. Multi-step ones (and anything else) go to the agent.
  const multiStep = /,|\b(and|then)\b/i.test(text);
  const call = !image && !multiStep && text.match(/^(?:(?:call|dial|phone) |(?=forget number ))(.+?)[.!]?$/i);
  // With the eyes open, anything that goes to Gemini takes a fresh frame with it.
  const morning = !image && /^good morning( jack)?[.!]?$/i.test(text);
  let reply = morning ? await askGemini('Good morning. Give me a short briefing: use get_weather, web_search for top India news today, and read_notes.')
    : call ? callContact(call[1])
    : image ? await askGemini(text, image)
    : (multiStep ? null : await handleTools(text)) ?? await askGemini(text, grabFrame());
  document.getElementById('live')?.remove(); // speak() adds the final bubble
  if (lastSpoken && reply === lastSpoken) return addMessage('JACK', reply); // already spoken
  mood('');
  speak(reply);
}

document.getElementById('send').addEventListener('click', send);
document.getElementById('msg').addEventListener('keydown', e => {
  if (e.key === 'Enter') send();
});

document.getElementById('clear').addEventListener('click', () => {
  document.getElementById('chat').textContent = '';
  chatHistory.length = 0;
  try { localStorage.removeItem('history'); } catch (e) {}
});


// 9. AGENT MODE
const declare = (name, description, params = []) => ({
  name, description,
  ...(params.length && { parameters: {
    type: 'OBJECT',
    properties: Object.fromEntries(params.map(p => [p, { type: 'STRING' }])),
    required: params
  } })
});
const agentTools = [
  declare('web_search', 'Search the web for live or current information', ['query']),
  declare('get_time', 'Current date and time on this phone'),
  declare('get_weather', 'Current temperature at the user location'),
  declare('save_note', 'Save a note', ['note']),
  declare('read_notes', 'Read all saved notes'),
  declare('set_reminder', 'Remind the user later. duration is like "10 minutes"', ['duration', 'task']),
  declare('set_timer', 'Set a timer. duration is like "5 minutes"', ['duration']),
  declare('show_images', 'Show pictures inside the chat. Use when the user asks for a photo or pic', ['query']),
  declare('open_link', 'Show a button the user taps to open an https or tel link (websites, Google or YouTube search, maps, phone call)', ['url', 'label'])
];
// 8. MIC + WAKE WORD: tap mic once, then say "Hey Jack ..."
let talking = false, awakeUntil = 0;
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const micButton = document.getElementById('mic');

if (Recognition) {
  const rec = new Recognition();
  rec.lang = 'en-IN';
  try { rec.lang = localStorage.getItem('micLang') || 'en-IN'; } catch (e) {}
  const langButton = document.createElement('button');
  langButton.type = 'button';
  langButton.className = 'icon';
  langButton.textContent = rec.lang === 'te-IN' ? 'తె' : 'EN';
  langButton.setAttribute('aria-label', 'Mic language');
  micButton.before(langButton);
  langButton.addEventListener('click', () => {
    rec.lang = rec.lang === 'en-IN' ? 'te-IN' : 'en-IN';
    langButton.textContent = rec.lang === 'te-IN' ? 'తె' : 'EN';
    try { localStorage.setItem('micLang', rec.lang); } catch (e) {}
    rec.stop(); // restarts in the new language if the mic is on
  });
  let on = false;
  const listen = () => { try { rec.start(); } catch (e) {} };

  rec.onstart = () => { if (!document.body.dataset.mood) mood('listening'); };
  rec.onresult = e => {
    if (window.speechSynthesis?.speaking) return; // don't hear itself
    const said = e.results[0][0].transcript.trim();
    const wake = said.match(/(?:\b(?:hey|hi|ok|okay) jack\b|(?:హే|హాయ్|ఓకే) ?(?:జాక్|జాక్‌))[,.]?\s*(.*)/i);
    if (!wake && Date.now() > awakeUntil) return;
    const command = wake ? wake[1] : said;
    if (/^(stop|bye|goodbye|that's all)[.!]?$/i.test(command)) {
      talking = false;
      awakeUntil = 0;
      return speak('Okay, Boss.');
    }
    talking = true;
    if (!command) {
      awakeUntil = Date.now() + 8000;
      speak('Yes, Boss?');
      return;
    }
    document.getElementById('msg').value = command;
    send();
  };
  rec.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      on = false;
      micButton.classList.remove('on');
      try { localStorage.removeItem('micOn'); } catch (err) {}
      addMessage('JACK', 'Please allow the mic, Boss.');
    }
  };
  rec.onend = () => {
    if (!on && document.body.dataset.mood === 'listening') mood('');
    if (on) setTimeout(listen, 300);
    else micButton.classList.remove('on');
  };
  micButton.addEventListener('click', () => {
    on = !on;
    micButton.classList.toggle('on', on);
    if (on) listen(); else { rec.stop(); talking = false; awakeUntil = 0; }
    try { localStorage.setItem('micOn', on ? '1' : ''); } catch (e) {} // remember the choice
  });
  // Mic was on last time: start listening as soon as Jack opens.
  try {
    if (localStorage.getItem('micOn')) {
      on = true;
      micButton.classList.add('on');
      listen();
    }
  } catch (e) {}
} else {
  micButton.addEventListener('click', () =>
    addMessage('JACK', 'This browser has no mic support. Please use Chrome, Boss.'));
}
// If search fails, always show the Google button ourselves.
async function searchFailed(query, reason) {
  await runTool('open_link', { url: 'https://www.google.com/search?q=' + encodeURIComponent(query), label: 'Search Google' });
  return `Search failed: ${reason}. A Google search button is already shown, so do not add another.`;
}

// Web search uses Tavily. The key is typed in once and kept in this browser, never in this file.
async function webSearch(query) {
  let key = null;
  try { key = localStorage.getItem('tavilyKey'); } catch (e) {}
  if (!key) {
    key = (prompt('Paste your Tavily API key (free at tavily.com)') || '').trim();
    if (!key) return searchFailed(query, 'no Tavily key');
    try { localStorage.setItem('tavilyKey', key); } catch (e) {}
  }
  try {
    const r = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ query, include_answer: true, max_results: 3 })
    });
    if (r.status === 401) {
      try { localStorage.removeItem('tavilyKey'); } catch (e) {}
    }
    if (!r.ok) return searchFailed(query, 'HTTP ' + r.status);
    const d = await r.json();
    const results = (d.results || []).map(x => `${x.title}: ${x.content}`).join('\n');
    return `Today is ${new Date().toDateString()}. Prefer the newest information.\n${d.answer || ''}\n${results}`.slice(0, 6000);
  } catch (e) {
    return searchFailed(query, 'no connection');
  }
}

// Pictures: Tavily returns image links, and Jack shows them in the chat.
async function showImages(query) {
  let key = null;
  try { key = localStorage.getItem('tavilyKey'); } catch (e) {}
  if (!key) {
    key = (prompt('Paste your Tavily API key (free at tavily.com)') || '').trim();
    if (!key) return 'No Tavily key, so pictures cannot be shown.';
    try { localStorage.setItem('tavilyKey', key); } catch (e) {}
  }
  try {
    const r = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({ query, include_images: true, max_results: 3 })
    });
    if (r.status === 401) {
      try { localStorage.removeItem('tavilyKey'); } catch (e) {}
    }
    if (!r.ok) return 'Picture search failed: HTTP ' + r.status;
    const urls = ((await r.json()).images || [])
      .map(x => typeof x === 'string' ? x : x.url)
      .filter(u => /^https:/i.test(u)).slice(0, 3);
    if (!urls.length) return 'No pictures found.';
    for (const url of urls) {
      const img = document.createElement('img');
      img.src = url;
      img.alt = query;
      img.referrerPolicy = 'no-referrer';
      img.style.cssText = 'display:block;max-width:80%;margin:0 0 8px;border-radius:12px';
      img.onerror = () => img.remove(); // skip broken pictures
      document.getElementById('chat').appendChild(img);
    }
    document.getElementById('welcome').hidden = true;
    return 'Pictures are now shown in the chat. Do not send links.';
  } catch (e) {
    return 'Picture search failed: no connection.';
  }
}

// Calling: a number dials directly, a name opens the phone's contact picker.
// Contacts stay on the phone and are not sent to Gemini.
function callContact(who) {
  const forget = who.match(/^forget number (?:of )?(.+)/i);
  if (forget) {
    try { localStorage.removeItem('contact:' + forget[1].toLowerCase()); } catch (e) {}
    return `Forgot the number for ${forget[1]}, Boss.`;
  }
  const box = document.getElementById('actions');
  const button = document.createElement('a');
  button.style.cssText = 'display:block;margin-bottom:8px;padding:12px;background:#0ff;color:#000;font-weight:bold';
  box.appendChild(button);
  if (/^\+?[\d\s-]{3,}$/.test(who)) {
    button.href = 'tel:' + who.replace(/[\s-]/g, '');
    button.textContent = 'Call ' + who;
    return 'Tap to call, Boss.';
  }
  // A contact picked once is remembered, so next time the dialer opens straight away.
  const store = 'contact:' + who.toLowerCase();
  let saved = null;
  try { saved = localStorage.getItem(store); } catch (e) {}
  if (saved) {
    button.href = 'tel:' + saved;
    button.textContent = 'Call ' + who;
    window.location.href = button.href;
    return `Opening the dialer for ${who}, Boss.`;
  }
  if (!navigator.contacts?.select) {
    button.remove();
    return 'This browser cannot open contacts, Boss. Say call and the number.';
  }
  button.textContent = `Choose ${who} from contacts`;
  button.addEventListener('click', async () => {
    if (button.href) return; // second tap dials
    try {
      const [person] = await navigator.contacts.select(['name', 'tel']);
      const number = person?.tel?.[0];
      if (!number) return;
      const digits = number.replace(/[^+\d]/g, '');
      try { localStorage.setItem(store, digits); } catch (e) {}
      button.href = 'tel:' + digits;
      button.textContent = `Call ${person.name?.[0] || who}`;
    } catch (e) {
      button.textContent = 'Could not open contacts. Tap to retry.';
    }
  });
  return `Tap the button and pick ${who}, Boss.`;
}

async function runTool(name, args) {
  if (name === 'web_search') return webSearch(args.query);
  if (name === 'get_time') return new Date().toString();
  if (name === 'get_weather') return handleTools('weather');
  if (name === 'save_note') return handleTools('note ' + String(args.note).replace(/\s+/g, ' '));
  if (name === 'read_notes') return handleTools('read notes');
  if (name === 'set_reminder') {
    const d = String(args.duration).match(/(\d+) ?([a-z]+)/i);
    return d ? addReminder(d[1], d[2], args.task) : 'Invalid duration';
  }
  if (name === 'set_timer') return handleTools('timer ' + args.duration);
  if (name === 'show_images') return showImages(args.query);
  if (name === 'open_link') {
    // Phones block pop-ups that open without a tap, so show a button instead.
    if (!/^(https:|tel:\+?[\d\s-]+$)/i.test(args.url)) return 'Blocked: only https links and tel links with a real number are allowed';
    const a = document.createElement('a');
    a.href = args.url;
    a.target = '_blank';
    a.rel = 'noopener';
    const site = args.url.startsWith('tel:') ? args.url.slice(4) : new URL(args.url).hostname;
    a.textContent = `${args.label} (${site})`;
    a.style.cssText = 'display:block;margin-bottom:8px;padding:12px;background:#0ff;color:#000;font-weight:bold';
    document.getElementById('actions').appendChild(a);
    return 'Button shown. The user must tap it to open.';
  }
  return 'Unknown tool';
}

document.getElementById('clear').addEventListener('click', () => {
  document.getElementById('actions').textContent = '';
});

// 10. CARDS, CAMERA, BITCOIN, NEWS
document.querySelectorAll('.card').forEach(card => card.addEventListener('click', () => {
  document.getElementById('msg').value = card.dataset.ask;
  send();
}));
document.getElementById('clear').addEventListener('click', () => {
  document.getElementById('welcome').hidden = false;
});

var pendingImage = null;
document.getElementById('camera').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    // Shrink the photo so it uploads quickly.
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width * scale;
    canvas.height = bitmap.height * scale;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    pendingImage = { mimeType: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.8).split(',')[1] };
    document.getElementById('msg').placeholder = 'Photo ready. Ask, then send';
  } catch (err) {
    addMessage('JACK', 'I could not read that photo, Boss.');
  }
});

async function getBitcoin() {
  try {
    const r = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=inr,usd');
    const { bitcoin } = await r.json();
    return `Bitcoin: ₹${bitcoin.inr.toLocaleString('en-IN')} ($${bitcoin.usd.toLocaleString('en-US')})`;
  } catch (e) {
    return 'Bitcoin price is not available now.';
  }
}

async function getNews() {
  try {
    const r = await fetch('https://hn.algolia.com/api/v1/search?query=AI&tags=front_page&hitsPerPage=3');
    const { hits } = await r.json();
    return hits.map((h, i) => `${i + 1}. ${h.title}`).join('\n') || 'No major AI news now.';
  } catch (e) {
    return 'Could not fetch AI news.';
  }
}

// 11. OFFLINE
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// 12. STREAMING: show words as they arrive
async function readStream(r) {
  const reader = r.body.getReader(), decoder = new TextDecoder();
  const parts = [];
  let buffer = '', bubble = null, pending = '', full = '';
  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? '\n' : decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const data = JSON.parse(line.slice(5));
      if (data.error) throw new Error(data.error.message);
      for (const p of data.candidates?.[0]?.content?.parts || []) {
        parts.push(p); // keep every part as sent; tool calls need this
        if (!p.text || p.thought) continue;
        if (!bubble) {
          document.getElementById('live')?.remove();
          addMessage('JACK', '');
          bubble = document.getElementById('chat').lastChild;
          bubble.id = 'live';
        }
        bubble.textContent += p.text;
        full += p.text;
        pending += p.text;
        // Speak each sentence as soon as it is complete.
        let m;
        while ((m = pending.match(/^[\s\S]*?[.!?\u0964](?=\s)/))) {
          say(m[0]);
          pending = pending.slice(m[0].length);
        }
        const scroll = document.getElementById('scroll');
        scroll.scrollTop = scroll.scrollHeight;
      }
    }
    if (done) {
      if (pending.trim()) say(pending);
      lastSpoken = full;
      return { role: 'model', parts };
    }
  }
}

// 13. LIVE VISION: the eye button, or ask "what do you see"
const eyes = document.createElement('video');
eyes.muted = true;
eyes.playsInline = true;
eyes.hidden = true;
eyes.style.cssText = 'position:fixed;top:60px;right:10px;width:120px;border:2px solid #0ff;border-radius:12px;z-index:20';
document.body.appendChild(eyes);
const eyeButton = document.createElement('button');
eyeButton.type = 'button';
eyeButton.className = 'icon';
eyeButton.textContent = '👁';
eyeButton.setAttribute('aria-label', 'Live vision');
document.getElementById('mic').before(eyeButton);

async function openEyes() {
  if (eyes.srcObject) return true;
  try {
    eyes.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    await eyes.play();
    eyes.hidden = false;
    return true;
  } catch (e) {
    closeEyes();
    return false;
  }
}
function closeEyes() {
  eyes.srcObject?.getTracks().forEach(t => t.stop());
  eyes.srcObject = null;
  eyes.hidden = true;
}
function grabFrame() {
  if (!eyes.srcObject || !eyes.videoWidth) return undefined;
  const scale = Math.min(1, 768 / Math.max(eyes.videoWidth, eyes.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = eyes.videoWidth * scale;
  canvas.height = eyes.videoHeight * scale;
  canvas.getContext('2d').drawImage(eyes, 0, 0, canvas.width, canvas.height);
  return { mimeType: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.7).split(',')[1] };
}
eyeButton.addEventListener('click', async () => {
  if (eyes.srcObject) closeEyes();
  else if (!(await openEyes())) addMessage('JACK', 'Please allow the camera, Boss.');
});

// 14. MEMORY AND REMINDERS
function getNotes() {
  try { return JSON.parse(localStorage.getItem('notes') || '[]'); } catch (e) { return []; }
}
function loadReminders() {
  try { return JSON.parse(localStorage.getItem('reminders') || '[]'); } catch (e) { return []; }
}
function saveReminders(list) {
  try { localStorage.setItem('reminders', JSON.stringify(list)); } catch (e) {}
}
function schedule(item) {
  setTimeout(() => {
    saveReminders(loadReminders().filter(x => x.id !== item.id));
    speak(`Boss, reminder: ${item.task}`);
  }, Math.max(0, item.at - Date.now()));
}
function addReminder(amount, unit, task) {
  const u = unit[0].toLowerCase();
  const ms = amount * (u === 'h' ? 3600000 : u === 's' ? 1000 : 60000);
  const item = { id: Date.now(), at: Date.now() + ms, task };
  saveReminders([...loadReminders(), item]);
  schedule(item);
  return `I will remind you in ${amount} ${unit}, Boss. Keep me open.`;
}
loadReminders().forEach(schedule);

// 15. HUD: the core changes with what Jack is doing
function mood(name) { document.body.dataset.mood = name; }
const hud = document.createElement('style');
hud.textContent = `
body[data-mood=listening] #core b{animation-duration:1s}
body[data-mood=thinking] #core i{animation-duration:1s}
body[data-mood=speaking] #core b{animation-duration:.35s}
body[data-mood=thinking] #core,body[data-mood=speaking] #core{opacity:1}`;
document.head.appendChild(hud);

// 16. GREETING: shown on open, spoken on the first tap (browsers block sound before that)
(async () => {
  const h = new Date().getHours();
  const part = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
  const time = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  let tapped = false, hello = '';
  const say = () => { if (tapped && hello) { speechSynthesis?.speak(new SpeechSynthesisUtterance(hello)); hello = ''; } };
  document.addEventListener('pointerdown', () => { tapped = true; say(); }, { once: true });
  const weather = await handleTools('weather');
  hello = `Good ${part}, Boss. It is ${time}. ${weather}`;
  document.querySelector('#welcome h1').textContent = hello;
  say();
})();

// 17. TAP THE CHAT TO STOP JACK TALKING
document.getElementById('scroll').addEventListener('click', () => window.speechSynthesis?.cancel());
