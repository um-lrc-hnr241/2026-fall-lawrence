const environments = [...document.querySelectorAll(".journey .environment")];
const navLinks = [...document.querySelectorAll(".world-nav [data-destination]")];
const corridor = document.querySelector(".walking-view");
const reader = document.querySelector(".world-reader");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
let activeEnvironment;
let walk;

function showEnvironment(next, focusHeading) {
  if (reader?.open) reader.close();
  for (const environment of environments) environment.hidden = environment !== next;
  const mainSection = next.dataset.section || next.id;
  for (const link of navLinks) {
    if (link.dataset.destination === mainSection) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
  activeEnvironment = next;
  window.scrollTo(0, 0);
  if (focusHeading) {
    document.getElementById(next.getAttribute("aria-labelledby")).focus({ preventScroll: true });
  }
}

function enterEnvironment(focusHeading = false) {
  const destination = window.location.hash.slice(1);
  const next = environments.find((scene) => scene.id === destination) || environments[0];
  if (walk) {
    clearTimeout(walk.swap);
    walk.animation.cancel();
    walk = null;
  }
  if (next === activeEnvironment) return;
  if (!activeEnvironment || motionPreference.matches || !corridor.animate) {
    showEnvironment(next, focusHeading);
    return;
  }

  const direction = environments.indexOf(next) > environments.indexOf(activeEnvironment) ? 1 : -1;
  const light = next.id === "beyond-the-cave" ? 1.8
    : next.id === "toward-the-light" || next.id === "reading-stop-lucretius" ? 1.24 : 0.66;
  const animation = corridor.animate([
    { opacity: 0, transform: 'scale(1.02)', filter: 'brightness(0.48) blur(0px)' },
    { opacity: 1, transform: `translate(${-0.8 * direction}%, 0.7%) scale(${1.08 + direction * 0.04})`, filter: 'brightness(0.52) blur(1px)', offset: 0.27 },
    { opacity: 1, transform: `translate(${0.7 * direction}%, -0.5%) scale(${1.13 + direction * 0.04})`, filter: 'brightness(0.62) blur(2px)', offset: 0.48 },
    { opacity: 0.63, transform: `translate(${-0.45 * direction}%, 0.55%) scale(${1.17 + direction * 0.045})`, filter: `brightness(${light}) blur(1px)`, offset: 0.73 },
    { opacity: 0, transform: `scale(${1.21 + direction * 0.045})`, filter: `brightness(${light}) blur(0px)` }
  ], { duration: 960, easing: 'linear' });
  const swap = setTimeout(() => {
    showEnvironment(next, focusHeading);
    next.querySelector(".environment-scene").animate([
      { opacity: 0.74, transform: "scale(1.06)" },
      { opacity: 1, transform: "scale(1)" }
    ], { duration: 570, easing: "ease-out" });
  }, 350);
  walk = { animation, swap };
  animation.onfinish = () => { if (walk?.animation === animation) walk = null; };
}

function animatePortraitDeparture(link) {
  const photo = link.querySelector(".cave-wall-photo");
  const bounds = photo.getBoundingClientRect();
  const departure = document.createElement("div");
  const stage = document.createElement("div");
  const turn = document.createElement("div");
  const back = document.createElement("div");
  departure.className = "portrait-departure";
  departure.setAttribute("aria-hidden", "true");
  stage.className = "portrait-departure-stage";
  turn.className = "portrait-departure-turn";
  back.className = "portrait-departure-back";
  back.textContent = link.textContent.trim();

  const front = photo.cloneNode();
  front.loading = "eager";
  turn.append(front, back);
  stage.append(turn);
  departure.append(stage);
  document.body.append(departure);

  const duration = 1080;
  const viewport = { left: "0px", top: "0px", width: "100vw", height: "100dvh" };
  departure.animate([
    { backgroundColor: "transparent" },
    { backgroundColor: "#0d0907", offset: 0.73 },
    { backgroundColor: "#0d0907" }
  ], { duration, fill: "forwards" });
  turn.animate([
    { transform: "rotateY(0deg)" },
    { transform: "rotateY(180deg)" }
  ], { duration: 600, easing: "cubic-bezier(0.3, 0.15, 0.2, 1)", fill: "forwards" });
  const zoom = stage.animate([
    { left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.width}px`, height: `${bounds.height}px`, opacity: 1, easing: "cubic-bezier(0.45, 0.05, 0.2, 1)" },
    { ...viewport, opacity: 1, offset: 0.73 },
    { ...viewport, opacity: 0 }
  ], { duration, fill: "forwards" });
  zoom.onfinish = () => { window.location.assign(link.href); };
  return departure;
}

if (environments.length) {
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    if (!environments.some((environment) => environment.id === link.hash.slice(1))) continue;
    link.addEventListener("click", (event) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (window.location.hash !== link.hash) {
        window.history.pushState(null, "", link.hash);
        enterEnvironment(true);
      } else if (activeEnvironment?.id === link.hash.slice(1)) {
        window.scrollTo(0, 0);
      }
    });
  }
  window.addEventListener("hashchange", () => enterEnvironment(true));
  enterEnvironment();

  const chamber = document.querySelector(".flashlight-chamber");
  let departure;
  let beamFrame;
  let touchStart;
  let touchMoved = false;
  function aimFlashlight(clientX, clientY, lookAround = false) {
    cancelAnimationFrame(beamFrame);
    beamFrame = requestAnimationFrame(() => {
      const bounds = chamber.getBoundingClientRect();
      const x = clientX - bounds.left;
      const y = clientY - bounds.top;
      chamber.style.setProperty("--beam-x", `${x}px`);
      chamber.style.setProperty("--beam-y", `${y}px`);
      if (lookAround && !motionPreference.matches) {
        const maxDrift = Math.min(bounds.width * 0.027, 38);
        chamber.style.setProperty("--look-x", `${(x / bounds.width - 0.5) * maxDrift * 2}px`);
        chamber.style.setProperty("--look-y", `${(y / bounds.height - 0.5) * maxDrift}px`);
      }
    });
  }
  chamber.addEventListener("pointerdown", ({ clientX, clientY, pointerType }) => {
    touchMoved = false;
    touchStart = pointerType === "touch" ? { x: clientX, y: clientY } : null;
    aimFlashlight(clientX, clientY, true);
  });
  chamber.addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
    if (pointerType === "touch" && touchStart &&
        Math.hypot(clientX - touchStart.x, clientY - touchStart.y) > 10) {
      touchMoved = true;
    }
    aimFlashlight(clientX, clientY, true);
  });
  chamber.addEventListener("click", (event) => {
    const link = event.target.closest(".cave-portrait > a");
    if (!link) return;
    if (touchMoved && event.detail > 0) {
      event.preventDefault();
      return;
    }
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
        motionPreference.matches || !chamber.animate) return;
    event.preventDefault();
    if (!departure) departure = animatePortraitDeparture(link);
  });
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    departure?.remove();
    departure = null;
  });
  chamber.addEventListener("focusin", (event) => {
    const portrait = event.target.closest(".cave-portrait");
    if (!portrait) return;
    const bounds = portrait.getBoundingClientRect();
    aimFlashlight(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
  });
}

async function loadBuild(details) {
  if (!details.open || details.dataset.loaded || details.dataset.loading) return;
  const transcript = details.querySelector(".build-transcript");
  details.dataset.loading = "true";
  transcript.textContent = "Loading build text…";
  try {
    const response = await fetch(details.dataset.pdf.replace(/\.pdf$/, ".html"));
    if (!response.ok) throw new Error("Build text unavailable");
    const document = new DOMParser().parseFromString(await response.text(), "text/html");
    const article = document.querySelector("article.build-document");
    if (!article?.textContent.trim()) throw new Error("Build text is empty");
    transcript.replaceChildren(article);
    details.dataset.loaded = "true";
  } catch {
    transcript.textContent = "The text could not load. The original PDF is available above.";
  } finally {
    delete details.dataset.loading;
  }
}

document.addEventListener("toggle", (event) => {
  if (event.target.matches("details[data-pdf]")) loadBuild(event.target);
}, true);

if (typeof reader?.showModal === "function") {
  const readerTitle = document.querySelector("#world-reader-title");
  const readerBody = document.querySelector("#world-reader-body");
  for (const link of document.querySelectorAll("[data-reader]")) {
    link.addEventListener("click", (event) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const template = document.getElementById(link.dataset.reader);
      if (!template) return;
      event.preventDefault();
      readerTitle.textContent = template.dataset.title;
      readerBody.replaceChildren(template.content.cloneNode(true));
      reader.classList.toggle("build-reader", Boolean(readerBody.querySelector("details[data-pdf]")));
      reader.showModal();
      readerBody.scrollTop = 0;
    });
  }
  reader.addEventListener("close", () => { if (!reader.open) readerBody.replaceChildren(); });
}
