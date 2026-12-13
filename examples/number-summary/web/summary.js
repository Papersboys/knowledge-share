"use strict";

function summarize(text) {
  if (text.length > 4096) throw new Error("use at most 4,096 characters");
  if (/^[ \t-\r]*$/.test(text)) throw new Error("expected at least one integer");

  const result = { count: 0, sum: 0, min: Infinity, max: -Infinity };
  for (const [index, field] of text.split(",").entries()) {
    const match = /^[ \t-\r]*([+-]?[0-9]{1,10})[ \t-\r]*$/.exec(field);
    const value = match ? Number(match[1]) : NaN;
    if (!Number.isInteger(value) || value < -2147483648 || value > 2147483647) {
      throw new Error(`invalid integer at field ${index + 1}`);
    }
    result.count += 1;
    result.sum += value;
    result.min = Math.min(result.min, value);
    result.max = Math.max(result.max, value);
  }
  return result;
}

const form = document.querySelector("form");
const numbers = document.getElementById("numbers");
const error = document.getElementById("error");

function render(result, message = "") {
  for (const key of ["count", "sum", "min", "max"]) {
    document.getElementById(key).textContent = result ? String(result[key]) : "—";
  }
  error.textContent = message;
  numbers.setAttribute("aria-invalid", String(Boolean(message)));
}

function calculate() {
  try {
    render(summarize(numbers.value));
  } catch (problem) {
    render(null, problem.message);
    numbers.focus();
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  calculate();
});
numbers.addEventListener("input", () => render(null));
form.addEventListener("reset", () => render(summarize(numbers.defaultValue)));
calculate();
