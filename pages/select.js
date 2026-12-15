import React, { useState, useEffect, useRef } from "react";
import Pusher from "pusher-js";
import { useRouter } from "next/router";
import {
  Button,
  FormControl,
  ToastContainer,
  Spinner,
  Badge,
  Tab,
  Tabs,
  Offcanvas,
} from "react-bootstrap";
import Meta from "@/compontents/Meta";
import PartyBrand from "@/compontents/PartyBrand";
import {
  ChatDots,
  BoxArrowRight,
  MusicNoteList,
  PlusCircle,
  CheckCircleFill,
} from "react-bootstrap-icons";
import SearchSpotify from "@/compontents/SearchSpotify";
import PlaylistInfo from "@/compontents/PlaylistInfo";
import ChatNotifications from "@/compontents/ChatMessage";
import Link from "next/link";
import PlaylistReveal from "@/compontents/PlaylistReveal";
import { events, getClientId } from "@/lib/analytics";

export default function Select({
  username,
  room,
  spotifyPlaylist,
  clearSession,
}) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [playlistId, setPlaylistId] = useState(spotifyPlaylist);
  const [user, setUser] = useState(username);
  const [roomNumber, setRoomNumber] = useState(room);
  const [chats, setChats] = useState([]);
  const [showChat, setShowChat] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [onlineUserCount, setOnlineUsersCount] = useState(0);
  const [messageToSend, setMessageToSend] = useState("");
  const [activeTab, setActiveTab] = useState("search");
  const sessionStartTime = useRef(Date.now());
  const peakCountRef = useRef(0);
  const onlineCountRef = useRef(0);
  const roomEnteredFiredRef = useRef(false);
  const reachedSearchTabRef = useRef(true); // "search" is the default tab
  const performedSearchRef = useRef(false);
  const hasExitedRef = useRef(false);
  const [isLeader, setIsLeader] = useState(false);
  const [initialAddedTrackIds, setInitialAddedTrackIds] = useState([]);
  // Whether this player has submitted their song (drives where they land and
  // whether a live reveal may pull them over to the Playlist tab).
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const roomBody = useRef(null);
  const [playlistHasNews, setPlaylistHasNews] = useState(false);

  // Already submitted on this device (e.g. after a refresh)? Open on Playlist.
  useEffect(() => {
    if (!user || !roomNumber) return;
    try {
      const userSongs = JSON.parse(
        window.localStorage.getItem(`userSongs-${roomNumber}`) || "{}",
      );
      if (Object.hasOwn(userSongs, user)) {
        setHasSubmitted(true);
        setActiveTab("playlist");
      }
    } catch (err) {
      console.error("Error reading submitted songs:", err);
    }
  }, [user, roomNumber]);

  useEffect(() => {
    if (!user || !roomNumber) {
      const storedUsername = window.localStorage.getItem("chatName");
      const storedRoom = window.localStorage.getItem("roomNumber");
      const storedPlaylistId = window.localStorage.getItem("playlistId");

      if (!storedUsername || !storedRoom) {
        router.push("/");
        return;
      }

      setUser(JSON.parse(storedUsername));
      setRoomNumber(JSON.parse(storedRoom));
      if (storedPlaylistId) {
        setPlaylistId(JSON.parse(storedPlaylistId));
      }
    }
    setIsLoading(false);
  }, [user, roomNumber]);

  // Claim/read the room's leader. Whoever gets here first (normally the
  // creator, who lands on this page before anyone can follow the invite link)
  // becomes the leader; everyone else just learns who it is. Safe to re-run on
  // refresh — it never steals leadership, only reports it.
  useEffect(() => {
    if (!roomNumber) return;

    const clientId = getClientId();
    fetch("/api/room/init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roomNumber, clientId }),
    })
      .then((res) => res.json())
      .then((data) => {
        setIsLeader(data.leaderId === clientId);
        setInitialAddedTrackIds(data.addedTrackIds || []);
      })
      .catch((err) => console.error("Error initializing room leader:", err));
  }, [roomNumber]);

  async function setPlaylistIdForRoom(playlistId) {
    await fetch("/api/pusher/playlist", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ playlistId, username: user, roomNumber }),
    });
  }

  useEffect(() => {
    if (!user) return;

    const pusher = new Pusher(process.env.NEXT_PUBLIC_PUSHER_KEY, {
      cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER,
      authEndpoint: `api/pusher/auth`,
      auth: { params: { username: user, playlistId } },
    });

    // Main presence channel for user tracking and chat
    const channel = pusher.subscribe(`presence-playlist-shuffle-${roomNumber}`);

    // Playlist channel for handling playlist-specific events
    const playlistChannel = pusher.subscribe(
      `presence-cache-playlist-shuffle-${roomNumber}-playlist`,
    );

    // Only handle VIP status and playlist ID on playlist channel
    playlistChannel.bind("pusher:subscription_succeeded", (members) => {
      if (members.me.info.isVip) {
        setPlaylistIdForRoom(members.me.info.playlistId);
      }
    });

    // Handle playlist ID updates
    playlistChannel.bind("playlist-id", function (data) {
      setPlaylistId(data.playlistId);
      window.localStorage.setItem(
        "playlistId",
        JSON.stringify(data.playlistId),
      );
    });

    // Keep a ref copy of the online count so the Pusher callbacks (which do not
    // re-run on re-render) can read the current value, and track the peak.
    const setCount = (next) => {
      const value = Math.max(0, next);
      onlineCountRef.current = value;
      peakCountRef.current = Math.max(peakCountRef.current, value);
      setOnlineUsersCount(value);
    };

    playlistChannel.bind("pusher:subscription_succeeded", (members) => {
      setCount(members.count);

      // Fire room_entered once, with the real participant count.
      if (!roomEnteredFiredRef.current) {
        roomEnteredFiredRef.current = true;
        events.markRoomEntered(roomNumber);
        events.roomEntered(roomNumber, members.count);
      }

      const currentUsers = [];
      members.each((member) => {
        currentUsers.push({
          username: member.info.username,
          icon: member.info.emoji,
        });
      });
      setOnlineUsers(currentUsers);
    });

    playlistChannel.bind("pusher:member_added", (member) => {
      setCount(onlineCountRef.current + 1);
      events.roomParticipantChanged(
        roomNumber,
        onlineCountRef.current,
        peakCountRef.current,
      );
      setOnlineUsers((prevUsers) => [
        ...prevUsers,
        {
          username: member.info.username,
          icon: member.info.emoji,
        },
      ]);
    });

    playlistChannel.bind("pusher:member_removed", (member) => {
      setCount(onlineCountRef.current - 1);
      events.roomParticipantChanged(
        roomNumber,
        onlineCountRef.current,
        peakCountRef.current,
      );
      setOnlineUsers((prevUsers) =>
        prevUsers.filter((user) => user.username !== member.info.username),
      );
    });

    // Handle chat messages. "add"/"reveal" are system events for the Playlist
    // tab (handled by PlaylistReveal's own subscription to this channel) —
    // real chat messages, sent from handleSubmit below, carry no `type`. Note:
    // an "add" event deliberately does not carry a username — see
    // pages/api/add-to-playlist.js — so nobody can learn who submitted a track
    // before the leader reveals it.
    channel.bind("playlist-update", function (data) {
      if (data.type) return;

      const { username, message } = data;
      setChats((prevState) => [...prevState, { username, message }]);
    });

    return () => {
      pusher.unsubscribe(`presence-playlist-shuffle-${roomNumber}`);
      pusher.unsubscribe(
        `presence-cache-playlist-shuffle-${roomNumber}-playlist`,
      );
      pusher.disconnect();
    };
  }, [user, roomNumber, playlistId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!messageToSend.trim()) return;

    await fetch("/api/pusher/update", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: messageToSend,
        username: user,
        roomNumber,
      }),
    });
    events.messageSent(roomNumber);
    setMessageToSend("");
  };

  const handleChatOpen = () => {
    events.chatOpened(roomNumber);
    setShowChat(true);
  };

  const handleTabChange = (tabName) => {
    if (tabName === "search") reachedSearchTabRef.current = true;
    if (tabName === "playlist") setPlaylistHasNews(false);
    events.tabChanged(tabName, roomNumber);
    setActiveTab(tabName);
  };

  const handleSongAdded = () => {
    setHasSubmitted(true);
    setActiveTab("playlist");
    setPlaylistHasNews(false);
    // A long results list can leave the confirmation above the viewport.
    roomBody.current?.scrollIntoView({ block: "start" });

    // Only persist a flag. Older entries with track details still count on reload.
    const key = `userSongs-${roomNumber}`;
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "{}");
      localStorage.setItem(key, JSON.stringify({ ...saved, [user]: true }));
    } catch (error) {
      console.warn("Could not save submission status", error);
    }
    events.tabChanged("playlist", roomNumber);
  };

  const confirmation = (
    <div className="submission-note" role="status">
      <CheckCircleFill aria-hidden="true" size={20} />
      You’ve already submitted a song for this party.
    </div>
  );

  // The host revealed a song. Pull players who are done over to see it, but
  // never yank someone who's still searching — just flag the tab instead.
  const handleReveal = () => {
    if (hasSubmitted) {
      handleTabChange("playlist");
    } else if (activeTab !== "playlist") {
      setPlaylistHasNews(true);
    }
  };

  const buildExitPayload = (reason) => {
    const sessionDurationSec = Math.floor(
      (Date.now() - sessionStartTime.current) / 1000,
    );
    let songsAdded = 0;
    try {
      const userSongs = JSON.parse(
        localStorage.getItem(`userSongs-${roomNumber}`) || "{}",
      );
      songsAdded = userSongs[user] ? 1 : 0;
    } catch (e) {
      /* ignore */
    }
    return {
      session_duration_sec: sessionDurationSec,
      songs_added: songsAdded,
      peak_user_count: peakCountRef.current,
      reached_search_tab: reachedSearchTabRef.current,
      performed_search: performedSearchRef.current,
      reason,
    };
  };

  const fireExit = (reason, options) => {
    if (hasExitedRef.current || !roomNumber) return;
    hasExitedRef.current = true;
    events.roomExited(roomNumber, buildExitPayload(reason), options);
  };

  // Most people leave by closing the tab, not the button — capture that too.
  useEffect(() => {
    const onPageHide = () => fireExit("tab_close", { beacon: true });
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        fireExit("tab_close", { beacon: true });
      }
    };
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomNumber, user]);

  const handleLeaveRoom = () => {
    fireExit("leave_button");
    clearSession();
    router.push("/");
  };

  if (isLoading) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-100">
        <Spinner animation="border" role="status">
          <span className="visually-hidden">Loading...</span>
        </Spinner>
      </div>
    );
  }

  return (
    <>
      <ToastContainer position="top-end" className="position-fixed">
        {chats.map((chat, id) => (
          <ChatNotifications chats={chat} showChat={showChat} key={id} />
        ))}
      </ToastContainer>

      <Meta title={`Room ${roomNumber}`} />

      <header className="room-header">
        <div className="pp-wrap">
          <div className="party-bar">
            <Link href="/">
              <PartyBrand />
            </Link>
            <Button variant="link" onClick={handleLeaveRoom}>
              Leave <BoxArrowRight aria-hidden="true" />
            </Button>
          </div>
          <div className="party-bar room-code">
            <h1>Room {roomNumber}</h1>
            <Button variant="dark" onClick={handleChatOpen}>
              <ChatDots aria-hidden="true" /> Chat
            </Button>
          </div>
          <div className="room-players">
            <strong>{onlineUserCount} online</strong>
            {onlineUsers.map((player) => (
              <span key={player.username}>
                {player.icon} {player.username}
              </span>
            ))}
          </div>
        </div>
      </header>

      <div className="room-body" ref={roomBody}>
        <div className="pp-wrap">
          <Tabs
            activeKey={activeTab}
            onSelect={handleTabChange}
            className="room-tabs"
          >
            <Tab
              eventKey="playlist"
              title={
                <>
                  <MusicNoteList aria-hidden="true" /> Playlist
                  {playlistHasNews && (
                    <Badge bg="danger" pill className="ms-2">
                      New
                    </Badge>
                  )}
                </>
              }
            >
              {hasSubmitted && confirmation}
              {playlistId && (
                <>
                  <PlaylistInfo playlistId={playlistId} />
                  <PlaylistReveal
                    playlistId={playlistId}
                    username={user}
                    roomNumber={roomNumber}
                    isLeader={isLeader}
                    initialAddedTrackIds={initialAddedTrackIds}
                    onReveal={handleReveal}
                  />
                </>
              )}
            </Tab>
            <Tab
              eventKey="search"
              title={
                <>
                  <PlusCircle aria-hidden="true" /> Add song
                </>
              }
            >
              {hasSubmitted ? (
                <>
                  {confirmation}
                  <Button
                    className="w-100"
                    onClick={() => handleTabChange("playlist")}
                  >
                    Back to playlist
                  </Button>
                </>
              ) : (
                <SearchSpotify
                  playlistId={playlistId}
                  username={user}
                  roomNumber={roomNumber}
                  onSearchPerformed={() => {
                    performedSearchRef.current = true;
                  }}
                  onSongAdded={handleSongAdded}
                />
              )}
            </Tab>
          </Tabs>
        </div>
      </div>

      <Offcanvas
        show={showChat}
        onHide={() => setShowChat(false)}
        placement="end"
        className="chat-sidebar"
      >
        <Offcanvas.Header closeButton>
          <Offcanvas.Title>Chat</Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body>
          <div className="chat-messages">
            {!chats.length && (
              <p className="chat-empty">
                <strong>Start the chat</strong>
                Say hi or make your first guess.
              </p>
            )}
            {chats.map((chat, index) => (
              <div
                key={index}
                className={`message ${
                  chat.username === user ? "message-sent" : "message-received"
                }`}
              >
                <div className="username">{chat.username}</div>
                <div>{chat.message}</div>
              </div>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="chat-input w-100">
            <div className="d-flex gap-2">
              <FormControl
                type="text"
                value={messageToSend}
                onChange={(e) => setMessageToSend(e.target.value)}
                aria-label="Message"
                placeholder="Type a message…"
                className="flex-grow-1"
              />
              <Button
                type="submit"
                disabled={!messageToSend.trim()}
                className="vaporwave-btn-primary"
              >
                Send
              </Button>
            </div>
          </form>
        </Offcanvas.Body>
      </Offcanvas>
    </>
  );
}

Select.fullBleed = true;
