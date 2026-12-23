import type { Metadata } from "next";
import Link from "next/link";
import { AuthField, AuthForm } from "../../components/auth-form";

export const metadata: Metadata = { title: "Create an account" };

export default function SignupPage() {
  return (
    <AuthForm
      title="Create your account"
      subtitle="You start with four editable rules, ready for your first order."
      endpoint="/auth/signup"
      submitLabel="Create account"
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-brand-ink underline">
            Sign in
          </Link>
        </>
      }
    >
      <AuthField label="Brand name" name="brandName" autoComplete="organization" />
      <AuthField label="Your name" name="name" autoComplete="name" />
      <AuthField label="Work email" name="email" type="email" autoComplete="email" />
      <AuthField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={12}
        hint="At least 12 characters."
      />
    </AuthForm>
  );
}
