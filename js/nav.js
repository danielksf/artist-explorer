// Knows whether "Back" has somewhere in this app to go.
// If someone opens an artist link directly (or reloads), there is nothing
// in the app behind it, so Back should go to Explore instead of leaving the site.

let position = 0;   // how many in-app steps we are from where the visit started

export const setPosition = (n) => { position = n; };

export function goBack(fallback = "#/") {
  if (position > 0) history.back();
  else location.hash = fallback;
}
