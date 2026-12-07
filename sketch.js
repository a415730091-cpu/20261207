// 宣告 Three.js 核心變數：場景、透視攝影機、渲染器
let scene, camera, renderer;
// 宣告計時器用於計算每幀時間差（deltaTime）
let clock;
// 宣告控制畫面縮放大小的變數 viewSize（數值越小畫面越放大，越大則越遠）
let viewSize = 26;
// 宣告攝影機俯視角度（單位：度，範圍限制在 90 度垂直俯視到 15 度傾斜俯視）
let pitchDeg = 45;
// 宣告攝影機水平旋轉方位角（單位：弧度，預設從右上方斜俯視）
let yawRad = Math.PI / 4;
// 宣告滑鼠左鍵拖曳狀態與前一次滑鼠座標
let isLeftDragging = false;
let prevMouseX = 0;
let prevMouseY = 0;
// 宣告射線投射器與滑鼠標準化座標，用於點擊地面移動角色
let raycaster, mouseNDC;
// 宣告儲存每一幀計算出的 2D 白色膠囊標籤點擊區域
let labelHitboxes = [];
// 宣告目前正在顯示或作答的集章點物件
let currentQuizSpot = null;
// 宣告是否已經按下「開始遊戲」正式進入遊戲主畫面
let gameStarted = false;
// 宣告是否已經觸發過 5 關全破的頒獎結尾
let endingTriggered = false;
// 宣告儲存彩色灑花粒子的陣列
let confettiParticles = [];

// 宣告 Web Audio 背景音樂相關變數（純程式合成，無版權問題）
let audioCtx = null;
let masterGain = null;
let bgmTimerId = null;
let bgmVolume = 0.4;
let bgmStepIndex = 0;

// 簡單輕快的無版權小旋律音符頻率表（Hz，0 代表休止符）
const bgmMelodyNotes = [
  523.25, 659.25, 783.99, 659.25, // C5 - E5 - G5 - E5
  587.33, 698.46, 880.00, 698.46, // D5 - F5 - A5 - F5
  523.25, 659.25, 783.99, 1046.50,// C5 - E5 - G5 - C6
  783.99, 659.25, 587.33, 0       // G5 - E5 - D5 - 休止
];

// 搭配旋律的溫和底音音符頻率表（Hz）
const bgmBassNotes = [
  130.81, 0, 196.00, 0, // C3 / G3
  146.83, 0, 220.00, 0, // D3 / A3
  130.81, 0, 196.00, 0, // C3 / G3
  196.00, 0, 146.83, 0  // G3 / D3
];

// 初始化 Web Audio 音訊上下文與主音量節點
function initBackgroundMusic() {
  // 若尚未建立 AudioContext，則建立並綁定主音量增益節點
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    audioCtx = new AudioContextClass();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = bgmVolume * 0.16;
    masterGain.connect(audioCtx.destination);
  }

  // 若瀏覽器處於暫停狀態（需使用者互動喚醒），則恢復播放
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  // 若尚未啟動節奏計時器，則每隔 340 毫秒播放一個音符
  if (!bgmTimerId) {
    bgmTimerId = setInterval(() => {
      playBgmStep();
    }, 340);
  }
}

// 播放單一拍子的簡單旋律與底音（音量為 0 時自動靜音不發聲）
function playBgmStep() {
  if (!audioCtx || !masterGain || bgmVolume <= 0 || audioCtx.state !== 'running') return;

  const now = audioCtx.currentTime;
  const melodyFreq = bgmMelodyNotes[bgmStepIndex % bgmMelodyNotes.length];
  const bassFreq = bgmBassNotes[bgmStepIndex % bgmBassNotes.length];

  // 播放主旋律（柔和三角波）
  if (melodyFreq > 0) {
    const osc = audioCtx.createOscillator();
    const noteGain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(melodyFreq, now);

    // 設定短暫平順的音量包絡避免爆音
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.exponentialRampToValueAtTime(0.45, now + 0.02);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    osc.connect(noteGain);
    noteGain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.31);
  }

  // 播放溫和底音（正弦波）
  if (bassFreq > 0) {
    const bassOsc = audioCtx.createOscillator();
    const bassGain = audioCtx.createGain();
    bassOsc.type = 'sine';
    bassOsc.frequency.setValueAtTime(bassFreq, now);

    bassGain.gain.setValueAtTime(0.0001, now);
    bassGain.gain.exponentialRampToValueAtTime(0.35, now + 0.03);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

    bassOsc.connect(bassGain);
    bassGain.connect(masterGain);
    bassOsc.start(now);
    bassOsc.stop(now + 0.33);
  }

  bgmStepIndex++;
}

// 同步滑桿數值到背景音樂音量（滑桿拉到 0 即為靜音）
function updateBgmVolumeFromSlider() {
  const volSlider = document.getElementById('bgm-volume');
  const volLabel = document.getElementById('bgm-volume-label');

  if (volSlider) {
    const pct = Number(volSlider.value);
    bgmVolume = pct / 100;
    if (volLabel) {
      volLabel.textContent = pct === 0 ? '🔇 靜音' : `🔊 ${pct}%`;
    }
  }

  if (masterGain && audioCtx) {
    const targetGain = bgmVolume * 0.16;
    masterGain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.03);
  }
}

// 使用 Web Audio API 合成頒獎典禮的勝利號角與歡呼掌聲音效
function playCheerAndFanfareSound() {
  initBackgroundMusic();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  const now = audioCtx.currentTime;
  const effectScale = bgmVolume > 0 ? Math.max(0.35, bgmVolume) : 0.35;

  // 1. 播放勝利三連音號角（Do - Mi - Sol - 高音 Do）
  const fanfareNotes = [
    { freq: 523.25, time: 0.0, dur: 0.18 },
    { freq: 659.25, time: 0.16, dur: 0.18 },
    { freq: 783.99, time: 0.32, dur: 0.18 },
    { freq: 1046.50, time: 0.50, dur: 0.75 }
  ];

  fanfareNotes.forEach((n) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(n.freq, now + n.time);

    gain.gain.setValueAtTime(0.0001, now + n.time);
    gain.gain.exponentialRampToValueAtTime(0.28 * effectScale, now + n.time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + n.time + n.dur);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + n.time);
    osc.stop(now + n.time + n.dur + 0.02);
  });

  // 2. 合成歡呼聲（上揚的歡樂和聲）
  const cheerChord = [523.25, 659.25, 783.99, 1046.5];
  cheerChord.forEach((freq, idx) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.92, now + 0.45 + idx * 0.03);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.03, now + 1.1);

    gain.gain.setValueAtTime(0.0001, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.1 * effectScale, now + 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + 0.45);
    osc.stop(now + 1.9);
  });

  // 3. 合成熱烈掌聲（帶通濾波白噪音脈衝）
  const bufferSize = Math.floor(audioCtx.sampleRate * 2.0);
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const t = i / audioCtx.sampleRate;
    const clapPulse = 0.55 + 0.45 * Math.sin(t * 28) * Math.cos(t * 17);
    output[i] = (Math.random() * 2 - 1) * clapPulse;
  }

  const whiteNoise = audioCtx.createBufferSource();
  whiteNoise.buffer = noiseBuffer;

  const bandpass = audioCtx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.value = 1200;
  bandpass.Q.value = 0.8;

  const clapGain = audioCtx.createGain();
  clapGain.gain.setValueAtTime(0.0001, now + 0.35);
  clapGain.gain.exponentialRampToValueAtTime(0.24 * effectScale, now + 0.6);
  clapGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);

  whiteNoise.connect(bandpass);
  bandpass.connect(clapGain);
  clapGain.connect(audioCtx.destination);
  whiteNoise.start(now + 0.35);
  whiteNoise.stop(now + 2.35);
}

// 產生一批彩色紙片灑花粒子
function spawnConfettiBurst(count = 140) {
  const palette = [
    '#ff595e', '#ffca3a', '#8ac926', '#1982c4',
    '#6a4c93', '#ff9f1c', '#2ec4b6', '#f72585'
  ];
  for (let i = 0; i < count; i++) {
    confettiParticles.push({
      x: random(width * 0.1, width * 0.9),
      y: random(-height * 0.35, -10),
      vx: random(-2.2, 2.2),
      vy: random(2.4, 5.6),
      w: random(8, 14),
      h: random(5, 10),
      angle: random(TWO_PI),
      vAngle: random(-0.14, 0.14),
      color: random(palette)
    });
  }
}

// 更新並繪製所有正在飄落的彩色灑花紙片
function updateAndDrawConfetti() {
  if (confettiParticles.length === 0) return;

  for (let i = confettiParticles.length - 1; i >= 0; i--) {
    const p = confettiParticles[i];
    p.x += p.vx + Math.sin(frameCount * 0.06 + i) * 0.6;
    p.y += p.vy;
    p.angle += p.vAngle;

    push();
    translate(p.x, p.y);
    rotate(p.angle);
    noStroke();
    fill(p.color);
    rectMode(CENTER);
    rect(0, 0, p.w, p.h, 2);
    pop();

    // 掉出畫面底部後移除粒子
    if (p.y > height + 30) {
      confettiParticles.splice(i, 1);
    }
  }
}

// 重置所有關卡狀態與下方提示文字，準備回到封面或重新開始
function resetGameProgressToStart() {
  endingTriggered = false;
  currentQuizSpot = null;
  confettiParticles = [];
  document.body.classList.remove('ending-mode');

  // 呼叫 scene.js 重置 5 個集章點與玩家位置
  if (typeof resetAllStampsAndPlayer === 'function') {
    resetAllStampsAndPlayer();
  }

  // 重置下方說明與題目框
  const titleEl = document.getElementById('spot-title');
  const descEl = document.getElementById('spot-desc');
  const quizBox = document.getElementById('quiz-box');
  const feedback = document.getElementById('quiz-feedback');
  const ansInput = document.getElementById('quiz-answer');
  if (titleEl) titleEl.textContent = '探索動態島';
  if (descEl) descEl.textContent = '左鍵拖曳旋轉視角、上下移動滑鼠調整俯視角（90°～15°）、滾輪縮放；點擊地面或白色膠囊標籤讓角色走過去集章！';
  if (quizBox) quizBox.style.display = 'none';
  if (feedback) feedback.textContent = '';
  if (ansInput) ansInput.value = '';
}

// 觸發 5 關全破的頒發獎狀結尾畫面、灑花特效與歡呼音效
function triggerEndingCelebration() {
  endingTriggered = true;
  document.body.classList.add('ending-mode');

  // 填入玩家暱稱與今日日期到獎狀中
  const nickname = document.getElementById('player-name').value.trim() || '島嶼探險家';
  const nameEl = document.getElementById('cert-player-name');
  const dateEl = document.getElementById('cert-date');
  if (nameEl) nameEl.textContent = `${nickname} 同學`;
  if (dateEl) {
    const today = new Date();
    dateEl.textContent = `${today.getFullYear()} 年 ${today.getMonth() + 1} 月 ${today.getDate()} 日`;
  }

  // 顯示頒獎獎狀彈窗
  const certOverlay = document.getElementById('certificate-overlay');
  if (certOverlay) {
    certOverlay.classList.add('show');
  }

  // 施放灑花並播放勝利歡呼音效
  spawnConfettiBurst(160);
  playCheerAndFanfareSound();
}

// p5.js 的初始化函式，程式啟動時執行一次
function setup() {
  // 建立全螢幕的 p5 2D 畫布，用於繪製左上角進度、白色膠囊標籤與結尾灑花特效
  createCanvas(windowWidth, windowHeight);

  // 初始化 Three.js 場景
  scene = new THREE.Scene();
  // 設定場景背景顏色為柔和的淺天空藍
  scene.background = new THREE.Color(0xbde0fe);
  // 加入淡藍色遠景霧氣，增添動態島的空間層次感
  scene.fog = new THREE.FogExp2(0xbde0fe, 0.008);

  // 初始化時鐘物件以追蹤動畫時間
  clock = new THREE.Clock();

  // 建立透視攝影機（視角 45 度、視窗長寬比、近裁剪面 0.1、遠裁剪面 1000）
  camera = new THREE.PerspectiveCamera(45, windowWidth / windowHeight, 0.1, 1000);
  // 根據初始的 viewSize、pitchDeg 與 yawRad 更新攝影機位置
  updateCameraPosition();

  // 初始化 WebGL 渲染器並開啟反鋸齒（antialias）讓低多邊形邊緣更平滑
  renderer = new THREE.WebGLRenderer({ antialias: true });
  // 設定渲染器尺寸填滿整個瀏覽器視窗
  renderer.setSize(windowWidth, windowHeight);
  // 加上類別名稱方便 CSS 設定圖層順序
  renderer.domElement.classList.add('three-canvas');
  // 設定像素比以支援高解析度螢幕
  renderer.setPixelRatio(window.devicePixelRatio);
  // 開啟渲染器的陰影貼圖計算功能
  renderer.shadowMap.enabled = true;
  // 設定陰影類型為 PCFSoftShadowMap，產生邊緣柔和的陰影
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 將 Three.js 產生的畫布元素加入到網頁的 body 中
  document.body.appendChild(renderer.domElement);

  // 初始化 Raycaster 與滑鼠標準化座標向量
  raycaster = new THREE.Raycaster();
  mouseNDC = new THREE.Vector2();

  // 呼叫設定場景燈光的函式
  setupLights();

  // 呼叫 scene.js 中的函式，建立島嶼、平台、橋樑、樹木、路燈、集章點、玩家與路人
  buildWorld(scene);

  // 綁定自訂面板控制項、背景音樂滑桿、開始遊戲按鈕、結束遊戲按鈕與數學題按鈕事件
  bindUIEvents();
}

// 綁定角色外觀控制項、背景音樂滑桿、「開始遊戲」按鈕、「結束遊戲」按鈕與數學闖關互動事件
function bindUIEvents() {
  // 取得所有會影響角色外觀的 UI 控制項 ID
  const controls = ['shirt-color', 'hair-color', 'has-hat', 'has-bag', 'has-pet'];
  // 為每個控制項綁定 input 與 change 事件，即時同步 3D 角色外觀
  controls.forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        initBackgroundMusic();
        syncPlayerAppearanceFromUI();
      });
      el.addEventListener('change', () => {
        initBackgroundMusic();
        syncPlayerAppearanceFromUI();
      });
    }
  });

  // 綁定封面背景音樂「音量大小」滑桿（滑桿拉到 0 即為靜音）
  const bgmVolSlider = document.getElementById('bgm-volume');
  if (bgmVolSlider) {
    bgmVolSlider.addEventListener('input', () => {
      initBackgroundMusic();
      updateBgmVolumeFromSlider();
    });
  }

  // 首次點擊開始畫面任意處時嘗試喚醒背景音樂（符合瀏覽器音訊政策）
  const startOverlay = document.getElementById('start-overlay');
  if (startOverlay) {
    startOverlay.addEventListener('pointerdown', () => {
      initBackgroundMusic();
    }, { once: true });
  }

  // 取得「開始遊戲」按鈕並綁定點擊事件，解除模糊並進入遊戲主畫面
  const startBtn = document.getElementById('start-game-btn');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      // 確保背景音樂與音量已同步
      initBackgroundMusic();
      updateBgmVolumeFromSlider();
      // 在進入遊戲前再做一次外觀同步確保最新設定生效
      syncPlayerAppearanceFromUI();
      // 標記遊戲已開始
      gameStarted = true;
      // 移除 body 上的 start-mode 類別，解除模糊並顯示遊戲主畫面
      document.body.classList.remove('start-mode');
    });
  }

  // 綁定獎狀彈窗上的「結束遊戲」（置中白色框框）按鈕，按下後回到封面
  const certEndBtn = document.getElementById('cert-end-btn');
  const certOverlay = document.getElementById('certificate-overlay');

  if (certEndBtn && certOverlay) {
    certEndBtn.addEventListener('click', () => {
      // 關閉獎狀並重置關卡，回到模糊的開始封面
      certOverlay.classList.remove('show');
      resetGameProgressToStart();
      gameStarted = false;
      document.body.classList.add('start-mode');
    });
  }

  // 取得數學題目送出按鈕與答案輸入框
  const submitBtn = document.getElementById('quiz-submit');
  const answerInput = document.getElementById('quiz-answer');
  // 點擊送出按鈕時檢查答案
  submitBtn.addEventListener('click', checkMathAnswer);
  // 在答案輸入框按下 Enter 鍵時也觸發檢查答案
  answerInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      checkMathAnswer();
    }
  });
}

// 玩家走進集章點圓圈時開啟該地點的說明與數學題目
function handleEnterSpot(spot) {
  // 若尚未開始遊戲或已進入結尾頒獎畫面則不觸發闖關提示
  if (!gameStarted || endingTriggered) return;

  // 取得下方 HUD 與數學闖關區 DOM 元素
  const titleEl = document.getElementById('spot-title');
  const descEl = document.getElementById('spot-desc');
  const quizBox = document.getElementById('quiz-box');
  const qText = document.getElementById('quiz-question');
  const feedback = document.getElementById('quiz-feedback');
  const ansInput = document.getElementById('quiz-answer');

  // 判斷是否為「剛剛新踏入」這個集章點（避免站在圈內每幀重複清空輸入框）
  const isNewSpot = !currentQuizSpot || currentQuizSpot.id !== spot.id;
  // 更新目前所在的集章點記錄
  currentQuizSpot = spot;

  // 更新下方卡片的地點標題與說明文字
  titleEl.textContent = `集章點 ${spot.labelText}`;
  descEl.textContent = spot.desc;

  if (spot.completed) {
    // 若已答對過則顯示已完成狀態，圓圈保持綠色
    spot.ringMat.color.setHex(0x22c55e);
    spot.fillMat.color.setHex(0x22c55e);
    quizBox.style.display = 'none';
  } else {
    // 確保數學題目區塊保持顯示
    quizBox.style.display = 'block';
    qText.textContent = `闖關數學題：${spot.problem.text}`;

    // 只有在「剛走進這個圈」的瞬間才清空輸入框並設定初始提示，站在圈內時不再洗掉輸入
    if (isNewSpot) {
      ansInput.value = '';
      feedback.textContent = spot.wrongAttempt
        ? '答錯囉請再試一次'
        : '請輸入正確整數答案即可蓋章！';
      feedback.style.color = spot.wrongAttempt ? '#dc2626' : '#0369a1';
    }
  }
}

// 檢查玩家輸入的數學答案：答對圓圈變綠、答錯圓圈變紅且可重複作答；全破時觸發頒獎結尾
function checkMathAnswer() {
  // 若目前沒有正在挑戰的集章點則不處理
  if (!currentQuizSpot) return;
  // 取得輸入框、回饋文字與題目區塊元素
  const ansInput = document.getElementById('quiz-answer');
  const feedback = document.getElementById('quiz-feedback');
  const quizBox = document.getElementById('quiz-box');
  // 將輸入字串轉為數字
  const userVal = Number(ansInput.value);

  // 若未輸入或非有效數字則提示使用者
  if (ansInput.value.trim() === '' || Number.isNaN(userVal)) {
    feedback.textContent = '請先輸入數字答案！';
    feedback.style.color = '#d97706';
    return;
  }

  if (userVal === currentQuizSpot.problem.answer) {
    // 答對：標記完成、清除錯誤旗標、圓圈變為綠色並顯示恭喜答對訊息
    currentQuizSpot.completed = true;
    currentQuizSpot.wrongAttempt = false;
    currentQuizSpot.ringMat.color.setHex(0x22c55e);
    currentQuizSpot.fillMat.color.setHex(0x22c55e);
    feedback.textContent = '恭喜答對!';
    feedback.style.color = '#15803d';
    quizBox.style.display = 'none';

    // 檢查是否 5 個集章點都已闖關完畢，若是則觸發頒發獎狀、灑花與歡呼音效
    const allCompleted = stampSpots.length > 0 && stampSpots.every((s) => s.completed);
    if (allCompleted && !endingTriggered) {
      setTimeout(() => {
        triggerEndingCelebration();
      }, 450);
    }
  } else {
    // 答錯：標記曾經答錯、圓圈變為紅色，並保留題目讓玩家重複作答
    currentQuizSpot.wrongAttempt = true;
    currentQuizSpot.ringMat.color.setHex(0xef4444);
    currentQuizSpot.fillMat.color.setHex(0xef4444);
    feedback.textContent = '答錯囉請再試一次';
    feedback.style.color = '#dc2626';
  }
}

// 設定環境光與產生柔和陰影的太陽光
function setupLights() {
  // 加入半球光（天空白光、地面灰藍光、強度 0.65），提供均勻柔和的環境底光
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x8d99ae, 0.65);
  hemiLight.position.set(0, 50, 0);
  scene.add(hemiLight);

  // 加入平行光模擬太陽光（暖白色、強度 0.9）並開啟陰影投射
  const dirLight = new THREE.DirectionalLight(0xfffcf2, 0.9);
  dirLight.position.set(25, 40, 20);
  dirLight.castShadow = true;

  // 設定陰影貼圖解析度為 2048x2048，讓影子邊緣柔和細膩
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  // 設定陰影攝影機的涵蓋範圍
  const d = 30;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  // 設定陰影攝影機的近遠裁剪面與偏移量
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 100;
  dirLight.shadow.bias = -0.0005;

  // 將平行光加入場景
  scene.add(dirLight);
}

// 根據 viewSize、俯視角 pitchDeg（90°~15°）與水平方位角 yawRad 更新透視攝影機座標
function updateCameraPosition() {
  // 將俯視角度由度數轉為弧度
  const pitchRad = THREE.MathUtils.degToRad(pitchDeg);
  // 依據 viewSize 計算攝影機距離半徑
  const radius = viewSize * 1.35;
  // 水平距離隨仰角縮小（90度時水平距離為 0，呈現正上方俯視）
  const horizDist = radius * Math.cos(pitchRad);
  // 垂直高度隨仰角升高（15度時較低斜俯視，90度時最高）
  const vertDist = Math.max(2.5, radius * Math.sin(pitchRad));

  // 依據水平方位角 yawRad 計算 X 與 Z 座標
  const camX = horizDist * Math.cos(yawRad);
  const camZ = horizDist * Math.sin(yawRad);

  // 更新攝影機位置並始終凝視場景中心 (0, 0, 0)
  camera.position.set(camX, vertDist, camZ);
  camera.lookAt(0, 0, 0);
}

// 將 3D 世界座標投影到 p5.js 2D 螢幕座標
function projectToScreen(x, y, z) {
  // 建立三維向量並執行投影矩陣轉換
  const vec = new THREE.Vector3(x, y, z);
  vec.project(camera);
  // 回傳螢幕像素座標與是否在攝影機前方
  return {
    x: (vec.x * 0.5 + 0.5) * width,
    y: (-vec.y * 0.5 + 0.5) * height,
    visible: vec.z < 1
  };
}

// 使用 p5.js 在左上角繪製集章進度與全部完成訊息
function drawTopLeftProgress() {
  // 統計已完成集章的數量與總數
  const collected = stampSpots.filter((s) => s.completed).length;
  const total = stampSpots.length;
  // 讀取玩家暱稱
  const nickname = document.getElementById('player-name').value.trim() || '玩家';
  // 判斷是否已集滿全部印章
  const allDone = total > 0 && collected === total;

  // 儲存繪圖狀態
  push();
  noStroke();
  // 繪製左上角白色圓角卡片背景
  fill(255, 255, 255, 235);
  rect(16, 16, 260, allDone ? 86 : 62, 14);

  // 繪製暱稱與集章進度文字
  fill(15, 23, 42);
  textSize(15);
  textStyle(BOLD);
  textAlign(LEFT, TOP);
  text(`${nickname}｜集章進度：${collected} / ${total}`, 30, 26);

  // 繪製操作提示文字
  fill(71, 85, 105);
  textSize(12);
  textStyle(NORMAL);
  text(allDone ? '全部印章已集滿，恭喜完成動態島闖關！' : '點擊白色膠囊標籤或地面即可移動', 30, 48);

  // 若全部集滿則顯示完成慶祝訊息
  if (allDone) {
    fill(22, 163, 74);
    textSize(13);
    textStyle(BOLD);
    text('★ 動態島集章全制霸完成！ ★', 30, 68);
  }
  // 還原繪圖狀態
  pop();
}

// 使用 p5.js 在 5 個集章點上方繪製白色膠囊標籤（結尾頒獎畫面顯示時不再繪製）
function drawCapsuleLabels() {
  // 清空上一幀的點擊判定區域
  labelHitboxes = [];

  // 結尾頒獎時不顯示綠色地點標籤，避免干擾獎狀畫面
  const certOverlay = document.getElementById('certificate-overlay');
  if (endingTriggered || (certOverlay && certOverlay.classList.contains('show'))) {
    return;
  }

  // 逐一投影並繪製每個集章點的白色膠囊標籤
  stampSpots.forEach((spot) => {
    const pos = projectToScreen(spot.x, 1.5, spot.z);
    if (!pos.visible) return;

    push();
    textSize(13);
    textStyle(BOLD);
    // 已集章加上勾選符號，未集章顯示「編號 + 名稱」
    const labelStr = spot.completed ? `✓ ${spot.labelText}` : spot.labelText;
    const textW = textWidth(labelStr);
    const pillW = textW + 26;
    const pillH = 28;
    const pillX = pos.x - pillW / 2;
    const pillY = pos.y - pillH / 2;

    // 繪製白色膠囊背景與邊框
    stroke(spot.completed ? color(34, 197, 94) : color(148, 163, 184));
    strokeWeight(1.5);
    fill(255, 255, 255, 248);
    rect(pillX, pillY, pillW, pillH, pillH / 2);

    // 繪製膠囊標籤文字
    noStroke();
    fill(spot.completed ? color(21, 128, 61) : color(15, 23, 42));
    textAlign(CENTER, CENTER);
    text(labelStr, pos.x, pos.y + 0.5);
    pop();

    // 儲存標籤點擊區域供 mousePressed 偵測
    labelHitboxes.push({
      x: pillX,
      y: pillY,
      w: pillW,
      h: pillH,
      spot: spot
    });
  });
}

// p5.js 的主繪圖迴圈，每秒自動執行約 60 次
function draw() {
  // 清空上一幀的 p5 2D 疊加畫布
  clear();

  // 取得距離上一幀的時間間隔（秒）
  const deltaTime = clock.getDelta();

  // 進入遊戲主畫面後才更新玩家移動與集章感應
  if (gameStarted) {
    updatePlayerAndSpots(deltaTime, handleEnterSpot);
  }

  // 呼叫 scene.js 中的函式更新所有路人與腳踏車的位置
  updateMovers(deltaTime);

  // 使用 Three.js 渲染器繪製 3D 場景
  renderer.render(scene, camera);

  // 進入遊戲主畫面後再繪製 5 個集章點上方的白色膠囊標籤與左上角集章進度
  if (gameStarted) {
    drawCapsuleLabels();
    drawTopLeftProgress();
  }

  // 繪製全破頒獎時的彩色紙片灑花特效
  updateAndDrawConfetti();
}

// 滑鼠按下事件：左鍵記錄拖曳起點，並檢查是否點擊白色膠囊標籤或地面
function mousePressed() {
  // 尚未按下「開始遊戲」時，不讓滑鼠點擊場地移動角色或旋轉視角
  if (!gameStarted) return;

  // 若目前獎狀彈窗正在顯示中，或點擊在下方說明卡片上，不觸發場景點擊移動
  const certOverlay = document.getElementById('certificate-overlay');
  if (certOverlay && certOverlay.classList.contains('show')) {
    return;
  }
  const bottomHudEl = document.getElementById('bottom-hud');
  if (event && event.target && bottomHudEl && bottomHudEl.contains(event.target)) {
    return;
  }

  if (mouseButton === LEFT) {
    // 記錄左鍵拖曳狀態與起點座標
    isLeftDragging = true;
    prevMouseX = mouseX;
    prevMouseY = mouseY;

    // 1. 先檢查是否點到 p5.js 繪製的白色膠囊標籤
    for (let i = 0; i < labelHitboxes.length; i++) {
      const box = labelHitboxes[i];
      if (mouseX >= box.x && mouseX <= box.x + box.w && mouseY >= box.y && mouseY <= box.y + box.h) {
        // 讓玩家角色走向該集章點
        commandPlayerMoveTo(box.spot.x, box.spot.z, box.spot.id);
        return;
      }
    }

    // 2. 若未點到標籤，利用 Raycaster 偵測點擊到的可走地面或橋面，讓玩家走過去
    mouseNDC.x = (mouseX / width) * 2 - 1;
    mouseNDC.y = -(mouseY / height) * 2 + 1;
    raycaster.setFromCamera(mouseNDC, camera);
    const hits = raycaster.intersectObjects(scene.children, true);
    for (let i = 0; i < hits.length; i++) {
      if (hits[i].object.userData && hits[i].object.userData.isWalkable) {
        commandPlayerMoveTo(hits[i].point.x, hits[i].point.z, null);
        break;
      }
    }
  }
}

// 滑鼠放開事件：結束左鍵旋轉拖曳
function mouseReleased() {
  if (mouseButton === LEFT) {
    isLeftDragging = false;
  }
}

// 滑鼠移動事件：依上下移動調整俯視角（90度～15度）
function mouseMoved() {
  // 開始畫面中、獎狀顯示中或焦點在輸入框時不干擾
  if (!gameStarted) return;
  const certOverlay = document.getElementById('certificate-overlay');
  if (certOverlay && certOverlay.classList.contains('show')) return;
  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
    return;
  }
  // 滑鼠越往下俯視角越接近 90°，越往上越接近 15°
  const normY = constrain(mouseY / Math.max(1, height), 0, 1);
  pitchDeg = lerp(15, 90, normY);
  updateCameraPosition();
}

// 滑鼠拖曳事件：按住左鍵拖曳時旋轉水平方位角，並更新上下俯視角
function mouseDragged() {
  if (!gameStarted) return;
  const certOverlay = document.getElementById('certificate-overlay');
  if (certOverlay && certOverlay.classList.contains('show')) return;
  if (isLeftDragging) {
    const dx = mouseX - prevMouseX;
    yawRad -= dx * 0.008;
    prevMouseX = mouseX;
    prevMouseY = mouseY;
  }
  const normY = constrain(mouseY / Math.max(1, height), 0, 1);
  pitchDeg = lerp(15, 90, normY);
  updateCameraPosition();
}

// 鍵盤按下事件：確保輸入框打字時不被攔截
function keyPressed() {
  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
    return true;
  }
}

// p5.js 的滑鼠滾輪事件監聽器，滾動滾輪時改變 viewSize 實現縮放
function mouseWheel(event) {
  if (!gameStarted) return false;
  viewSize += event.delta * 0.02;
  viewSize = constrain(viewSize, 10, 60);
  updateCameraPosition();
  return false;
}

// p5.js 的視窗大小改變事件監聽器，確保畫面自適應螢幕尺寸
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  camera.aspect = windowWidth / windowHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(windowWidth, windowHeight);
}