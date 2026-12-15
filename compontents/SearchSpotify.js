// components/SearchSpotify.js
import React, { useState } from "react";
import {
  FormControl,
  Button,
  Spinner,
  Tabs,
  Tab,
  Alert,
} from "react-bootstrap";
import SongRow from "./SongRow";
import { Search } from "react-bootstrap-icons";
import UserSpotifyAuth from "./UserSpotifyAuth";
import UserPlaylists from "./UserPlaylists";
import { events } from "@/lib/analytics";

export default function SearchSpotify({
  playlistId,
  username,
  roomNumber,
  onSearchPerformed,
  onSongAdded,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [searchData, setSearchData] = useState({ items: [] });
  const [message, setMessage] = useState(null);
  const [addingTrack, setAddingTrack] = useState(null);
  const [addError, setAddError] = useState(null);
  const [isUserAuthenticated, setIsUserAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState("search");
  const [searching, setSearching] = useState(false);
  async function handleSubmit(event) {
    event.preventDefault();
    if (!searchTerm.trim() || searching) return;
    setSearching(true);
    setMessage(null);
    setSearchData({ items: [] });
    try {
      const res = await fetch(
        `/api/search?searchTerm=${encodeURIComponent(searchTerm.trim())}`,
      );
      const data = await res.json();
      if (!res.ok || !Array.isArray(data?.items)) throw new Error();
      events.songSearchPerformed(searchTerm, data.items.length);
      if (onSearchPerformed) onSearchPerformed();
      setSearchData(data);
      if (!data.items.length)
        setMessage("No matches. Try adding the artist’s name.");
    } catch {
      setMessage("Couldn’t search Spotify. Please try again.");
    } finally {
      setSearching(false);
    }
  }

  const cannotAdd = addingTrack !== null || !playlistId;

  async function addToPlaylist(trackId, source) {
    if (cannotAdd) return;
    setAddingTrack(trackId);
    setAddError(null);
    try {
      const response = await fetch("/api/add-to-playlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uris: [`spotify:track:${trackId}`],
          trackId,
          playlistId,
          username,
          roomNumber,
        }),
      });

      // Spotify rate limits and an existing room submission both use 429.
      const alreadySubmitted =
        response.status === 429 &&
        (await response.json()).code === "SONG_LIMIT_REACHED";
      if (!response.ok && !alreadySubmitted) {
        setAddError("Couldn’t add your song. Please try again.");
        return;
      }

      onSongAdded();
      if (alreadySubmitted)
        events.songAddRejected("already_added_one", roomNumber);
      else events.songAdded(source, roomNumber);
    } catch {
      setAddError("Couldn’t add your song. Please try again.");
    } finally {
      setAddingTrack(null);
    }
  }

  return (
    <>
      <h2>Pick your song</h2>
      <p>One song each. Keep yours a secret.</p>
      {addError && <Alert variant="danger">{addError}</Alert>}
      <Tabs
        activeKey={activeTab}
        onSelect={(k) => setActiveTab(k)}
        className="mb-3"
      >
        <Tab eventKey="search" title="Search">
          <form className="song-search" onSubmit={handleSubmit}>
            <FormControl
              type="search"
              enterKeyHint="search"
              aria-label="Song or artist"
              value={searchTerm}
              disabled={searching}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setMessage(null);
                setSearchData({ items: [] });
              }}
              placeholder="Song title or artist"
            />
            <Button
              type="submit"
              aria-label="Search Spotify"
              disabled={searching || !searchTerm.trim()}
            >
              {searching ? (
                <Spinner size="sm" />
              ) : (
                <Search aria-hidden="true" />
              )}
            </Button>
          </form>
          <div role="status">{message}</div>
          {searchData.items.map((result) => (
            <SongRow
              key={result.id}
              title={result.name}
              artist={result.artists[0].name}
              cover={(result.album.images[1] || result.album.images[0])?.url}
            >
              <Button
                aria-label={`Add ${result.name}`}
                onClick={() => addToPlaylist(result.id, "search")}
                disabled={cannotAdd}
              >
                {addingTrack === result.id ? "Adding…" : "Add"}
              </Button>
            </SongRow>
          ))}
          {!!searchData.items.length && (
            <p className="search-help">
              Can’t find it? Try adding the artist’s name.
            </p>
          )}
        </Tab>

        <Tab eventKey="myplaylists" title="My playlists">
          <UserSpotifyAuth onAuthChange={setIsUserAuthenticated} />
          {isUserAuthenticated && (
            <UserPlaylists
              onAdd={(id) => addToPlaylist(id, "user_playlist")}
              addingTrack={addingTrack}
              disabled={cannotAdd}
            />
          )}
        </Tab>
      </Tabs>
    </>
  );
}
