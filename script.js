/**
 * @typedef {"rock" | "paper" | "scissors" | "lizard" | "spock"} MoveId
 * @typedef {"win" | "lose" | "draw"} RoundOutcome
 */

const STORAGE_KEY = "rps_game_score_v1";

/**
 * Definição declarativa das jogadas e o que cada uma vence.
 * Para ativar o bônus "Lagarto e Spock", basta adicionar as chaves e alvos aqui.
 * @type {Record<MoveId, { label: string; icon: string; beats: MoveId[] }>}
 */
const MOVES_CONFIG = {
  rock: {
    label: "Pedra",
    icon: "✊",
    beats: ["scissors"], // Bônus: ["scissors", "lizard"]
  },
  paper: {
    label: "Papel",
    icon: "✋",
    beats: ["rock"], // Bônus: ["rock", "spock"]
  },
  scissors: {
    label: "Tesoura",
    icon: "✌️",
    beats: ["paper"], // Bônus: ["paper", "lizard"]
  },
  lizard: {
    label: "Lagarto",
    icon: "🦎",
    beats: ["spock", "paper"],
  },
  spock: {
    label: "Spock",
    icon: "🖖",
    beats: ["scissors", "rock"],
  },
};

const OUTCOME_LABELS = {
  win: "YOU WIN",
  lose: "YOU LOSE",
  draw: "DRAW",
};

/**
 * Camada de persistência isolada para evitar falhas em modo privado
 * ou quota excedida do navegador.
 */
const ScoreStorage = {
  load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === null) return 0;

      const parsed = Number.parseInt(raw, 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    } catch {
      return 0;
    }
  },

  save(score) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(score));
    } catch {
      // Falha silenciosa em ambientes restritos
    }
  },
};

/**
 * Motor puro de regras do jogo (sem acoplamento ao DOM).
 */
class GameEngine {
  /**
   * @param {MoveId[]} activeMoves
   */
  constructor(activeMoves) {
    this.activeMoves = activeMoves;
  }

  /**
   * Sorteia uma jogada uniformemente entre as jogadas ativas.
   * @returns {MoveId}
   */
  getHouseMove() {
    const index = Math.floor(Math.random() * this.activeMoves.length);
    return this.activeMoves[index];
  }

  /**
   * Avalia o resultado da rodada sob a ótica do jogador.
   * @param {MoveId} playerMove
   * @param {MoveId} houseMove
   * @returns {RoundOutcome}
   */
  evaluateRound(playerMove, houseMove) {
    if (playerMove === houseMove) {
      return "draw";
    }

    const moveSpec = MOVES_CONFIG[playerMove];
    const winsRound = moveSpec ? moveSpec.beats.includes(houseMove) : false;

    return winsRound ? "win" : "lose";
  }

  /**
   * Calcula a próxima pontuação.
   * Regra padrão: +1 vitória, -1 derrota (sem ir abaixo de 0), 0 empate.
   * @param {number} currentScore
   * @param {RoundOutcome} outcome
   * @returns {number}
   */
  calculateNextScore(currentScore, outcome) {
    if (outcome === "win") return currentScore + 1;
    if (outcome === "lose") return Math.max(0, currentScore - 1);
    return currentScore;
  }
}

/**
 * Controlador de interface e eventos.
 */
class GameController {
  /**
   * @param {GameEngine} engine
   */
  constructor(engine) {
    this.engine = engine;
    this.score = ScoreStorage.load();

    this.elements = {
      scoreValue: document.getElementById("score"),
      choicesBoard: document.getElementById("choices-board"),
      resultBoard: document.getElementById("result-board"),
      userPickSlot: document.getElementById("user-pick-slot"),
      housePickSlot: document.getElementById("house-pick-slot"),
      resultText: document.getElementById("result-text"),
      playAgainBtn: document.getElementById("play-again-btn"),
      rulesBtn: document.getElementById("rules-btn"),
      rulesModal: document.getElementById("rules-modal"),
      closeModalBtn: document.getElementById("close-modal-btn"),
    };

    this.bindEvents();
    this.renderScore();
  }

  bindEvents() {
    // Delegação de evento no tabuleiro de escolhas
    this.elements.choicesBoard?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-choice]");
      if (!button) return;

      const playerMove = /** @type {MoveId} */ (button.dataset.choice);
      if (!this.engine.activeMoves.includes(playerMove)) return;

      this.handlePlayerSelection(playerMove);
    });

    this.elements.playAgainBtn?.addEventListener("click", () => {
      this.resetToChoices();
    });

    // Controle do <dialog> nativo
    this.elements.rulesBtn?.addEventListener("click", () => {
      this.elements.rulesModal?.showModal();
    });

    this.elements.closeModalBtn?.addEventListener("click", () => {
      this.elements.rulesModal?.close();
    });

    // Fecha ao clicar fora do conteúdo do modal (no ::backdrop)
    this.elements.rulesModal?.addEventListener("click", (event) => {
      if (event.target === this.elements.rulesModal) {
        this.elements.rulesModal.close();
      }
    });
  }

  /**
   * @param {MoveId} playerMove
   */
  handlePlayerSelection(playerMove) {
    const houseMove = this.engine.getHouseMove();
    const outcome = this.engine.evaluateRound(playerMove, houseMove);

    this.score = this.engine.calculateNextScore(this.score, outcome);
    ScoreStorage.save(this.score);

    this.renderScore();
    this.renderRoundResult(playerMove, houseMove, outcome);
  }

  renderScore() {
    if (this.elements.scoreValue) {
      this.elements.scoreValue.textContent = String(this.score);
    }
  }

  /**
   * Cria o elemento visual de uma ficha sem usar innerHTML com strings dinâmicas.
   * @param {MoveId} moveId
   * @returns {HTMLDivElement}
   */
  createMoveTokenElement(moveId) {
    const spec = MOVES_CONFIG[moveId];

    const token = document.createElement("div");
    token.className = `choice-btn ${moveId}`;
    token.setAttribute("aria-label", spec.label);

    const inner = document.createElement("span");
    inner.className = "choice-inner";
    inner.textContent = spec.icon;

    token.appendChild(inner);
    return token;
  }

  /**
   * @param {MoveId} playerMove
   * @param {MoveId} houseMove
   * @param {RoundOutcome} outcome
   */
  renderRoundResult(playerMove, houseMove, outcome) {
    if (this.elements.userPickSlot) {
      this.elements.userPickSlot.replaceChildren(this.createMoveTokenElement(playerMove));
    }

    if (this.elements.housePickSlot) {
      this.elements.housePickSlot.replaceChildren(this.createMoveTokenElement(houseMove));
    }

    if (this.elements.resultText) {
      this.elements.resultText.textContent = OUTCOME_LABELS[outcome];
    }

    this.elements.choicesBoard?.classList.add("hidden");
    this.elements.resultBoard?.classList.remove("hidden");
  }

  resetToChoices() {
    this.elements.resultBoard?.classList.add("hidden");
    this.elements.choicesBoard?.classList.remove("hidden");
  }
}

// Inicialização da aplicação
document.addEventListener("DOMContentLoaded", () => {
  const classicMoves = /** @type {MoveId[]} */ (["rock", "paper", "scissors"]);
  const engine = new GameEngine(classicMoves);
  new GameController(engine);
});