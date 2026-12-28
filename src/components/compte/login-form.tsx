"use client";

import { useActionState } from "react";
import Link from "next/link";
import { loginAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(loginAction, undefined);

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
            autoComplete="current-password"
            required
          />
        </div>
        {state?.erreur && (
          <p role="alert" className="text-sm text-destructive">
            {state.erreur}
          </p>
        )}
        <Button type="submit" size="lg" disabled={pending} className="mt-2">
          {pending ? "Connexion…" : "Se connecter"}
        </Button>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        Pas de compte ?{" "}
        <Link href="/signup" className="text-primary hover:underline">
          Créer un compte
        </Link>
      </p>
    </>
  );
}
