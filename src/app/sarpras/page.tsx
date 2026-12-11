import { redirect } from "next/navigation";
import { HOME_HREF } from "@/lib/auth/permissions";

export default function SarprasIndexPage() {
  redirect(HOME_HREF);
}
