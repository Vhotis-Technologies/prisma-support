import { SUPPORT_API } from "../../lib/routes";
import { getData } from "./client";

export type PlacePrediction = {
  place_id: string;
  description: string;
  structured_formatting?: {
    main_text?: string;
    secondary_text?: string;
  };
};

export type PlaceSelection = {
  address: string;
  latitude: string;
  longitude: string;
};

export async function searchPlaces(input: string): Promise<PlacePrediction[]> {
  const data = await getData<{ predictions?: PlacePrediction[] }>(SUPPORT_API.placeAutocomplete, {
    params: { input },
  });
  return (data.predictions ?? []).filter((item) => item.place_id && item.description);
}

export async function selectPlace(placeId: string, fallback: string): Promise<PlaceSelection> {
  const data = await getData<{
    result?: {
      formatted_address?: string;
      geometry?: { location?: { lat?: number; lng?: number } };
    };
  }>(SUPPORT_API.placeDetails, { params: { place_id: placeId } });
  const location = data.result?.geometry?.location;
  const latitude = location?.lat;
  const longitude = location?.lng;
  if (latitude == null || longitude == null) {
    throw new Error("That place has no map point.");
  }
  const address = (data.result?.formatted_address || fallback).trim();
  if (!address) throw new Error("That place has no address.");
  return {
    address: address.slice(0, 255),
    latitude: latitude.toFixed(8),
    longitude: longitude.toFixed(8),
  };
}
