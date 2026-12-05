import { getPlaylist } from "../../lib/spotify";
import { getAddedTrackIds, getShuffleSeed } from "@/lib/room";
import { MIN_TRACKS_TO_UNLOCK } from "@/lib/constants";

// Small stable string hash (FNV-1a) — used to sort tracks by hash(seed + id),
// which gives a fixed per-room shuffle that doesn't move when new songs land.
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export default async function handler(req, res) {
  const { playlistId, roomNumber } = req.query;
  const response = await getPlaylist(playlistId);
  const playlistInfo = await response.json();

  // A room's track list changes live, and PlaylistReveal polls this every 5s.
  // A tiny shared-cache window absorbs click-bursts / accidental request floods
  // (which otherwise hammer Spotify's shared app credentials and risk a 429
  // that degrades the whole app) while still self-healing in ~3s. The old
  // s-maxage=86400 froze each room's first — usually empty — response for 24h.
  res.setHeader(
    "Cache-Control",
    "public, max-age=0, s-maxage=3, stale-while-revalidate=15"
  );

  // Spotify error bodies pass through unchanged (callers check for `uri`).
  if (playlistInfo.error) {
    return res.status(200).json(playlistInfo);
  }

  // Tracks are only released for a room once enough songs are in — otherwise
  // the first few players could work out who added what by elimination.
  // No roomNumber means no tracks, so the gate can't be skipped by leaving it off.
  const submittedCount = roomNumber
    ? (await getAddedTrackIds(roomNumber)).length
    : 0;
  const locked = submittedCount < MIN_TRACKS_TO_UNLOCK;

  const { tracks, ...info } = playlistInfo;
  const body = {
    ...info,
    locked,
    submittedCount,
    unlockAt: MIN_TRACKS_TO_UNLOCK,
  };

  if (!locked) {
    // Shuffle into a fixed per-room order and drop added_at / added_by, so
    // neither the order nor the timestamps hint at who submitted when.
    const seed = await getShuffleSeed(roomNumber);
    body.tracks = {
      items: (tracks?.items || [])
        .filter((item) => item.track)
        .map(({ track }) => ({ track }))
        .sort(
          (a, b) => hash(seed + a.track.id) - hash(seed + b.track.id)
        ),
    };
  }

  return res.status(200).json(body);
}
