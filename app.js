'use strict';

const BASE_STAKE = 20;
const STORAGE_KEY = 'bg_ledger_v1';

// ── State ──────────────────────────────────────
let state = load();

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || defaultState();
  } catch {
    return defaultState();
  }
}

function defaultState() {
  return { games: [], nextId: 1 };
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// ── Computed ───────────────────────────────────
function computeStats() {
  let alexWins = 0, jeffWins = 0;
  let alexNet = 0, jeffNet = 0;
  let balance = 0; // positive = jeff owes alex, negative = alex owes jeff

  for (const g of state.games) {
    if (g.type === 'settlement') {
      // settlements zero out the balance
      balance = 0;
      continue;
    }
    if (g.winner === 'alex') {
      alexWins++;
      alexNet += g.amount;
      jeffNet -= g.amount;
      balance += g.amount;
    } else {
      jeffWins++;
      jeffNet += g.amount;
      alexNet -= g.amount;
      balance -= g.amount;
    }
  }

  return { alexWins, jeffWins, alexNet, jeffNet, balance };
}

function calcStake(doubling, winType) {
  const typeMulti = winType === 'backgammon' ? 3 : winType === 'gammon' ? 2 : 1;
  return BASE_STAKE * Number(doubling) * typeMulti;
}

// ── UI Refs ────────────────────────────────────
const $ = id => document.getElementById(id);

const balanceCard   = $('balanceCard');
const balanceLabel  = $('balanceLabel');
const balanceAmount = $('balanceAmount');
const balanceMeta   = $('balanceMeta');
const settleBtn     = $('settleBtn');
const alexWinsEl    = $('alexWins');
const jeffWinsEl    = $('jeffWins');
const alexNetEl     = $('alexNet');
const jeffNetEl     = $('jeffNet');
const alexWonBtn    = $('alexWonBtn');
const jeffWonBtn    = $('jeffWonBtn');
const historyList   = $('historyList');
const historyCount  = $('historyCount');
const stakePreview  = $('stakePreview');
const doublingGroup = $('doublingGroup');
const winTypeGroup  = $('winTypeGroup');
const toast         = $('toast');
const modalOverlay  = $('modalOverlay');
const modalBody     = $('modalBody');
const modalConfirm  = $('modalConfirm');
const modalCancel   = $('modalCancel');
const resetBtn      = $('resetBtn');

// ── Toggle Groups ──────────────────────────────
function makeToggleGroup(groupEl, onChange) {
  groupEl.addEventListener('click', e => {
    const btn = e.target.closest('.toggle');
    if (!btn) return;
    groupEl.querySelectorAll('.toggle').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    onChange(btn.dataset.value);
  });
}

let currentDoubling = '1';
let currentWinType  = 'normal';

makeToggleGroup(doublingGroup, v => { currentDoubling = v; updateStakePreview(); });
makeToggleGroup(winTypeGroup,  v => { currentWinType  = v; updateStakePreview(); });

function updateStakePreview() {
  const stake = calcStake(currentDoubling, currentWinType);
  stakePreview.textContent = `$${stake}`;
}

// ── Record Game ────────────────────────────────
function recordGame(winner) {
  const amount = calcStake(currentDoubling, currentWinType);
  state.games.unshift({
    id:     state.nextId++,
    type:   'game',
    winner,
    amount,
    doubling: Number(currentDoubling),
    winType:  currentWinType,
    date:   new Date().toISOString(),
  });
  save();
  render();
  showToast(`${winner === 'alex' ? 'Alex' : 'Jeff'} wins $${amount}!`);
  // reset options
  resetOptions();
}

function resetOptions() {
  currentDoubling = '1';
  currentWinType  = 'normal';
  doublingGroup.querySelectorAll('.toggle').forEach((b, i) => b.classList.toggle('active', i === 0));
  winTypeGroup.querySelectorAll('.toggle').forEach((b, i)  => b.classList.toggle('active', i === 0));
  updateStakePreview();
}

alexWonBtn.addEventListener('click', () => recordGame('alex'));
jeffWonBtn.addEventListener('click', () => recordGame('jeff'));

// ── Settle Up ─────────────────────────────────
settleBtn.addEventListener('click', () => {
  const { balance } = computeStats();
  if (balance === 0) return;
  const ower  = balance > 0 ? 'Jeff' : 'Alex';
  const payee = balance > 0 ? 'Alex' : 'Jeff';
  const amt   = Math.abs(balance);
  modalBody.innerHTML = `<strong>${ower}</strong> pays <strong>${payee}</strong> <strong>$${amt}</strong>.<br>This will mark the debt as settled.`;
  openModal(() => {
    state.games.unshift({
      id:   state.nextId++,
      type: 'settlement',
      amount: amt,
      ower,
      payee,
      date: new Date().toISOString(),
    });
    save();
    render();
    showToast('Settled up!');
  });
});

// ── Reset All ──────────────────────────────────
resetBtn.addEventListener('click', () => {
  modalBody.innerHTML = 'This will permanently delete <strong>all games and history</strong>. Are you sure?';
  openModal(() => {
    state = defaultState();
    save();
    render();
    showToast('All data cleared.');
  });
});

// ── Modal ──────────────────────────────────────
let onConfirm = null;

function openModal(cb) {
  onConfirm = cb;
  modalOverlay.classList.add('open');
}

function closeModal() {
  modalOverlay.classList.remove('open');
  onConfirm = null;
}

modalConfirm.addEventListener('click', () => { if (onConfirm) onConfirm(); closeModal(); });
modalCancel.addEventListener('click',  closeModal);
modalOverlay.addEventListener('click', e => { if (e.target === modalOverlay) closeModal(); });

// ── Toast ──────────────────────────────────────
let toastTimer;
function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

// ── Render ─────────────────────────────────────
function formatDate(iso) {
  const d = new Date(iso);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const yesterday = new Date(now - 86400000);
  const isYesterday = d.toDateString() === yesterday.toDateString();

  if (isToday) {
    return 'Today ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if (isYesterday) {
    return 'Yesterday ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) +
    ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function render() {
  const { alexWins, jeffWins, alexNet, jeffNet, balance } = computeStats();

  // Balance card
  if (balance === 0) {
    balanceLabel.textContent = 'All Square';
    balanceAmount.textContent = '$0';
    balanceAmount.className = 'balance-amount zero';
    balanceMeta.textContent = 'No outstanding debt';
    settleBtn.disabled = true;
  } else {
    const ower  = balance > 0 ? 'Jeff' : 'Alex';
    const payee = balance > 0 ? 'Alex' : 'Jeff';
    const amt   = Math.abs(balance);
    balanceLabel.textContent = `${ower} owes ${payee}`;
    balanceAmount.textContent = `$${amt}`;
    balanceAmount.className = `balance-amount ${balance > 0 ? 'positive' : 'negative'}`;
    balanceMeta.textContent = `${balance > 0 ? 'Alex' : 'Jeff'} is up $${amt}`;
    settleBtn.disabled = false;
  }

  // Player stats
  alexWinsEl.textContent = `${alexWins} win${alexWins !== 1 ? 's' : ''}`;
  jeffWinsEl.textContent = `${jeffWins} win${jeffWins !== 1 ? 's' : ''}`;

  alexNetEl.textContent = (alexNet >= 0 ? '+' : '') + `$${alexNet}`;
  alexNetEl.className   = 'stat-net ' + (alexNet > 0 ? 'pos' : alexNet < 0 ? 'neg' : 'zero');

  jeffNetEl.textContent = (jeffNet >= 0 ? '+' : '') + `$${jeffNet}`;
  jeffNetEl.className   = 'stat-net ' + (jeffNet > 0 ? 'pos' : jeffNet < 0 ? 'neg' : 'zero');

  // History
  const gameItems = state.games.filter(g => g.type === 'game');
  historyCount.textContent = `${gameItems.length} game${gameItems.length !== 1 ? 's' : ''}`;

  if (state.games.length === 0) {
    historyList.innerHTML = '<div class="history-empty">No games yet. Start playing!</div>';
    return;
  }

  let gameNum = gameItems.length;
  historyList.innerHTML = state.games.map(g => {
    if (g.type === 'settlement') {
      return `
        <div class="history-item settlement">
          <div class="history-num">&#9679;</div>
          <div class="history-info">
            <div class="history-winner history-winner-settle">Settlement</div>
            <div class="history-date">${formatDate(g.date)}</div>
          </div>
          <div class="history-mult">${g.ower}&rarr;${g.payee}</div>
          <div class="history-amount amount-settle">$${g.amount}</div>
        </div>`;
    }

    const isAlex = g.winner === 'alex';
    const winnerClass = isAlex ? 'history-winner-alex' : 'history-winner-jeff';
    const amtClass    = isAlex ? 'amount-alex' : 'amount-jeff';
    const winnerName  = isAlex ? 'Alex' : 'Jeff';
    const num = gameNum--;

    let badge = '';
    if (g.winType === 'gammon')     badge = '<span class="win-badge badge-gammon">Gammon</span>';
    if (g.winType === 'backgammon') badge = '<span class="win-badge badge-backgammon">Backgammon</span>';

    const multStr = g.doubling > 1 ? `${g.doubling}x cube` : '';

    return `
      <div class="history-item">
        <div class="history-num">${num}</div>
        <div class="history-info">
          <div class="history-winner ${winnerClass}">${winnerName} ${badge}</div>
          <div class="history-date">${formatDate(g.date)}</div>
        </div>
        <div class="history-mult">${multStr}</div>
        <div class="history-amount ${amtClass}">$${g.amount}</div>
      </div>`;
  }).join('');
}

// ── Init ───────────────────────────────────────
updateStakePreview();
render();
