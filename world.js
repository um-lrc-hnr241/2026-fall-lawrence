const environments = [...document.querySelectorAll(".environment")];
const navLinks = [...document.querySelectorAll(".world-nav [data-destination]")];
const reader = document.querySelector(".world-reader");
const readerTitle = document.querySelector("#world-reader-title");
const readerBody = document.querySelector("#world-reader-body");
let activeEnvironment;
let readerRequest;

function enterEnvironment(focusHeading = false) {
  const destination = window.location.hash.slice(1);
  const next = environments.find((environment) => environment.id === destination)
    || environments[0];

  if (activeEnvironment === next) return;
  if (reader.open) reader.close();
  for (const environment of environments) {
    environment.hidden = environment !== next;
    environment.classList.remove("is-arriving");
  }
  for (const link of navLinks) {
    if (link.dataset.destination === next.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }

  const animate = Boolean(activeEnvironment);
  activeEnvironment = next;
  window.scrollTo(0, 0);
  if (animate) next.classList.add("is-arriving");
  if (focusHeading) next.querySelector(".scene-copy h1, .scene-copy h2").focus({ preventScroll: true });
}

for (const link of document.querySelectorAll('a[href^="#"]')) {
  link.addEventListener("click", (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = link.hash.slice(1);
    if (!environments.some((environment) => environment.id === target)) return;
    event.preventDefault();
    if (window.location.hash !== link.hash) {
      window.history.pushState(null, "", link.hash);
      enterEnvironment(true);
    } else {
      window.scrollTo(0, 0);
    }
  });
}

window.addEventListener("hashchange", () => enterEnvironment(true));
enterEnvironment();

async function loadBuild(details, signal) {
  if (!details.open || details.dataset.loaded || details.dataset.loading) return;
  const transcript = details.querySelector(".build-transcript");
  details.dataset.loading = "true";
  transcript.textContent = "Loading build text…";
  try {
    const response = await fetch(details.dataset.pdf.replace(/\.pdf$/, ".txt"), { signal });
    if (!response.ok) throw new Error("Build text unavailable");
    const text = await response.text();
    if (signal.aborted) return;

    transcript.replaceChildren(...text.trim().split(/\n\s*\n/).map((paragraph) => {
      const element = document.createElement("p");
      element.textContent = paragraph;
      return element;
    }));
    details.dataset.loaded = "true";
  } catch {
    if (!signal.aborted) transcript.textContent = "The text could not load. The original PDF is available above.";
  } finally {
    delete details.dataset.loading;
  }
}

if (typeof reader.showModal === "function") {
  for (const link of document.querySelectorAll("[data-reader]")) {
    link.addEventListener("click", (event) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const template = document.getElementById(link.dataset.reader);
      if (!template) return;
      event.preventDefault();

      readerRequest?.abort();
      readerRequest = new AbortController();
      const signal = readerRequest.signal;
      readerTitle.textContent = template.dataset.title;
      readerBody.replaceChildren(template.content.cloneNode(true));
      for (const details of readerBody.querySelectorAll("[data-pdf]")) {
        details.addEventListener("toggle", () => loadBuild(details, signal));
      }

      reader.showModal();
      readerBody.scrollTop = 0;
    });
  }

  reader.addEventListener("close", () => {
    if (reader.open) return;
    readerRequest?.abort();
    readerBody.replaceChildren();
  });
}
