import Link from "next/link";
import { AuthForm, Field } from "../../components/auth-form";

export default function LoginPage() {
  return (
    <AuthForm
      title="Merchant sign in"
      endpoint="/auth/login"
      submitLabel="Sign in"
      footer={
        <>
          New to OrderShield?{" "}
          <Link href="/signup" className="font-medium text-emerald-700 underline">
            Create an account
          </Link>
        </>
      }
    >
      <Field label="Email" name="email" type="email" autoComplete="email" />
      <Field label="Password" name="password" type="password" autoComplete="current-password" />
    </AuthForm>
  );
}
