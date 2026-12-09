const environments = [...document.querySelectorAll(".journey .environment")];
const navLinks = [...document.querySelectorAll(".world-nav [data-destination]")];
const corridor = document.querySelector(".walking-view");
const reader = document.querySelector(".world-reader");
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
let activeEnvironment;
let walk;
let travelRequest = 0;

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
    document.getElementById(next.getAttribute("aria-labelledby"))?.focus({ preventScroll: true });
  }
}

async function loadMemberCave(cave) {
  const response = await fetch(cave.dataset.profile);
  if (!response.ok) throw new Error("Member cave unavailable");
  const profile = new DOMParser().parseFromString(await response.text(), "text/html");
  const room = profile.getElementById(cave.id);
  if (!room?.classList.contains("member-cave")) throw new Error("Member cave layout unavailable");

  for (const id of ["personal-builds", "personal-journal", "personal-artwork"]) {
    const heading = room.querySelector(`#${id}`);
    if (!heading) continue;
    heading.id = `${cave.id}-${id}`;
    room.querySelector(`[aria-labelledby="${id}"]`)?.setAttribute("aria-labelledby", heading.id);
  }

  const imageUrl = getComputedStyle(cave).getPropertyValue("--landscape").trim().match(/^url\(["']?(.*?)["']?\)$/)?.[1];
  if (imageUrl) {
    const backdrop = new Image();
    backdrop.src = imageUrl;
  }

  cave.replaceChildren(...room.childNodes);
  cave.dataset.loaded = "true";
}

async function enterEnvironment(focusHeading = false, entrance) {
  const ticket = ++travelRequest;
  const destination = window.location.hash.slice(1);
  const next = environments.find((scene) => scene.id === destination) || environments[0];
  if (walk) {
    clearTimeout(walk.swap);
    walk.animation.cancel();
    for (const animation of walk.approach) animation.cancel();
    walk = null;
  }
  if (next === activeEnvironment) return;
  if (next.dataset.profile && !next.dataset.loaded) {
    try {
      await loadMemberCave(next);
    } catch {
      if (ticket === travelRequest) window.location.assign(next.dataset.profile);
      return;
    }
    if (ticket !== travelRequest) return;
  }
  if (!activeEnvironment || motionPreference.matches || !corridor.animate) {
    showEnvironment(next, focusHeading);
    return;
  }

  const branching = next.matches(".member-cave") || activeEnvironment.matches(".member-cave");
  const enteringChamber = next.matches(".central-chamber");
  const light = next.id === "beyond-the-cave" ? 1.8
    : next.id === "toward-the-light" || next.id === "reading-stop-lucretius" ? 1.24 : 0.66;
  const duration = branching ? 1050 : 870;
  const swing = entrance ? (entrance.left + entrance.width / 2 - innerWidth / 2) * 0.56 : 0;
  const rise = entrance ? (entrance.top + entrance.height / 2 - innerHeight / 2) * 0.34 : 0;
  const path = (amount, depth) => `perspective(850px) translate3d(${swing * amount}px, ${rise * amount}px, ${depth}px)`;
  const approach = entrance ? [...activeEnvironment.querySelectorAll(".environment-scene, .chamber-paths")].map((layer) => {
    const bounds = layer.getBoundingClientRect();
    const origin = `${entrance.left + entrance.width / 2 - bounds.left}px ${entrance.top + entrance.height / 2 - bounds.top}px`;
    return layer.animate([
      { transformOrigin: origin, transform: "scale(1)" },
      { transformOrigin: origin, transform: `translate(${-swing * 0.58}px, ${-rise * 0.58}px) scale(1.32)` }
    ], { duration: 480, easing: "cubic-bezier(0.48, 0, 0.68, 1)", fill: "forwards" });
  }) : [];
  const animation = corridor.animate([
    { opacity: 0, transform: path(1, 28), filter: "brightness(0.35)" },
    { opacity: 1, transform: path(0.45, 74), filter: "brightness(0.42)", offset: 0.32 },
    { opacity: 1, transform: path(0.1, branching ? 127 : 105), filter: "brightness(0.60)", offset: 0.55 },
    { opacity: 0.35, transform: path(0, branching ? 185 : 135), filter: `brightness(${light})`, offset: 0.82 },
    { opacity: 0, transform: path(0, branching ? 212 : 149), filter: `brightness(${light})` }
  ], { duration, easing: "cubic-bezier(0.42, 0, 0.28, 1)" });
  const swap = setTimeout(() => {
    showEnvironment(next, focusHeading);
    for (const animation of approach) animation.cancel();
    if (!enteringChamber) {
      next.querySelector(".environment-scene")?.animate([
        { opacity: 0.8, transform: "scale(1.095)" },
        { opacity: 1, transform: "scale(1)" }
      ], { duration: 570, easing: "ease-out" });
    }
    next.querySelector(".member-cave-content")?.animate([
      { opacity: 0, transform: "perspective(900px) translateZ(-52px)" },
      { opacity: 1, transform: "perspective(900px) translateZ(0)" }
    ], { duration: 510, easing: "ease-out" });
  }, Math.round(duration * 0.47));
  walk = { animation, approach, swap };
  animation.onfinish = () => { if (walk?.animation === animation) walk = null; };
}

function isModifiedClick(event) {
  return event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

if (environments.length) {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || isModifiedClick(event)) return;
    const link = event.target.closest("a[data-cave-target], a[href^='#']");
    const destination = link?.dataset.caveTarget || link?.hash.slice(1);
    if (!environments.some((scene) => scene.id === destination)) return;
    event.preventDefault();
    const hash = `#${destination}`;
    if (window.location.hash !== hash) {
      const entrance = link.closest(".cave-opening")?.getBoundingClientRect();
      window.history.pushState(null, "", hash);
      enterEnvironment(true, entrance);
    } else if (activeEnvironment?.id === destination) {
      window.scrollTo(0, 0);
    }
  });
  window.addEventListener("hashchange", () => enterEnvironment(true));
  enterEnvironment();

  const chamber = document.querySelector(".flashlight-chamber");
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
    if (touchMoved && event.detail > 0 && event.target.closest(".cave-opening a")) event.preventDefault();
  });
  chamber.addEventListener("focusin", (event) => {
    const entrance = event.target.closest(".cave-opening");
    if (!entrance) return;
    const bounds = entrance.getBoundingClientRect();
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
  document.addEventListener("click", (event) => {
    if (isModifiedClick(event)) return;
    const link = event.target.closest("[data-reader]");
    if (!link) return;
    const template = document.getElementById(link.dataset.reader);
    if (!template) return;
    event.preventDefault();
    readerTitle.textContent = template.dataset.title;
    readerBody.replaceChildren(template.content.cloneNode(true));
    reader.classList.toggle("build-reader", Boolean(readerBody.querySelector("details[data-pdf]")));
    reader.showModal();
    readerBody.scrollTop = 0;
  });
  reader.addEventListener("close", () => { if (!reader.open) readerBody.replaceChildren(); });
}
