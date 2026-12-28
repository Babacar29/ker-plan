import { EcranCompte } from "@/components/compte/ecran-compte";
import { SignupForm } from "@/components/compte/signup-form";

export default function Page() {
  return (
    <EcranCompte titre="Créer un compte">
      <SignupForm />
    </EcranCompte>
  );
}
