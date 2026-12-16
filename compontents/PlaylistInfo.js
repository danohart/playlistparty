import useSWR from "swr";
import fetcher from "../lib/fetcher";
import { Spotify } from "react-bootstrap-icons";

export default function GetPlaylist({ playlistId }) {
  const { data, error, isLoading } = useSWR(
    `/api/get-playlist?playlistId=${playlistId}`,
    fetcher,
  );
  if (isLoading) return <p>Loading playlist…</p>;
  if (error || !data?.uri) return <p>Couldn’t load the Spotify playlist.</p>;

  return (
    <div className="party-bar playlist-info">
      <h2>{data.name}</h2>
      <a
        className="btn btn-primary"
        href={`https://open.spotify.com/playlist/${data.uri.split(":")[2]}`}
        target="_blank"
        rel="noreferrer"
      >
        <Spotify aria-hidden="true" /> Open Spotify
      </a>
    </div>
  );
}
