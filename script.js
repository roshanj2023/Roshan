const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const PIECE_UNICODE = {
  wp: "♙",
  bp: "♟",
  wn: "♘",
  bn: "♞",
  wb: "♗",
  bb: "♝",
  wr: "♖",
  br: "♜",
  wq: "♕",
  bq: "♛",
  wk: "♔",
  bk: "♚",
};

class ChessGame {
  constructor() {
    this.reset();
  }

  reset() {
    this.boardState = this._createInitialBoard();
    this.turnColor = "w";
    this.castling = {
      w: { kingside: true, queenside: true },
      b: { kingside: true, queenside: true },
    };
    this.enPassant = null;
    this.halfMoveClock = 0;
    this.fullMoveNumber = 1;
    this.moveStack = [];
    this.historyNotation = [];
    this.lastMove = null;
    this.positionCounts = new Map();
    this._recordPosition();
  }

  clone() {
    const clone = new ChessGame();
    clone.boardState = this.boardState.map((row) =>
      row.map((piece) => (piece ? { ...piece } : null))
    );
    clone.turnColor = this.turnColor;
    clone.castling = {
      w: { ...this.castling.w },
      b: { ...this.castling.b },
    };
    clone.enPassant = this.enPassant;
    clone.halfMoveClock = this.halfMoveClock;
    clone.fullMoveNumber = this.fullMoveNumber;
    clone.moveStack = this.moveStack.map((entry) => this._cloneStateEntry(entry));
    clone.historyNotation = [...this.historyNotation];
    clone.lastMove = this.lastMove ? { ...this.lastMove } : null;
    clone.positionCounts = new Map(this.positionCounts);
    return clone;
  }

  board() {
    return this.boardState.map((row) => row.map((piece) => (piece ? { ...piece } : null)));
  }

  turn() {
    return this.turnColor;
  }

  moves({ square, verbose } = { verbose: false }) {
    const color = this.turn();
    const moves = this._generateLegalMoves(color, square ? this._squareToCoords(square) : null);
    if (verbose) {
      return moves;
    }
    return moves.map((move) => move.to);
  }

  get(square) {
    const { row, col } = this._squareToCoords(square);
    return this.boardState[row][col];
  }

  move(input) {
    if (!input || !input.from || !input.to) return null;
    const promotion = input.promotion ? input.promotion.toLowerCase() : undefined;
    const legalMoves = this.moves({ verbose: true }).filter(
      (move) =>
        move.from === input.from &&
        move.to === input.to &&
        (!move.promotion || move.promotion === (promotion || "q"))
    );
    if (!legalMoves.length) {
      return null;
    }
    const move = { ...legalMoves[0] };
    if (move.promotion) {
      move.promotion = promotion || "q";
    }
    const state = this._makeMove(move);
    this.moveStack.push(state);
    const notation = this._describeMove(move);
    this.historyNotation.push(notation);
    this.lastMove = { from: move.from, to: move.to };
    this._recordPosition();
    return move;
  }

  undo() {
    if (!this.moveStack.length) return null;
    const state = this.moveStack.pop();
    this._undoMove(state);
    this.historyNotation.pop();
    this.lastMove = this.moveStack.length ? { ...this.moveStack[this.moveStack.length - 1].move } : null;
    this._recordPosition();
    return state.move;
  }

  history() {
    return [...this.historyNotation];
  }

  inCheck(color = this.turn()) {
    const kingSquare = this._findKing(color);
    if (!kingSquare) return false;
    return this._isSquareAttacked(kingSquare.row, kingSquare.col, this._opponent(color));
  }

  inCheckmate() {
    return this.inCheck() && this.moves({ verbose: true }).length === 0;
  }

  inStalemate() {
    return !this.inCheck() && this.moves({ verbose: true }).length === 0;
  }

  insufficientMaterial() {
    const pieces = [];
    for (const row of this.boardState) {
      for (const piece of row) {
        if (piece) pieces.push(piece);
      }
    }
    const nonKings = pieces.filter((p) => p.type !== "k");
    if (!nonKings.length) return true;
    const heavyPiece = nonKings.find((p) => ["q", "r", "p"].includes(p.type));
    if (heavyPiece) return false;
    const bishops = nonKings.filter((p) => p.type === "b");
    const knights = nonKings.filter((p) => p.type === "n");
    if (bishops.length === 1 && knights.length === 0) return true;
    if (knights.length === 1 && bishops.length === 0) return true;
    if (bishops.length === 2 && knights.length === 0) {
      const colors = bishops.map((b) => this._squareColor(b.square));
      if (colors[0] === colors[1]) return true;
    }
    return false;
  }

  threefoldRepetition() {
    return Array.from(this.positionCounts.values()).some((count) => count >= 3);
  }

  fiftyMoveRule() {
    return this.halfMoveClock >= 100;
  }

  inDraw() {
    return this.inStalemate() || this.insufficientMaterial() || this.fiftyMoveRule() || this.threefoldRepetition();
  }

  gameOver() {
    return this.inCheckmate() || this.inDraw();
  }

  getLastMove() {
    return this.lastMove ? { ...this.lastMove } : null;
  }
  _createInitialBoard() {
    const empty = () => Array.from({ length: 8 }, () => null);
    const board = empty();
    board[0] = [
      this._createPiece("r", "b", "a8"),
      this._createPiece("n", "b", "b8"),
      this._createPiece("b", "b", "c8"),
      this._createPiece("q", "b", "d8"),
      this._createPiece("k", "b", "e8"),
      this._createPiece("b", "b", "f8"),
      this._createPiece("n", "b", "g8"),
      this._createPiece("r", "b", "h8"),
    ];
    board[1] = FILES.map((file) => this._createPiece("p", "b", `${file}7`));
    board[6] = FILES.map((file) => this._createPiece("p", "w", `${file}2`));
    board[7] = [
      this._createPiece("r", "w", "a1"),
      this._createPiece("n", "w", "b1"),
      this._createPiece("b", "w", "c1"),
      this._createPiece("q", "w", "d1"),
      this._createPiece("k", "w", "e1"),
      this._createPiece("b", "w", "f1"),
      this._createPiece("n", "w", "g1"),
      this._createPiece("r", "w", "h1"),
    ];
    board[2] = empty();
    board[3] = empty();
    board[4] = empty();
    board[5] = empty();
    return board;
  }

  _createPiece(type, color, square) {
    return { type, color, square };
  }

  _squareToCoords(square) {
    const file = square.charCodeAt(0) - 97;
    const rank = parseInt(square[1], 10) - 1;
    return { row: 7 - rank, col: file };
  }

  _coordsToSquare(row, col) {
    return `${String.fromCharCode(97 + col)}${8 - row}`;
  }

  _squareColor(square) {
    const { row, col } = this._squareToCoords(square);
    return (row + col) % 2 === 0 ? "light" : "dark";
  }

  _opponent(color) {
    return color === "w" ? "b" : "w";
  }

  _makeMove(move) {
    const state = {
      move: { ...move },
      captured: move.captured ? { ...move.captured } : null,
      castling: {
        w: { ...this.castling.w },
        b: { ...this.castling.b },
      },
      enPassant: this.enPassant,
      halfMoveClock: this.halfMoveClock,
      fullMoveNumber: this.fullMoveNumber,
      lastMove: this.lastMove ? { ...this.lastMove } : null,
    };

    const from = this._squareToCoords(move.from);
    const to = this._squareToCoords(move.to);
    const piece = this.boardState[from.row][from.col];

    this.boardState[from.row][from.col] = null;

    let capturedPiece = move.captured;
    if (move.flags.enPassant) {
      const capRow = move.color === "w" ? to.row + 1 : to.row - 1;
      capturedPiece = this.boardState[capRow][to.col];
      this.boardState[capRow][to.col] = null;
    }

    if (move.flags.castleKing) {
      const rookFrom = this._squareToCoords(move.color === "w" ? "h1" : "h8");
      const rookTo = this._squareToCoords(move.color === "w" ? "f1" : "f8");
      const rook = this.boardState[rookFrom.row][rookFrom.col];
      this.boardState[rookFrom.row][rookFrom.col] = null;
      this.boardState[rookTo.row][rookTo.col] = rook;
      if (rook) rook.square = this._coordsToSquare(rookTo.row, rookTo.col);
      state.rookMove = { from: rookFrom, to: rookTo };
    } else if (move.flags.castleQueen) {
      const rookFrom = this._squareToCoords(move.color === "w" ? "a1" : "a8");
      const rookTo = this._squareToCoords(move.color === "w" ? "d1" : "d8");
      const rook = this.boardState[rookFrom.row][rookFrom.col];
      this.boardState[rookFrom.row][rookFrom.col] = null;
      this.boardState[rookTo.row][rookTo.col] = rook;
      if (rook) rook.square = this._coordsToSquare(rookTo.row, rookTo.col);
      state.rookMove = { from: rookFrom, to: rookTo };
    }

    this.boardState[to.row][to.col] = piece;
    piece.square = move.to;

    if (move.promotion) {
      state.promotedFrom = piece.type;
      piece.type = move.promotion;
    }

    if (move.captured || move.flags.enPassant) {
      this.halfMoveClock = 0;
    } else if (piece.type === "p") {
      this.halfMoveClock = 0;
    } else {
      this.halfMoveClock += 1;
    }

    if (move.flags.doublePawn) {
      const offset = move.color === "w" ? -1 : 1;
      this.enPassant = this._coordsToSquare(to.row + offset, to.col);
    } else {
      this.enPassant = null;
    }

    if (piece.type === "k") {
      this.castling[move.color].kingside = false;
      this.castling[move.color].queenside = false;
    }

    if (piece.type === "r") {
      if (move.from === "a1") this.castling.w.queenside = false;
      if (move.from === "h1") this.castling.w.kingside = false;
      if (move.from === "a8") this.castling.b.queenside = false;
      if (move.from === "h8") this.castling.b.kingside = false;
    }

    if (capturedPiece) {
      if (capturedPiece.square === "a1") this.castling.w.queenside = false;
      if (capturedPiece.square === "h1") this.castling.w.kingside = false;
      if (capturedPiece.square === "a8") this.castling.b.queenside = false;
      if (capturedPiece.square === "h8") this.castling.b.kingside = false;
    }

    if (move.color === "b") {
      this.fullMoveNumber += 1;
    }

    this.turnColor = this._opponent(move.color);
    this.lastMove = { from: move.from, to: move.to };

    state.captured = capturedPiece ? { ...capturedPiece } : null;

    return state;
  }

  _undoMove(state) {
    const move = state.move;
    const from = this._squareToCoords(move.from);
    const to = this._squareToCoords(move.to);
    const piece = this.boardState[to.row][to.col];

    this.turnColor = move.color;

    this.boardState[to.row][to.col] = null;
    this.boardState[from.row][from.col] = piece;
    piece.square = move.from;

    if (state.promotedFrom) {
      piece.type = state.promotedFrom;
    }

    if (move.flags.enPassant && state.captured) {
      const capRow = move.color === "w" ? to.row + 1 : to.row - 1;
      this.boardState[capRow][to.col] = state.captured;
    } else if (state.captured) {
      const { row, col } = this._squareToCoords(state.captured.square);
      this.boardState[row][col] = state.captured;
    }

    if (state.rookMove) {
      const rook = this.boardState[state.rookMove.to.row][state.rookMove.to.col];
      this.boardState[state.rookMove.to.row][state.rookMove.to.col] = null;
      this.boardState[state.rookMove.from.row][state.rookMove.from.col] = rook;
      if (rook) rook.square = this._coordsToSquare(state.rookMove.from.row, state.rookMove.from.col);
    }

    this.castling = {
      w: { ...state.castling.w },
      b: { ...state.castling.b },
    };
    this.enPassant = state.enPassant;
    this.halfMoveClock = state.halfMoveClock;
    this.fullMoveNumber = state.fullMoveNumber;
    this.lastMove = state.lastMove;
  }
  _generateLegalMoves(color, filterSquare = null) {
    const moves = [];
    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const piece = this.boardState[row][col];
        if (!piece || piece.color !== color) continue;
        if (filterSquare && (filterSquare.row !== row || filterSquare.col !== col)) continue;
        this._generatePieceMoves(piece, row, col, moves);
      }
    }
    const legal = [];
    for (const move of moves) {
      const state = this._makeMove(move);
      const inCheck = this.inCheck(move.color);
      this._undoMove(state);
      if (!inCheck) {
        legal.push(move);
      }
    }
    return legal;
  }

  _generatePieceMoves(piece, row, col, moves) {
    switch (piece.type) {
      case "p":
        this._generatePawnMoves(piece, row, col, moves);
        break;
      case "n":
        this._generateKnightMoves(piece, row, col, moves);
        break;
      case "b":
        this._generateSlidingMoves(piece, row, col, moves, [
          { r: 1, c: 1 },
          { r: 1, c: -1 },
          { r: -1, c: 1 },
          { r: -1, c: -1 },
        ]);
        break;
      case "r":
        this._generateSlidingMoves(piece, row, col, moves, [
          { r: 1, c: 0 },
          { r: -1, c: 0 },
          { r: 0, c: 1 },
          { r: 0, c: -1 },
        ]);
        break;
      case "q":
        this._generateSlidingMoves(piece, row, col, moves, [
          { r: 1, c: 0 },
          { r: -1, c: 0 },
          { r: 0, c: 1 },
          { r: 0, c: -1 },
          { r: 1, c: 1 },
          { r: 1, c: -1 },
          { r: -1, c: 1 },
          { r: -1, c: -1 },
        ]);
        break;
      case "k":
        this._generateKingMoves(piece, row, col, moves);
        break;
      default:
        break;
    }
  }

  _generatePawnMoves(piece, row, col, moves) {
    const direction = piece.color === "w" ? -1 : 1;
    const startRow = piece.color === "w" ? 6 : 1;
    const oneStepRow = row + direction;
    if (this._inBounds(oneStepRow, col) && !this.boardState[oneStepRow][col]) {
      this._addPawnMove(piece, row, col, oneStepRow, col, false, false, moves);
      const twoStepRow = row + direction * 2;
      if (row === startRow && !this.boardState[twoStepRow][col]) {
        this._addPawnMove(piece, row, col, twoStepRow, col, false, true, moves);
      }
    }

    for (const deltaCol of [-1, 1]) {
      const targetCol = col + deltaCol;
      const targetRow = row + direction;
      if (!this._inBounds(targetRow, targetCol)) continue;
      const targetPiece = this.boardState[targetRow][targetCol];
      if (targetPiece && targetPiece.color !== piece.color) {
        this._addPawnMove(piece, row, col, targetRow, targetCol, true, false, moves, targetPiece);
      }
    }

    if (this.enPassant) {
      const { row: epRow, col: epCol } = this._squareToCoords(this.enPassant);
      if (epRow === row + direction && Math.abs(epCol - col) === 1) {
        const capturedRow = row;
        const capturedPiece = this.boardState[capturedRow][epCol];
        if (capturedPiece && capturedPiece.type === "p" && capturedPiece.color !== piece.color) {
          const move = this._buildMove(piece, row, col, epRow, epCol, {
            capture: true,
            enPassant: true,
          });
          move.captured = { ...capturedPiece };
          moves.push(move);
        }
      }
    }
  }

  _addPawnMove(piece, fromRow, fromCol, toRow, toCol, isCapture, isDouble, moves, capturedPiece = null) {
    const promotionRank = piece.color === "w" ? 0 : 7;
    const move = this._buildMove(piece, fromRow, fromCol, toRow, toCol, {
      capture: !!isCapture,
      doublePawn: !!isDouble,
      enPassant: false,
    });
    if (capturedPiece) {
      move.captured = { ...capturedPiece };
    }
    if (toRow === promotionRank) {
      move.promotion = "q";
    }
    moves.push(move);
  }

  _generateKnightMoves(piece, row, col, moves) {
    const jumps = [
      { r: -2, c: -1 },
      { r: -2, c: 1 },
      { r: -1, c: -2 },
      { r: -1, c: 2 },
      { r: 1, c: -2 },
      { r: 1, c: 2 },
      { r: 2, c: -1 },
      { r: 2, c: 1 },
    ];
    for (const jump of jumps) {
      const targetRow = row + jump.r;
      const targetCol = col + jump.c;
      if (!this._inBounds(targetRow, targetCol)) continue;
      const occupant = this.boardState[targetRow][targetCol];
      if (!occupant || occupant.color !== piece.color) {
        const move = this._buildMove(piece, row, col, targetRow, targetCol, {
          capture: !!occupant,
        });
        if (occupant) move.captured = { ...occupant };
        moves.push(move);
      }
    }
  }

  _generateSlidingMoves(piece, row, col, moves, directions) {
    for (const direction of directions) {
      let targetRow = row + direction.r;
      let targetCol = col + direction.c;
      while (this._inBounds(targetRow, targetCol)) {
        const occupant = this.boardState[targetRow][targetCol];
        if (!occupant) {
          moves.push(
            this._buildMove(piece, row, col, targetRow, targetCol, {
              capture: false,
            })
          );
        } else {
          if (occupant.color !== piece.color) {
            const move = this._buildMove(piece, row, col, targetRow, targetCol, {
              capture: true,
            });
            move.captured = { ...occupant };
            moves.push(move);
          }
          break;
        }
        targetRow += direction.r;
        targetCol += direction.c;
      }
    }
  }

  _generateKingMoves(piece, row, col, moves) {
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const targetRow = row + dr;
        const targetCol = col + dc;
        if (!this._inBounds(targetRow, targetCol)) continue;
        const occupant = this.boardState[targetRow][targetCol];
        if (!occupant || occupant.color !== piece.color) {
          const move = this._buildMove(piece, row, col, targetRow, targetCol, {
            capture: !!occupant,
          });
          if (occupant) move.captured = { ...occupant };
          moves.push(move);
        }
      }
    }

    if (!this.inCheck(piece.color)) {
      if (this.castling[piece.color].kingside && this._canCastle(piece.color, "kingside")) {
        const toCol = col + 2;
        moves.push(
          this._buildMove(piece, row, col, row, toCol, {
            castleKing: true,
          })
        );
      }
      if (this.castling[piece.color].queenside && this._canCastle(piece.color, "queenside")) {
        const toCol = col - 2;
        moves.push(
          this._buildMove(piece, row, col, row, toCol, {
            castleQueen: true,
          })
        );
      }
    }
  }

  _canCastle(color, side) {
    const row = color === "w" ? 7 : 0;
    if (side === "kingside") {
      if (this.boardState[row][5] || this.boardState[row][6]) return false;
      if (this._isSquareAttacked(row, 4, this._opponent(color))) return false;
      if (this._isSquareAttacked(row, 5, this._opponent(color))) return false;
      if (this._isSquareAttacked(row, 6, this._opponent(color))) return false;
      return true;
    }
    if (side === "queenside") {
      if (this.boardState[row][1] || this.boardState[row][2] || this.boardState[row][3]) return false;
      if (this._isSquareAttacked(row, 4, this._opponent(color))) return false;
      if (this._isSquareAttacked(row, 3, this._opponent(color))) return false;
      if (this._isSquareAttacked(row, 2, this._opponent(color))) return false;
      return true;
    }
    return false;
  }

  _buildMove(piece, fromRow, fromCol, toRow, toCol, flags = {}) {
    const move = {
      color: piece.color,
      piece: piece.type,
      from: this._coordsToSquare(fromRow, fromCol),
      to: this._coordsToSquare(toRow, toCol),
      captured: null,
      promotion: null,
      flags: {
        capture: false,
        doublePawn: false,
        enPassant: false,
        castleKing: false,
        castleQueen: false,
        ...flags,
      },
    };
    return move;
  }

  _inBounds(row, col) {
    return row >= 0 && row < 8 && col >= 0 && col < 8;
  }

  _findKing(color) {
    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const piece = this.boardState[row][col];
        if (piece && piece.type === "k" && piece.color === color) {
          return { row, col };
        }
      }
    }
    return null;
  }
  _isSquareAttacked(row, col, byColor) {
    const pawnDirection = byColor === "w" ? -1 : 1;
    const pawnRow = row + pawnDirection;
    if (this._inBounds(pawnRow, col - 1)) {
      const piece = this.boardState[pawnRow][col - 1];
      if (piece && piece.type === "p" && piece.color === byColor) return true;
    }
    if (this._inBounds(pawnRow, col + 1)) {
      const piece = this.boardState[pawnRow][col + 1];
      if (piece && piece.type === "p" && piece.color === byColor) return true;
    }

    const knightJumps = [
      { r: -2, c: -1 },
      { r: -2, c: 1 },
      { r: -1, c: -2 },
      { r: -1, c: 2 },
      { r: 1, c: -2 },
      { r: 1, c: 2 },
      { r: 2, c: -1 },
      { r: 2, c: 1 },
    ];
    for (const jump of knightJumps) {
      const targetRow = row + jump.r;
      const targetCol = col + jump.c;
      if (!this._inBounds(targetRow, targetCol)) continue;
      const piece = this.boardState[targetRow][targetCol];
      if (piece && piece.type === "n" && piece.color === byColor) return true;
    }

    const directions = [
      { r: 1, c: 0 },
      { r: -1, c: 0 },
      { r: 0, c: 1 },
      { r: 0, c: -1 },
    ];
    for (const dir of directions) {
      let targetRow = row + dir.r;
      let targetCol = col + dir.c;
      while (this._inBounds(targetRow, targetCol)) {
        const piece = this.boardState[targetRow][targetCol];
        if (piece) {
          if (piece.color === byColor && (piece.type === "r" || piece.type === "q")) return true;
          break;
        }
        targetRow += dir.r;
        targetCol += dir.c;
      }
    }

    const diagonals = [
      { r: 1, c: 1 },
      { r: 1, c: -1 },
      { r: -1, c: 1 },
      { r: -1, c: -1 },
    ];
    for (const diag of diagonals) {
      let targetRow = row + diag.r;
      let targetCol = col + diag.c;
      while (this._inBounds(targetRow, targetCol)) {
        const piece = this.boardState[targetRow][targetCol];
        if (piece) {
          if (piece.color === byColor && (piece.type === "b" || piece.type === "q")) return true;
          break;
        }
        targetRow += diag.r;
        targetCol += diag.c;
      }
    }

    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const targetRow = row + dr;
        const targetCol = col + dc;
        if (!this._inBounds(targetRow, targetCol)) continue;
        const piece = this.boardState[targetRow][targetCol];
        if (piece && piece.type === "k" && piece.color === byColor) return true;
      }
    }

    return false;
  }

  _describeMove(move) {
    if (move.flags.castleKing) return "O-O";
    if (move.flags.castleQueen) return "O-O-O";
    const pieceNames = { p: "", n: "N", b: "B", r: "R", q: "Q", k: "K" };
    const capture = move.flags.capture || move.flags.enPassant;
    let prefix = pieceNames[move.piece] || "";
    if (!prefix && capture) {
      prefix = move.from[0];
    }
    let notation = `${prefix}${capture ? "x" : ""}${move.to}`;
    if (!prefix && !capture) {
      notation = move.to;
    }
    if (move.promotion) {
      notation += `=${pieceNames[move.promotion] || "Q"}`;
    }
    if (this.inCheck(this.turn())) {
      if (this.inCheckmate()) {
        notation += "#";
      } else {
        notation += "+";
      }
    }
    return notation;
  }

  _recordPosition() {
    const key = this._positionKey();
    const count = this.positionCounts.get(key) || 0;
    this.positionCounts.set(key, count + 1);
  }

  _positionKey() {
    const rows = this.boardState
      .map((row) =>
        row
          .map((piece) => {
            if (!piece) return "1";
            const symbol = piece.type;
            return piece.color === "w" ? symbol.toUpperCase() : symbol.toLowerCase();
          })
          .join("")
      )
      .join("/");
    const castling = [
      this.castling.w.kingside ? "K" : "",
      this.castling.w.queenside ? "Q" : "",
      this.castling.b.kingside ? "k" : "",
      this.castling.b.queenside ? "q" : "",
    ]
      .join("")
      .replace(/^$/, "-");
    return `${rows} ${this.turnColor} ${castling} ${this.enPassant || "-"}`;
  }

  applyTemporaryMove(move) {
    return this._makeMove(move);
  }

  revertTemporaryMove(state) {
    this._undoMove(state);
  }

  _cloneStateEntry(entry) {
    const clone = {
      move: { ...entry.move },
      captured: entry.captured ? { ...entry.captured } : null,
      castling: {
        w: { ...entry.castling.w },
        b: { ...entry.castling.b },
      },
      enPassant: entry.enPassant,
      halfMoveClock: entry.halfMoveClock,
      fullMoveNumber: entry.fullMoveNumber,
      lastMove: entry.lastMove ? { ...entry.lastMove } : null,
    };
    if (entry.rookMove) {
      clone.rookMove = {
        from: { ...entry.rookMove.from },
        to: { ...entry.rookMove.to },
      };
    }
    if (entry.promotedFrom) clone.promotedFrom = entry.promotedFrom;
    return clone;
  }
}
const game = new ChessGame();
const boardElement = document.querySelector("#board");
const filesLabel = document.querySelector(".board-labels .files");
const ranksLabel = document.querySelector(".board-labels .ranks");
const statusMessage = document.querySelector("#statusMessage");
const turnMessage = document.querySelector("#turnMessage");
const moveList = document.querySelector("#moveList");
const newGameButton = document.querySelector("#newGame");
const playerSideSelect = document.querySelector("#playerSide");
const aiToggle = document.querySelector("#aiToggle");
const depthSlider = document.querySelector("#depth");
const depthValue = document.querySelector("#depthValue");

let selectedSquare = null;
let legalMoves = [];
let humanColor = "white";
let aiEnabled = true;
let thinking = false;

function initBoard() {
  renderBoard();
  updateLabels();
  updateStatus();
  updateMoveList();
  depthValue.textContent = `Level ${depthSlider.value}`;
}

function boardOrientation() {
  return humanColor;
}

function renderBoard() {
  const orientation = boardOrientation();
  const ranks = orientation === "white" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const files = orientation === "white" ? [...FILES] : [...FILES].reverse();
  const lastMove = game.getLastMove();
  boardElement.innerHTML = "";

  for (const rank of ranks) {
    for (const file of files) {
      const square = `${file}${rank}`;
      const piece = game.get(square);
      const squareButton = document.createElement("button");
      squareButton.type = "button";
      squareButton.dataset.square = square;
      squareButton.classList.add("square");
      const fileIndex = FILES.indexOf(file);
      const rankIndex = rank - 1;
      const isLight = (fileIndex + rankIndex) % 2 === 0;
      squareButton.classList.add(isLight ? "light" : "dark");
      squareButton.setAttribute("role", "gridcell");
      squareButton.setAttribute("aria-label", buildSquareLabel(square, piece));

      if (piece) {
        const key = `${piece.color}${piece.type}`;
        squareButton.textContent = PIECE_UNICODE[key] || "";
      }

      if (selectedSquare === square) {
        squareButton.classList.add("selected");
      }

      if (lastMove && (lastMove.from === square || lastMove.to === square)) {
        squareButton.classList.add("last-move");
      }

      const legal = legalMoves.find((move) => move.to === square);
      if (legal) {
        squareButton.classList.add("valid-move");
        if (legal.flags.capture || legal.flags.enPassant) {
          squareButton.classList.add("capture");
        }
      }

      squareButton.addEventListener("click", () => handleSquareClick(square));
      boardElement.append(squareButton);
    }
  }
}

function buildSquareLabel(square, piece) {
  if (!piece) return `${square}`;
  const color = piece.color === "w" ? "white" : "black";
  const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
  return `${color} ${names[piece.type]} on ${square}`;
}

function updateLabels() {
  const orientation = boardOrientation();
  const files = orientation === "white" ? [...FILES] : [...FILES].reverse();
  const ranks = orientation === "white" ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  filesLabel.innerHTML = files.map((f) => `<span>${f}</span>`).join("");
  ranksLabel.innerHTML = ranks.map((r) => `<span>${r}</span>`).join("");
}

function handleSquareClick(square) {
  if (thinking) return;
  if (game.gameOver()) return;
  const turnColor = game.turn() === "w" ? "white" : "black";
  if (aiEnabled && turnColor !== humanColor) {
    return;
  }

  if (selectedSquare === square) {
    selectedSquare = null;
    legalMoves = [];
    renderBoard();
    return;
  }

  const piece = game.get(square);
  const isOwnPiece = piece && (piece.color === "w" ? "white" : "black") === turnColor;
  if (selectedSquare && legalMoves.some((move) => move.to === square)) {
    const move = legalMoves.find((m) => m.to === square);
    const promotion = move && move.promotion ? move.promotion : undefined;
    const played = game.move({ from: selectedSquare, to: square, promotion });
    selectedSquare = null;
    legalMoves = [];
    renderBoard();
    updateStatus();
    updateMoveList();
    if (played && aiEnabled) {
      window.setTimeout(() => runComputerTurn(), 150);
    }
    return;
  }

  if (isOwnPiece) {
    selectedSquare = square;
    legalMoves = game.moves({ square, verbose: true });
  } else {
    selectedSquare = null;
    legalMoves = [];
  }

  renderBoard();
}

function updateStatus(messageOverride) {
  if (messageOverride) {
    statusMessage.textContent = messageOverride;
    turnMessage.textContent = "Please wait";
    return;
  }
  const turnColor = game.turn() === "w" ? "White" : "Black";
  if (game.inCheckmate()) {
    statusMessage.textContent = `${turnColor} is checkmated. ${turnColor === "White" ? "Black" : "White"} wins!`;
    turnMessage.textContent = "Game over";
    return;
  }
  if (game.inDraw()) {
    if (game.inStalemate()) {
      statusMessage.textContent = "Stalemate. The game is drawn.";
    } else if (game.fiftyMoveRule()) {
      statusMessage.textContent = "Draw by the fifty-move rule.";
    } else if (game.threefoldRepetition()) {
      statusMessage.textContent = "Draw by threefold repetition.";
    } else if (game.insufficientMaterial()) {
      statusMessage.textContent = "Draw due to insufficient mating material.";
    } else {
      statusMessage.textContent = "Draw.";
    }
    turnMessage.textContent = "Game over";
    return;
  }
  if (game.inCheck()) {
    statusMessage.textContent = `${turnColor} to move (in check).`;
  } else {
    statusMessage.textContent = `${turnColor} to move.`;
  }
  const moveNumber = game.fullMoveNumber;
  turnMessage.textContent = `Move ${moveNumber}`;
}

function updateMoveList() {
  const history = game.history();
  moveList.innerHTML = "";
  for (let i = 0; i < history.length; i += 2) {
    const turn = Math.floor(i / 2) + 1;
    const whiteMove = history[i] || "";
    const blackMove = history[i + 1] || "";
    const li = document.createElement("li");
    li.textContent = `${turn}. ${whiteMove}${blackMove ? ` ${blackMove}` : ""}`;
    moveList.append(li);
  }
}

function startNewGame() {
  game.reset();
  selectedSquare = null;
  legalMoves = [];
  if (aiEnabled && humanColor === "black") {
    renderBoard();
    updateLabels();
    updateMoveList();
    updateStatus("Computer thinking...");
    window.setTimeout(() => runComputerTurn(true), 200);
  } else {
    renderBoard();
    updateLabels();
    updateMoveList();
    updateStatus();
  }
}

newGameButton.addEventListener("click", startNewGame);
aiToggle.addEventListener("change", () => {
  aiEnabled = aiToggle.checked;
  startNewGame();
});
playerSideSelect.addEventListener("change", () => {
  humanColor = playerSideSelect.value;
  updateLabels();
  startNewGame();
});
depthSlider.addEventListener("input", () => {
  depthValue.textContent = `Level ${depthSlider.value}`;
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    selectedSquare = null;
    legalMoves = [];
    renderBoard();
  }
});

function runComputerTurn(skipStatusUpdate = false) {
  if (!aiEnabled) return;
  const aiColor = humanColor === "white" ? "black" : "white";
  const turnColor = game.turn() === "w" ? "white" : "black";
  if (turnColor !== aiColor) return;
  if (game.gameOver()) return;

  thinking = true;
  if (!skipStatusUpdate) {
    updateStatus("Computer thinking...");
  }
  const depth = Number(depthSlider.value);
  const bestMove = computeBestMove(game, depth, aiColor === "white" ? "w" : "b");
  if (bestMove) {
    game.move(bestMove);
  }
  thinking = false;
  selectedSquare = null;
  legalMoves = [];
  renderBoard();
  updateStatus();
  updateMoveList();
}

const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function evaluateBoardPosition(currentGame, perspective) {
  const board = currentGame.board();
  let score = 0;
  for (const row of board) {
    for (const piece of row) {
      if (!piece) continue;
      const value = PIECE_VALUES[piece.type] || 0;
      score += piece.color === "w" ? value : -value;
    }
  }
  const currentTurn = currentGame.turn();
  const mobility = currentGame.moves({ verbose: true }).length;
  score += (currentTurn === "w" ? 1 : -1) * mobility;
  if (currentGame.inCheckmate()) {
    score = currentTurn === "w" ? -Infinity : Infinity;
  }
  if (perspective === "b") {
    score = -score;
  }
  return score;
}

function computeBestMove(currentGame, depth, aiColor) {
  const moves = currentGame.moves({ verbose: true });
  let bestScore = -Infinity;
  let bestMove = null;
  let alpha = -Infinity;
  let beta = Infinity;
  for (const move of moves) {
    const state = currentGame.applyTemporaryMove(move);
    const score = minimax(currentGame, depth - 1, alpha, beta, false, aiColor);
    currentGame.revertTemporaryMove(state);
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
    alpha = Math.max(alpha, score);
    if (beta <= alpha) {
      break;
    }
  }
  return bestMove;
}

function minimax(currentGame, depth, alpha, beta, isMaximizing, perspective) {
  if (depth === 0 || currentGame.gameOver()) {
    return evaluateBoardPosition(currentGame, perspective);
  }
  const moves = currentGame.moves({ verbose: true });
  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const move of moves) {
      const state = currentGame.applyTemporaryMove(move);
      const evalScore = minimax(currentGame, depth - 1, alpha, beta, false, perspective);
      currentGame.revertTemporaryMove(state);
      maxEval = Math.max(maxEval, evalScore);
      alpha = Math.max(alpha, evalScore);
      if (beta <= alpha) break;
    }
    return maxEval;
  }
  let minEval = Infinity;
  for (const move of moves) {
    const state = currentGame.applyTemporaryMove(move);
    const evalScore = minimax(currentGame, depth - 1, alpha, beta, true, perspective);
    currentGame.revertTemporaryMove(state);
    minEval = Math.min(minEval, evalScore);
    beta = Math.min(beta, evalScore);
    if (beta <= alpha) break;
  }
  return minEval;
}

initBoard();

if (aiEnabled && humanColor === "black") {
  updateStatus("Computer thinking...");
  window.setTimeout(() => runComputerTurn(true), 200);
}
