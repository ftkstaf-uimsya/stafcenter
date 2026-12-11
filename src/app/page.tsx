import { redirect } from "next/navigation";
import { HOME_HREF } from "@/lib/auth/permissions";

export default function HomePage() {
  redirect(HOME_HREF);
}
