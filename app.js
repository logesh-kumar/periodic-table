const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const ranks = ['8', '7', '6', '5', '4', '3', '2', '1'];
const allSquares = ranks.flatMap((rank) => files.map((file) => `${file}${rank}`));

const STORAGE_KEY = 'squaresense-progress-v1';

const state = {
  progress: loadProgress(),
  flashcardTarget: null,
  quiz: { active: false, target: null, timeLeft: 30, timerId: null },
  pattern: { target: new Set(), selected: new Set(), revealMode: false }
};

function loadProgress() {
  const fallback = {
    flashcard: { correct: 0, total: 0 },
    quiz: { correct: 0, total: 0 },
    pattern: { correct: 0, total: 0 },
    currentStreak: 0,
    bestStreak: 0
  };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
  } catch {
    return fallback;
  }
}

function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
}

function randomSquare() {
  return allSquares[Math.floor(Math.random() * allSquares.length)];
}

function makeBoard(containerId, onClick) {
  const board = document.getElementById(containerId);
  board.innerHTML = '';
  ranks.forEach((rank, rIdx) => {
    files.forEach((file, fIdx) => {
      const sq = document.createElement('button');
      sq.type = 'button';
      sq.className = `square ${(rIdx + fIdx) % 2 === 0 ? 'light' : 'dark'}`;
      const name = `${file}${rank}`;
      sq.dataset.square = name;
      sq.innerHTML = `<span class="coord">${name}</span>`;
      if (!onClick) sq.disabled = true;
      if (onClick) sq.addEventListener('click', () => onClick(name));
      board.appendChild(sq);
    });
  });
}

function setFeedback(id, text, type = '') {
  const el = document.getElementById(id);
  el.textContent = text;
  el.style.color = type === 'good' ? 'var(--accent-2)' : type === 'bad' ? 'var(--danger)' : 'var(--muted)';
}

function updateStreak(correct) {
  if (correct) {
    state.progress.currentStreak += 1;
    state.progress.bestStreak = Math.max(state.progress.bestStreak, state.progress.currentStreak);
  } else {
    state.progress.currentStreak = 0;
  }
}

function record(moduleName, correct) {
  state.progress[moduleName].total += 1;
  if (correct) state.progress[moduleName].correct += 1;
  updateStreak(correct);
  saveProgress();
  renderProgress();
}

function clearBoardMarks(boardId) {
  document.querySelectorAll(`#${boardId} .square`).forEach((s) => s.classList.remove('highlight', 'selected', 'correct', 'wrong'));
}

function renderProgress() {
  const f = state.progress.flashcard;
  const q = state.progress.quiz;
  const p = state.progress.pattern;
  const totalAttempts = f.total + q.total + p.total;
  const totalCorrect = f.correct + q.correct + p.correct;
  const overall = totalAttempts ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  document.getElementById('overall-accuracy').textContent = `${overall}%`;
  document.getElementById('total-attempts').textContent = totalAttempts;
  document.getElementById('current-streak').textContent = state.progress.currentStreak;
  document.getElementById('best-streak').textContent = state.progress.bestStreak;

  [['flashcard', f], ['quiz', q], ['pattern', p]].forEach(([name, stat]) => {
    const pct = stat.total ? Math.round((stat.correct / stat.total) * 100) : 0;
    document.getElementById(`bar-${name}`).style.width = `${pct}%`;
    document.getElementById(`score-${name}`).textContent = `${pct}%`;
  });

  const tip = overall < 60 ? 'Tip: start with flashcards until square names feel automatic.'
    : overall < 80 ? 'Great momentum. Add timed quizzes to build speed under pressure.'
    : 'Excellent board memory! Keep patterns at 5 squares to stay challenged.';
  document.getElementById('coaching-tip').textContent = tip;
}

function nextFlashcard() {
  clearBoardMarks('flashcard-board');
  state.flashcardTarget = randomSquare();
  const target = document.querySelector(`#flashcard-board .square[data-square="${state.flashcardTarget}"]`);
  target.classList.add('highlight');
  document.getElementById('flashcard-answer').value = '';
  setFeedback('flashcard-feedback', 'Identify the highlighted square.');
}

function submitFlashcard() {
  if (!state.flashcardTarget) return;
  const answer = document.getElementById('flashcard-answer').value.trim().toLowerCase();
  const correct = answer === state.flashcardTarget;
  record('flashcard', correct);
  setFeedback('flashcard-feedback', correct ? 'Correct! Nice board vision.' : `Not quite. It was ${state.flashcardTarget}.`, correct ? 'good' : 'bad');
}

function startQuiz() {
  if (state.quiz.active) return;
  state.quiz.active = true;
  state.quiz.timeLeft = 30;
  clearBoardMarks('quiz-board');
  setFeedback('quiz-feedback', 'Click the target squares as fast as you can.');

  const tick = () => {
    document.getElementById('quiz-timer').textContent = `${state.quiz.timeLeft}s`;
    if (state.quiz.timeLeft <= 0) {
      clearInterval(state.quiz.timerId);
      state.quiz.active = false;
      state.quiz.target = null;
      document.getElementById('quiz-target').textContent = '--';
      setFeedback('quiz-feedback', 'Time! Restart for another sprint.');
      return;
    }
    state.quiz.timeLeft -= 1;
  };

  nextQuizTarget();
  tick();
  state.quiz.timerId = setInterval(tick, 1000);
}

function nextQuizTarget() {
  state.quiz.target = randomSquare();
  document.getElementById('quiz-target').textContent = state.quiz.target;
}

function clickQuiz(square) {
  if (!state.quiz.active || !state.quiz.target) return;
  clearBoardMarks('quiz-board');
  const clicked = document.querySelector(`#quiz-board .square[data-square="${square}"]`);
  const targetEl = document.querySelector(`#quiz-board .square[data-square="${state.quiz.target}"]`);
  const correct = square === state.quiz.target;
  clicked.classList.add(correct ? 'correct' : 'wrong');
  if (!correct) targetEl.classList.add('highlight');
  record('quiz', correct);
  setFeedback('quiz-feedback', correct ? 'Correct hit!' : `Missed. Target was ${state.quiz.target}.`, correct ? 'good' : 'bad');
  nextQuizTarget();
}

function showPattern() {
  clearBoardMarks('pattern-board');
  state.pattern.selected.clear();
  state.pattern.target.clear();
  const size = Number(document.getElementById('pattern-size').value);
  while (state.pattern.target.size < size) state.pattern.target.add(randomSquare());
  state.pattern.revealMode = true;

  state.pattern.target.forEach((sq) => {
    document.querySelector(`#pattern-board .square[data-square="${sq}"]`).classList.add('highlight');
  });

  setFeedback('pattern-feedback', 'Memorize... pattern hides in 2 seconds.');
  setTimeout(() => {
    clearBoardMarks('pattern-board');
    state.pattern.revealMode = false;
    setFeedback('pattern-feedback', 'Now recreate the pattern by clicking squares.');
  }, 2000);
}

function clickPattern(square) {
  if (state.pattern.revealMode || state.pattern.target.size === 0) return;
  const sqEl = document.querySelector(`#pattern-board .square[data-square="${square}"]`);
  if (state.pattern.selected.has(square)) {
    state.pattern.selected.delete(square);
    sqEl.classList.remove('selected');
  } else {
    state.pattern.selected.add(square);
    sqEl.classList.add('selected');
  }
}

function checkPattern() {
  if (state.pattern.target.size === 0) return;
  const correct = state.pattern.selected.size === state.pattern.target.size
    && [...state.pattern.target].every((sq) => state.pattern.selected.has(sq));
  record('pattern', correct);
  setFeedback('pattern-feedback', correct ? 'Excellent recall!' : 'Not exact. Try another pattern.', correct ? 'good' : 'bad');
}

function clearPatternSelection() {
  state.pattern.selected.clear();
  clearBoardMarks('pattern-board');
}

function bindEvents() {
  document.getElementById('flashcard-next').addEventListener('click', nextFlashcard);
  document.getElementById('flashcard-submit').addEventListener('click', submitFlashcard);
  document.getElementById('quiz-start').addEventListener('click', startQuiz);
  document.getElementById('pattern-show').addEventListener('click', showPattern);
  document.getElementById('pattern-check').addEventListener('click', checkPattern);
  document.getElementById('pattern-clear').addEventListener('click', clearPatternSelection);
  document.getElementById('reset-progress').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    state.progress = loadProgress();
    renderProgress();
    setFeedback('flashcard-feedback', 'Progress reset. Ready for a fresh run.');
  });
}

function init() {
  makeBoard('flashcard-board');
  makeBoard('quiz-board', clickQuiz);
  makeBoard('pattern-board', clickPattern);
  bindEvents();
  renderProgress();
}

init();
