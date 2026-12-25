const $ = id => document.getElementById(id);

function add(text) {
  const p = document.createElement("p");
  p.textContent = text;
  $("chat").appendChild(p);
  $("chat").scrollTop = $("chat").scrollHeight;
}

async function send() {
  const q = $("msg").value.trim();
  if (!q) return;
  let key = localStorage.getItem("gkey");
  if (!key) {
    key = (prompt("Paste your Gemini API key") || "").trim();
    if (!key) return;
    localStorage.setItem("gkey", key);
  }
  $("msg").value = "";
  add("You: " + q);
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "You are J.A.R.V.I.S. Reply briefly in plain text. Current date and time: " + new Date().toString() }] },
        contents: [{ role: "user", parts: [{ text: q }] }]
      })
    });
    const d = await r.json();
    if (!r.ok) {
      if (r.status === 400 || r.status === 403) localStorage.removeItem("gkey");
      throw new Error(d.error?.message || r.status);
    }
    add("Jarvis: " + d.candidates[0].content.parts.map(p => p.text || "").join(""));
  } catch (e) {
    add("Error: " + e.message);
  }
}

$("send").onclick = send;
$("msg").onkeydown = e => { if (e.key === "Enter") send(); };

