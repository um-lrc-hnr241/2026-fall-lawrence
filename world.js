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

async function prepareBackdrop(cave) {
  const imageUrl = getComputedStyle(cave).getPropertyValue("--landscape").trim().match(/^url\(["']?(.*?)["']?\)$/)?.[1];
  if (imageUrl) {
    const backdrop = new Image();
    backdrop.src = imageUrl;
    await backdrop.decode().catch(() => {});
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

  await prepareBackdrop(cave);

  if (cave.dataset.loaded) return;
  cave.replaceChildren(...room.childNodes);
  cave.dataset.loaded = "true";
}

async function travelThroughTunnel(next, opening, ready, focusHeading, returning) {
  const previous = activeEnvironment;
  const approachDuration = 1080;
  const arrivalDuration = 720;
  const labelDuration = 360;
  const travelEasing = "cubic-bezier(0.47, 0, 0.44, 1)";
  const toTunnel = [
    { opacity: 0, transform: "scale(1.02)" },
    { opacity: 0, transform: "scale(1.08)", offset: 0.46 },
    { opacity: 1, transform: "scale(1.34)" }
  ];
  const fromTunnel = [
    { opacity: 1, transform: "scale(1.34)" },
    { opacity: 0, transform: "scale(1.50)" }
  ];
  for (const frame of [...toTunnel, ...fromTunnel]) frame.backgroundColor = "#0b0705";

  const animations = [];
  const travel = { cancel: () => animations.forEach((animation) => animation.cancel()) };
  walk = travel;
  const play = (element, frames, duration, delay = 0) => {
    const animation = element.animate(frames, {
      duration, delay, easing: travelEasing, fill: "both", direction: returning ? "reverse" : "normal"
    });
    animations.push(animation);
    return animation;
  };

  function animateChamber(chamber) {
    const entrance = opening.getBoundingClientRect();
    const x = entrance.left + entrance.width / 2;
    const y = entrance.top + entrance.height / 2;
    const shiftX = innerWidth / 2 - x;
    const shiftY = innerHeight / 2 - y;
    const zoom = Math.min(6, Math.max(3.8, innerWidth / entrance.width * 0.78));
    for (const layer of chamber.querySelectorAll(".environment-scene, .cave-foreground, .flashlight-veil")) {
      const bounds = layer.getBoundingClientRect();
      const transformOrigin = `${x - bounds.left}px ${y - bounds.top}px`;
      play(layer, [
        { transformOrigin, transform: "translate3d(0, 0, 0) scale(1)" },
        { transformOrigin, transform: `translate3d(${shiftX}px, ${shiftY}px, 0) scale(${zoom})` }
      ], approachDuration);
    }
    for (const label of chamber.querySelectorAll(".chamber-paths, .chamber-instruction, .chamber-exit")) {
      const delay = returning ? approachDuration - labelDuration : 0;
      play(label, [{ opacity: 1 }, { opacity: 0 }], labelDuration, delay);
    }
  }

  function animateMember(room) {
    play(room.querySelector(".environment-scene"), [
      { transform: "scale(1.15)" },
      { transform: "scale(1)" }
    ], arrivalDuration);
    play(room.querySelector(".member-cave-content"), [
      { opacity: 0, transform: "translateY(12px)" },
      { opacity: 0, transform: "translateY(9px)", offset: 0.2 },
      { opacity: 1, transform: "translateY(0)" }
    ], arrivalDuration);
  }

  try {
    if (returning) animateMember(previous);
    else animateChamber(previous);
    const cover = returning ? play(corridor, fromTunnel, arrivalDuration) : play(corridor, toTunnel, approachDuration);

    // Keep the corridor opaque while the destination loads and the scene changes.
    await Promise.all([cover.finished, ready]);
    if (walk !== travel) return;
    showEnvironment(next, focusHeading);

    if (returning) animateChamber(next);
    else animateMember(next);
    const reveal = returning ? play(corridor, toTunnel, approachDuration) : play(corridor, fromTunnel, arrivalDuration);
    await reveal.finished;
  } catch {
    if (walk === travel) {
      if (returning) showEnvironment(next, focusHeading);
      else window.location.assign(next.dataset.profile);
    }
  } finally {
    travel.cancel();
    if (walk === travel) walk = null;
  }
}

async function enterEnvironment(focusHeading = false, entrance) {
  const ticket = ++travelRequest;
  const destination = window.location.hash.slice(1);
  const next = environments.find((scene) => scene.id === destination) || environments[0];
  if (walk) {
    const previous = walk;
    walk = null;
    previous.cancel();
  }
  if (next === activeEnvironment) return;
  const ready = next.dataset.profile && !next.dataset.loaded ? loadMemberCave(next) : Promise.resolve();
  if (!motionPreference.matches && corridor.animate) {
    if (entrance && next.matches(".member-cave")) {
      await travelThroughTunnel(next, entrance, ready, focusHeading, false);
      return;
    }
    if (next.matches(".central-chamber") && activeEnvironment?.matches(".member-cave")) {
      const opening = next.querySelector(`[data-cave-target="${activeEnvironment.id}"]`)?.closest(".cave-opening");
      if (opening) {
        await travelThroughTunnel(next, opening, prepareBackdrop(next), focusHeading, true);
        return;
      }
    }
  }

  try {
    await ready;
  } catch {
    if (ticket === travelRequest) window.location.assign(next.dataset.profile);
    return;
  }
  if (ticket !== travelRequest) return;
  if (!activeEnvironment || motionPreference.matches || !corridor.animate) {
    showEnvironment(next, focusHeading);
    return;
  }

  const branching = next.matches(".member-cave") || activeEnvironment.matches(".member-cave");
  const enteringChamber = next.matches(".central-chamber");
  const light = next.id === "beyond-the-cave" ? 1.8
    : next.id === "toward-the-light" || next.id === "reading-stop-lucretius" ? 1.24 : 0.66;
  const duration = branching ? 1050 : 870;
  const path = (depth) => `perspective(850px) translateZ(${depth}px)`;
  const animation = corridor.animate([
    { opacity: 0, transform: path(28), filter: "brightness(0.35)" },
    { opacity: 1, transform: path(74), filter: "brightness(0.42)", offset: 0.32 },
    { opacity: 1, transform: path(branching ? 127 : 105), filter: "brightness(0.60)", offset: 0.55 },
    { opacity: 0.35, transform: path(branching ? 185 : 135), filter: `brightness(${light})`, offset: 0.82 },
    { opacity: 0, transform: path(branching ? 212 : 149), filter: `brightness(${light})` }
  ], { duration, easing: "cubic-bezier(0.42, 0, 0.28, 1)" });
  const swap = setTimeout(() => {
    showEnvironment(next, focusHeading);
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
  const travel = { cancel: () => { clearTimeout(swap); animation.cancel(); } };
  walk = travel;
  animation.onfinish = () => { if (walk === travel) walk = null; };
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
      const entrance = link.closest(".cave-opening");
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
    if (walk) return;
    beamFrame = requestAnimationFrame(() => {
      if (walk) return;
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
    const transcriptUrl = details.dataset.transcript || details.dataset.pdf.replace(/\.pdf$/, ".html");
    const response = await fetch(transcriptUrl);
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

let revisionTrigger;
let revisionTooltip;

function hideRevisionNote() {
  revisionTrigger?.removeAttribute("aria-describedby");
  revisionTrigger = null;
  if (revisionTooltip) revisionTooltip.hidden = true;
}

function showRevisionNote(trigger, point) {
  if (revisionTrigger === trigger) return;
  hideRevisionNote();
  if (!revisionTooltip) {
    revisionTooltip = document.createElement("div");
    revisionTooltip.id = "build-revision-tooltip";
    revisionTooltip.className = "build-revision-tooltip";
    revisionTooltip.setAttribute("role", "tooltip");
    document.body.append(revisionTooltip);
  }

  revisionTrigger = trigger;
  revisionTooltip.textContent = trigger.dataset.revisionNote;
  revisionTooltip.hidden = false;
  const anchor = trigger.getClientRects()[0];
  const x = point?.clientX ?? anchor.left;
  const y = point?.clientY ?? anchor.bottom;
  const { width, height } = revisionTooltip.getBoundingClientRect();
  const margin = 8;
  revisionTooltip.style.left = `${Math.max(margin, Math.min(x, innerWidth - width - margin))}px`;
  revisionTooltip.style.top = `${Math.max(margin, Math.min(
    y + 12 + height <= innerHeight - margin ? y + 12 : y - height - 12,
    innerHeight - height - margin
  ))}px`;
  trigger.setAttribute("aria-describedby", revisionTooltip.id);
}

document.addEventListener("pointerover", (event) => {
  const trigger = event.target.closest("[data-revision-note]");
  if (trigger && event.pointerType !== "touch") showRevisionNote(trigger, event);
});

document.addEventListener("pointerout", (event) => {
  if (!revisionTrigger || event.pointerType === "touch" ||
      !revisionTrigger.contains(event.target) || revisionTrigger.contains(event.relatedTarget)) return;
  if (document.activeElement !== revisionTrigger) hideRevisionNote();
});

document.addEventListener("focusin", (event) => {
  const trigger = event.target.closest("[data-revision-note]");
  if (trigger) showRevisionNote(trigger);
});

document.addEventListener("focusout", (event) => {
  if (event.target === revisionTrigger) hideRevisionNote();
});

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-revision-note]");
  if (trigger) showRevisionNote(trigger, event.detail ? event : null);
  else hideRevisionNote();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && revisionTrigger) hideRevisionNote();
  if (event.key !== "Enter" && event.key !== " ") return;
  const trigger = event.target.closest("[data-revision-note]");
  if (trigger) {
    event.preventDefault();
    showRevisionNote(trigger);
  }
});

window.addEventListener("scroll", hideRevisionNote, { passive: true });
window.addEventListener("resize", hideRevisionNote);
