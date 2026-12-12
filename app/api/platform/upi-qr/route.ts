import { getPlatformAdmin } from '@/lib/platform-admin'
import { one } from '@/lib/db'
import { fail, guard, json } from '@/lib/http'

export const dynamic='force-dynamic'
const MAX_BYTES=1_500_000

function validImage(bytes:Buffer,type:string) {
  if(type==='image/png') return bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
  if(type==='image/jpeg') return bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff
  if(type==='image/webp') return bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'
  return false
}

export async function POST(req:Request) {
  const blocked=guard(req);if(blocked)return blocked
  const admin=await getPlatformAdmin()
  if(!admin||admin.role!=='super_admin')return fail(403,'super_admin_required','Super Admin access required.')
  const form=await req.formData().catch(()=>null)
  const file=form?.get('qr')
  if(!(file instanceof File))return fail(422,'qr_required','Choose a QR image.')
  if(file.size<16||file.size>MAX_BYTES)return fail(413,'qr_size','QR image must be smaller than 1.5 MB.')
  const bytes=Buffer.from(await file.arrayBuffer())
  if(!validImage(bytes,file.type))return fail(415,'qr_format','Upload a valid PNG, JPEG or WebP QR image.')
  const dataUrl=`data:${file.type};base64,${bytes.toString('base64')}`
  await one('update platform_billing_settings set upi_qr_data_url=$1,updated_at=now() where id=true',[dataUrl])
  return json({ok:true,message:'UPI QR image saved.'})
}

export async function DELETE(req:Request) {
  const blocked=guard(req);if(blocked)return blocked
  const admin=await getPlatformAdmin()
  if(!admin||admin.role!=='super_admin')return fail(403,'super_admin_required','Super Admin access required.')
  await one('update platform_billing_settings set upi_qr_data_url=null,updated_at=now() where id=true')
  return json({ok:true})
}
