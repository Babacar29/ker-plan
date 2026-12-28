"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signupAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SignupForm() {
  const [state, formAction, pending] = useActionState(signupAction, undefined);

  return (
    <>
      <form action={formAction} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="toi@exemple.com"
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="motDePasse">Mot de passe</Label>
          <Input
            id="motDePasse"
            name="motDePasse"
            type="password"
            autoComplete="new-password"
            placeholder="8 caractères au minimum"
            required
            minLength={8}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="confirmationMotDePasse">Confirmer le mot de passe</Label>
          <Input
            id="confirmationMotDePasse"
            name="confirmationMotDePasse"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
          />
        </div>
        {state?.erreur && (
          <p role="alert" className="text-sm text-destructive">
            {state.erreur}
          </p>
        )}
        <Button type="submit" size="lg" disabled={pending} className="mt-2">
          {pending ? "Création…" : "Créer mon compte"}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        Déjà un compte ?{" "}
        <Link href="/login" className="text-primary hover:underline">
          Se connecter
        </Link>
      </p>
    </>
  );
}
