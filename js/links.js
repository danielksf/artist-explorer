// Links out to other places to listen, and their little icons. (Deezer has no links to these,
// so each one is a search for the artist's name.)

const clean = (name) => name.replace(/\//g, " ");

export const spotifyUrl = (name) => `https://open.spotify.com/search/${encodeURIComponent(clean(name))}`;
export const youtubeUrl = (name) => `https://www.youtube.com/results?search_query=${encodeURIComponent(clean(name) + " dj set")}`;

export const SPOTIFY_ICON = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M7 9.5c3.5-1 7-.7 10 1M7.8 12.8c3-.8 6-.5 8.4 1M8.6 15.8c2.4-.6 4.5-.4 6.4.7"/></svg>`;
export const YOUTUBE_ICON = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="3.5"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor"/></svg>`;
