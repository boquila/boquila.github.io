// Enhance the native player only once its localized WebVTT track is available.
(() => {
  const player = document.querySelector(".assembly-player");
  const find = selector => player.querySelector(selector);
  const video = find("video");
  const captions = find("track");
  const panel = find(".assembly-panel");
  const overlay = find(".assembly-play");
  const toggle = find(".assembly-toggle");
  const seek = find("input");
  const steps = find(".assembly-jump select");
  const previous = steps.previousElementSibling;
  const next = steps.nextElementSibling;
  const guide = find(".assembly-step a");
  const number = n => String(n).padStart(2, "0");
  const stamp = t => Math.floor(t / 60) + ":" + number(Math.floor(t % 60));

  function enhance() {
    const cues = Array.from(captions.track.cues);
    if (!cues.length || cues.length !== steps.length) return;
    const duration = cues.at(-1).endTime;
    let active = -1;

    // Stack the steps in one grid cell to reserve space for the longest translation.
    const instructions = find(".assembly-instructions");
    const slides = cues.map((cue, i) => {
      const option = steps.options[i];
      const slide = document.createElement("div");
      const title = document.createElement("h2");
      const copy = document.createElement("p");
      title.textContent = option.text;
      copy.textContent = cue.text;
      slide.append(title, copy);
      instructions.append(slide);
      option.text = number(i + 1) + "  " + option.text;
      return slide;
    });
    video.setAttribute("aria-describedby", instructions.id);
    captions.track.mode = "hidden";
    seek.max = duration;
    function update() {
      const time = video.currentTime;
      const index = cues.findLastIndex(cue => cue.startTime <= time);
      if (index >= 0 && active !== index) {
        slides[active]?.classList.remove("current");
        slides[index].classList.add("current");
        active = index;
        steps.selectedIndex = index;
        previous.disabled = index === 0;
        next.disabled = index === cues.length - 1;
        find("bdi").textContent = number(index + 1) + " / " + cues.length;
        guide.hash = "page=" + steps.options[index].dataset.page;
      }
      seek.value = time;
      const elapsed = stamp(time) + " / " + stamp(duration);
      find(".assembly-time").textContent = elapsed;
      seek.setAttribute("aria-valuetext", elapsed);
    }

    function controls() {
      toggle.textContent = video.paused ? "▶" : "Ⅱ";
      toggle.setAttribute("aria-label", video.paused ? overlay.getAttribute("aria-label") : toggle.dataset.pause);
      overlay.hidden = !video.paused || video.currentTime > 0;
    }
    function play() {
      video.play().catch(controls);
    }
    function jump(index) {
      video.currentTime = cues[index].startTime;
      update();
      play();
    }

    find(".assembly-screen").onclick = toggle.onclick = () => video.paused ? play() : video.pause();
    find(".assembly-replay").onclick = () => jump(0);
    find(".assembly-scrub select").onchange = event => { video.playbackRate = Number(event.target.value); };
    previous.onclick = () => jump(active - 1);
    next.onclick = () => jump(active + 1);
    steps.onchange = () => jump(steps.selectedIndex);
    seek.oninput = () => {
      video.pause();
      video.currentTime = Number(seek.value);
      update();
      controls();
    };
    video.onplay = video.onpause = controls;
    video.ontimeupdate = captions.track.oncuechange = update;
    document.addEventListener("visibilitychange", () => { if (document.hidden) video.pause(); });
    update();
    controls();
    video.controls = false;
    player.classList.add("ready");
    panel.hidden = false;
  }

  if (captions.readyState === HTMLTrackElement.LOADED) enhance();
  else captions.addEventListener("load", enhance, { once: true });
})();
