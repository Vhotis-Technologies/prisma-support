import { useEffect, useState } from "react";
import { loadError } from "../lib/load";
import { searchPlaces, selectPlace, type PlacePrediction, type PlaceSelection } from "../store/api/placeApi";

type VenueAddressFieldProps = {
  address: string;
  latitude: string;
  longitude: string;
  onChange: (next: PlaceSelection) => void;
};

/** Search Google Places and store the formatted address with its map point. */
export default function VenueAddressField({ address, latitude, longitude, onChange }: VenueAddressFieldProps) {
  const [query, setQuery] = useState(address);
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matched = Boolean(latitude && longitude) && query === address;

  useEffect(() => {
    setQuery(address);
  }, [address]);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2 || text === address) {
      setPredictions([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearching(true);
      setError(null);
      void searchPlaces(text)
        .then((rows) => {
          if (!cancelled) setPredictions(rows);
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setPredictions([]);
            setError(loadError(err, "Address search is unavailable."));
          }
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [address, query]);

  async function choose(prediction: PlacePrediction) {
    setSearching(true);
    setError(null);
    setPredictions([]);
    try {
      const selected = await selectPlace(prediction.place_id, prediction.description);
      setQuery(selected.address);
      onChange(selected);
    } catch (err: unknown) {
      setError(loadError(err, "Could not load that address."));
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="address-search">
      <label className="field">
        <span>Address</span>
        <span className="address-search-input">
          <input
            value={query}
            autoComplete="off"
            placeholder="Search for the venue"
            onChange={(event) => {
              const next = event.target.value;
              setQuery(next);
              if (next !== address && (latitude || longitude)) {
                onChange({ address, latitude: "", longitude: "" });
              }
            }}
            required
          />
          {searching ? <span className="address-search-status">Searching…</span> : null}
        </span>
        <span className="field-hint">Choose a result so the address and map point stay together.</span>
      </label>
      {error ? <p className="field-error">{error}</p> : null}
      {predictions.length > 0 ? (
        <ul className="address-suggestions">
          {predictions.map((item) => (
            <li key={item.place_id}>
              <button type="button" onClick={() => void choose(item)}>
                <strong>{item.structured_formatting?.main_text || item.description}</strong>
                {item.structured_formatting?.secondary_text ? (
                  <span>{item.structured_formatting.secondary_text}</span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {matched ? (
        <div className="address-selected">
          <div>
            <strong>{address}</strong>
            <p>
              {latitude}, {longitude}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
