// components/SearchSpotify.js
import React, { useState, useEffect } from "react";
import {
  FormControl,
  Button,
  Row,
  Col,
  Spinner,
  Tabs,
  Tab,
  Alert,
} from "react-bootstrap";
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

  async function handleSubmit() {
    await fetch(
      `/api/search?searchTerm=${encodeURIComponent(searchTerm)}`,
    ).then(async (res) => {
      const data = await res.json();
      events.songSearchPerformed(searchTerm, data.items?.length || 0);
      if (onSearchPerformed) onSearchPerformed();
      setSearchData(data);
    });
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
      {hasAddedSong && addedSongInfo && (
        <Alert variant='info' className='mb-3'>
          <Alert.Heading>You've added your song!</Alert.Heading>
          <p className='mb-2'>
            <strong>{addedSongInfo.trackName}</strong> by{" "}
            {addedSongInfo.artistName}
          </p>
          <small className='text-muted d-block mb-2'>
            You can only add one song per room to keep things fair and fun!
          </small>
          {onGoToPlaylist && (
            <Button size='sm' onClick={onGoToPlaylist}>
              Go to the playlist →
            </Button>
          )}
        </Alert>
      )}

      <Tabs
        activeKey={activeTab}
        onSelect={(k) => setActiveTab(k)}
        className='mb-3'
      >
        <Tab eventKey='search' title='Search Songs' disabled={hasAddedSong}>
          {hasAddedSong ? (
            <Alert variant='warning' className='text-center'>
              You've already added a song to this playlist.
            </Alert>
          ) : (
            <>
              <Row>
                <Col>
                  <h2>Find a song</h2>
                  <FormControl
                    type='text'
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder='e.g. mr brightside killers'
                  />
                  <p className='search-hint'>
                    Tip: type the song and the artist together.
                  </p>
                  <Button
                    className='w-50 mt-2'
                    type='submit'
                    disabled={!searchTerm}
                    onClick={handleSubmit}
                  >
                    Search
                  </Button>
                </Col>
              </Row>
              {searchTerm ? (
                <Row>
                  <Col className='search-results'>
                    {searchData.items.map((result) => (
                      <Row key={result.id}>
                        <Col xs={12} sm={12} md={12} lg={12}>
                          <Row className='track'>
                            <Col
                              xs={4}
                              sm={4}
                              md={4}
                              lg={4}
                              className='track-image'
                            >
                              <img
                                src={result.album.images[1].url}
                                alt={result.name}
                              />
                            </Col>
                            <Col xs={8} sm={8} md={8} lg={8}>
                              <div className='track-title text-start'>
                                {result.name}
                              </div>
                              <div className='track-artist text-start'>
                                {result.artists[0].name}
                              </div>
                              <Button
                                className='mt-2'
                                onClick={() =>
                                  addToPlaylist(
                                    result.id,
                                    result.name,
                                    result.artists[0].name,
                                  )
                                }
                                disabled={loading}
                              >
                                {!loading ? (
                                  "Add to playlist"
                                ) : (
                                  <Spinner animation='border' role='status'>
                                    <span className='visually-hidden'>
                                      Loading...
                                    </span>
                                  </Spinner>
                                )}
                              </Button>
                            </Col>
                          </Row>
                        </Col>
                      </Row>
                    ))}
                    <Row>
                      <Col className='search-hint m-3'>
                        Not seeing your song? Add the artist name and search
                        again.
                      </Col>
                    </Row>
                  </Col>
                </Row>
              ) : (
                <Row>
                  <Col>
                    <p>{message}</p>
                  </Col>
                </Row>
              )}
            </>
          )}
        </Tab>

        <Tab
          eventKey='myplaylists'
          title='My Playlists'
          disabled={hasAddedSong}
        >
          {hasAddedSong ? (
            <Alert variant='warning' className='text-center'>
              You've already added a song to this playlist.
            </Alert>
          ) : (
            <>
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
            </>
          )}
        </Tab>
      </Tabs>
    </>
  );
}
