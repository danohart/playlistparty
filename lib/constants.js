const siteTitle = "PlaylistParty";
const description = `${siteTitle} is a social music challenge where you can test your knowledge and share your favorite tunes with friends. Add songs anonymously to a collaborative playlist to see if your friends can guess which song you added. Join the fun and get your music groove on with ${siteTitle}!`;

const shortDescription = `${siteTitle} is a social music challenge where you can test your knowledge and share your favorite tunes with friends. Join the fun and get your music groove on with ${siteTitle}!`;

// Track list stays hidden until this many songs are in, so early players
// can't work out who added what by elimination.
const MIN_TRACKS_TO_UNLOCK = 4;

export { siteTitle, description, shortDescription, MIN_TRACKS_TO_UNLOCK };
