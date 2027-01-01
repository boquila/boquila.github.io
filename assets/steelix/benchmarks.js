// Batch 1 median inputs/s from the linked Steelix study. Keep the CPU figures
// readable in the HTML even when the interactive comparison is unavailable.
(() => {
  const chart = document.querySelector(".benchmark-chart");
  const devices = chart.querySelector("fieldset");
  const values = chart.querySelectorAll("[data-gpu]");
  const format = new Intl.NumberFormat(document.documentElement.lang, {
    minimumFractionDigits: 1, maximumFractionDigits: 1
  });
  for (const value of values) {
    value.dataset.cpu = value.textContent;
    value.previousElementSibling.classList.add("sr-only");
  }

  function render() {
    const device = devices.querySelector(":checked").value;
    const ceiling = device === "cpu" ? 220 : 1000;
    chart.querySelector("#cpu-info").hidden = device !== "cpu";
    chart.querySelector("#gpu-info").hidden = device !== "gpu";
    for (const value of values) {
      const rate = Number(value.dataset[device]);
      value.textContent = format.format(rate);
      value.style.setProperty("--fraction", rate / ceiling);
    }
  }

  devices.addEventListener("change", render);
  render();
  devices.hidden = false;
})();
