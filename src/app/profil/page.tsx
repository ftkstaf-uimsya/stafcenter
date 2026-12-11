import { ProfilView } from "@/components/akun/profil-view";
import packageJson from "@/../package.json";

export default function ProfilPage() {
  return <ProfilView appVersion={packageJson.version} />;
}
