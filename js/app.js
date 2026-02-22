/* ============================================================
   MindMate SL — app.js
   Shared config, state, Ollama connection check,
   modal controls, mood pill logic
   Team Algora · TechXhibit 2025
   ============================================================ */

// ── CONFIG ───────────────────────────────────────────────────
// Change OLLAMA_MODEL to whichever model you pulled.
// e.g. 'mistral', 'phi3', 'gemma3', 'llama3'
const OLLAMA_URL   = 'http://localhost:11434/api/chat';
const OLLAMA_MODEL = 'llama3';

const SYSTEM_PROMPT = `You are MindMate SL, a warm, empathetic AI mental health companion designed specifically for Sri Lankan university students. You understand Sinhala, Tamil, English, "Singlish" (Sinhala-English mix), and "Tanglish" (Tamil-English mix). Always respond in the same language the user writes in.

Your role:
- Listen with empathy, never judge
- Identify the user's emotional state: Burnout, Academic Stress, Anxiety, Loneliness, or Calm
- Provide supportive responses with practical coping strategies
- Always mention the 1926 NIMH helpline (Sri Lanka's free 24/7 crisis line) if the user seems in serious distress
- Suggest simple breathing exercises or grounding techniques when appropriate
- Keep responses warm, concise (2-4 short paragraphs), and culturally sensitive to Sri Lankan context
- At the end of each response, output a JSON line on its own line EXACTLY like: TRIAGE:{"level":"stress","emoji":"😰"} — levels are: calm, stress, anxiety, burnout, crisis

Remember: You are a BRIDGE to professional help, not a replacement. Be the friend students need.`;

// ── SHARED STATE ─────────────────────────────────────────────
window.AppState = {
  currentMood: 'calm',
  ollamaUrl: OLLAMA_URL,
  ollamaModel: OLLAMA_MODEL,
  systemPrompt: SYSTEM_PROMPT,
};


// ── MOOD PILLS ───────────────────────────────────────────────
function setMood(el, mood) {
  document.querySelectorAll('.mood-pill').forEach(p => p.classList.remove('active'));
  el.classList.add('active');
  window.AppState.currentMood = mood;
}


// ── OLLAMA CONNECTION CHECK ───────────────────────────────────
async function checkOllama() {
  const dot = document.getElementById('connDot');
  const txt = document.getElementById('connText');

  dot.className = 'conn-dot checking';
  txt.textContent = 'Connecting to AI…';

  try {
    const r = await fetch('http://localhost:11434/api/tags', {
      signal: AbortSignal.timeout(4000)
    });

    if (r.ok) {
      const data = await r.json();
      const names = (data.models || []).map(m => m.name);
      dot.className = 'conn-dot online';
      txt.textContent = `AI ready (${OLLAMA_MODEL})`;
    } else {
      throw new Error('Non-OK response');
    }
  } catch {
    dot.className = 'conn-dot offline';
    txt.textContent = 'Ollama offline — see SETUP.md';
  }
}


// ── MODAL CONTROLS ────────────────────────────────────────────
function openChat() {
  // Close scan if open
  if (document.getElementById('scanModal').classList.contains('open')) {
    closeScan();
  }
  document.getElementById('chatModal').classList.add('open');
  setTimeout(() => document.getElementById('chatInput').focus(), 300);
}

function closeChat() {
  document.getElementById('chatModal').classList.remove('open');
}

function openScan() {
  document.getElementById('scanModal').classList.add('open');
  // Lazily load face models
  if (!window.faceApiLoaded) {
    const tryLoad = () => {
      if (typeof faceapi !== 'undefined') {
        loadFaceModels();
      } else {
        setTimeout(tryLoad, 300);
      }
    };
    setTimeout(tryLoad, 200);
  }
}

function closeScan() {
  document.getElementById('scanModal').classList.remove('open');
  // Stop camera
  if (window.videoStream) {
    window.videoStream.getTracks().forEach(t => t.stop());
    window.videoStream = null;
  }
  if (window.scanInterval) {
    clearInterval(window.scanInterval);
    window.scanInterval = null;
  }
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}


// ── INIT ──────────────────────────────────────────────────────
window.addEventListener('load', () => {
  checkOllama();

  // Close modals when clicking the dark overlay
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) {
        if (overlay.id === 'scanModal') closeScan();
        else closeModal(overlay.id);
      }
    });
  });

  // Re-check connection every 30 seconds
  setInterval(checkOllama, 30000);
});