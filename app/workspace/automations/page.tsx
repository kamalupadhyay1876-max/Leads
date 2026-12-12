'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { PageHead } from '@/components/app-shell'

type Template={code:string;name:string;category:string;description:string;welcome:string;instructions:string;starterFaqs:{question:string;answer:string}[]}
type Bot={id:string;name:string;template_code:string;channels?:{channel:string;status:string}[];business_profile:Record<string,string>;instructions:string;status:string;knowledgeCount:number}
type Knowledge={id:string;question:string;answer:string}
type Conversation={id:string;channel:string;status:string;external_user_id:string;last_message?:string|null;bot_name:string}
type Message={id:string;direction:string;body:string;delivery_status:string;created_at:string}
type FbResponse={authResponse?:{code?:string}}
type FbSdk={init:(options:{appId:string;cookie:boolean;xfbml:boolean;version:string})=>void;login:(callback:(response:FbResponse)=>void,options:Record<string,unknown>)=>void}
declare global { interface Window { FB?:FbSdk; fbAsyncInit?:()=>void } }

async function ensureFacebookSdk(appId:string){
  if(window.FB){window.FB.init({appId,cookie:true,xfbml:false,version:'v27.0'});return}
  await new Promise<void>((resolve,reject)=>{
    let script=document.getElementById('leads-facebook-sdk') as HTMLScriptElement|null
    const timer=window.setTimeout(()=>reject(new Error('Meta login SDK did not load.')),15000)
    window.fbAsyncInit=()=>{
      if(!window.FB){window.clearTimeout(timer);reject(new Error('Meta login SDK did not initialize.'));return}
      window.FB.init({appId,cookie:true,xfbml:false,version:'v27.0'})
      window.clearTimeout(timer);resolve()
    }
    if(!script){script=document.createElement('script');script.id='leads-facebook-sdk';script.async=true;script.defer=true;script.crossOrigin='anonymous';script.src='https://connect.facebook.net/en_US/sdk.js';document.body.appendChild(script)}
  })
}

export default function AutomationsPage(){
  const [templates,setTemplates]=useState<Template[]>([])
  const [bots,setBots]=useState<Bot[]>([])
  const [selected,setSelected]=useState('')
  const [name,setName]=useState('')
  const [templateCode,setTemplateCode]=useState('restaurant')
  const [channels,setChannels]=useState<string[]>(['whatsapp','instagram'])
  const [knowledge,setKnowledge]=useState<Knowledge[]>([])
  const [question,setQuestion]=useState('')
  const [answer,setAnswer]=useState('')
  const [profile,setProfile]=useState<Record<string,string>>({})
  const [instructions,setInstructions]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [connecting,setConnecting]=useState('')
  const [conversations,setConversations]=useState<Conversation[]>([])
  const [selectedConversation,setSelectedConversation]=useState('')
  const [messages,setMessages]=useState<Message[]>([])
  const [replyText,setReplyText]=useState('')
  const [sending,setSending]=useState(false)
  const [previewMessage,setPreviewMessage]=useState('')
  const [previewResult,setPreviewResult]=useState('')
  const [previewBusy,setPreviewBusy]=useState(false)

  const active=useMemo(()=>bots.find(b=>b.id===selected)??null,[bots,selected])
  async function load(){
    const r=await fetch('/api/automations')
    const d=await r.json().catch(()=>({}))
    if(!r.ok){setNotice(d?.error?.message||'Could not load automations.');return}
    setTemplates(d.templates||[]);setBots(d.bots||[])
    if(!selected&&d.bots?.length)setSelected(d.bots[0].id)
  }
  async function loadKnowledge(botId:string){
    const r=await fetch('/api/automations/knowledge?botId='+encodeURIComponent(botId))
    const d=await r.json().catch(()=>({}))
    if(r.ok)setKnowledge(d.items||[])
  }
  useEffect(()=>{load()},[])
  useEffect(()=>{
    const params=new URLSearchParams(window.location.search)
    if(params.get('connected')==='instagram'){setNotice('Instagram connected. Send a test DM to verify webhook delivery before activation.');void load()}
    const error=params.get('connect_error')
    if(error)setNotice('Channel connection failed ('+error.replaceAll('_',' ')+'). Check Meta app settings and retry.')
  },[])
  useEffect(()=>{if(active){setInstructions(active.instructions||'');setProfile(active.business_profile||{});loadKnowledge(active.id);setSelectedConversation('');setMessages([]);loadInbox(active.id)}else{setKnowledge([]);setConversations([])}},[selected])
  useEffect(()=>{if(selectedConversation)loadMessages(selectedConversation);else setMessages([])},[selectedConversation])
  async function connectChannel(channel:string){
    if(!active)return
    setConnecting(channel);setNotice('')
    try{
      const start=await fetch('/api/automations/connect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({botId:active.id,channel})})
      const setup=await start.json().catch(()=>({}))
      if(!start.ok)throw new Error(setup?.error?.message||'Could not start Meta connection.')
      if(channel==='instagram'){if(!setup.authorizationUrl)throw new Error('Instagram authorization URL was not returned.');window.location.assign(setup.authorizationUrl);return}
      await ensureFacebookSdk(setup.appId)
      const sessionInfoPromise=new Promise<Record<string,string>>((resolve,reject)=>{
        const timer=window.setTimeout(()=>{window.removeEventListener('message',handler);reject(new Error('WhatsApp setup timed out. Please try again.'))},240000)
        const handler=(event:MessageEvent)=>{
          if(event.origin!=='https://www.facebook.com')return
          let data:any
          try{data=typeof event.data==='string'?JSON.parse(event.data):event.data}catch{return}
          if(data?.type!=='WA_EMBEDDED_SIGNUP')return
          if(data.event==='CANCEL'){window.clearTimeout(timer);window.removeEventListener('message',handler);reject(new Error('WhatsApp signup was cancelled.'));return}
          if(data.event==='FINISH'){window.clearTimeout(timer);window.removeEventListener('message',handler);resolve(data.data||data)}
        }
        window.addEventListener('message',handler)
      })
      const codePromise=new Promise<string>((resolve,reject)=>{
        if(!window.FB){reject(new Error('Meta SDK is not available.'));return}
        window.FB.login(response=>{const code=response.authResponse?.code;if(code)resolve(code);else reject(new Error('Meta did not return an authorization code.'))},{config_id:setup.configId,response_type:'code',override_default_response_type:true,extras:{setup:setup.solutionId?{solutionID:setup.solutionId}:{}}})
      })
      const [code,info]=await Promise.all([codePromise,sessionInfoPromise])
      const complete=await fetch('/api/automations/connect/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:setup.state,code,phoneNumberId:info.phone_number_id||info.phoneNumberId,wabaId:info.waba_id||info.wabaId,businessId:info.business_id||info.businessId})})
      const result=await complete.json().catch(()=>({}))
      if(!complete.ok)throw new Error(result?.error?.message||'WhatsApp connection could not be verified.')
      setNotice('WhatsApp connected. Send a test message to verify webhook delivery before activation.')
      await load()
    }catch(error){setNotice(error instanceof Error?error.message:'Channel connection failed.')}
    finally{setConnecting('')}
  }
  async function loadInbox(botId:string){
    const r=await fetch('/api/automations/conversations?botId='+encodeURIComponent(botId),{cache:'no-store'})
    const d=await r.json().catch(()=>({}))
    if(r.ok){setConversations(d.conversations||[]);if(!selectedConversation&&d.conversations?.length)setSelectedConversation(d.conversations[0].id)}
  }
  async function loadMessages(conversationId:string){
    const r=await fetch('/api/automations/conversations?conversationId='+encodeURIComponent(conversationId),{cache:'no-store'})
    const d=await r.json().catch(()=>({}))
    if(r.ok)setMessages(d.messages||[])
  }
  async function changeConversation(status:string){
    if(!selectedConversation)return
    const r=await fetch('/api/automations/conversations',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({conversationId:selectedConversation,status})})
    const d=await r.json().catch(()=>({}))
    if(!r.ok){setNotice(d?.error?.message||'Could not update conversation.');return}
    if(active)await loadInbox(active.id)
  }
  async function sendHumanReply(e:FormEvent){
    e.preventDefault();if(!selectedConversation||!replyText.trim())return
    setSending(true)
    const r=await fetch('/api/automations/conversations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({conversationId:selectedConversation,text:replyText})})
    const d=await r.json().catch(()=>({}));setSending(false)
    if(!r.ok){setNotice(d?.error?.message||'Could not send message.');return}
    setReplyText('');await loadMessages(selectedConversation);if(active)await loadInbox(active.id)
  }
  async function refreshChannel(channel:string){
    if(!active)return
    setConnecting('refresh-'+channel)
    const r=await fetch('/api/automations/connect/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({botId:active.id,channel})})
    const d=await r.json().catch(()=>({}));setConnecting('')
    setNotice(r.ok?'Channel token refreshed.':d?.error?.message||'Could not refresh token.')
    await load()
  }
  async function disconnectChannel(channel:string){
    if(!active)return
    setConnecting('disconnect-'+channel)
    const r=await fetch('/api/automations/connect?botId='+encodeURIComponent(active.id)+'&channel='+encodeURIComponent(channel),{method:'DELETE'})
    const d=await r.json().catch(()=>({}));setConnecting('')
    setNotice(r.ok?'Channel disconnected and local token revoked.':d?.error?.message||'Could not disconnect channel.')
    await load()
  }
  async function previewReply(e:FormEvent){
    e.preventDefault();if(!active||!previewMessage.trim())return
    setPreviewBusy(true);setPreviewResult('')
    const r=await fetch('/api/automations/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({botId:active.id,message:previewMessage})})
    const d=await r.json().catch(()=>({}));setPreviewBusy(false)
    if(!r.ok){setNotice(d?.error?.message||'Preview failed.');return}
    setPreviewResult(d.preview+(d.needsHuman?'\n\n[Human handoff required]':''))
  }
  async function createBot(e:FormEvent){
    e.preventDefault();setBusy(true);setNotice('')
    const r=await fetch('/api/automations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,templateCode,channels})})
    const d=await r.json().catch(()=>({}));setBusy(false)
    if(!r.ok){setNotice(d?.error?.message||'Could not create bot.');return}
    setName('');await load();setSelected(d.bot.id);setNotice('Draft created. Add verified business details and FAQs before connecting channels.')
  }
  async function setBotStatus(status:string){
    if(!active)return
    setBusy(true);setNotice('')
    const r=await fetch('/api/automations',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({botId:active.id,status})})
    const d=await r.json().catch(()=>({}));setBusy(false)
    if(!r.ok){setNotice(d?.error?.message||'Could not change assistant status.');return}
    setNotice(status==='active'?'Assistant is live. New eligible customer messages can receive automated replies.':'Assistant status updated.')
    await load()
  }
  async function saveBot(e:FormEvent){
    e.preventDefault();if(!active)return;setBusy(true);setNotice('')
    const r=await fetch('/api/automations',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({botId:active.id,instructions,businessProfile:profile})})
    const d=await r.json().catch(()=>({}));setBusy(false)
    if(!r.ok){setNotice(d?.error?.message||'Could not save changes.');return}
    setNotice('Bot instructions and business profile saved.');await load()
  }
  async function addKnowledge(e:FormEvent){
    e.preventDefault();if(!active)return;setBusy(true)
    const r=await fetch('/api/automations/knowledge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({botId:active.id,question,answer})})
    const d=await r.json().catch(()=>({}));setBusy(false)
    if(!r.ok){setNotice(d?.error?.message||'Could not save FAQ.');return}
    setQuestion('');setAnswer('');setNotice('Knowledge entry saved.');await loadKnowledge(active.id);await load()
  }
  async function removeKnowledge(item:Knowledge){
    if(!active)return
    const r=await fetch('/api/automations/knowledge?botId='+encodeURIComponent(active.id)+'&id='+encodeURIComponent(item.id),{method:'DELETE'})
    if(!r.ok){setNotice('Could not remove this entry.');return}
    await loadKnowledge(active.id);await load()
  }
  const selectedTemplate=templates.find(t=>t.code===templateCode)
  return <div className="space-y-7">
    <PageHead title="AI Automations" blurb="Build a business-specific assistant for WhatsApp and Instagram. Draft setup and knowledge storage are available; live messaging is intentionally gated until provider and runtime checks are complete." />
    <section className="rounded-2xl border border-line p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Create a business assistant</h2><p className="mt-1 text-sm text-ink2">Choose a ready-made business workflow, then add your verified details.</p></div><span className="rounded-full bg-accentSoft px-3 py-1 text-xs text-ink2">Draft mode</span></div>
      <form onSubmit={createBot} className="mt-5 grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-sm">Assistant name<input required minLength={2} maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Front Desk Assistant" className="rounded-xl border border-line bg-surface px-3 py-3"/></label>
        <label className="grid gap-1 text-sm">Business template<select value={templateCode} onChange={e=>setTemplateCode(e.target.value)} className="rounded-xl border border-line bg-surface px-3 py-3">{templates.map(t=><option key={t.code} value={t.code}>{t.name}</option>)}</select></label>
        <div className="md:col-span-2 rounded-xl bg-surface2 p-3"><p className="text-sm font-medium">{selectedTemplate?.category} · {selectedTemplate?.name}</p><p className="mt-1 text-sm text-ink2">{selectedTemplate?.description}</p></div>
        <fieldset className="md:col-span-2"><legend className="mb-2 text-sm font-medium">Channels to prepare</legend><div className="flex flex-wrap gap-4 text-sm">{['whatsapp','instagram'].map(ch=><label key={ch} className="flex items-center gap-2 capitalize"><input type="checkbox" checked={channels.includes(ch)} onChange={e=>setChannels(old=>e.target.checked?[...old,ch]:old.filter(x=>x!==ch))}/>{ch}</label>)}</div></fieldset>
        <button disabled={busy||!name.trim()||channels.length===0} className="rounded-xl bg-accent px-4 py-3 text-sm font-medium text-white disabled:opacity-50 md:col-span-2">{busy?'Creating…':'Create draft assistant'}</button>
      </form>
    </section>
    {bots.length>0&&<section className="grid gap-5 lg:grid-cols-[260px_1fr]">
      <aside className="rounded-2xl border border-line p-3"><h2 className="px-2 py-2 text-sm font-semibold">Your assistants</h2>{bots.map(bot=><button key={bot.id} onClick={()=>setSelected(bot.id)} className={'mt-1 w-full rounded-xl p-3 text-left '+(selected===bot.id?'bg-accentSoft':'hover:bg-surface2')}><span className="block text-sm font-medium">{bot.name}</span><span className="mt-1 block text-xs capitalize text-ink3">{bot.template_code.replace('-',' ')} · {bot.status}</span></button>)}</aside>
      {active&&<div className="space-y-5">
        <section className="rounded-2xl border border-line p-5"><div className="flex flex-wrap justify-between gap-2"><div><h2 className="text-lg font-semibold">{active.name}</h2><p className="mt-1 text-xs text-ink3">Status: {active.status} · {active.knowledgeCount} knowledge entries</p></div><span className="h-fit rounded-full bg-surface2 px-3 py-1 text-xs">{active.status==='active'?'Live':active.status==='paused'?'Paused':'Not live'}</span></div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">{(active.channels||[]).map(ch=><div key={ch.channel} className="rounded-xl border border-line p-3"><div className="flex items-center justify-between gap-2"><p className="text-sm font-medium capitalize">{ch.channel}</p><span className="text-xs capitalize text-ink3">{ch.status.replaceAll('_',' ')}</span></div><button type="button" disabled={connecting===ch.channel} onClick={()=>connectChannel(ch.channel)} className="mt-3 w-full rounded-lg border border-line px-3 py-2 text-xs font-medium disabled:opacity-50">{connecting===ch.channel?'Connecting…':ch.status==='connected'?'Reconnect account':'Connect '+ch.channel}</button>{ch.status==='connected'&&<div className="mt-2 flex gap-2">{ch.channel==='instagram'&&<button type="button" disabled={!!connecting} onClick={()=>refreshChannel(ch.channel)} className="flex-1 rounded-lg border border-line px-2 py-1.5 text-[11px] disabled:opacity-50">{connecting==='refresh-'+ch.channel?'Refreshing…':'Refresh token'}</button>}<button type="button" disabled={!!connecting} onClick={()=>disconnectChannel(ch.channel)} className="flex-1 rounded-lg border border-line px-2 py-1.5 text-[11px] text-danger disabled:opacity-50">{connecting==='disconnect-'+ch.channel?'Disconnecting…':'Disconnect'}</button></div>}</div>)}</div>
          <p className="mt-3 text-xs leading-relaxed text-ink3">Both channels are selected as requested. Meta authorization, webhook verification, AI runtime, message queues and policy checks are separate launch gates; this draft cannot send or receive live messages yet.</p>
        </section>
        <form onSubmit={saveBot} className="rounded-2xl border border-line p-5"><h3 className="font-semibold">Business information</h3><div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[['businessName','Business name'],['phone','Business phone'],['address','Address'],['website','Website'],['hours','Opening hours'],['serviceArea','Service area']].map(([key,label])=><label key={key} className="grid gap-1 text-sm">{label}<input value={profile[key]||''} onChange={e=>setProfile(p=>({...p,[key]:e.target.value}))} className="rounded-lg border border-line bg-surface px-3 py-2.5"/></label>)}
        </div><label className="mt-4 grid gap-1 text-sm">Assistant rules and tone<textarea rows={5} maxLength={6000} value={instructions} onChange={e=>setInstructions(e.target.value)} className="rounded-lg border border-line bg-surface px-3 py-3"/></label><div className="mt-4 flex flex-wrap gap-2"><button disabled={busy} className="rounded-xl bg-accent px-4 py-2.5 text-sm text-white disabled:opacity-50">{busy?'Saving…':'Save business profile'}</button>{active.status!=='active'?<button type="button" disabled={busy} onClick={()=>setBotStatus('active')} className="rounded-xl border border-line px-4 py-2.5 text-sm disabled:opacity-50">Activate assistant</button>:<button type="button" disabled={busy} onClick={()=>setBotStatus('paused')} className="rounded-xl border border-line px-4 py-2.5 text-sm disabled:opacity-50">Pause assistant</button>}</div></form>
        <section className="rounded-2xl border border-line p-5"><h3 className="font-semibold">Business knowledge / FAQs</h3><p className="mt-1 text-sm text-ink2">Only enter information the business has verified. Starter entries from the template are placeholders until you replace their answers.</p><form onSubmit={addKnowledge} className="mt-4 grid gap-3"><label className="grid gap-1 text-sm">Customer question<input required maxLength={500} value={question} onChange={e=>setQuestion(e.target.value)} className="rounded-lg border border-line bg-surface px-3 py-2.5"/></label><label className="grid gap-1 text-sm">Approved answer<textarea required maxLength={4000} rows={3} value={answer} onChange={e=>setAnswer(e.target.value)} className="rounded-lg border border-line bg-surface px-3 py-2.5"/></label><button disabled={busy} className="w-fit rounded-xl border border-line px-4 py-2.5 text-sm disabled:opacity-50">Add knowledge entry</button></form>
          <div className="mt-5 divide-y divide-line">{knowledge.map(item=><div key={item.id} className="flex items-start justify-between gap-3 py-3"><div className="min-w-0"><p className="text-sm font-medium">{item.question}</p><p className="mt-1 whitespace-pre-wrap text-sm text-ink2">{item.answer}</p></div><button onClick={()=>removeKnowledge(item)} className="shrink-0 text-xs text-danger">Remove</button></div>)}</div>
        </section>
        <section className="rounded-2xl border border-line p-5">
          <h3 className="font-semibold">Test a reply (preview only)</h3>
          <p className="mt-1 text-sm text-ink2">Try sample customer questions against this assistant's saved business profile and approved FAQs. This preview never sends a message.</p>
          <form onSubmit={previewReply} className="mt-3 flex flex-col gap-2 sm:flex-row"><input value={previewMessage} onChange={e=>setPreviewMessage(e.target.value)} maxLength={2000} placeholder="e.g. What time do you open?" className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm"/><button disabled={previewBusy||!previewMessage.trim()} className="rounded-lg bg-accent px-4 py-2.5 text-sm text-white disabled:opacity-40">{previewBusy?'Testing…':'Preview reply'}</button></form>
          {previewResult&&<div className="mt-3 whitespace-pre-wrap rounded-xl bg-surface2 p-3 text-sm">{previewResult}</div>}
        </section>
        <section className="rounded-2xl border border-line p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">Live inbox & human handoff</h3><p className="mt-1 text-xs text-ink3">Replies are available only inside the provider's 24-hour customer-service window.</p></div><button type="button" onClick={()=>active&&loadInbox(active.id)} className="rounded-lg border border-line px-3 py-2 text-xs">Refresh inbox</button></div>
          <div className="mt-4 grid gap-4 lg:grid-cols-[220px_1fr]">
            <div className="space-y-2">{conversations.length===0&&<p className="text-sm text-ink3">No conversations yet. A connected account must receive a customer message.</p>}{conversations.map(item=><button type="button" key={item.id} onClick={()=>setSelectedConversation(item.id)} className={'w-full rounded-xl border p-3 text-left '+(selectedConversation===item.id?'border-accent bg-accentSoft':'border-line')}><span className="block text-xs capitalize text-ink3">{item.channel} · {item.status}</span><span className="mt-1 block truncate text-sm font-medium">{item.external_user_id}</span><span className="mt-1 block truncate text-xs text-ink2">{item.last_message||'New conversation'}</span></button>)}</div>
            <div className="min-h-[240px] rounded-xl border border-line p-3">
              {!selectedConversation?<p className="py-12 text-center text-sm text-ink3">Select a conversation to view messages.</p>:<>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3"><p className="text-sm font-medium">Conversation messages</p><div className="flex gap-2"><button type="button" onClick={()=>changeConversation('human')} className="rounded-lg border border-line px-2.5 py-1.5 text-xs">Take over</button><button type="button" onClick={()=>changeConversation('open')} className="rounded-lg border border-line px-2.5 py-1.5 text-xs">Return to bot</button></div></div>
                <div className="max-h-72 space-y-2 overflow-y-auto py-3">{messages.map(message=><div key={message.id} className={'max-w-[90%] rounded-xl p-3 text-sm '+(message.direction==='outbound'?'ml-auto bg-accentSoft':'bg-surface2')}><p className="whitespace-pre-wrap">{message.body}</p><p className="mt-1 text-[10px] text-ink3">{message.direction} · {new Date(message.created_at).toLocaleString()}</p></div>)}</div>
                <form onSubmit={sendHumanReply} className="flex gap-2 border-t border-line pt-3"><input value={replyText} onChange={e=>setReplyText(e.target.value)} maxLength={1000} placeholder="Reply as your business…" className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm"/><button disabled={sending||!replyText.trim()} className="rounded-lg bg-accent px-3 py-2 text-xs font-medium text-white disabled:opacity-40">{sending?'Sending…':'Send'}</button></form>
              </>}
            </div>
          </div>
        </section>
      </div>}
    </section>}
    {bots.length===0&&<div className="rounded-2xl border border-dashed border-line p-8 text-center"><p className="font-medium">No assistants yet</p><p className="mt-1 text-sm text-ink2">Create your first business assistant above.</p></div>}
    {notice&&<p role="status" className="rounded-xl bg-surface2 p-3 text-sm text-ink2">{notice}</p>}
  </div>
}
