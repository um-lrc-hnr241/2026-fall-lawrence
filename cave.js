const stages = [...document.querySelectorAll(".cave-stage, .cave-final")];
const progress = document.querySelector("#cave-progress");
const journeyProgress = document.querySelector(".cave-progress");
const label = document.querySelector("#cave-progress-label");
const back = document.querySelector("#cave-back");
const next = document.querySelector("#cave-next");
const stageCount = stages.length - 1;
let position = 0;

function showStage(index, moveFocus = false) {
  position = index;
  const reflection = index === stageCount;
  const completed = Math.min(index + 1, stageCount);

  stages.forEach((stage, stageIndex) => { stage.hidden = stageIndex !== index; });
  progress.value = completed;
  label.textContent = reflection ? "Journey complete" : `Stage ${completed} of ${stageCount}`;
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
    for (const explanation of document.querySelectorAll(".cave-explanation")) explanation.open = false;
    showStage(0, true);
  } else {
    showStage(position + 1, true);
  }
});

journeyProgress.hidden = false;
document.querySelector(".cave-actions").hidden = false;
showStage(0);
