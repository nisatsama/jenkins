import behaviorSource from "../../../war/src/main/webapp/scripts/behavior.js?raw";
import hudsonBehaviorSource from "../../../war/src/main/webapp/scripts/hudson-behavior.js?raw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

/**
 * Computes the accessible name of an input according to ARIA/HTML precedence:
 * aria-labelledby -> aria-label -> associated <label> elements.
 */
function computeAccessibleName(input) {
  const labelledBy = input.getAttribute("aria-labelledby");
  if (labelledBy) {
    const text = labelledBy
      .trim()
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (text) {
      return text;
    }
  }

  const ariaLabel = input.getAttribute("aria-label");
  if (ariaLabel != null) {
    return ariaLabel;
  }

  if (input.labels && input.labels.length > 0) {
    return Array.from(input.labels)
      .map((label) => label.textContent.replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join(" ");
  }

  return "";
}

function loadBehaviors() {
  globalThis.findElementsBySelector = undefined;
  // jsdom lacks layout-aware innerText; delegate to textContent so
  // label.js-checkbox-label-empty behaves like a browser in tests.
  if (!("innerText" in HTMLElement.prototype)) {
    Object.defineProperty(HTMLElement.prototype, "innerText", {
      configurable: true,
      get() {
        return this.textContent;
      },
    });
  }
  (0, eval)(behaviorSource);
  (0, eval)(hudsonBehaviorSource);
}

describe("f:checkbox accessible names", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    loadBehaviors();
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("assigns the visible label as accessible name for standard f:checkbox and toggles once on label click", () => {
    document.body.innerHTML = `
      <span class="jenkins-checkbox">
        <input type="checkbox" name="_.concurrentBuild" />
        <label class="attach-previous">Execute concurrent builds if necessary</label>
      </span>
    `;

    Behaviour.applySubtree(document);

    const checkbox = document.querySelector('input[type="checkbox"]');
    const label = document.querySelector("label.attach-previous");

    expect(computeAccessibleName(checkbox)).toBe(
      "Execute concurrent builds if necessary",
    );
    expect(checkbox.checked).toBe(false);

    let clicks = 0;
    checkbox.addEventListener("click", () => {
      clicks++;
    });
    label.click();

    expect(clicks).toBe(1);
    expect(checkbox.checked).toBe(true);
  });

  it("assigns accessible name for f:checkbox inside f:entry without title (including Node Monitors)", () => {
    document.body.innerHTML = `
      <div class="optionalBlock-container jenkins-form-item">
        <div class="form-container">
          <div class="jenkins-form-item tr"><div class="jenkins-form-label help-sibling">Don't mark agents temporarily offline</div><div class="setting-main"><span class="jenkins-checkbox"><input type="checkbox" name="_.ignored" /><label class="attach-previous js-checkbox-label-empty"></label></span></div></div>
          <div class="jenkins-form-item tr"><div class="setting-main"><span class="jenkins-checkbox"><input type="checkbox" name="ignored" /><label class="attach-previous js-checkbox-label-empty"></label></span></div></div>
        </div>
      </div>
    `;

    Behaviour.applySubtree(document);

    const checkboxes = document.querySelectorAll('input[type="checkbox"]');
    expect(computeAccessibleName(checkboxes[0])).toBe(
      "Don't mark agents temporarily offline",
    );
    // Invisible/unlabeled checkbox remains unnamed
    expect(checkboxes[1].hasAttribute("aria-label")).toBe(false);
    expect(computeAccessibleName(checkboxes[1])).toBe("");

    const visibleLabel = checkboxes[0].nextElementSibling;
    visibleLabel.click();
    expect(checkboxes[0].checked).toBe(true);
    expect(checkboxes[1].checked).toBe(false);
  });

  it("preserves accessible name and click toggling for optional-block checkboxes after id rewrite", () => {
    document.body.innerHTML = `
      <div class="optionalBlock-container jenkins-form-item">
        <div class="help-sibling tr optional-block-start row-group-start row-set-start">
          <div class="jenkins-checkbox-help-wrapper">
            <span class="jenkins-checkbox">
              <input type="checkbox" name="logRotator" class="optional-block-control" />
              <label class="attach-previous">Discard old builds</label>
            </span>
          </div>
        </div>
        <div class="rowvg-start tr"></div>
        <div class="form-container tr"></div>
        <div class="tr row-set-end rowvg-end optional-block-end row-group-end"></div>
      </div>
    `;

    Behaviour.applySubtree(document);

    const checkbox = document.querySelector('input[type="checkbox"]');
    const label = document.querySelector("label.attach-previous");

    expect(checkbox.id).toMatch(/^cb\d+$/);
    expect(computeAccessibleName(checkbox)).toBe("Discard old builds");

    label.click();
    expect(checkbox.checked).toBe(true);
    label.click();
    expect(checkbox.checked).toBe(false);
  });

  it("assigns accessible names and wires click handlers on repeatable/dynamically added rows", () => {
    const templateHtml = `
      <div class="repeated-chunk">
        <span class="jenkins-checkbox">
          <input type="checkbox" name="_.enabled" />
          <label class="attach-previous">Enable step</label>
        </span>
      </div>
    `;
    const container = document.createElement("div");
    document.body.appendChild(container);

    container.insertAdjacentHTML("beforeend", templateHtml);
    const firstRow = container.lastElementChild;
    Behaviour.applySubtree(firstRow, true);

    container.insertAdjacentHTML("beforeend", templateHtml);
    const secondRow = container.lastElementChild;
    Behaviour.applySubtree(secondRow, true);

    const checkboxes = container.querySelectorAll('input[type="checkbox"]');
    const labels = container.querySelectorAll("label.attach-previous");

    expect(computeAccessibleName(checkboxes[0])).toBe("Enable step");
    expect(computeAccessibleName(checkboxes[1])).toBe("Enable step");

    labels[1].click();
    expect(checkboxes[0].checked).toBe(false);
    expect(checkboxes[1].checked).toBe(true);
  });

  it("does not overwrite existing explicit accessible names or label non-checkbox inputs", () => {
    document.body.innerHTML = `
      <span class="jenkins-checkbox">
        <input type="checkbox" aria-label="Custom accessible name" />
        <label class="attach-previous">Visible label</label>
      </span>
      <span class="jenkins-checkbox">
        <input type="checkbox" id="explicit-cb" />
        <label for="explicit-cb" class="attach-previous">Explicit label</label>
      </span>
      <div class="jenkins-radio">
        <input type="radio" name="choice" />
      </div>
      <label class="attach-previous">Radio option</label>
    `;

    Behaviour.applySubtree(document);

    const checkboxes = document.querySelectorAll('input[type="checkbox"]');
    const radio = document.querySelector('input[type="radio"]');

    expect(computeAccessibleName(checkboxes[0])).toBe("Custom accessible name");
    expect(checkboxes[1].hasAttribute("aria-label")).toBe(false);
    expect(computeAccessibleName(checkboxes[1])).toBe("Explicit label");
    expect(radio.hasAttribute("aria-label")).toBe(false);
  });
});
