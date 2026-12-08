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
  const wall = chamber.querySelector(".cave-wall");
  const portraits = wall.querySelectorAll(".cave-portrait");
  for (const portrait of portraits) {
    portrait.querySelector(".cave-portrait-back").inert = true;
    portrait.querySelector(".cave-portrait-front").disabled = false;
  }
  wall.classList.add("is-interactive");
  let beamFrame;
  let touchStart;
  let touchMoved = false;
  function aimFlashlight(clientX, clientY) {
    cancelAnimationFrame(beamFrame);
    beamFrame = requestAnimationFrame(() => {
      const bounds = chamber.getBoundingClientRect();
      chamber.style.setProperty("--beam-x", `${clientX - bounds.left}px`);
      chamber.style.setProperty("--beam-y", `${clientY - bounds.top}px`);
    });
  }
  chamber.addEventListener("pointerdown", ({ clientX, clientY, pointerType }) => {
    touchMoved = false;
    touchStart = pointerType === "touch" ? { x: clientX, y: clientY } : null;
    aimFlashlight(clientX, clientY);
  });
  chamber.addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
    if (pointerType === "touch" && touchStart &&
        Math.hypot(clientX - touchStart.x, clientY - touchStart.y) > 10) {
      touchMoved = true;
    }
    aimFlashlight(clientX, clientY);
  });
  chamber.addEventListener("click", (event) => {
    const portrait = event.target.closest(".cave-portrait");
    if (!portrait) return;
    if (touchMoved && event.detail > 0) {
      event.preventDefault();
      return;
    }
    if (!event.target.closest("[data-portrait-turn]")) return;
    const flipped = portrait.classList.toggle("is-flipped");
    const front = portrait.querySelector(".cave-portrait-front");
    const back = portrait.querySelector(".cave-portrait-back");
    front.inert = flipped;
    back.inert = !flipped;
    (flipped ? back.querySelector("a") : front).focus({ preventScroll: true });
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
