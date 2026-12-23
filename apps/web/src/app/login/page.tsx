import type { Metadata } from "next";
import Link from "next/link";
import { AuthField, AuthForm } from "../../components/auth-form";
import { DemoButton } from "../../components/demo-button";
import { HAS_DEMO } from "../../lib/demo";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <AuthForm
      title="Welcome back"
      subtitle="Sign in to your brand's dashboard."
      endpoint="/auth/login"
      submitLabel="Sign in"
      footer={
        <>
          New to OrderShield?{" "}
          <Link href="/signup" className="font-medium text-brand-ink underline">
            Create an account
          </Link>
          {HAS_DEMO && (
            <span className="mt-6 flex flex-col gap-3 border-t border-line pt-6">
              Just looking? The demo needs no account.
              <DemoButton variant="secondary" />
            </span>
          )}
        </>
      }
    >
      <AuthField label="Email" name="email" type="email" autoComplete="email" />
      <AuthField label="Password" name="password" type="password" autoComplete="current-password" />
    </AuthForm>
  );
}
