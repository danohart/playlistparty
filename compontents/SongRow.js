import { MusicNote } from "react-bootstrap-icons";

export default function SongRow({ title, artist, cover, children }) {
  return (
    <div className="song-row">
      {cover ? (
        <img src={cover} width="52" height="52" alt="" />
      ) : (
        <MusicNote size={36} aria-hidden="true" />
      )}
      <div>
        <strong>{title}</strong>
        <span>{artist}</span>
      </div>
      {children}
    </div>
  );
}
