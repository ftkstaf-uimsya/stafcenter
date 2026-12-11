"use client";

import { useMemo } from "react";
import {
  buildNavGroups,
  type NavCounts,
  type NavGroup,
} from "@/lib/navigation/nav-config";
import { useSarpras } from "@/lib/supabase/sarpras-context";

/** Satu sumber menu & angka badge untuk sidebar, navigasi bawah, dan Beranda. */
export function useNavGroups(): { navGroups: NavGroup[]; counts: NavCounts } {
  const {
    rooms,
    assets,
    bookings,
    maintenanceLogs,
    consumables,
    lecturers,
    courses,
    campusOfficials,
    campusUnits,
    maintenanceVendors,
    academicClasses,
    officeKitLoans,
    tugasAkhir,
    canAccessPage,
    authUser,
  } = useSarpras();

  const counts = useMemo<NavCounts>(
    () => ({
      activeOfficeLoans: officeKitLoans.filter((l) => l.status === "Dipinjam")
        .length,
      pendingBookings: bookings.filter(
        (b) => b.status === "Menunggu Persetujuan"
      ).length,
      openMaintenance: maintenanceLogs.filter(
        (m) => m.status !== "Selesai Diperbaiki"
      ).length,
      lowStock: consumables.filter((c) => c.current_stock < c.min_stock).length,
      damagedAssets: assets.filter(
        (a) => a.condition === "Rusak Berat" || a.condition === "Rusak Ringan"
      ).length,
      rooms: rooms.length,
      academicClasses: academicClasses.length,
      lecturers: lecturers.length,
      courses: courses.length,
      campusOfficials: campusOfficials.length,
      campusUnits: campusUnits.length,
      maintenanceVendors: maintenanceVendors.length,
      taPendaftaranMenunggu: tugasAkhir.menunggu,
    }),
    [
      rooms,
      assets,
      bookings,
      maintenanceLogs,
      consumables,
      lecturers,
      courses,
      campusOfficials,
      campusUnits,
      maintenanceVendors,
      academicClasses,
      officeKitLoans,
      tugasAkhir,
    ]
  );

  const isMasterAdmin = authUser?.role === "master_admin";
  const navGroups = useMemo(
    () => buildNavGroups({ counts, canAccessPage, isMasterAdmin }),
    [counts, canAccessPage, isMasterAdmin]
  );

  return { navGroups, counts };
}
