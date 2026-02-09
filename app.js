const STARTING_STACK = 1000;
const SMALL_BLIND = 10;
const BIG_BLIND = 20;

const SUITS = ["♠", "♥", "♦", "♣"];
const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const RANK_VALUES = {
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 7,
  8: 8,
  9: 9,
  10: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

const state = {
  players: [],
  dealerIndex: 0,
  currentPlayerIndex: 0,
  stage: "preflop",
  deck: [],
  community: [],
  pot: 0,
  currentBet: 0,
  minRaise: BIG_BLIND,
  lastAggressor: null,
  mcIterations: 400,
  isHandOver: false,
  gameOver: false,
};

const ui = {
  botCount: document.getElementById("botCount"),
  mcLevel: document.getElementById("mcLevel"),
  newGameBtn: document.getElementById("newGameBtn"),
  seats: document.getElementById("seats"),
  community: document.getElementById("communityCards"),
  stageLabel: document.getElementById("stageLabel"),
  potLabel: document.getElementById("potLabel"),
  statusLabel: document.getElementById("statusLabel"),
  toCallLabel: document.getElementById("toCallLabel"),
  currentBetLabel: document.getElementById("currentBetLabel"),
  playerStackLabel: document.getElementById("playerStackLabel"),
  betSlider: document.getElementById("betSlider"),
  betMin: document.getElementById("betMin"),
  betMax: document.getElementById("betMax"),
  betAmount: document.getElementById("betAmount"),
  foldBtn: document.getElementById("foldBtn"),
  checkCallBtn: document.getElementById("checkCallBtn"),
  betRaiseBtn: document.getElementById("betRaiseBtn"),
  allInBtn: document.getElementById("allInBtn"),
  log: document.getElementById("log"),
};

function logEntry(text) {
  const div = document.createElement("div");
  div.className = "log-entry";
  div.textContent = text;
  ui.log.prepend(div);
}

function buildDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit, value: RANK_VALUES[rank] });
    }
  }
  return deck;
}

function shuffle(deck) {
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
}

function createPlayers(botCount) {
  const players = [];
  players.push({
    id: 0,
    name: "You",
    isHuman: true,
    isBot: false,
    stack: STARTING_STACK,
    hand: [],
    bet: 0,
    folded: false,
    allIn: false,
    acted: false,
  });
  for (let i = 1; i <= botCount; i += 1) {
    players.push({
      id: i,
      name: `Bot ${i}`,
      isHuman: false,
      isBot: true,
      stack: STARTING_STACK,
      hand: [],
      bet: 0,
      folded: false,
      allIn: false,
      acted: false,
    });
  }
  return players;
}

function resetHandState() {
  state.deck = buildDeck();
  shuffle(state.deck);
  state.community = [];
  state.pot = 0;
  state.currentBet = 0;
  state.minRaise = BIG_BLIND;
  state.lastAggressor = null;
  state.stage = "preflop";
  state.isHandOver = false;
  state.gameOver = false;

  state.players.forEach((p) => {
    p.hand = [];
    p.bet = 0;
    p.folded = false;
    p.allIn = false;
    p.acted = false;
    if (p.stack === 0) {
      p.folded = true;
      p.allIn = true;
    }
  });
}

function dealCard() {
  return state.deck.pop();
}

function dealHoleCards() {
  for (let round = 0; round < 2; round += 1) {
    state.players.forEach((p) => {
      if (!p.folded) {
        p.hand.push(dealCard());
      }
    });
  }
}

function postBlind(player, amount) {
  const paid = Math.min(player.stack, amount);
  player.stack -= paid;
  player.bet += paid;
  state.pot += paid;
  if (player.stack === 0) {
    player.allIn = true;
  }
}

function activePlayers() {
  return state.players.filter((p) => !p.folded);
}

function activeNotAllInPlayers() {
  return state.players.filter((p) => !p.folded && !p.allIn);
}

function playersWithChips() {
  return state.players.filter((p) => p.stack > 0);
}

function nextActiveIndex(fromIndex) {
  const total = state.players.length;
  for (let i = 1; i <= total; i += 1) {
    const idx = (fromIndex + i) % total;
    if (!state.players[idx].folded && !state.players[idx].allIn) {
      return idx;
    }
  }
  return null;
}

function startHand() {
  resetHandState();
  if (state.players[0].stack === 0) {
    state.gameOver = true;
    logEntry("Game over. You are out of chips.");
    updateUI();
    return;
  }

  const remaining = playersWithChips();
  if (remaining.length <= 1) {
    state.gameOver = true;
    logEntry(`${remaining[0].name} wins the table.`);
    updateUI();
    return;
  }

  logEntry("--- New Hand ---");

  const totalPlayers = state.players.length;
  const smallBlindIndex = (state.dealerIndex + 1) % totalPlayers;
  const bigBlindIndex = (state.dealerIndex + 2) % totalPlayers;

  postBlind(state.players[smallBlindIndex], SMALL_BLIND);
  postBlind(state.players[bigBlindIndex], BIG_BLIND);
  state.currentBet = BIG_BLIND;

  dealHoleCards();

  state.currentPlayerIndex = nextActiveIndex(bigBlindIndex);
  updateUI();
  advanceIfBot();
}

function nextStage() {
  state.players.forEach((p) => {
    p.bet = 0;
    p.acted = false;
  });
  state.currentBet = 0;
  state.minRaise = BIG_BLIND;
  state.lastAggressor = null;

  if (state.stage === "preflop") {
    state.stage = "flop";
    state.community.push(dealCard(), dealCard(), dealCard());
  } else if (state.stage === "flop") {
    state.stage = "turn";
    state.community.push(dealCard());
  } else if (state.stage === "turn") {
    state.stage = "river";
    state.community.push(dealCard());
  } else if (state.stage === "river") {
    state.stage = "showdown";
    showdown();
    return;
  }

  state.currentPlayerIndex = nextActiveIndex(state.dealerIndex);
  updateUI();
  advanceIfBot();
}

function endHand(winnerIds, description) {
  if (winnerIds.length === 1) {
    logEntry(`${state.players[winnerIds[0]].name} wins ${state.pot} (${description})`);
    state.players[winnerIds[0]].stack += state.pot;
    state.pot = 0;
  } else {
    const share = Math.floor(state.pot / winnerIds.length);
    let remainder = state.pot - share * winnerIds.length;
    winnerIds.forEach((id) => {
      state.players[id].stack += share + (remainder > 0 ? 1 : 0);
      remainder = Math.max(0, remainder - 1);
    });
    logEntry(`Split pot ${state.pot} among ${winnerIds.map((id) => state.players[id].name).join(", ")}`);
    state.pot = 0;
  }

  state.isHandOver = true;
  state.dealerIndex = (state.dealerIndex + 1) % state.players.length;
  updateUI();
  setTimeout(startHand, 1500);
}

function showdown() {
  const remaining = activePlayers();
  if (remaining.length === 1) {
    endHand([remaining[0].id], "folded out");
    return;
  }

  const scored = remaining.map((p) => ({
    id: p.id,
    hand: evaluateBestHand([...p.hand, ...state.community]),
  }));

  scored.sort((a, b) => compareHands(b.hand, a.hand));
  const best = scored[0].hand;
  const winners = scored.filter((s) => compareHands(s.hand, best) === 0).map((s) => s.id);
  endHand(winners, best.name);
}

function bettingRoundComplete() {
  const active = activeNotAllInPlayers();
  if (active.length === 0) {
    return true;
  }
  return active.every((p) => p.acted && p.bet === state.currentBet);
}

function handleFold(player) {
  player.folded = true;
  player.acted = true;
  logEntry(`${player.name} folds`);
  const remaining = activePlayers();
  if (remaining.length === 1) {
    endHand([remaining[0].id], "folded out");
    return;
  }
  advanceTurn();
}

function handleCheckCall(player) {
  const toCall = state.currentBet - player.bet;
  if (toCall === 0) {
    player.acted = true;
    logEntry(`${player.name} checks`);
  } else {
    const paid = Math.min(player.stack, toCall);
    player.stack -= paid;
    player.bet += paid;
    state.pot += paid;
    if (player.stack === 0) {
      player.allIn = true;
    }
    player.acted = true;
    logEntry(`${player.name} calls ${paid}`);
  }
  advanceTurn();
}

function handleBetRaise(player, raiseTo) {
  const maxBet = player.bet + player.stack;
  const target = Math.min(Math.max(raiseTo, state.currentBet + state.minRaise), maxBet);
  const toPutIn = target - player.bet;
  player.stack -= toPutIn;
  player.bet = target;
  state.pot += toPutIn;
  if (player.stack === 0) {
    player.allIn = true;
  }

  state.minRaise = Math.max(state.minRaise, target - state.currentBet);
  state.currentBet = target;
  state.lastAggressor = player.id;
  state.players.forEach((p) => {
    if (!p.folded && !p.allIn) {
      p.acted = false;
    }
  });
  player.acted = true;
  logEntry(`${player.name} raises to ${target}`);
  advanceTurn();
}

function handleAllIn(player) {
  const toPutIn = player.stack;
  player.bet += toPutIn;
  state.pot += toPutIn;
  player.stack = 0;
  player.allIn = true;

  if (player.bet > state.currentBet) {
    state.minRaise = Math.max(state.minRaise, player.bet - state.currentBet);
    state.currentBet = player.bet;
    state.lastAggressor = player.id;
    state.players.forEach((p) => {
      if (!p.folded && !p.allIn) {
        p.acted = false;
      }
    });
  }
  player.acted = true;
  logEntry(`${player.name} goes all in (${player.bet})`);
  advanceTurn();
}

function advanceTurn() {
  if (bettingRoundComplete()) {
    nextStage();
    return;
  }
  const nextIndex = nextActiveIndex(state.currentPlayerIndex);
  if (nextIndex === null) {
    nextStage();
    return;
  }
  state.currentPlayerIndex = nextIndex;
  updateUI();
  advanceIfBot();
}

function advanceIfBot() {
  const player = state.players[state.currentPlayerIndex];
  if (!player || !player.isBot || player.folded || player.allIn || state.gameOver) {
    return;
  }
  setTimeout(() => {
    const decision = botDecision(player);
    if (decision.action === "fold") {
      handleFold(player);
    } else if (decision.action === "call") {
      handleCheckCall(player);
    } else if (decision.action === "raise") {
      handleBetRaise(player, decision.amount);
    } else if (decision.action === "allin") {
      handleAllIn(player);
    } else {
      handleCheckCall(player);
    }
    updateUI();
  }, 450);
}

function updateUI() {
  ui.stageLabel.textContent = state.stage.toUpperCase();
  ui.potLabel.textContent = `Pot: ${state.pot}`;

  ui.community.innerHTML = "";
  state.community.forEach((card) => ui.community.appendChild(renderCard(card)));
  for (let i = state.community.length; i < 5; i += 1) {
    const back = document.createElement("div");
    back.className = "card back";
    ui.community.appendChild(back);
  }

  ui.seats.innerHTML = "";
  state.players.forEach((player, index) => {
    const seat = document.createElement("div");
    seat.className = "seat";
    if (index === state.currentPlayerIndex) {
      seat.classList.add("active");
    }

    const status = document.createElement("div");
    status.className = "status";
    status.textContent = player.folded ? "Folded" : player.allIn ? "All In" : "";

    const name = document.createElement("div");
    name.className = "name";
    name.textContent = `${player.name}${index === state.dealerIndex ? " • D" : ""}`;

    const stack = document.createElement("div");
    stack.className = "stack";
    stack.textContent = `Stack: ${player.stack}`;

    const bet = document.createElement("div");
    bet.className = "bet";
    bet.textContent = player.bet > 0 ? `Bet: ${player.bet}` : "";

    const cards = document.createElement("div");
    cards.className = "cards";
    player.hand.forEach((card) => {
      if (player.isHuman || state.stage === "showdown" || player.folded) {
        cards.appendChild(renderCard(card));
      } else {
        const back = document.createElement("div");
        back.className = "card back";
        cards.appendChild(back);
      }
    });

    seat.appendChild(status);
    seat.appendChild(name);
    seat.appendChild(stack);
    seat.appendChild(bet);
    seat.appendChild(cards);
    ui.seats.appendChild(seat);
  });

  const human = state.players[0];
  ui.playerStackLabel.textContent = human.stack;
  ui.currentBetLabel.textContent = state.currentBet;

  const toCall = Math.max(0, state.currentBet - human.bet);
  ui.toCallLabel.textContent = toCall;

  const maxBet = human.bet + human.stack;
  ui.betSlider.min = state.currentBet;
  ui.betSlider.max = maxBet;
  ui.betSlider.value = Math.min(maxBet, Math.max(state.currentBet, ui.betSlider.value));
  ui.betMin.textContent = state.currentBet;
  ui.betMax.textContent = maxBet;
  ui.betAmount.textContent = ui.betSlider.value;

  const canAct = state.currentPlayerIndex === 0 && !human.folded && !human.allIn && !state.gameOver;
  if (canAct) {
    ui.statusLabel.textContent = "Your turn";
    ui.foldBtn.disabled = false;
    ui.checkCallBtn.disabled = false;
    ui.betRaiseBtn.disabled = false;
    ui.allInBtn.disabled = false;
    ui.checkCallBtn.textContent = toCall === 0 ? "Check" : `Call ${toCall}`;
    ui.betRaiseBtn.textContent = state.currentBet === 0 ? "Bet" : "Raise";
  } else {
    ui.statusLabel.textContent = state.gameOver ? "Game over" : "Waiting...";
    ui.foldBtn.disabled = true;
    ui.checkCallBtn.disabled = true;
    ui.betRaiseBtn.disabled = true;
    ui.allInBtn.disabled = true;
  }
}

function renderCard(card) {
  const div = document.createElement("div");
  div.className = "card";
  if (card.suit === "♥" || card.suit === "♦") {
    div.classList.add("red");
  }
  const rank = document.createElement("div");
  rank.className = "rank";
  rank.textContent = card.rank;
  const suit = document.createElement("div");
  suit.className = "suit";
  suit.textContent = card.suit;
  div.appendChild(rank);
  div.appendChild(suit);
  return div;
}

function compareHands(a, b) {
  for (let i = 0; i < Math.max(a.rank.length, b.rank.length); i += 1) {
    const diff = (a.rank[i] || 0) - (b.rank[i] || 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

function evaluateBestHand(cards) {
  const combos = combinations(cards, 5);
  let best = null;
  combos.forEach((combo) => {
    const hand = evaluateFiveCard(combo);
    if (!best || compareHands(hand, best) > 0) {
      best = hand;
    }
  });
  return best;
}

function evaluateFiveCard(cards) {
  const ranks = cards.map((c) => c.value).sort((a, b) => b - a);
  const counts = new Map();
  const suits = new Map();
  cards.forEach((c) => {
    counts.set(c.value, (counts.get(c.value) || 0) + 1);
    suits.set(c.suit, (suits.get(c.suit) || 0) + 1);
  });

  const uniqueRanks = [...counts.keys()].sort((a, b) => b - a);
  const isFlush = [...suits.values()].some((v) => v === 5);
  const straightHigh = straightHighCard(uniqueRanks);
  const isStraight = straightHigh > 0;

  const groups = [...counts.entries()].sort((a, b) => {
    if (b[1] === a[1]) {
      return b[0] - a[0];
    }
    return b[1] - a[1];
  });

  if (isStraight && isFlush) {
    return { rank: [8, straightHigh], name: "Straight Flush" };
  }
  if (groups[0][1] === 4) {
    const quad = groups[0][0];
    const kicker = groups[1][0];
    return { rank: [7, quad, kicker], name: "Four of a Kind" };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return { rank: [6, groups[0][0], groups[1][0]], name: "Full House" };
  }
  if (isFlush) {
    return { rank: [5, ...ranks], name: "Flush" };
  }
  if (isStraight) {
    return { rank: [4, straightHigh], name: "Straight" };
  }
  if (groups[0][1] === 3) {
    const kickers = groups.slice(1).map((g) => g[0]).sort((a, b) => b - a);
    return { rank: [3, groups[0][0], ...kickers], name: "Three of a Kind" };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    const highPair = Math.max(groups[0][0], groups[1][0]);
    const lowPair = Math.min(groups[0][0], groups[1][0]);
    const kicker = groups[2][0];
    return { rank: [2, highPair, lowPair, kicker], name: "Two Pair" };
  }
  if (groups[0][1] === 2) {
    const kickers = groups.slice(1).map((g) => g[0]).sort((a, b) => b - a);
    return { rank: [1, groups[0][0], ...kickers], name: "One Pair" };
  }
  return { rank: [0, ...ranks], name: "High Card" };
}

function straightHighCard(sortedUniqueRanks) {
  const unique = [...new Set(sortedUniqueRanks)];
  for (let i = 0; i <= unique.length - 5; i += 1) {
    const slice = unique.slice(i, i + 5);
    if (slice[0] - slice[4] === 4) {
      return slice[0];
    }
  }
  if (unique.includes(14) && unique.includes(5) && unique.includes(4) && unique.includes(3) && unique.includes(2)) {
    return 5;
  }
  return 0;
}

function combinations(arr, k) {
  const result = [];
  const combo = [];

  function helper(start) {
    if (combo.length === k) {
      result.push([...combo]);
      return;
    }
    for (let i = start; i < arr.length; i += 1) {
      combo.push(arr[i]);
      helper(i + 1);
      combo.pop();
    }
  }

  helper(0);
  return result;
}

function botDecision(player) {
  const toCall = state.currentBet - player.bet;
  const opponents = activePlayers().filter((p) => p.id !== player.id).length;
  const iterations = state.mcIterations;
  const winRate = simulateWinRate(player, opponents, iterations);
  const potOdds = toCall === 0 ? 0 : toCall / (state.pot + toCall);

  if (toCall > 0 && winRate + 0.05 < potOdds) {
    return { action: "fold" };
  }

  if (winRate > 0.72 && player.stack > 0) {
    const raiseTo = computeRaiseTo(player, 0.85);
    if (raiseTo > state.currentBet) {
      return { action: "raise", amount: raiseTo };
    }
  }

  if (winRate > potOdds + 0.18 && player.stack > 0) {
    const raiseTo = computeRaiseTo(player, 0.6);
    if (raiseTo > state.currentBet) {
      return { action: "raise", amount: raiseTo };
    }
  }

  if (toCall === 0 && winRate > 0.55 && player.stack > 0) {
    const raiseTo = computeRaiseTo(player, 0.45);
    if (raiseTo > state.currentBet) {
      return { action: "raise", amount: raiseTo };
    }
  }

  if (player.stack === 0) {
    return { action: "call" };
  }

  return { action: "call" };
}

function computeRaiseTo(player, aggression) {
  const maxBet = player.bet + player.stack;
  const base = Math.max(state.minRaise, BIG_BLIND);
  const target = Math.min(maxBet, Math.max(state.currentBet + base, state.currentBet + Math.floor(state.pot * aggression)));
  return target;
}

function simulateWinRate(player, opponents, iterations) {
  const knownCards = [...player.hand, ...state.community];
  const deck = buildDeck().filter((c) => !knownCards.some((k) => k.rank === c.rank && k.suit === c.suit));

  let wins = 0;
  for (let i = 0; i < iterations; i += 1) {
    shuffle(deck);
    let drawIndex = 0;
    const oppHands = [];
    for (let o = 0; o < opponents; o += 1) {
      oppHands.push([deck[drawIndex], deck[drawIndex + 1]]);
      drawIndex += 2;
    }
    const community = [...state.community];
    while (community.length < 5) {
      community.push(deck[drawIndex]);
      drawIndex += 1;
    }

    const botBest = evaluateBestHand([...player.hand, ...community]);
    let bestOpp = null;
    oppHands.forEach((hand) => {
      const oppBest = evaluateBestHand([...hand, ...community]);
      if (!bestOpp || compareHands(oppBest, bestOpp) > 0) {
        bestOpp = oppBest;
      }
    });

    const cmp = compareHands(botBest, bestOpp || botBest);
    if (cmp > 0) {
      wins += 1;
    } else if (cmp === 0) {
      wins += 0.5;
    }
  }
  return wins / iterations;
}

ui.newGameBtn.addEventListener("click", () => {
  state.players = createPlayers(Number(ui.botCount.value));
  state.dealerIndex = 0;
  state.mcIterations = Number(ui.mcLevel.value);
  ui.log.innerHTML = "";
  startHand();
});

ui.betSlider.addEventListener("input", () => {
  ui.betAmount.textContent = ui.betSlider.value;
});

ui.foldBtn.addEventListener("click", () => {
  const player = state.players[0];
  if (state.currentPlayerIndex !== 0 || player.folded || player.allIn || state.gameOver) {
    return;
  }
  handleFold(player);
  updateUI();
});

ui.checkCallBtn.addEventListener("click", () => {
  const player = state.players[0];
  if (state.currentPlayerIndex !== 0 || player.folded || player.allIn || state.gameOver) {
    return;
  }
  handleCheckCall(player);
  updateUI();
});

ui.betRaiseBtn.addEventListener("click", () => {
  const player = state.players[0];
  if (state.currentPlayerIndex !== 0 || player.folded || player.allIn || state.gameOver) {
    return;
  }
  const amount = Number(ui.betSlider.value);
  if (amount <= state.currentBet) {
    handleCheckCall(player);
  } else {
    handleBetRaise(player, amount);
  }
  updateUI();
});

ui.allInBtn.addEventListener("click", () => {
  const player = state.players[0];
  if (state.currentPlayerIndex !== 0 || player.folded || player.allIn || state.gameOver) {
    return;
  }
  handleAllIn(player);
  updateUI();
});

state.players = createPlayers(Number(ui.botCount.value));
state.mcIterations = Number(ui.mcLevel.value);
startHand();
