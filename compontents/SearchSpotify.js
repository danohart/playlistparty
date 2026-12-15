// components/SearchSpotify.js
import React, { useState, useEffect } from "react";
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
import addSongsMessage from "./ResponseMessages";
import UserSpotifyAuth from "./UserSpotifyAuth";
import UserPlaylists from "./UserPlaylists";
import { events } from "@/lib/analytics";

export default function SearchSpotify({
  playlistId,
  username,
  roomNumber,
  onSearchPerformed,
  onSongAdded,
  onGoToPlaylist,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [searchData, setSearchData] = useState({ items: [] });
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isUserAuthenticated, setIsUserAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState("search");
  const [hasAddedSong, setHasAddedSong] = useState(false);
  const [addedSongInfo, setAddedSongInfo] = useState(null);

  // Check if user has already added a song to this room
  useEffect(() => {
    if (username && roomNumber) {
      const userSongs = JSON.parse(
        localStorage.getItem(`userSongs-${roomNumber}`) || "{}",
      );
      if (userSongs[username]) {
        setHasAddedSong(true);
        setAddedSongInfo(userSongs[username]);
      } else {
        setHasAddedSong(false);
        setAddedSongInfo(null);
      }
    }
  }, [username, roomNumber]);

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

  function addToPlaylist(song, songName, artistName) {
    // Check again before adding
    if (hasAddedSong) {
      alert("You've already added a song to this playlist!");
      return;
    }

    const songUri = "spotify:track:" + song;
    setLoading(true);

    fetch("/api/add-to-playlist", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        uris: [songUri],
        trackId: song,
        playlistId,
        username,
        roomNumber,
      }),
    })
      .then(async (res) => {
        if (res.ok) {
          // Store that this user has added a song
          const userSongs = JSON.parse(
            localStorage.getItem(`userSongs-${roomNumber}`) || "{}",
          );
          userSongs[username] = {
            trackId: song,
            trackName: songName,
            artistName: artistName,
            addedAt: new Date().toISOString(),
          };
          localStorage.setItem(
            `userSongs-${roomNumber}`,
            JSON.stringify(userSongs),
          );

          events.songAdded("search", roomNumber);
          setHasAddedSong(true);
          setAddedSongInfo(userSongs[username]);
          setMessage(addSongsMessage("songs", res.status));
          if (onSongAdded) onSongAdded();
        } else if (res.status === 429) {
          // Server-side rate limit: user already added a song
          events.songAddRejected("already_added_one", roomNumber);
          const data = await res.json();
          setMessage(
            data.error || "You have already added a song to this room",
          );
          setHasAddedSong(true);
        } else {
          setMessage(addSongsMessage("songs", res.status));
        }
        setSearchData({ items: [] });
        setSearchTerm("");
        setTimeout(() => setMessage(null), 5000);
      })
      .catch((error) => {
        console.error("Error adding song:", error);
      })
      .finally(() => {
        setLoading(false);
      });
  }

  return (
    <>
      {hasAddedSong && !addedSongInfo && <p>You’ve already added your song.</p>}
      {hasAddedSong && addedSongInfo && (
        <Alert variant="info" className="mb-3">
          <Alert.Heading>You've added your song!</Alert.Heading>
          <p className="mb-2">
            <strong>{addedSongInfo.trackName}</strong> by{" "}
            {addedSongInfo.artistName}
          </p>
          <small className="text-muted d-block mb-2">
            You can only add one song per room to keep things fair and fun!
          </small>
          {onGoToPlaylist && (
            <Button size="sm" onClick={onGoToPlaylist}>
              Go to the playlist →
            </Button>
          )}
        </Alert>
      )}

      {!hasAddedSong && (
        <>
          <h2>Pick your song</h2>
          <p>One song each. Keep yours a secret.</p>
          <Tabs
            activeKey={activeTab}
            onSelect={(k) => setActiveTab(k)}
            className="mb-3"
          >
            <Tab eventKey="search" title="Search" disabled={hasAddedSong}>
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
                  cover={
                    (result.album.images[1] || result.album.images[0])?.url
                  }
                >
                  <Button
                    aria-label={`Add ${result.name}`}
                    onClick={() =>
                      addToPlaylist(
                        result.id,
                        result.name,
                        result.artists[0].name,
                      )
                    }
                    disabled={loading || !playlistId}
                  >
                    Add
                  </Button>
                </SongRow>
              ))}
              {!!searchData.items.length && (
                <p className="search-help">
                  Can’t find it? Try adding the artist’s name.
                </p>
              )}
            </Tab>

            <Tab
              eventKey="myplaylists"
              title="My playlists"
              disabled={hasAddedSong}
            >
              <UserSpotifyAuth onAuthChange={setIsUserAuthenticated} />
              {isUserAuthenticated && (
                <UserPlaylists
                  playlistId={playlistId}
                  username={username}
                  roomNumber={roomNumber}
                  onSongAdded={(trackId, trackName, artistName) => {
                    const userSongs = JSON.parse(
                      localStorage.getItem(`userSongs-${roomNumber}`) || "{}",
                    );
                    userSongs[username] = {
                      trackId,
                      trackName,
                      artistName,
                      addedAt: new Date().toISOString(),
                    };
                    localStorage.setItem(
                      `userSongs-${roomNumber}`,
                      JSON.stringify(userSongs),
                    );
                    setHasAddedSong(true);
                    setAddedSongInfo(userSongs[username]);
                    if (onSongAdded) onSongAdded();
                  }}
                />
              )}
            </Tab>
          </Tabs>
        </>
      )}
    </>
  );
}
