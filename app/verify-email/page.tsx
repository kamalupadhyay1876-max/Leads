'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
export default function VerifyEmailPage(){const [message,setMessage]=useState('Verifying your email…')
 useEffect(()=>{const token=new URLSearchParams(window.location.search).get('token');if(!token){setMessage('Verification link is missing.');return}fetch('/api/email-verification',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d?.error?.message||'Verification failed.');setMessage('Email verified. Opening your workspace…');window.location.replace('/workspace')}).catch(e=>setMessage(e.message))},[])
 return <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6"><h1 className="text-2xl font-semibold">Email verification</h1><p className="mt-3 text-sm text-ink2">{message}</p><Link href="/login" className="mt-6 text-sm text-accent">Go to sign in</Link></main>}
