import { NextRequest, NextResponse } from "next/server";
import { verifySameOriginRequest } from "@/lib/auth/session";
import {
  cleanText,
  parseConditionLogInput,
  parseOfficeItemInput,
  parseRoomCountInputs,
} from "@/lib/inventaris-ftk/normalize";
import {
  InventarisError,
  errorResponseBody,
  requireInventarisContext,
  toInventarisError,
} from "@/lib/inventaris-ftk/server";

export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type MutateAction =
  | "save_room_inventory"
  | "save_condition_log"
  | "delete_condition_log"
  | "save_office_item"
  | "delete_office_item";

const ACTIONS = new Set<MutateAction>([
  "save_room_inventory",
  "save_condition_log",
  "delete_condition_log",
  "save_office_item",
  "delete_office_item",
]);

interface MutateBody {
  action?: unknown;
  id?: unknown;
  data?: unknown;
}

function requireUuid(value: unknown, label: string): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new InventarisError(`${label} tidak valid.`, 400);
  }
  return value;
}

/** Ubah Error validasi input menjadi 400 agar pesannya tampil ke staf. */
function validate<T>(fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    throw new InventarisError(error instanceof Error ? error.message : "Data tidak valid.", 400);
  }
}

export async function POST(request: NextRequest) {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.error }, { status: 403 });
  }

  try {
    const { supabase } = await requireInventarisContext();
    const body = (await request.json().catch(() => ({}))) as MutateBody;
    const action = body.action as MutateAction;
    if (!ACTIONS.has(action)) throw new InventarisError("Aksi tidak dikenal.", 400);
    const now = new Date().toISOString();

    switch (action) {
      case "save_room_inventory": {
        const raw = (body.data ?? {}) as { room_id?: unknown; counts?: unknown; note?: unknown };
        const roomId = requireUuid(raw.room_id, "Ruangan");
        const counts = validate(() => parseRoomCountInputs(raw.counts));
        const note = cleanText(raw.note, 1000);

        const room = await supabase.from("rooms").select("id").eq("id", roomId).maybeSingle();
        if (room.error) throw toInventarisError(room.error);
        if (!room.data) throw new InventarisError("Ruangan tidak ditemukan di Data Master Ruangan.", 404);

        const keep = counts.filter((c) => c.quantity !== null);
        const remove = counts.filter((c) => c.quantity === null).map((c) => c.item_name);
        if (keep.length > 0) {
          const { error } = await supabase.from("room_inventory_counts").upsert(
            keep.map((c) => ({ room_id: roomId, item_name: c.item_name, unit: c.unit, quantity: c.quantity, updated_at: now })),
            { onConflict: "room_id,item_name" }
          );
          if (error) throw toInventarisError(error);
        }
        if (remove.length > 0) {
          const { error } = await supabase
            .from("room_inventory_counts")
            .delete()
            .eq("room_id", roomId)
            .in("item_name", remove);
          if (error) throw toInventarisError(error);
        }
        const noteRes = note
          ? await supabase.from("room_inventory_notes").upsert({ room_id: roomId, note, updated_at: now }, { onConflict: "room_id" })
          : await supabase.from("room_inventory_notes").delete().eq("room_id", roomId);
        if (noteRes.error) throw toInventarisError(noteRes.error);
        return NextResponse.json({ message: "Inventaris ruang disimpan." });
      }

      case "save_condition_log": {
        const input = validate(() => parseConditionLogInput(body.data));
        requireUuid(input.room_id, "Ruangan");
        const query = body.id
          ? supabase.from("room_condition_logs").update({ ...input, updated_at: now }).eq("id", requireUuid(body.id, "ID log"))
          : supabase.from("room_condition_logs").insert(input);
        const { error } = await query;
        if (error) throw toInventarisError(error);
        return NextResponse.json({ message: "Log kondisi disimpan." });
      }

      case "delete_condition_log": {
        const { error } = await supabase.from("room_condition_logs").delete().eq("id", requireUuid(body.id, "ID log"));
        if (error) throw toInventarisError(error);
        return NextResponse.json({ message: "Log kondisi dihapus." });
      }

      case "save_office_item": {
        const input = validate(() => parseOfficeItemInput(body.data));
        const query = body.id
          ? supabase.from("office_inventory_items").update({ ...input, updated_at: now }).eq("id", requireUuid(body.id, "ID barang"))
          : supabase.from("office_inventory_items").insert(input);
        const { error } = await query;
        if (error) throw toInventarisError(error);
        return NextResponse.json({ message: "Barang kantor disimpan." });
      }

      case "delete_office_item": {
        const { error } = await supabase.from("office_inventory_items").delete().eq("id", requireUuid(body.id, "ID barang"));
        if (error) throw toInventarisError(error);
        return NextResponse.json({ message: "Barang kantor dihapus." });
      }
    }
  } catch (error) {
    const { body, status } = errorResponseBody(error);
    return NextResponse.json(body, { status });
  }
}
