import React, { useEffect } from "react";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Link } from "react-router-dom";
import { PRIORITY_META, STATUS_META } from "../utils/formatters";

const DEFAULT_CENTER = [12.9716, 77.5946];

function createPriorityIcon(level, isSelected = false) {
  const color = (PRIORITY_META[level] || PRIORITY_META.MEDIUM).dot;
  const size = isSelected ? 22 : level === "CRITICAL" ? 18 : 15;
  const ring = isSelected ? "3px solid #0F2544" : "2px solid #FFFFFF";
  return L.divIcon({
    className: "civic-custom-marker",
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:${ring};box-shadow:0 2px 6px rgba(15,23,42,0.35);"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function createPickerIcon() {
  return L.divIcon({
    className: "civic-picker-marker",
    html: `<div style="width:20px;height:20px;border-radius:9999px;background:#1D4ED8;border:3px solid #FFFFFF;box-shadow:0 2px 8px rgba(29,78,216,0.5);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

function RecenterMap({ center, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (center && center[0] && center[1]) {
      map.setView(center, zoom || map.getZoom());
    }
  }, [center, zoom, map]);
  return null;
}

function MapClickHandler({ onSelectLocation }) {
  useMapEvents({
    click(e) {
      if (onSelectLocation) {
        onSelectLocation(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      }
    },
  });
  return null;
}

export function CivicMap({
  complaints = [],
  center = DEFAULT_CENTER,
  zoom = 13,
  height = "420px",
  selectable = false,
  selectedPosition = null,
  selectedComplaintId = null,
  onSelectLocation = null,
  detailLinkPrefix = "/complaints",
}) {
  const activeCenter =
    selectedPosition && selectedPosition[0] && selectedPosition[1]
      ? selectedPosition
      : center;

  return (
    <div
      className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
      style={{ height }}
    >
      <MapContainer
        center={activeCenter}
        zoom={zoom}
        scrollWheelZoom
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterMap center={activeCenter} zoom={zoom} />
        {selectable && <MapClickHandler onSelectLocation={onSelectLocation} />}

        {selectedPosition && (
          <Marker position={selectedPosition} icon={createPickerIcon()}>
            <Popup>
              <div className="caption-4">
                <p className="font-semibold text-civic-navy">Selected location</p>
                <p className="font-mono text-slate-600">
                  {selectedPosition[0].toFixed(6)}, {selectedPosition[1].toFixed(6)}
                </p>
              </div>
            </Popup>
          </Marker>
        )}

        {complaints.map((c) => {
          const lat = Number(c.latitude);
          const lng = Number(c.longitude);
          if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
          const level = c.effective_priority_level || c.priority_level;
          const statusLabel = (STATUS_META[c.status] || {}).label || c.status;
          const isSelected = selectedComplaintId === c.id;

          return (
            <Marker
              key={c.id}
              position={[lat, lng]}
              icon={createPriorityIcon(level, isSelected)}
            >
              <Popup>
                <div className="min-w-[210px] space-y-2 caption-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-civic-navy">
                      {c.reference_id}
                    </span>
                    <span
                      className="rounded px-2 py-0.5 caption-4 text-white"
                      style={{
                        backgroundColor: (PRIORITY_META[level] || PRIORITY_META.MEDIUM).dot,
                      }}
                    >
                      {level}
                    </span>
                  </div>
                  <p className="body-4 text-slate-900">{c.title}</p>
                  <p className="caption-5 text-slate-600">
                    {c.category_name} | {statusLabel}
                  </p>
                  <p className="caption-5 text-slate-500">{c.address}</p>
                  {typeof c.distance_meters === "number" && (
                    <p className="caption-4 text-civic-blue">
                      {c.distance_meters} m away
                    </p>
                  )}
                  <Link
                    to={`${detailLinkPrefix}/${c.id}`}
                    className="inline-block pt-1 button-xsm text-civic-blue hover:underline"
                  >
                    View issue details
                  </Link>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
