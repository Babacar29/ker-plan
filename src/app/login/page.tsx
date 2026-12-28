import { EcranCompte } from "@/components/compte/ecran-compte";
import { LoginForm } from "@/components/compte/login-form";

export default function Page() {
  return (
    <EcranCompte titre="Connexion">
      <LoginForm />
    </EcranCompte>
  );
}
