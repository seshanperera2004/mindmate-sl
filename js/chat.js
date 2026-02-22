/* ============================================================
   MindMate SL — chat.js
   AI Chat Interface: streaming, triage badges, resource links
   Team Algora · TechXhibit 2025
   ============================================================ */

// ── STATE ─────────────────────────────────────────────────────
let chatHistory  = [];
let isStreaming  = false;


// ── KEYBOARD HANDLER ─────────────────────────────────────────
function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

// Auto-resize textarea as user types
function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}


// ── QUICK PROMPTS ─────────────────────────────────────────────
function sendQuick(text) {
  openChat();
  document.getElementById('chatInput').value = text;
  setTimeout(() => sendMessage(), 250);
}


// ── DOM HELPERS ───────────────────────────────────────────────
function addMessage(role, text, extras = {}) {
  const body = document.getElementById('chatBody');

  const wrapper = document.createElement('div');
  wrapper.className = `msg ${role === 'user' ? 'user' : 'ai'}`;

  const avatar = document.createElement('div');
  avatar.className = 'msg-avatar';
  avatar.textContent = role === 'user' ? '🧑' : '🧠';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.innerHTML = text.replace(/\n/g, '<br>');

  // Triage badge
  if (extras.triage) {
    const lvl = extras.triage.level || 'calm';
    const badge = document.createElement('div');
    badge.className = `triage-badge ${lvl}`;
    badge.textContent = `${extras.triage.emoji || ''} ${capitalize(lvl)} Detected`;
    bubble.appendChild(document.createElement('br'));
    bubble.appendChild(badge);
  }

  // Crisis resource link
  if (extras.showCrisisLink) {
    bubble.appendChild(document.createElement('br'));
    bubble.appendChild(makeCrisisLink());
  }

  wrapper.appendChild(avatar);
  wrapper.appendChild(bubble);
  body.appendChild(wrapper);
  body.scrollTop = body.scrollHeight;

  return bubble;
}

function makeCrisisLink() {
  const link = document.createElement('a');
  link.className = 'resource-link';
  link.href = 'tel:1926';
  link.textContent = '📞 Call 1926 — NIMH Helpline (Free & Confidential)';
  return link;
}

function showTyping() {
  const body = document.getElementById('chatBody');

  const wrapper = document.createElement('div');
  wrapper.className = 'msg ai';
  wrapper.id = 'typingIndicator';

  const avatar = document.createElement('div');
  avatar.className = 'msg-avatar';
  avatar.textContent = '🧠';

  const dots = document.createElement('div');
  dots.className = 'typing-dots';
  dots.innerHTML = '<span></span><span></span><span></span>';

  wrapper.appendChild(avatar);
  wrapper.appendChild(dots);
  body.appendChild(wrapper);
  body.scrollTop = body.scrollHeight;
}

function removeTyping() {
  document.getElementById('typingIndicator')?.remove();
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}


// ── MAIN SEND FUNCTION ────────────────────────────────────────
async function sendMessage() {
  if (isStreaming) return;

  const input  = document.getElementById('chatInput');
  const sendBtn = document.getElementById('sendBtn');
  const text   = input.value.trim();
  if (!text) return;

  // Reset input
  input.value = '';
  input.style.height = 'auto';
  isStreaming = true;
  sendBtn.disabled = true;

  // Show user message
  addMessage('user', text);

  // Add to history
  chatHistory.push({ role: 'user', content: text });

  showTyping();

  try {
    const res = await fetch(window.AppState.ollamaUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: window.AppState.ollamaModel,
        stream: true,
        messages: [
          { role: 'system', content: window.AppState.systemPrompt },
          ...chatHistory
        ]
      })
    });

    if (!res.ok) throw new Error(`Ollama returned ${res.status}`);

    removeTyping();

    // Create streaming bubble
    const body = document.getElementById('chatBody');
    const wrapper = document.createElement('div');
    wrapper.className = 'msg ai';

    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    avatar.textContent = '🧠';

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    body.appendChild(wrapper);

    // Stream tokens — batched via requestAnimationFrame for max speed
    const reader  = res.body.getReader();
    const decoder = new TextDecoder();
    let fullText  = '';
    let dirty     = false;   // true when new tokens arrived but DOM not yet updated

    // RAF loop: only touches the DOM at screen refresh rate (~60fps)
    // instead of on every single token — dramatically faster perceived speed
    function renderLoop() {
      if (dirty) {
        bubble.innerHTML = fullText
          .replace(/TRIAGE:\{.*?\}/g, '')
          .trim()
          .replace(/\n/g, '<br>');
        body.scrollTop = body.scrollHeight;
        dirty = false;
      }
      if (isStreaming) requestAnimationFrame(renderLoop);
    }
    requestAnimationFrame(renderLoop);

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      for (const line of chunk.split('\n').filter(l => l.trim())) {
        try {
          const json = JSON.parse(line);
          if (json.message?.content) {
            fullText += json.message.content;
            dirty = true;   // signal RAF to repaint — no DOM work here
          }
        } catch { /* partial JSON — skip */ }
      }
    }

    // Final render to make sure nothing is missed
    bubble.innerHTML = fullText
      .replace(/TRIAGE:\{.*?\}/g, '')
      .trim()
      .replace(/\n/g, '<br>');
    body.scrollTop = body.scrollHeight;

    // Parse triage tag
    const triageMatch = fullText.match(/TRIAGE:(\{.*?\})/);
    let triage = null;
    if (triageMatch) {
      try { triage = JSON.parse(triageMatch[1]); } catch {}
    }

    // Final clean text for history
    const cleanText = fullText.replace(/TRIAGE:\{.*?\}/g, '').trim();
    chatHistory.push({ role: 'assistant', content: cleanText });

    // Append triage badge
    if (triage) {
      const lvl = triage.level || 'calm';
      const badge = document.createElement('div');
      badge.className = `triage-badge ${lvl}`;
      badge.style.marginTop = '10px';
      badge.textContent = `${triage.emoji || ''} ${capitalize(lvl)} Detected`;
      bubble.appendChild(document.createElement('br'));
      bubble.appendChild(badge);
    }

    // Append crisis link if needed
    const needsCrisisLink =
      triage?.level === 'crisis' ||
      cleanText.toLowerCase().includes('1926');

    if (needsCrisisLink) {
      bubble.appendChild(document.createElement('br'));
      bubble.appendChild(makeCrisisLink());
    }

    body.scrollTop = body.scrollHeight;

  } catch (err) {
    removeTyping();
    addMessage('ai',
      `⚠️ Couldn't connect to the AI.\n\nMake sure Ollama is running:\n` +
      `<code>OLLAMA_ORIGINS="*" ollama serve</code>\n\nError: ${err.message}`
    );
  }

  isStreaming = false;
  sendBtn.disabled = false;
  input.focus();
}