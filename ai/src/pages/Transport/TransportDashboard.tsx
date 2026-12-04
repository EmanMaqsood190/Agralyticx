
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Truck, CheckCircle, Navigation, Compass, ChevronDown, ChevronUp,
  MapPin, Package, Weight, Calendar, Phone, Route as RouteIcon, Clock,
  X, Trash2
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { db } from '../../services/db';
import type { TransportBooking } from '../../types';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import transportBgImage from '../../assets/transport-dashboard-bg.png';
import { DEFAULT_CENTER, getCoords, haversineKm } from '../../utils/freight';

// Fix Leaflet's default marker icons under Vite.
delete (L.Icon.Default.prototype as unknown as {
  _getIconUrl?: unknown;
})._getIconUrl;

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow
});

// Destination marker.
const destinationIcon = new L.Icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
  className: 'transport-destination-marker'
});

// Keep the map synced with the selected request.
const MapViewSync: React.FC<{
  bounds: [[number, number], [number, number]];
}> = ({ bounds }) => {
  const map = useMap();

  useEffect(() => {
    map.flyToBounds(bounds, {
      padding: [40, 40],
      maxZoom: 10,
      duration: 0.6
    });
  }, [bounds, map]);

  return null;
};

const STATUS_STYLES: Record<
  TransportBooking['status'],
  { label: string; className: string }
> = {
  Pending: {
    label: 'Pending',
    className: 'bg-amber-100 text-amber-800'
  },
  Closed: {
    label: 'Closed (drivers full)',
    className: 'bg-amber-100 text-amber-800'
  },
  Accepted: {
    label: 'Accepted',
    className: 'bg-[#E8F5E9] text-[#2E7D32]'
  },
  'In Transit': {
    label: 'In Transit',
    className: 'bg-[#8EC5E8]/30 text-[#1F6FA8]'
  },
  Delivered: {
    label: 'Delivered',
    className: 'bg-[#E8F5E9] text-[#2E7D32]'
  },
  Cancelled: {
    label: 'Cancelled',
    className: 'bg-red-100 text-red-700'
  }
};

export const TransportDashboard: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [requests, setRequests] = useState<TransportBooking[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Always load the bookings visible to this specific driver.
  const loadData = useCallback(() => {
    if (!user?.userId) {
      setRequests([]);
      setSelectedId(null);
      setExpandedId(null);
      return;
    }

    const list = db.getTransportBookingsForDriver(user.userId);

    setRequests(list);

    setSelectedId((previous) => {
      if (previous && list.some((booking) => booking.id === previous)) {
        return previous;
      }

      return list[0]?.id ?? null;
    });

    setExpandedId((previous) => {
      if (previous && list.some((booking) => booking.id === previous)) {
        return previous;
      }

      return null;
    });
  }, [user?.userId]);

  useEffect(() => {
    loadData();

    const unsubscribeBookings = db.subscribe(
      'agralyticx_transport_bookings',
      loadData
    );

    const unsubscribeHidden = user?.userId
      ? db.subscribe(
          `agralyticx_transport_hidden_${user.userId}`,
          loadData
        )
      : () => {};

    return () => {
      unsubscribeBookings();
      unsubscribeHidden();
    };
  }, [loadData, user?.userId]);

  const handleAcceptRequest = (bookingId: string) => {
    if (!user?.userId || busyId) return;

    setBusyId(bookingId);
    setActionMessage(null);

    try {
      const result = db.acceptTransportBooking(
        bookingId,
        user.userId,
        user.name,
        user.phone
      );

      if (!result.success) {
        setActionMessage(
          result.error === 'BOOKING_CLOSED'
            ? 'This delivery request is no longer available.'
            : result.error === 'ALREADY_ACCEPTED'
              ? 'You have already accepted this delivery.'
              : 'Could not accept this delivery request.'
        );
      } else {
        setActionMessage('Delivery request accepted successfully.');
      }

      loadData();
    } catch (error) {
      console.error('Accept transport booking failed:', error);
      setActionMessage('Something went wrong while accepting the request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectRequest = (bookingId: string) => {
    if (!user?.userId || busyId) return;

    setBusyId(bookingId);
    setActionMessage(null);

    try {
      const result = db.rejectTransportBooking(
        bookingId,
        user.userId
      );

      if (!result.success) {
        setActionMessage(
          result.error === 'BOOKING_ALREADY_ACCEPTED'
            ? 'You have already accepted this request, so it cannot be rejected.'
            : result.error === 'BOOKING_NOT_FOUND'
              ? 'This delivery request could not be found.'
              : 'Could not reject this delivery request.'
        );

        loadData();
        return;
      }

      setExpandedId((previous) =>
        previous === bookingId ? null : previous
      );

      loadData();
      setActionMessage('Request rejected and removed from your list.');
    } catch (error) {
      console.error('Reject transport booking failed:', error);
      setActionMessage('Something went wrong while rejecting the request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveRequest = (bookingId: string) => {
    if (!user?.userId || busyId) return;

    setBusyId(bookingId);
    setActionMessage(null);

    try {
      const result = db.removeTransportBookingForDriver(
        bookingId,
        user.userId
      );

      if (!result.success) {
        setActionMessage(
          result.error === 'BOOKING_NOT_FOUND'
            ? 'This delivery request could not be found.'
            : 'Could not remove this delivery request.'
        );

        loadData();
        return;
      }

      setExpandedId((previous) =>
        previous === bookingId ? null : previous
      );

      loadData();
      setActionMessage('Request removed from your list.');
    } catch (error) {
      console.error('Remove transport booking failed:', error);
      setActionMessage('Something went wrong while removing the request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSelectRequest = (bookingId: string) => {
    setSelectedId(bookingId);
    setExpandedId((previous) =>
      previous === bookingId ? previous : bookingId
    );
  };

  const toggleExpanded = (bookingId: string) => {
    setExpandedId((previous) =>
      previous === bookingId ? null : bookingId
    );
    setSelectedId(bookingId);
  };

  const requestsWithGeo = useMemo(
    () =>
      requests.map((request) => {
        const from = getCoords(request.pickupLocation);
        const to = getCoords(request.destination);

        return {
          ...request,
          from,
          to,
          distanceKm:
            request.distanceKm ?? Math.round(haversineKm(from, to))
        };
      }),
    [requests]
  );

  const selected =
    requestsWithGeo.find((request) => request.id === selectedId) ||
    requestsWithGeo[0];

  const bounds: [[number, number], [number, number]] | null = selected
    ? [
        [
          Math.min(selected.from[0], selected.to[0]) - 0.15,
          Math.min(selected.from[1], selected.to[1]) - 0.15
        ],
        [
          Math.max(selected.from[0], selected.to[0]) + 0.15,
          Math.max(selected.from[1], selected.to[1]) + 0.15
        ]
      ]
    : null;

  return (
    <div className="transport-dashboard-bg max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          backgroundImage: `url(${transportBgImage})`,
          backgroundSize: '100% 100%',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          opacity: 0.45,
          zIndex: -1
        }}
      />

      <div className="glass-card rounded-3xl p-6 sm:p-8 border border-[#DDE8DD] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-[#E8F5E9] text-[#2E7D32]">
            🚚 {t.roles.transport}
          </span>

          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#1F2933]">
            {t.welcome},{' '}
            <span className="text-[#2E7D32]">{user?.name}</span>
          </h1>
        </div>
      </div>

      {actionMessage && (
        <div
          role="status"
          className="rounded-xl border border-[#DDE8DD] bg-white p-3 text-sm text-[#1F2933]"
        >
          <div className="flex items-center justify-between gap-3">
            <span>{actionMessage}</span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setActionMessage(null)}
              className="shrink-0 rounded-lg p-1 hover:bg-gray-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-3xl p-6 border border-[#DDE8DD] bg-white space-y-4">
          <h3 className="text-lg font-bold text-[#1F2933] flex items-center gap-2">
            <Truck className="w-5 h-5 text-[#2E7D32]" />
            <span>Delivery Requests ({requestsWithGeo.length})</span>
          </h3>

          <div className="space-y-3 max-h-[34rem] overflow-y-auto pr-1">
            {requestsWithGeo.length === 0 && (
              <p className="text-sm text-[#5F6B63] py-6 text-center">
                No delivery requests right now.
              </p>
            )}

            {requestsWithGeo.map((r) => {
              const isSelected = selected?.id === r.id;
              const isExpanded = expandedId === r.id;
              const statusStyle =
                STATUS_STYLES[r.status] || STATUS_STYLES.Pending;
              const budget =
                r.budgetPkr ?? r.estimatedCostPkr ?? 9500;
              const driversNeeded = r.driversNeeded ?? 1;
              const driversAccepted = (r.drivers || []).length;
              const iAccepted = (r.drivers || []).some(
                (driver) => driver.driverId === user?.userId
              );
              const isBusy = busyId === r.id;

              return (
                <div
                  key={r.id}
                  className={`rounded-2xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#2E7D32] bg-[#E8F5E9]/40'
                      : 'border-[#DDE8DD] bg-[#F8FAF7] hover:bg-[#F1F6F0]'
                  }`}
                  onClick={() => handleSelectRequest(r.id)}
                >
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-full bg-[#E8F5E9] text-[#2E7D32]">
                        🌾 {r.cropCargo} ({r.quantityTons} Tons)
                      </span>

                      <span className="text-sm font-extrabold text-[#2E7D32] whitespace-nowrap">
                        Rs. {budget.toLocaleString()}
                      </span>
                    </div>

                    <div className="text-xs space-y-1 text-[#5F6B63]">
                      <p>
                        📍 From:{' '}
                        <strong className="text-[#1F2933]">
                          {r.pickupLocation}
                        </strong>
                      </p>
                      <p>
                        🏁 To:{' '}
                        <strong className="text-[#1F2933]">
                          {r.destination}
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${statusStyle.className}`}
                      >
                        {statusStyle.label}
                      </span>

                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#DDE8DD] text-[#5F6B63] flex items-center gap-1">
                        <RouteIcon className="w-3 h-3" />
                        {r.distanceKm} km
                      </span>

                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#DDE8DD] text-[#5F6B63] flex items-center gap-1">
                        <Truck className="w-3 h-3" />
                        {r.vehicleRequirement}
                      </span>

                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#DDE8DD] text-[#5F6B63]">
                        👨‍✈️ Drivers {driversAccepted}/{driversNeeded}
                      </span>

                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#DDE8DD] text-[#5F6B63] flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {r.scheduledDate}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpanded(r.id);
                      }}
                      className="text-[11px] font-bold text-[#2E7D32] flex items-center gap-1 pt-1"
                    >
                      {isExpanded ? (
                        <>
                          Hide details <ChevronUp className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          View details <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>

                    {isExpanded && (
                      <div className="pt-2 mt-1 border-t border-[#DDE8DD] text-xs text-[#5F6B63] space-y-1.5">
                        <p className="flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 text-[#2E7D32]" />
                          Cargo:{' '}
                          <span className="text-[#1F2933] font-semibold">
                            {r.cropCargo}
                          </span>
                        </p>

                        <p className="flex items-center gap-1.5">
                          <Weight className="w-3.5 h-3.5 text-[#2E7D32]" />
                          Weight:{' '}
                          <span className="text-[#1F2933] font-semibold">
                            {r.quantityTons} Tons
                          </span>
                        </p>

                        <p className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#2E7D32]" />
                          Est. Distance:{' '}
                          <span className="text-[#1F2933] font-semibold">
                            {r.distanceKm} km
                          </span>
                        </p>

                        <p className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#2E7D32]" />
                          Scheduled:{' '}
                          <span className="text-[#1F2933] font-semibold">
                            {r.scheduledDate}
                          </span>
                        </p>

                        <p className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-[#2E7D32]" />
                          Contact:{' '}
                          <span className="text-[#1F2933] font-semibold">
                            {r.requesterName} • {r.phone}
                          </span>
                        </p>

                        {(r.drivers || []).length > 0 && (
                          <p className="flex items-start gap-1.5">
                            <Truck className="w-3.5 h-3.5 text-[#2E7D32] mt-0.5" />
                            <span>
                              Drivers:{' '}
                              <span className="text-[#1F2933] font-semibold">
                                {(r.drivers || [])
                                  .map((driver) => driver.driverName)
                                  .join(', ')}
                              </span>
                            </span>
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#DDE8DD]">
                      <span className="text-[11px] text-[#5F6B63]">
                        By {r.requesterName}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        {r.status === 'Pending' && !iAccepted && (
                          <>
                            <button
                              type="button"
                              disabled={!!busyId}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAcceptRequest(r.id);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-[#2E7D32] hover:bg-[#1b4d1f] disabled:opacity-50 text-white font-bold text-xs"
                            >
                              <CheckCircle className="w-3.5 h-3.5 inline mr-1" />
                              {isBusy ? 'Please wait...' : 'Accept'}
                            </button>

                            <button
                              type="button"
                              disabled={!!busyId}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRejectRequest(r.id);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-red-100 hover:bg-red-200 disabled:opacity-50 text-red-700 font-bold text-xs"
                            >
                              <X className="w-3.5 h-3.5 inline mr-1" />
                              {isBusy ? 'Please wait...' : 'Reject'}
                            </button>
                          </>
                        )}

                        {iAccepted && (
                          <span className="text-xs font-bold text-[#2E7D32] flex items-center gap-1">
                            <CheckCircle className="w-3.5 h-3.5" />
                            You accepted
                          </span>
                        )}

                        <button
                          type="button"
                          disabled={!!busyId}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveRequest(r.id);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 disabled:opacity-50 text-gray-700 font-bold text-xs"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline mr-1" />
                          {isBusy ? 'Please wait...' : 'Remove'}
                        </button>

                        {!iAccepted &&
                          r.status !== 'Pending' &&
                          r.status !== 'Cancelled' && (
                            <span
                              className={`text-xs font-bold ${statusStyle.className} px-2 py-1 rounded-full`}
                            >
                              {statusStyle.label}
                            </span>
                          )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass-card rounded-3xl p-6 border border-[#DDE8DD] bg-white space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-[#1F2933] flex items-center gap-2">
              <Navigation className="w-5 h-5 text-[#2E7D32]" />
              <span>Freight Route Navigator</span>
            </h3>

            {selected && (
              <span className="text-xs font-bold text-[#2E7D32] whitespace-nowrap">
                {selected.distanceKm} km • Rs.{' '}
                {(
                  selected.budgetPkr ??
                  selected.estimatedCostPkr ??
                  9500
                ).toLocaleString()}
              </span>
            )}
          </div>

          <div className="h-72 rounded-2xl overflow-hidden border border-[#DDE8DD] relative z-0">
            <MapContainer
              center={selected ? selected.from : DEFAULT_CENTER}
              zoom={8}
              scrollWheelZoom
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              {requestsWithGeo.map((r) => (
                <Marker
                  key={r.id}
                  position={r.from}
                  eventHandlers={{
                    click: () => handleSelectRequest(r.id)
                  }}
                >
                  <Popup>
                    <div className="text-xs space-y-0.5">
                      <p className="font-bold">
                        {r.cropCargo} ({r.quantityTons} Tons)
                      </p>
                      <p>📍 Pickup: {r.pickupLocation}</p>
                      <p>🏁 To: {r.destination}</p>
                      <p>
                        Rs.{' '}
                        {(
                          r.budgetPkr ??
                          r.estimatedCostPkr ??
                          9500
                        ).toLocaleString()}{' '}
                        • {r.distanceKm} km
                      </p>
                    </div>
                  </Popup>
                </Marker>
              ))}

              {selected && (
                <>
                  <Marker position={selected.to} icon={destinationIcon}>
                    <Popup>Destination: {selected.destination}</Popup>
                  </Marker>

                  <Polyline
                    positions={[selected.from, selected.to]}
                    color="#2E7D32"
                    weight={4}
                  />
                </>
              )}

              {bounds && <MapViewSync bounds={bounds} />}
            </MapContainer>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#E8F5E9]/60 border border-[#DDE8DD] text-xs text-[#2E7D32] font-semibold">
            {selected
              ? `🚛 ${selected.pickupLocation} → ${selected.destination}. Avoiding narrow rural unpaved tracks where possible.`
              : '🚛 Select a delivery request to preview its route.'}
          </div>
        </div>
      </div>
    </div>
  );
};
