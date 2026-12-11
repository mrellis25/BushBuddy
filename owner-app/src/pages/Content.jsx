import * as owner from '@owner-backend'
import * as session from '@backend'
import theme from '@/theme'
import { useWatch } from '@/lib/hooks'
import { Title } from '@/components/ui'
import ZoneEditor from '@/components/ZoneEditor'

export default function Content({ data, run }) {
  const s = data.settings
  const zones = useWatch('zones')
  const save = (e) => { e.preventDefault(); run(owner.saveSettings(Object.fromEntries(new FormData(e.target)))) }
  return (
    <>
      <Title sub="Changes go live without a redeploy">Content and branding</Title>
      <form onSubmit={save} className="card mb-4 grid gap-3 text-sm sm:grid-cols-2">
        <label>Site name<input name="siteName" className="input mt-1" defaultValue={s.siteName} placeholder={theme.name} /></label>
        <label>Accent colour<input name="accent" type="color" className="input mt-1 h-10" defaultValue={s.accent || theme.colors.accent} /></label>
        <label className="sm:col-span-2">Announcement<textarea name="announcement" className="input mt-1" rows={2} defaultValue={s.announcement} /></label>
        <label className="sm:col-span-2">Discord invite link<input name="inviteUrl" className="input mt-1" defaultValue={s.inviteUrl} /></label>
        <label>Logo<input type="file" accept="image/png,image/jpeg,image/webp" className="input mt-1" onChange={(e) => e.target.files[0] && run(owner.uploadLogo(e.target.files[0]))} /></label>
        <div className="self-end"><button className="btn">Publish changes</button></div>
      </form>
      <h2 className="mb-3 text-lg">Territory zones</h2>
      <ZoneEditor zones={zones} canEdit onSave={(z) => run(session.saveZone(z))} onDelete={(id) => run(session.deleteZone(id))} />
    </>
  )
}
