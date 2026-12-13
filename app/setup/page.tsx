import { AuthForm } from '@/components/auth-form'
export const dynamic='force-dynamic'
export default function SetupPage(){return <main className="auth-page-glow mx-auto flex min-h-screen max-w-[1080px] items-center px-6 py-16"><section className="surface-card w-full max-w-2xl p-6 sm:p-8"><h1 className="mb-4 text-2xl font-semibold">Initial platform owner setup</h1><p className="mb-6 max-w-lg text-sm text-ink2">Use the one-time server bootstrap code. This is not public business signup.</p><AuthForm mode="signup"/></section></main>}
