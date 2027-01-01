(() => {
  const demo = document.querySelector("#waylon-demo");
  if (!demo.showModal) return;

  const link = document.querySelector("#view-demo");
  const audio = demo.querySelector("audio");
  const playhead = demo.querySelector(".playhead");
  const error = demo.querySelector('[role="alert"]');
  link.setAttribute("aria-haspopup", "dialog");
  link.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    demo.showModal();
  });

  // Let pitch drop at quarter speed so the two short sweeps are easier to hear.
  audio.preservesPitch = false;
  for (const button of demo.querySelectorAll("[data-rate]")) {
    button.addEventListener("click", async () => {
      error.hidden = true;
      try {
        audio.playbackRate = Number(button.dataset.rate);
        audio.currentTime = 0;
        await audio.play();
      } catch (reason) {
        if (reason.name !== "AbortError") error.hidden = false;
      }
    });
  }

  function draw() {
    if (audio.paused) return;
    playhead.style.transform = "translateX(" + (audio.currentTime / audio.duration * 100) + "%)";
    requestAnimationFrame(draw);
  }
  audio.addEventListener("playing", draw);
  audio.addEventListener("pause", () => { playhead.style.transform = ""; });
  demo.addEventListener("close", () => audio.pause());
})();
