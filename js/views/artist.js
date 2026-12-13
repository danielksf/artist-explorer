// Artist screen (placeholder - built in Step 4)
export function renderArtist(root, { id }) {
  root.innerHTML = `
    <div class="screen">
      <h1 class="screen-title">Artist ${id}</h1>
      <p class="placeholder">Artist details arrive in Step 4.</p>
      <p class="placeholder"><a href="#/artist/${Number(id) + 1}" style="color: var(--accent-text)">Open another artist (routing test)</a></p>
    </div>`;
}
