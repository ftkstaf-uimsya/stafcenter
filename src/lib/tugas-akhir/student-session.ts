import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getSigningSecret } from "@/lib/auth/session";
import { TaError } from "@/lib/tugas-akhir/server";

const COOKIE_NAME = "ftkuimsya_ta_mahasiswa";
const TTL_SECONDS = 2 * 60 * 60;

interface StudentPayload {
  mahasiswa_id: string;
  exp: number;
}

/** Kunci diturunkan terpisah dari sesi staf, sehingga token mahasiswa tidak pernah sah sebagai token staf. */
function sign(encodedPayload: string): string {
  const secret = getSigningSecret();
  if (!secret) throw new TaError("Kunci sesi server belum dikonfigurasi.", 503);
  return crypto.createHmac("sha256", `ta-mahasiswa:${secret}`).update(encodedPayload).digest("base64url");
}

function createToken(mahasiswaId: string): string {
  const payload: StudentPayload = { mahasiswa_id: mahasiswaId, exp: Date.now() + TTL_SECONDS * 1000 };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

function verifyToken(token: string | undefined): string | null {
  const [encoded, signature, extra] = (token ?? "").split(".");
  if (!encoded || !signature || extra !== undefined) return null;
  const actual = Buffer.from(signature);
  const expected = Buffer.from(sign(encoded));
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as StudentPayload;
  return Date.now() <= payload.exp ? payload.mahasiswa_id : null;
}

const cookieOptions = {
  name: COOKIE_NAME,
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;

export async function startStudentSession(mahasiswaId: string): Promise<void> {
  (await cookies()).set({ ...cookieOptions, value: createToken(mahasiswaId), maxAge: TTL_SECONDS });
}

export async function endStudentSession(): Promise<void> {
  (await cookies()).set({ ...cookieOptions, value: "", maxAge: 0 });
}

export async function requireStudentId(): Promise<string> {
  const id = verifyToken((await cookies()).get(COOKIE_NAME)?.value);
  if (!id) throw new TaError("Silakan masuk dengan NIM dan NIS.", 401);
  return id;
}
