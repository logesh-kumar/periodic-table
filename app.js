const profileKey = 'element-quest-profile-v1';
let profile = null;
let currentQuiz = null;
let renderer, scene, camera, controls;
let animationId = null;
let electronGroups = [];
let autoRotate = true;
let animationPaused = false;
let THREE_NS = null;
let OrbitControlsClass = null;
let threeLoaderPromise = null;

const BADGES = [
  {
    id: 'first-discovery',
    label: 'First Discovery',
    description: 'Open your first element detail.',
    unlocked: (p) => p.reviewedElements.length >= 1
  },
  {
    id: 'collector',
    label: 'Element Explorer',
    description: 'Review 20 unique elements.',
    unlocked: (p) => p.reviewedElements.length >= 20
  },
  {
    id: 'quiz-whiz',
    label: 'Quiz Whiz',
    description: 'Answer 5 quizzes correctly.',
    unlocked: (p) => p.correctQuizzes >= 5
  },
  {
    id: 'streak-keeper',
    label: 'Streak Keeper',
    description: 'Maintain a 5 day streak.',
    unlocked: (p) => p.longestStreak >= 5
  },
  {
    id: 'noble-master',
    label: 'Noble Gas Master',
    description: 'Review every noble gas.',
    unlocked: (p) => countReviewedByCategory('noble gas') === 6
  }
];

const missionDefinitions = [
  {
    id: 'daily-goal',
    label: 'Complete your daily review goal',
    progress: () => profile.dailyReviewed.items.length,
    target: () => profile.dailyGoal
  },
  {
    id: 'noble-gases',
    label: 'Explore the noble gases',
    progress: () => countReviewedByCategory('noble gas'),
    target: () => 6
  },
  {
    id: 'alkali-metals',
    label: 'Study the alkali metals',
    progress: () => countReviewedByCategory('alkali metal'),
    target: () => 6
  },
  {
    id: 'quiz-master',
    label: 'Complete 3 quizzes',
    progress: () => profile.totalQuizzes,
    target: () => 3
  }
];

function init() {
  profile = loadProfile();
  initializeDailyState();
  updateProfileUI();
  renderPeriodicTable();
  bindUIActions();
  renderMissions();
  renderBadges();
  highlightReviewedCells();
  animateHeroCard();
}

document.addEventListener('DOMContentLoaded', init);

function loadProfile() {
  const stored = localStorage.getItem(profileKey);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      return {
        xp: 0,
        level: 1,
        streak: 0,
        longestStreak: 0,
        lastActive: null,
        dailyGoal: 3,
        reviewedElements: [],
        dailyReviewed: { date: '', items: [] },
        badges: [],
        totalQuizzes: 0,
        correctQuizzes: 0,
        dailyQuizCompleted: false,
        lastQuizDate: null,
        streakRewardDate: null,
        ...parsed
      };
    } catch (error) {
      console.error('Failed to parse profile', error);
    }
  }
  return {
    xp: 0,
    level: 1,
    streak: 0,
    longestStreak: 0,
    lastActive: null,
    dailyGoal: 3,
    reviewedElements: [],
    dailyReviewed: { date: '', items: [] },
    badges: [],
    totalQuizzes: 0,
    correctQuizzes: 0,
    dailyQuizCompleted: false,
    lastQuizDate: null,
    streakRewardDate: null
  };
}

function saveProfile() {
  localStorage.setItem(profileKey, JSON.stringify(profile));
}

function initializeDailyState() {
  const today = formatDate(new Date());
  const yesterday = formatDate(new Date(Date.now() - 86_400_000));

  if (profile.dailyReviewed?.date !== today) {
    profile.dailyReviewed = { date: today, items: [] };
  }

  if (profile.lastActive !== today && profile.lastActive !== yesterday) {
    profile.streak = 0;
  }

  if (profile.lastQuizDate !== today) {
    profile.dailyQuizCompleted = false;
  }

  saveProfile();
}

function renderPeriodicTable() {
  const table = document.getElementById('periodic-table');
  const previewName = document.getElementById('preview-name');
  const previewSummary = document.getElementById('preview-summary');
  const previewMeta = document.getElementById('preview-meta');

  ELEMENTS.forEach((element) => {
    const cell = document.createElement('button');
    cell.className = 'element-cell';
    cell.style.gridColumn = element.xpos;
    cell.style.gridRow = element.ypos;
    cell.dataset.number = element.atomicNumber;
    cell.dataset.category = element.category;
    cell.innerHTML = `
      <span class="number">${element.atomicNumber}</span>
      <span class="symbol">${element.symbol}</span>
      <span class="name">${element.name}</span>
    `;

    const handlePreview = () => {
      previewName.textContent = `${element.name} (${element.symbol})`;
      previewSummary.textContent = element.summary;
      previewMeta.innerHTML = `
        <li><strong>Atomic Mass:</strong> <span>${element.atomicMass}</span></li>
        <li><strong>Category:</strong> <span>${titleCase(element.category)}</span></li>
        <li><strong>Group:</strong> <span>${element.group ?? '—'}</span></li>
        <li><strong>Period:</strong> <span>${element.period}</span></li>
      `;
      anime({
        targets: '#element-preview',
        translateY: [-6, 0],
        opacity: [0.6, 1],
        duration: 400,
        easing: 'easeOutQuad'
      });
    };

    cell.addEventListener('mouseenter', handlePreview);
    cell.addEventListener('focus', handlePreview);

    cell.addEventListener('click', () => {
      openElementModal(element);
    });

    table.appendChild(cell);
  });
}

function highlightReviewedCells() {
  const reviewedSet = new Set(profile.reviewedElements);
  document.querySelectorAll('.element-cell').forEach((cell) => {
    const number = Number(cell.dataset.number);
    if (reviewedSet.has(number)) {
      cell.classList.add('reviewed');
    }
  });
}

function bindUIActions() {
  document.getElementById('start-quiz').addEventListener('click', () => {
    openQuizModal();
  });

  document.getElementById('resume-learning').addEventListener('click', () => {
    document.getElementById('table-wrapper').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  document.getElementById('modal-close').addEventListener('click', closeElementModal);
  document.getElementById('quiz-close').addEventListener('click', closeQuizModal);

  document.getElementById('submit-answer').addEventListener('click', submitQuizAnswer);
  document.getElementById('claim-streak').addEventListener('click', claimStreakReward);

  document.querySelectorAll('.modal').forEach((modal) => {
    modal.addEventListener('click', (event) => {
      if (event.target === modal) {
        closeModal(modal.id);
      }
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeElementModal();
      closeQuizModal();
    }
  });
}

async function openElementModal(element) {
  const modal = document.getElementById('element-modal');
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');

  document.getElementById('detail-name').textContent = `${element.name} (${element.symbol})`;
  document.getElementById('detail-summary').textContent = element.summary;
  document.getElementById('detail-number').textContent = element.atomicNumber;
  document.getElementById('detail-mass').textContent = element.atomicMass;
  document.getElementById('detail-category').textContent = titleCase(element.category);
  document.getElementById('detail-shells').textContent = element.shells ? element.shells.join(', ') : '—';
  document.getElementById('detail-discovery').textContent = element.discovery;
  document.getElementById('detail-uses').textContent = element.uses;
  document.getElementById('detail-fact').textContent = element.funFact;

  try {
    await setupAtomVisualizer(element);
    registerReview(element);
  } catch (error) {
    console.error('Unable to initialize atom visualizer', error);
    showAtomVisualizerError();
  }
}

function closeElementModal() {
  const modal = document.getElementById('element-modal');
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  disposeAtomVisualizer();
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true' || existing.readyState === 'complete') {
        resolve();
      } else {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error(`Failed to load script: ${src}`)), { once: true });
      }
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
    document.head.appendChild(script);
  });
}

async function ensureThreeDependencies() {
  if (THREE_NS && OrbitControlsClass) {
    return { THREE: THREE_NS, OrbitControls: OrbitControlsClass };
  }

  if (window.THREE && window.THREE.OrbitControls) {
    THREE_NS = window.THREE;
    OrbitControlsClass = window.THREE.OrbitControls;
    return { THREE: THREE_NS, OrbitControls: OrbitControlsClass };
  }

  if (!threeLoaderPromise) {
    threeLoaderPromise = (async () => {
      await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/three.js/r152/three.min.js');
      await loadScriptOnce('https://cdn.jsdelivr.net/npm/three@0.152.2/examples/js/controls/OrbitControls.js');

      THREE_NS = window.THREE;
      OrbitControlsClass = window.THREE?.OrbitControls || window.OrbitControls;

      if (!THREE_NS) {
        throw new Error('Three.js library was not found after loading.');
      }

      if (!OrbitControlsClass) {
        throw new Error('OrbitControls could not be initialized.');
      }

      return { THREE: THREE_NS, OrbitControls: OrbitControlsClass };
    })().catch((error) => {
      threeLoaderPromise = null;
      throw error;
    });
  }

  return threeLoaderPromise;
}

async function setupAtomVisualizer(element) {
  const container = document.getElementById('atom-canvas');
  container.innerHTML = '';

  const { THREE, OrbitControls } = await ensureThreeDependencies();

  const width = container.clientWidth;
  const height = container.clientHeight || 320;

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  container.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color('#05060d');

  camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
  camera.position.set(0, 12, 48);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = false;
  controls.enablePan = false;

  const ambient = new THREE.AmbientLight(0x9ab4ff, 0.6);
  scene.add(ambient);
  const keyLight = new THREE.PointLight(0xffffff, 0.9);
  keyLight.position.set(18, 24, 18);
  scene.add(keyLight);
  const rimLight = new THREE.PointLight(0x4c6fff, 0.6);
  rimLight.position.set(-18, -24, -12);
  scene.add(rimLight);

  const nucleusGroup = new THREE.Group();
  const protonMaterial = new THREE.MeshStandardMaterial({ color: 0xff6f61, emissive: 0x331616, roughness: 0.4 });
  const neutronMaterial = new THREE.MeshStandardMaterial({ color: 0x5c6cfa, emissive: 0x11164a, roughness: 0.5 });
  const protonGeometry = new THREE.SphereGeometry(0.9, 24, 24);
  const neutronGeometry = new THREE.SphereGeometry(0.9, 24, 24);

  const protonCount = element.atomicNumber;
  const estimatedNeutrons = Math.max(0, Math.round(parseFloat(element.atomicMass) - element.atomicNumber));
  const neutronCount = Math.min(estimatedNeutrons, 180);
  const totalParticles = Math.min(protonCount + neutronCount, 200);

  for (let i = 0; i < totalParticles; i++) {
    const isProton = i < protonCount;
    const particle = new THREE.Mesh(isProton ? protonGeometry : neutronGeometry, isProton ? protonMaterial : neutronMaterial);
    const radius = 3.2 * Math.cbrt(Math.random());
    const phi = Math.random() * Math.PI * 2;
    const costheta = Math.random() * 2 - 1;
    const theta = Math.acos(costheta);
    particle.position.set(
      radius * Math.sin(theta) * Math.cos(phi),
      radius * Math.sin(theta) * Math.sin(phi),
      radius * Math.cos(theta)
    );
    nucleusGroup.add(particle);
  }
  scene.add(nucleusGroup);

  electronGroups = [];
  const shells = element.shells || [];
  const shellColors = [0x54d2ff, 0xffc857, 0x8b5cf6, 0x4cd964, 0xff6f61];

  shells.forEach((count, index) => {
    const shellGroup = new THREE.Group();
    const radius = 7 + index * 3.5;
    const electronCount = Math.min(count, 32);
    const electronGeometry = new THREE.SphereGeometry(0.8, 16, 16);
    const electronMaterial = new THREE.MeshStandardMaterial({ color: shellColors[index % shellColors.length], emissive: 0x080a20, roughness: 0.3 });

    for (let i = 0; i < electronCount; i++) {
      const electron = new THREE.Mesh(electronGeometry, electronMaterial);
      const angle = (i / electronCount) * Math.PI * 2;
      electron.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      shellGroup.add(electron);
    }

    shellGroup.rotation.x = Math.random() * Math.PI;
    shellGroup.rotation.y = Math.random() * Math.PI;
    scene.add(shellGroup);

    electronGroups.push({ group: shellGroup, speed: 0.01 + index * 0.004 });

    const orbitGeometry = new THREE.RingGeometry(radius - 0.1, radius + 0.1, 64);
    const orbitMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.15, side: THREE.DoubleSide });
    const orbit = new THREE.Mesh(orbitGeometry, orbitMaterial);
    orbit.rotation.x = Math.PI / 2;
    scene.add(orbit);
  });

  autoRotate = true;
  animationPaused = false;

  setupAtomControlButtons();
  window.addEventListener('resize', handleResize);
  animateScene();
}

function disposeAtomVisualizer() {
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
  window.removeEventListener('resize', handleResize);
  electronGroups = [];
  if (renderer) {
    renderer.dispose();
  }
  renderer = null;
  scene = null;
  camera = null;
  controls = null;
  const container = document.getElementById('atom-canvas');
  if (container) {
    container.innerHTML = '';
  }
}

function animateScene() {
  if (!renderer || !scene || !camera) return;
  animationId = requestAnimationFrame(animateScene);

  if (!animationPaused) {
    electronGroups.forEach(({ group, speed }) => {
      group.rotation.y += speed;
      group.rotation.x += speed / 3;
    });
  }

  if (autoRotate && scene) {
    scene.rotation.y += 0.0015;
  }

  controls?.update();
  renderer.render(scene, camera);
}

function handleResize() {
  if (!renderer || !camera) return;
  const container = document.getElementById('atom-canvas');
  const width = container.clientWidth;
  const height = container.clientHeight || 320;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

function setupAtomControlButtons() {
  const controlsContainer = document.querySelector('.atom-controls');
  if (!controlsContainer) return;
  controlsContainer.querySelector('[data-action="rotate"]').onclick = () => {
    autoRotate = !autoRotate;
  };
  controlsContainer.querySelector('[data-action="pause"]').onclick = () => {
    animationPaused = !animationPaused;
  };
  controlsContainer.querySelector('[data-action="reset"]').onclick = () => {
    animationPaused = false;
    autoRotate = true;
    if (scene) {
      scene.rotation.set(0, 0, 0);
    }
    controls?.reset();
  };
}

function showAtomVisualizerError() {
  const container = document.getElementById('atom-canvas');
  if (!container) return;
  container.innerHTML = `
    <div class="atom-error">
      <p>We couldn't load the 3D atom right now. Please check your connection and try again.</p>
    </div>
  `;
}

function registerReview(element) {
  const today = formatDate(new Date());

  const alreadyReviewedToday = profile.dailyReviewed.items.includes(element.atomicNumber);
  if (!alreadyReviewedToday) {
    profile.dailyReviewed.items.push(element.atomicNumber);
  }

  if (!profile.reviewedElements.includes(element.atomicNumber)) {
    profile.reviewedElements.push(element.atomicNumber);
    addXP(20);
  }

  if (!alreadyReviewedToday) {
    addXP(10);
  }

  registerActivity();
  saveProfile();
  updateProfileUI();
  renderMissions();
  renderBadges();
  highlightReviewedCells();
}

function registerActivity() {
  const today = formatDate(new Date());
  const yesterday = formatDate(new Date(Date.now() - 86_400_000));

  if (profile.lastActive === today) {
    // streak unchanged
  } else if (profile.lastActive === yesterday) {
    profile.streak += 1;
  } else {
    profile.streak = profile.streak > 0 ? 1 : 1;
  }

  profile.lastActive = today;
  if (profile.streak > profile.longestStreak) {
    profile.longestStreak = profile.streak;
  }
  saveProfile();
}

function addXP(amount) {
  profile.xp += amount;
  const newLevel = Math.floor(profile.xp / 200) + 1;
  if (newLevel !== profile.level) {
    profile.level = newLevel;
  }
}

function updateProfileUI() {
  document.getElementById('streak-value').textContent = profile.streak;
  document.getElementById('level-value').textContent = profile.level;
  document.getElementById('xp-value').textContent = profile.xp;

  const progress = Math.min(1, profile.dailyReviewed.items.length / profile.dailyGoal);
  const progressBar = document.getElementById('daily-progress');
  progressBar.style.width = `${Math.round(progress * 100)}%`;
  document.getElementById('goal-progress-text').textContent = `${profile.dailyReviewed.items.length} / ${profile.dailyGoal} reviews today`;

  const rewardStatus = document.getElementById('streak-reward');
  const today = formatDate(new Date());
  if (profile.streakRewardDate === today) {
    rewardStatus.textContent = 'Reward claimed today!';
  } else {
    rewardStatus.textContent = profile.streak > 0 ? 'Reward available' : 'Build your streak to earn rewards';
  }
}

function renderMissions() {
  const list = document.getElementById('missions-list');
  list.innerHTML = '';
  missionDefinitions.forEach((mission) => {
    const value = mission.progress();
    const target = mission.target();
    const li = document.createElement('li');
    li.innerHTML = `
      <span>${mission.label}</span>
      <span>${Math.min(value, target)} / ${target}</span>
    `;
    list.appendChild(li);
  });
}

function renderBadges() {
  const grid = document.getElementById('badge-grid');
  grid.innerHTML = '';
  BADGES.forEach((badge) => {
    const unlocked = badge.unlocked(profile);
    if (unlocked && !profile.badges.includes(badge.id)) {
      profile.badges.push(badge.id);
      saveProfile();
    }
    const card = document.createElement('div');
    card.className = `badge ${unlocked ? 'unlocked' : ''}`;
    card.innerHTML = `
      <div>${badge.label}</div>
      <small>${badge.description}</small>
    `;
    grid.appendChild(card);
  });
}

function animateHeroCard() {
  anime({
    targets: '.floating-card',
    opacity: [0, 1],
    translateY: [12, 0],
    duration: 800,
    easing: 'easeOutExpo',
    delay: 300
  });
}

function openQuizModal() {
  currentQuiz = generateQuizQuestion();
  const modal = document.getElementById('quiz-modal');
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');

  const optionsContainer = document.getElementById('quiz-options');
  optionsContainer.innerHTML = '';
  document.getElementById('quiz-question').textContent = currentQuiz.prompt;
  document.getElementById('quiz-feedback').textContent = '';

  currentQuiz.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = option.label;
    button.dataset.value = option.value;
    button.addEventListener('click', () => {
      optionsContainer.querySelectorAll('button').forEach((btn) => btn.classList.remove('selected'));
      button.classList.add('selected');
    });
    optionsContainer.appendChild(button);
  });
}

function closeQuizModal() {
  closeModal('quiz-modal');
  currentQuiz = null;
}

function closeModal(id) {
  const modal = document.getElementById(id);
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
}

function generateQuizQuestion() {
  const element = ELEMENTS[Math.floor(Math.random() * ELEMENTS.length)];
  const type = ['symbol', 'number', 'category'][Math.floor(Math.random() * 3)];
  let prompt = '';
  const options = [];
  let answer = '';

  if (type === 'symbol') {
    prompt = `Which element has the symbol ${element.symbol}?`;
    answer = element.name;
    options.push({ label: element.name, value: element.name });
    while (options.length < 4) {
      const other = ELEMENTS[Math.floor(Math.random() * ELEMENTS.length)].name;
      if (!options.some((opt) => opt.value === other)) {
        options.push({ label: other, value: other });
      }
    }
  } else if (type === 'number') {
    prompt = `What is the atomic number of ${element.name}?`;
    answer = String(element.atomicNumber);
    options.push({ label: String(element.atomicNumber), value: String(element.atomicNumber) });
    while (options.length < 4) {
      const offset = Math.floor(Math.random() * 10) - 5;
      const candidate = element.atomicNumber + offset;
      if (candidate > 0 && candidate <= 118 && !options.some((opt) => opt.value === String(candidate))) {
        options.push({ label: String(candidate), value: String(candidate) });
      }
    }
  } else {
    prompt = `Which category best describes ${element.name}?`;
    answer = element.category;
    options.push({ label: titleCase(element.category), value: element.category });
    while (options.length < 4) {
      const other = ELEMENTS[Math.floor(Math.random() * ELEMENTS.length)].category;
      if (!options.some((opt) => opt.value === other)) {
        options.push({ label: titleCase(other), value: other });
      }
    }
  }

  const shuffled = shuffle(options);
  return { element, type, prompt, options: shuffled, answer };
}

function submitQuizAnswer() {
  if (!currentQuiz) return;
  const optionsContainer = document.getElementById('quiz-options');
  const selected = optionsContainer.querySelector('.selected');
  const feedback = document.getElementById('quiz-feedback');

  if (!selected) {
    feedback.textContent = 'Select an answer to continue.';
    feedback.style.color = 'var(--warning)';
    return;
  }

  profile.totalQuizzes += 1;
  if (selected.dataset.value === currentQuiz.answer) {
    feedback.textContent = 'Correct! +40 XP';
    feedback.style.color = 'var(--success)';
    addXP(40);
    profile.correctQuizzes += 1;
    const today = formatDate(new Date());
    if (!profile.dailyQuizCompleted) {
      profile.dailyQuizCompleted = true;
      profile.lastQuizDate = today;
      registerActivity();
    }
  } else {
    feedback.textContent = `Not quite! The correct answer was ${formatAnswer(currentQuiz)}.`;
    feedback.style.color = 'var(--error)';
  }

  saveProfile();
  updateProfileUI();
  renderBadges();
  renderMissions();
}

function formatAnswer(quiz) {
  if (quiz.type === 'symbol') {
    return quiz.element.name;
  }
  if (quiz.type === 'number') {
    return quiz.element.atomicNumber;
  }
  return titleCase(quiz.element.category);
}

function claimStreakReward() {
  const today = formatDate(new Date());
  const feedback = document.getElementById('streak-reward');
  if (profile.streak === 0) {
    feedback.textContent = 'Build a streak to unlock rewards.';
    feedback.style.color = 'var(--warning)';
    return;
  }
  if (profile.streakRewardDate === today) {
    feedback.textContent = 'Already claimed today. Keep learning!';
    feedback.style.color = 'var(--muted)';
    return;
  }
  const bonus = profile.streak * 5;
  addXP(bonus);
  profile.streakRewardDate = today;
  saveProfile();
  updateProfileUI();
  feedback.textContent = `Reward claimed! +${bonus} XP`;
  feedback.style.color = 'var(--success)';
  anime({
    targets: '#streak-card',
    scale: [1, 1.03, 1],
    duration: 450,
    easing: 'easeInOutQuad'
  });
}

function titleCase(str) {
  return str
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function formatDate(date) {
  return date.toISOString().split('T')[0];
}

function shuffle(array) {
  const clone = [...array];
  for (let i = clone.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [clone[i], clone[j]] = [clone[j], clone[i]];
  }
  return clone;
}

function countReviewedByCategory(category) {
  const elementNumbers = new Set(profile.reviewedElements);
  return ELEMENTS.filter((el) => elementNumbers.has(el.atomicNumber) && el.category === category).length;
}

