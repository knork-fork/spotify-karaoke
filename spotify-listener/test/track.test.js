const test = require('node:test');
const assert = require('node:assert');
const { isTrackUrl } = require('../src/track');

test('recognises song page urls, with and without locale prefix', () => {
  assert.ok(isTrackUrl('https://open.spotify.com/track/73aOM4jyU3begiIYxYUd89'));
  assert.ok(isTrackUrl('https://open.spotify.com/intl-hr/track/73aOM4jyU3begiIYxYUd89?si=x'));
  assert.ok(!isTrackUrl('https://open.spotify.com/album/73aOM4jyU3begiIYxYUd89'));
  assert.ok(!isTrackUrl('https://open.spotify.com/'));
});
