/* ============================================================
   MindMate SL — scan.js
   Face-based emotion scan using face-api.js
   All processing happens 100% in the browser — no data sent anywhere
   Team Algora · TechXhibit 2025
   ============================================================ */

// ── STATE ─────────────────────────────────────────────────────
window.faceApiLoaded = false;
window.videoStream   = null;
window.scanInterval  = null;

const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model';

// Emotion metadata
const COLOR_MAP = {
  happy:     '#4caf50',
  sad:       '#2196f3',
  angry:     '#f44336',
  fearful:   '#ff9800',
  disgusted: '#9c27b0',
  surprised: '#00bcd4',
  neutral:   '#8bc34a'
};

const LABEL_MAP = {
  happy:     '😊 You seem happy!',
  sad:       '😢 You seem a bit sad',
  angry:     '😠 Frustration detected',
  fearful:   '😟 Anxiety detected',
  disgusted: '😕 Discomfort detected',
  surprised: '😲 Surprise detected',
  neutral:   '😐 Neutral / Calm'
};

const ADVICE_MAP = {
  happy:     'Great! You look well today. Keep it up! 🌟',
  neutral:   'You look calm and steady. Wonderful equilibrium.',
  sad:       "It's okay to feel sad. Talking about it helps — try the AI chat.",
  fearful:   'Anxiety shows in our face. Try the breathing exercise below. 💙',
  angry:     'Frustration is valid. A short walk or breathing exercise can help.',
  disgusted: 'Something bothering you? A chat might help clarify your feelings.',
  surprised: 'Caught off guard? Take a moment to breathe and ground yourself.'
};

const STRESS_EMOTIONS = ['fearful', 'angry', 'sad', 'disgusted'];


// ── LOAD FACE-API MODELS ──────────────────────────────────────
async function loadFaceModels() {
  const statusText = document.getElementById('statusText');
  const statusDot  = document.getElementById('statusDot');

  statusText.textContent = 'Loading emotion models… please wait';

  try {
    await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
    await faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL);

    window.faceApiLoaded = true;
    statusText.textContent = 'Models ready — click Start Scan';
    statusDot.style.background  = '#4caf50';
    statusDot.style.animation   = 'none';
  } catch (e) {
    statusText.textContent = 'Model load failed. Check your internet connection.';
    statusDot.style.background = 'var(--danger)';
    console.error('[MindMate] face-api load error:', e);
  }
}


// ── START SCAN ────────────────────────────────────────────────
async function startScan() {
  if (!window.faceApiLoaded) {
    alert('Emotion models are still loading. Please wait a moment and try again.');
    return;
  }

  const btn        = document.getElementById('startScanBtn');
  const statusText = document.getElementById('statusText');

  btn.disabled    = true;
  btn.textContent = '⏳ Scanning…';

  // Hide previous result
  document.getElementById('scanResult').classList.remove('visible');

  try {
    window.videoStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }
    });

    const video  = document.getElementById('faceVideo');
    const canvas = document.getElementById('faceCanvas');

    video.srcObject = window.videoStream;
    await video.play();

    statusText.textContent = 'Look at the camera — analyzing your expression…';

    // Collect expression samples over ~3 seconds (15 frames × 200ms)
    let expressionSamples = [];
    let frames            = 0;
    const TOTAL_FRAMES    = 15;

    window.scanInterval = setInterval(async () => {
      if (frames >= TOTAL_FRAMES) {
        clearInterval(window.scanInterval);
        window.scanInterval = null;
        showScanResult(expressionSamples);
        btn.textContent = '🔄 Scan Again';
        btn.disabled    = false;
        return;
      }

      const detection = await faceapi
        .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 224 }))
        .withFaceExpressions();

      if (detection) {
        expressionSamples.push(detection.expressions);

        // Draw face bounding box
        canvas.width  = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const { x, y, width, height } = detection.detection.box;
        ctx.strokeStyle = 'rgba(106,170,153,0.85)';
        ctx.lineWidth   = 2;
        ctx.strokeRect(x, y, width, height);
      }

      frames++;
    }, 200);

  } catch (err) {
    console.error('[MindMate] Camera error:', err);
    alert('Camera access denied or unavailable. Please allow camera permissions and try again.');
    btn.disabled    = false;
    btn.textContent = '📸 Start Scan';
  }
}


// ── SHOW SCAN RESULTS ─────────────────────────────────────────
function showScanResult(samples) {
  const statusText = document.getElementById('statusText');
  const statusDot  = document.getElementById('statusDot');

  if (samples.length === 0) {
    statusText.textContent = '⚠️ No face detected. Please try again in good lighting.';
    return;
  }

  // Average all expression samples
  const keys = Object.keys(samples[0]);
  const avg  = {};
  keys.forEach(k => {
    avg[k] = samples.reduce((sum, e) => sum + e[k], 0) / samples.length;
  });

  // Sort descending
  const sorted  = Object.entries(avg).sort((a, b) => b[1] - a[1]);
  const primary = sorted[0];
  const emotion = primary[0];

  // Primary label
  document.getElementById('primaryEmotion').textContent =
    LABEL_MAP[emotion] || emotion;

  // Emotion bars (top 5)
  document.getElementById('emotionMeter').innerHTML = sorted.slice(0, 5)
    .map(([em, score]) => `
      <div class="emotion-bar-row">
        <span class="emotion-name">${em}</span>
        <div class="emotion-track">
          <div class="emotion-fill"
               style="width:${Math.round(score * 100)}%;
                      background:${COLOR_MAP[em] || '#8bc34a'}">
          </div>
        </div>
        <span class="emotion-pct">${Math.round(score * 100)}%</span>
      </div>
    `).join('');

  // Advice text
  document.getElementById('scanAdvice').textContent =
    ADVICE_MAP[emotion] || 'Take a moment for yourself today.';

  // Breathing exercise for stressed emotions
  const breatheSection = document.getElementById('breatheSection');
  if (STRESS_EMOTIONS.includes(emotion)) {
    breatheSection.innerHTML = `
      <div class="exercise-card" style="margin-top:12px;">
        <h4>🌬️ 4-7-8 Breathing Exercise</h4>
        <div class="breathe-circle" id="breatheCircle" onclick="startBreathe()">
          Tap to<br>begin
        </div>
        <div class="exercise-steps">
          Inhale 4s → Hold 7s → Exhale 8s.<br>
          Repeat 4 times for instant calm.
        </div>
      </div>
    `;
  } else {
    breatheSection.innerHTML = '';
  }

  // Show result card
  document.getElementById('scanResult').classList.add('visible');
  statusText.textContent        = 'Scan complete!';
  statusDot.style.background    = '#4caf50';
  statusDot.style.animation     = 'none';
}


// ── BREATHING EXERCISE ────────────────────────────────────────
let breathePhase   = 0;
let breatheTimer   = null;

const BREATHE_SEQUENCE = [
  { text: 'Inhale…', duration: 4000 },
  { text: 'Hold…',   duration: 7000 },
  { text: 'Exhale…', duration: 8000 }
];

function startBreathe() {
  const circle = document.getElementById('breatheCircle');
  if (!circle) return;

  // Toggle off if already running
  if (breatheTimer) {
    clearTimeout(breatheTimer);
    breatheTimer = null;
    circle.classList.remove('breathing');
    circle.innerHTML = 'Tap to<br>begin';
    breathePhase = 0;
    return;
  }

  circle.classList.add('breathing');

  function nextPhase() {
    const phase = BREATHE_SEQUENCE[breathePhase % 3];
    circle.textContent = phase.text;
    breathePhase++;

    breatheTimer = setTimeout(() => {
      if (breathePhase < 12) {   // 4 full cycles (4 × 3 phases = 12)
        nextPhase();
      } else {
        circle.textContent = 'Done! 🌸';
        circle.classList.remove('breathing');
        breatheTimer = null;
        breathePhase = 0;
      }
    }, phase.duration);
  }

  nextPhase();
}