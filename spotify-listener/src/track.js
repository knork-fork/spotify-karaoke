// Song pages, including Spotify's locale-prefixed form (open.spotify.com/intl-hr/track/<id>).
const isTrackUrl = (url) => /^https:\/\/open\.spotify\.com\/(intl-[a-z-]+\/)?track\/[A-Za-z0-9]+/i.test(url);

module.exports = { isTrackUrl };
