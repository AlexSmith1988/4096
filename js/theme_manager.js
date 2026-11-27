// Manages the theme toggle. The theme itself is picked before the page is
// painted, by the inline script in index.html, and kept in the data-theme
// attribute of the <html> element.

function ThemeManager() {
  this.key     = "4096theme";

  this.root   = document.documentElement;
  this.button = document.querySelector(".theme-button");

  this.render();

  this.button.addEventListener("click", this.toggle.bind(this));
}

ThemeManager.prototype.toggle = function (event) {
  event.preventDefault();

  var theme = this.next();

  this.root.setAttribute("data-theme", theme);

  try {
    window.localStorage.setItem(this.key, theme);
  } catch (error) {
    // Storage can be blocked (private mode): the choice still applies for now
  }

  this.render();
};

ThemeManager.prototype.next = function () {
  return this.current() === "dark" ? "light" : "dark";
};

ThemeManager.prototype.current = function () {
  return this.root.getAttribute("data-theme") === "dark" ? "dark" : "light";
};

// The button offers the theme that is not active yet
ThemeManager.prototype.render = function () {
  var next = this.next();

  this.button.textContent = next === "dark" ? "Dark theme" : "Light theme";
  this.button.setAttribute("aria-label", "Switch to " + next + " theme");
};
