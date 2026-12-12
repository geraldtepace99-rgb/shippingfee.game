window.addEventListener("keydown", (e) => {
  if ([...LEFT_KEYS, ...RIGHT_KEYS, ...FIRE_KEYS].includes(e.key)) {
    e.preventDefault();
  }
  keys[e.key] = true;

  // Ignore auto-repeat so holding Space through a death doesn't restart the game.
  if (e.key === " " && !e.repeat && state !== STATE.PLAYING) {
    startGame();
  }
});
  init();
})();
