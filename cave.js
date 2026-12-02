const stages = [...document.querySelectorAll(".cave-stage, .cave-final")];
const progress = document.querySelector("#cave-progress");
const journeyProgress = document.querySelector(".cave-progress");
const label = document.querySelector("#cave-progress-label");
const back = document.querySelector("#cave-back");
const next = document.querySelector("#cave-next");
const stageCount = stages.length - 1;
const areaPicker = document.querySelector(".cave-area-picker");
const areas = [...areaPicker.querySelectorAll("[data-area]")];
const scenes = [...document.querySelectorAll(".cave-scene")];
const light = document.querySelector("#cave-light");
const sound = document.querySelector("#cave-audio");
const audioStatus = document.querySelector("#cave-audio-status");
const reveal = document.querySelector("#cave-object-reveal");
const shadows = [...document.querySelectorAll("[data-object]")];
const discoveries = {
  vessel: "A clay vessel casts this shadow. The firelight projects the outline of its body and handles onto the wall.",
  horse: "A carved horse casts this shadow. As someone carries it past the fire, its outline moves across the wall.",
  bull: "A carved bull casts this shadow. Its horns look much larger on the wall when the carving moves closer to the fire.",
};
let spotlight = true;
let ambience;
let position = 0;

function showStage(index, moveFocus = false) {
  position = index;
  const reflection = index === stageCount;
  const completed = Math.min(index + 1, stageCount);

  stages.forEach((stage, stageIndex) => { stage.hidden = stageIndex !== index; });
  progress.value = completed;
  label.textContent = reflection ? "Journey complete" : `Stage ${completed} of ${stageCount}`;
  document.body.dataset.light = String(index);
  light.hidden = index >= 3;
  areas.forEach((area, areaIndex) => {
    if (areaIndex === index) area.setAttribute("aria-current", "step");
    else area.removeAttribute("aria-current");
  });
  setAmbienceLevel(index);
  back.hidden = index === 0;
  next.textContent = reflection ? "Start over" : index === stageCount - 1 ? "Final reflection" : "Next";

  if (moveFocus) {
    const heading = stages[index].querySelector("h2");
    heading.focus({ preventScroll: true });
    journeyProgress.scrollIntoView({ block: "start" });
  }
}

back.addEventListener("click", () => showStage(position - 1, true));
next.addEventListener("click", () => {
  if (position === stageCount) {
    reveal.textContent = "";
    shadows.forEach((shadow) => shadow.setAttribute("aria-pressed", "false"));
    for (const explanation of document.querySelectorAll(".cave-explanation")) explanation.open = false;
    showStage(0, true);
  } else {
    showStage(position + 1, true);
  }
});

function aimSpotlight(scene, x, y) {
  scene.style.setProperty("--beam-x", `${x}%`);
  scene.style.setProperty("--beam-y", `${y}%`);
}

for (const scene of scenes.slice(0, 3)) {
  scene.classList.add("cave-spotlit");
  scene.addEventListener("pointermove", (event) => {
    if (!spotlight) return;
    const { left, top, width, height } = scene.getBoundingClientRect();
    aimSpotlight(scene, 100 * (event.clientX - left) / width, 100 * (event.clientY - top) / height);
  });
}

light.addEventListener("click", () => {
  spotlight = !spotlight;
  light.setAttribute("aria-pressed", String(spotlight));
  for (const scene of scenes.slice(0, 3)) scene.classList.toggle("cave-spotlit", spotlight);
});

for (const area of areas) {
  area.addEventListener("click", () => {
    areaPicker.open = false;
    showStage(Number(area.dataset.area), true);
  });
}

for (const shadow of shadows) {
  shadow.addEventListener("focus", () => {
    if (!spotlight) return;
    const scene = scenes[0].getBoundingClientRect();
    const item = shadow.getBoundingClientRect();
    aimSpotlight(scenes[0], 100 * (item.left + item.width / 2 - scene.left) / scene.width,
      100 * (item.top + item.height / 2 - scene.top) / scene.height);
  });
  shadow.addEventListener("click", () => {
    shadows.forEach((button) => button.setAttribute("aria-pressed", String(button === shadow)));
    reveal.textContent = discoveries[shadow.dataset.object];
  });
}

function createAmbience() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) throw new Error("Web Audio unavailable");
  const context = new Audio();
  const length = context.sampleRate * 9;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let smoothNoise = 0;

  // Soft air and water drops follow a seamless loop.
  for (let i = 0; i < length; i += 1) {
    const time = i / context.sampleRate;
    const phase = (time + 0.45) % 2.25;
    const droplet = Math.sin(2 * Math.PI * (760 * phase + 42 * phase * phase))
      * (1 - Math.exp(-130 * phase)) * Math.exp(-29 * phase);
    smoothNoise = 0.98 * smoothNoise + 0.02 * (2 * Math.random() - 1);
    const edge = Math.min(1, i / 1200, (length - i - 1) / 1200);
    samples[i] = edge * (0.46 * smoothNoise + 0.13 * droplet);
  }

  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  source.loop = true;
  gain.gain.value = 0;
  source.connect(gain).connect(context.destination);
  source.start();
  return { context, gain };
}

function setAmbienceLevel(index) {
  if (!ambience) return;
  const { context, gain } = ambience;
  gain.gain.setTargetAtTime([0.30, 0.26, 0.14, 0.035, 0.02][index], context.currentTime, 0.28);
}

sound.addEventListener("click", async () => {
  sound.disabled = true;
  const playing = sound.getAttribute("aria-pressed") === "true";
  try {
    ambience ??= createAmbience();
    if (playing) {
      await ambience.context.suspend();
    } else {
      await ambience.context.resume();
      setAmbienceLevel(position);
    }
    sound.setAttribute("aria-pressed", String(!playing));
    audioStatus.textContent = "";
  } catch {
    audioStatus.textContent = "Ambient sound is unavailable in this browser.";
  } finally {
    sound.disabled = false;
  }
});

document.body.classList.add("cave-active");
document.querySelector(".cave-tools").hidden = false;
document.querySelector(".cave-wall-objects").hidden = false;
document.querySelector(".cave-wall-hint").hidden = false;
journeyProgress.hidden = false;
document.querySelector(".cave-actions").hidden = false;
showStage(0);
