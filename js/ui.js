// Small shared helpers for building screens.

// Artist names come from the internet, so we must "escape" them before putting
// them into HTML. Otherwise a name containing < or " could break the page.
export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

export const formatFans = (n) => Number(n || 0).toLocaleString("en-US");

// A friendly message block with a button: used for empty and error states.
export function stateBlock({ title, message, button, action }) {
  return `
    <div class="state">
      <div class="state-title">${esc(title)}</div>
      <p class="state-message">${esc(message)}</p>
      <button type="button" class="btn" data-action="${esc(action)}">${esc(button)}</button>
    </div>`;
}

// Grey pulsing placeholders shown while data loads.
export function skeletonRows(count = 5) {
  const row = `
    <div class="result-skeleton">
      <div class="sk" style="width:64px;height:64px"></div>
      <div class="sk-text"><div class="sk" style="width:170px;height:22px"></div><div class="sk" style="width:90px;height:12px"></div></div>
    </div>`;
  return `<div role="status" aria-label="Loading">${row.repeat(count)}</div>`;
}

// One artist in a list (used on Explore). `tag` is added in a later step.
export function artistRow(artist, index, tagHtml = "") {
  return `
    <a class="result" href="#/artist/${artist.id}">
      <span class="result-n" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
      <img src="${esc(artist.picture_medium)}" alt="" width="64" height="64" loading="lazy">
      <span class="result-text">
        <span class="result-name">${esc(artist.name)}</span>
        <span class="result-meta"><span>${formatFans(artist.nb_fan)} fans</span>${tagHtml}</span>
      </span>
    </a>`;
}

// The little "Saved" / "Listened" label shown next to artists you've saved.
export function statusTag(status) {
  if (status === "listened") return `<span class="tag listened">Listened</span>`;
  if (status === "to-listen") return `<span class="tag">Saved</span>`;
  return "";
}
