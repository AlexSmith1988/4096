// A little firework: a burst of particles set off at a tile. It is shown when
// the target tile is reached, before the board is switched.

function Firework() {
  this.container = document.querySelector(".game-container");
  this.colors    = ["#f3d774", "#edc22e", "#f65e3b", "#f67c5f"];
  this.duration  = 850; // Milliseconds, for as long as the particles fly
}

// Explodes at the center of the given tile element. The callback runs once
// the firework is over.
Firework.prototype.explode = function (element, callback) {
  var center = this.center(element);
  var burst  = document.createElement("div");
  burst.className = "firework";
  burst.style.left = center.x + "px";
  burst.style.top  = center.y + "px";

  burst.appendChild(this.particle("firework-flash", 0, 0));

  for (var i = 0; i < 28; i++) {
    var angle    = Math.random() * 2 * Math.PI;
    var distance = center.size * (0.6 + Math.random() * 1.1);

    burst.appendChild(this.particle("firework-particle",
      Math.cos(angle) * distance, Math.sin(angle) * distance,
      this.colors[i % this.colors.length]));
  }

  this.container.appendChild(burst);

  // Over once every particle has faded out
  window.setTimeout(function () {
    if (burst.parentNode) burst.parentNode.removeChild(burst);
    callback();
  }, this.duration);
};

Firework.prototype.particle = function (className, dx, dy, color) {
  var particle = document.createElement("div");

  particle.className = className;
  particle.style.setProperty("--dx", Math.round(dx) + "px");
  particle.style.setProperty("--dy", Math.round(dy) + "px");
  particle.style.setProperty("--delay", Math.round(Math.random() * 150) + "ms");
  if (color) particle.style.background = color;

  return particle;
};

// Center of the element, relative to the game container. The center of the
// board is used when the element is missing.
Firework.prototype.center = function (element) {
  var tile  = (element || this.container).getBoundingClientRect();
  var board = this.container.getBoundingClientRect();

  return {
    x: tile.left - board.left + tile.width / 2,
    y: tile.top - board.top + tile.height / 2,
    size: tile.width
  };
};
