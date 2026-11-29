import { connection } from "next/server"
import { Suspense } from "react"
import LoginForm from "./login-form"

const demoAccounts = [
  { role: "Admin", email: "admin@tuatua.com" },
  { role: "User", email: "user1@tuatua.com" },
  { role: "Vendor", email: "vendor1@tuatua.com" },
  { role: "Staff", email: "staff@tuatua.com" },
]

async function DemoLoginAccounts() {
  await connection()
  const password = process.env.DEMO_LOGIN_PASSWORD
  if (!password) return null

  return (
    <section aria-labelledby="demo-login-title" className="mt-5 rounded-xl border border-border bg-muted/60 p-4 text-sm text-foreground">
      <h2 id="demo-login-title" className="font-semibold">บัญชีสำหรับ Demo</h2>
      <dl className="mt-3 space-y-1.5">
        {demoAccounts.map(({ role, email }) => (
          <div key={role} className="grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-2">
            <dt className="font-medium">{role}</dt>
            <dd className="wrap-anywhere text-muted-foreground">{email}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-border pt-3">
        <span className="text-muted-foreground">รหัสผ่านทุกบัญชี</span>
        <code className="max-w-full rounded bg-background px-2 py-0.5 font-semibold wrap-anywhere">{password}</code>
      </p>
    </section>
  )
}

export default function LoginPage() {
  return (
    <LoginForm>
      <Suspense fallback={null}>
        <DemoLoginAccounts />
      </Suspense>
    </LoginForm>
  )
}
