(() => {
  var params = new URLSearchParams(window.location.search);
  var code = params.get("code");
  var state = params.get("state");
  var error = params.get("error");
  var errorDescription =
    params.get("error_description") || params.get("error_message");
  var resultEl = document.getElementById("result");
  // The helper prefixes the OAuth state with the network id, e.g. "tumblr.<random>".
  var labels = { reddit: "Reddit", threads: "Threads", tumblr: "Tumblr" };
  var networkId = state ? state.split(".")[0] : "";
  var network = labels[networkId] || "The network";
  if (labels[networkId]) {
    document.title = `${network} OAuth callback`;
    document.getElementById("title").textContent = `${network} OAuth callback`;
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    for (var key in attrs || {}) {
      node.setAttribute(key, attrs[key]);
    }
    (children || []).forEach((child) => {
      node.appendChild(
        typeof child === "string" ? document.createTextNode(child) : child,
      );
    });
    return node;
  }

  function copyField(labelText, value) {
    var row = el("div", { class: "row" });
    row.appendChild(el("label", {}, [labelText]));
    var input = el("input", {
      type: "text",
      readonly: "readonly",
      value: value,
    });
    row.appendChild(input);
    var button = el("button", { type: "button" }, ["Copy"]);
    button.addEventListener("click", () => {
      input.select();
      input.setSelectionRange(0, value.length);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(value).then(() => {
          button.textContent = "Copied";
          setTimeout(() => {
            button.textContent = "Copy";
          }, 1500);
        });
      } else {
        document.execCommand("copy");
      }
    });
    row.appendChild(button);
    return row;
  }

  if (error) {
    const errPanel = el("div", { class: "panel err" });
    errPanel.appendChild(el("h2", {}, [`${network} returned an error`]));
    errPanel.appendChild(copyField("error", error));
    if (errorDescription) {
      errPanel.appendChild(copyField("error_description", errorDescription));
    }
    resultEl.appendChild(errPanel);
    return;
  }

  if (code) {
    const okPanel = el("div", { class: "panel ok" });
    okPanel.appendChild(el("h2", {}, ["Authorization received"]));
    okPanel.appendChild(copyField("Full callback URL", window.location.href));
    okPanel.appendChild(copyField("code", code));
    if (state) {
      okPanel.appendChild(copyField("state", state));
    }
    resultEl.appendChild(okPanel);

    const steps = el("ol", { class: "steps" }, [
      el("li", {}, ["Go back to the terminal running refresh-token.ts."]),
      el("li", {}, ["Paste the full callback URL above when it asks for it."]),
      el("li", {}, [
        "You can close this tab afterwards; nothing here needs to stay open.",
      ]),
    ]);
    resultEl.appendChild(steps);
    return;
  }

  var infoPanel = el("div", { class: "panel" });
  infoPanel.appendChild(el("h2", {}, ["Waiting for a redirect"]));
  infoPanel.appendChild(
    el("p", {}, [
      "This page has no code or error in its URL yet. Start the token helper " +
        "locally with --network and complete the authorization prompt; the " +
        "network will redirect back here with the result.",
    ]),
  );
  resultEl.appendChild(infoPanel);
})();
