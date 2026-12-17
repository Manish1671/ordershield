import Link from "next/link";
import { AuthForm, Field } from "../../components/auth-form";

export default function SignupPage() {
  return (
    <AuthForm
      title="Create your brand"
      endpoint="/auth/signup"
      submitLabel="Create account"
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-emerald-700 underline">
            Sign in
          </Link>
        </>
      }
    >
      <Field label="Brand name" name="brandName" autoComplete="organization" />
      <Field label="Your name" name="name" autoComplete="name" />
      <Field label="Work email" name="email" type="email" autoComplete="email" />
      <Field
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
