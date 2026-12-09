"use client";

import { useState } from "react";
import {
  useAgencyBranches,
  useAgencyZones,
  useCreateZone,
  useDeleteZone,
} from "@/modules/agency/hooks/agency.hook";
import { useCities } from "@/modules/catalog/hooks/catalog.hook";
import { PermissionGate } from "@/modules/agency/components/permission-gate";
import { formatMoneyCents, wholeUnitsToCents } from "@/shared/utils/money";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/shared/components/states";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Select } from "@/shared/components/ui/select";

export default function AgencyZonesPage() {
  return (
    <PermissionGate permission="zones:manage">
      <DeliveryPrices />
    </PermissionGate>
  );
}

function DeliveryPrices() {
  const branches = useAgencyBranches();
  const cities = useCities();
  const [branchId, setBranchId] = useState("");
  const [cityId, setCityId] = useState("");
  const [airport, setAirport] = useState("");
  const [fee, setFee] = useState("");
  const zones = useAgencyZones(branchId);
  const save = useCreateZone(branchId);
  const remove = useDeleteZone(branchId);
  const branch = branches.data?.find((row) => row.id === branchId);
  const countryId = cities.data?.find(
    (row) => row.id === branch?.cityId,
  )?.countryId;
  const destinations = (cities.data ?? []).filter(
    (row) => countryId && row.countryId === countryId,
  );
  const city = destinations.find((row) => row.id === cityId);
  const base = zones.data?.find(
    (row) => row.cityId === cityId && !row.airportCode && row.isActive,
  );
  const valid =
    !!city &&
    /^\d+(\.\d{1,2})?$/.test(fee) &&
    Number.isSafeInteger(wholeUnitsToCents(Number(fee))) &&
    wholeUnitsToCents(Number(fee)) <= 2147483647 &&
    (!airport || (/^[A-Z]{3}$/.test(airport) && !!base));
  return (
    <div className="w-full space-y-6">
      <header>
        <h1 className="font-display text-3xl">
          Delivery and collection prices
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Set one price per destination city. Add an optional airport price that
          replaces the city price when that airport is selected.
        </p>
      </header>
      {branches.isPending || cities.isPending ? (
        <LoadingState label="Loading branches and cities…" />
      ) : branches.isError || cities.isError ? (
        <ErrorState
          title="Could not load destinations"
          message="Refresh the branches and cities before editing prices."
          onRetry={() => {
            void branches.refetch();
            void cities.refetch();
          }}
        />
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="delivery-origin">Origin branch</Label>
            <Select
              id="delivery-origin"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setCityId("");
                setAirport("");
                setFee("");
                save.reset();
              }}
            >
              <option value="">Select a branch</option>
              {branches.data.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name} · {row.city?.name}
                </option>
              ))}
            </Select>
          </div>
          {branchId ? (
            <>
              <section className="space-y-5 rounded-2xl border border-border bg-surface p-6">
                <h2 className="text-lg font-semibold">
                  City base price or airport override
                </h2>
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="delivery-city">Destination city</Label>
                    <Select
                      id="delivery-city"
                      value={cityId}
                      onChange={(e) => {
                        setCityId(e.target.value);
                        setAirport("");
                        setFee("");
                        save.reset();
                      }}
                    >
                      <option value="">Select a city</option>
                      {destinations.map((row) => (
                        <option key={row.id} value={row.id}>
                          {row.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="delivery-airport">
                      Airport code (optional)
                    </Label>
                    <Input
                      id="delivery-airport"
                      placeholder="STI"
                      maxLength={3}
                      value={airport}
                      onChange={(e) => {
                        save.reset();
                        setAirport(
                          e.target.value.toUpperCase().replace(/[^A-Z]/g, ""),
                        );
                      }}
                    />
                    <p className="text-xs text-muted-foreground">
                      Leave empty for the city base price.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="delivery-price">Your fee · USD</Label>
                    <Input
                      id="delivery-price"
                      inputMode="decimal"
                      placeholder="100.00"
                      value={fee}
                      onChange={(e) => { save.reset(); setFee(e.target.value); }}
                    />
                    <p className="text-xs text-muted-foreground">
                      One charge for delivery and collection, per reservation.
                      Final renter pricing follows the platform pricing rules.
                    </p>
                  </div>
                </div>
                {airport && !base ? (
                  <p role="alert" className="text-sm text-warning">
                    Save an active base price for this city before adding an
                    airport price.
                  </p>
                ) : null}
                <p className="text-sm text-muted-foreground">
                  Without a specific airport price, the city price applies. An
                  airport price is the full replacement amount, never an
                  additional charge. Saving an existing destination updates its
                  price; existing bookings keep their agreed price.
                </p>
                <Button
                  disabled={!valid || save.isPending}
                  onClick={() => {
                    if (!city) return;
                    save.mutate({
                      name: city.name,
                      cityId: city.id,
                      feeCents: wholeUnitsToCents(Number(fee)),
                      ...(airport ? { airportCode: airport } : {}),
                    });
                  }}
                >
                  {save.isPending ? "Saving…" : "Save price"}
                </Button>
                {save.isError ? (
                  <p role="alert" className="text-sm text-destructive">
                    {save.error.message}
                  </p>
                ) : save.isSuccess ? (
                  <p role="status" className="text-sm text-success">
                    Delivery price saved.
                  </p>
                ) : null}
              </section>
              {remove.isError ? <p role="alert" className="text-sm text-destructive">{remove.error.message}</p> : null}
              {zones.isPending ? (
                <LoadingState label="Loading prices…" />
              ) : zones.isError ? (
                <ErrorState
                  title="Could not load delivery prices"
                  message={zones.error.message}
                  onRetry={() => zones.refetch()}
                />
              ) : !zones.data.length ? (
                <EmptyState
                  title="No delivery prices yet"
                  description="Add a city price to appear in searches for that destination."
                />
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left">
                        <th className="p-4">Destination</th>
                        <th className="p-4">Type</th>
                        <th className="p-4">
                          Your fee · delivery + collection
                        </th>
                        <th className="p-4">Status</th>
                        <th className="p-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {zones.data.map((row) => (
                        <tr key={row.id} className="border-b border-border">
                          <td className="p-4">{row.name}</td>
                          <td className="p-4">
                            {row.airportCode
                              ? "Airport override"
                              : row.cityId
                                ? "City base"
                                : "Legacy named location"}
                          </td>
                          <td className="p-4 tabular-nums">
                            {formatMoneyCents(row.feeCents)}
                          </td>
                          <td className="p-4">
                            {row.isActive ? "Active" : "Inactive"}
                          </td>
                          <td className="p-4">
                            <div className="flex gap-2">
                              {row.cityId ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setCityId(row.cityId ?? "");
                                    setAirport(row.airportCode ?? "");
                                    setFee((row.feeCents / 100).toFixed(2));
                                    save.reset();
                                  }}
                                >
                                  Edit / reactivate
                                </Button>
                              ) : null}
                              {row.isActive ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={remove.isPending}
                                  onClick={() => remove.mutate(row.id)}
                                >
                                  Disable
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Select the branch that will deliver the vehicle.
            </p>
          )}
        </>
      )}
    </div>
  );
}
