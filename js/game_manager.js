function GameManager(size, targetTile, tilesToAdd, InputManager, Actuator, ScoreManager) {
  this.size         = size; // Size of the grid
  this.inputManager = new InputManager;
  this.scoreManager = new ScoreManager;
  this.actuator     = new Actuator;

  this.startTiles   = tilesToAdd;
  this.targetTile = targetTile;
  this.tilesToAdd = tilesToAdd;

  // Games started so far: a callback can tell it belongs to an older game
  this.games = 0;
  this.busy  = false; // Set while a firework or a shake-up is playing

  this.inputManager.on("move", this.move.bind(this));
  this.inputManager.on("restart", this.restart.bind(this));
  this.inputManager.on("keepPlaying", this.keepPlaying.bind(this));

  this.setup();
}

// Restart the game
GameManager.prototype.restart = function () {
  this.actuator.continue();
  this.setup();
};

// Keep playing after winning
GameManager.prototype.keepPlaying = function () {
  this.keepPlaying = true;
  this.actuator.continue();
};

GameManager.prototype.isGameTerminated = function () {
  if (this.over || (this.won && !this.keepPlaying)) {
    return true;
  } else {
    return false;
  }
};

// Set up the game
GameManager.prototype.setup = function () {
  this.grid        = new Grid(this.size);

  this.score       = 0;
  this.over        = false;
  this.won         = false;
  this.keepPlaying = false;
  this.busy        = false;
  this.games++;

  // Add the initial tiles
  this.addStartTiles();

  // Update the actuator
  this.actuate();
};

// Set up the initial tiles to start the game with
GameManager.prototype.addStartTiles = function () {
  for (var i = 0; i < this.startTiles; i++) {
    this.addRandomTile();
  }
};

// Adds a tile in a random position
GameManager.prototype.addRandomTile = function () {
  if (this.grid.cellsAvailable()) {
    var value = Math.random() < 0.9 ? 2 : 4;
    var tile = new Tile(this.grid.randomAvailableCell(), value);

    this.grid.insertTile(tile);
    return true;
  } else {
    return false;
  }
};

// Sends the updated grid to the actuator
GameManager.prototype.actuate = function () {
  if (this.scoreManager.get() < this.score) {
    this.scoreManager.set(this.score);
  }

  this.actuator.actuate(this.grid, {
    score:      this.score,
    over:       this.over,
    won:        this.won,
    bestScore:  this.scoreManager.get(),
    terminated: this.isGameTerminated()
  });

};

// Save all tile positions and remove merger info
GameManager.prototype.prepareTiles = function () {
  this.grid.eachCell(function (x, y, tile) {
    if (tile) {
      tile.mergedFrom = null;
      tile.savePosition();
    }
  });
};

// Move a tile and its representation
GameManager.prototype.moveTile = function (tile, cell) {
  this.grid.cells[tile.x][tile.y] = null;
  this.grid.cells[cell.x][cell.y] = tile;
  tile.updatePosition(cell);
};

// Move tiles on the grid in the specified direction
GameManager.prototype.move = function (direction) {
  // 0: up, 1: right, 2:down, 3: left
  var self = this;

  // Don't do anything if the game is over, or a firework or shake-up is playing
  if (this.isGameTerminated() || this.busy) return;

  var cell, tile;

  var vector     = this.getVector(direction);
  var traversals = this.buildTraversals(vector);
  var moved      = false;
  var reached    = []; // The tiles that reached the target with this move

  // Save the current tile positions and remove merger information
  this.prepareTiles();

  // Traverse the grid in the right direction and move tiles
  traversals.x.forEach(function (x) {
    traversals.y.forEach(function (y) {
      cell = { x: x, y: y };
      tile = self.grid.cellContent(cell);

      if (tile) {
        var positions = self.findFarthestPosition(cell, vector);
        var next      = self.grid.cellContent(positions.next);

        // Only one merger per row traversal?
        if (next && next.value === tile.value && !next.mergedFrom) {
          var merged = new Tile(positions.next, tile.value * 2);
          merged.mergedFrom = [tile, next];

          self.grid.insertTile(merged);
          self.grid.removeTile(tile);

          // Converge the two tiles' positions
          tile.updatePosition(positions.next);

          // Update the score
          self.score += merged.value;

          // The mighty targetTile tile
          if (merged.value === self.targetTile) reached.push(merged);
        } else {
          self.moveTile(tile, positions.farthest);
        }

        if (!self.positionsEqual(cell, tile)) {
          moved = true; // The tile moved from its original cell!
        }
      }
    });
  });

  if (moved) {
    if (reached.length) {
      this.startSwitch(reached[0]);
      return;
    }

    for (var i = 0; i < this.tilesToAdd; ++i) {
      if (!this.addRandomTile()) {
        break;
      }
    }
    

    if (!this.movesAvailable()) {
      this.startShakeup(); // No move is left: the board is shaken up instead
      return;
    }

    this.actuate();
  }
};

// The target tile has been reached: a firework goes off, then the board is
// switched. The move gets no regular new tiles, a single one is rolled once
// the board is switched.
GameManager.prototype.startSwitch = function (tile) {
  var self  = this;
  var games = this.games;

  this.busy = true; // Moves are ignored until the board is switched
  this.actuate();

  this.actuator.celebrate(tile, function () {
    if (games !== self.games) return; // The game was restarted meanwhile

    self.busy = false;
    self.switchBoard();
  });
};

// Switches the board: every tile takes the value of the next lower one on
// the board, so that the tiles with the lowest value vanish. A single new
// tile is rolled afterwards.
GameManager.prototype.switchBoard = function () {
  var values = this.tileValues();
  var self   = this;

  this.grid.eachCell(function (x, y, tile) {
    if (!tile) return;

    var rank = values.indexOf(tile.value);

    if (rank === values.length - 1) {
      self.grid.removeTile(tile);
    } else {
      // Pops in with its new value, instead of sliding from an earlier position
      tile.value            = values[rank + 1];
      tile.mergedFrom       = [];
      tile.previousPosition = null;
    }
  });

  this.addRandomTile();
  this.actuate();
};

// The tiles on the board
GameManager.prototype.tilesOnBoard = function () {
  var tiles = [];

  this.grid.eachCell(function (x, y, tile) {
    if (tile) tiles.push(tile);
  });

  return tiles;
};

// The tile values on the board, from the highest to the lowest
GameManager.prototype.tileValues = function () {
  var values = [];

  this.tilesOnBoard().forEach(function (tile) {
    if (values.indexOf(tile.value) === -1) values.push(tile.value);
  });

  return values.sort(function (a, b) { return b - a; });
};

// No move is left: a random fifth of the tiles is removed, the others are
// shuffled around the board, and the game goes on.
GameManager.prototype.startShakeup = function () {
  var self  = this;
  var games = this.games;

  this.busy = true; // Moves are ignored until the board is shaken up

  // The board is rendered in the next frame, without the removed tiles.
  // vanish() then adds them back on top, for their fade-out.
  this.actuate();
  this.actuator.vanish(this.removeRandomTiles(0.2), function () {
    if (games !== self.games) return; // The game was restarted meanwhile

    self.shuffleTiles();
    self.actuate();

    self.actuator.shake(function () {
      if (games !== self.games) return;

      self.busy = false;
    });
  });
};

// Removes a random share of the tiles from the board, and returns them
GameManager.prototype.removeRandomTiles = function (share) {
  var tiles   = this.shuffle(this.tilesOnBoard());
  var removed = tiles.slice(0, Math.max(1, Math.round(tiles.length * share)));
  var self    = this;

  removed.forEach(function (tile) {
    self.grid.removeTile(tile);
  });

  return removed;
};

// Moves the tiles on the board to random cells
GameManager.prototype.shuffleTiles = function () {
  var tiles = this.tilesOnBoard();
  var cells = [];
  var self  = this;

  // Their saved positions make the actuator slide the tiles to their new cells
  this.prepareTiles();

  this.grid.eachCell(function (x, y) {
    cells.push({ x: x, y: y });
  });
  this.shuffle(cells);

  tiles.forEach(function (tile) {
    self.grid.removeTile(tile);
  });
  tiles.forEach(function (tile, index) {
    tile.updatePosition(cells[index]);
    self.grid.insertTile(tile);
  });
};

// Puts the items of the array in a random order
GameManager.prototype.shuffle = function (items) {
  for (var i = items.length - 1; i > 0; i--) {
    var j    = Math.floor(Math.random() * (i + 1));
    var item = items[i];
    items[i] = items[j];
    items[j] = item;
  }

  return items;
};

// Get the vector representing the chosen direction
GameManager.prototype.getVector = function (direction) {
  // Vectors representing tile movement
  var map = {
    0: { x: 0,  y: -1 }, // up
    1: { x: 1,  y: 0 },  // right
    2: { x: 0,  y: 1 },  // down
    3: { x: -1, y: 0 }   // left
  };

  return map[direction];
};

// Build a list of positions to traverse in the right order
GameManager.prototype.buildTraversals = function (vector) {
  var traversals = { x: [], y: [] };

  for (var pos = 0; pos < this.size; pos++) {
    traversals.x.push(pos);
    traversals.y.push(pos);
  }

  // Always traverse from the farthest cell in the chosen direction
  if (vector.x === 1) traversals.x = traversals.x.reverse();
  if (vector.y === 1) traversals.y = traversals.y.reverse();

  return traversals;
};

GameManager.prototype.findFarthestPosition = function (cell, vector) {
  var previous;

  // Progress towards the vector direction until an obstacle is found
  do {
    previous = cell;
    cell     = { x: previous.x + vector.x, y: previous.y + vector.y };
  } while (this.grid.withinBounds(cell) &&
           this.grid.cellAvailable(cell));

  return {
    farthest: previous,
    next: cell // Used to check if a merge is required
  };
};

GameManager.prototype.movesAvailable = function () {
  return this.grid.cellsAvailable() || this.tileMatchesAvailable();
};

// Check for available matches between tiles (more expensive check)
GameManager.prototype.tileMatchesAvailable = function () {
  var self = this;

  var tile;

  for (var x = 0; x < this.size; x++) {
    for (var y = 0; y < this.size; y++) {
      tile = this.grid.cellContent({ x: x, y: y });

      if (tile) {
        for (var direction = 0; direction < 4; direction++) {
          var vector = self.getVector(direction);
          var cell   = { x: x + vector.x, y: y + vector.y };

          var other  = self.grid.cellContent(cell);

          if (other && other.value === tile.value) {
            return true; // These two tiles can be merged
          }
        }
      }
    }
  }

  return false;
};

GameManager.prototype.positionsEqual = function (first, second) {
  return first.x === second.x && first.y === second.y;
};
