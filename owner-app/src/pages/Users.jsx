import { useState } from 'react'
import { UserPlus, Pencil, Ban, RotateCcw, Trash2, KeyRound } from 'lucide-react'
import * as owner from '@owner-backend'
import { ASSIGNABLE } from '@/lib/roles'
import { Avatar, Title } from '@/components/ui'

export default function Users({ data, run }) {
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const list = data.users.filter((u) => `${u.displayName} ${u.email}`.toLowerCase().includes(q.toLowerCase()))
  const showPassword = (name, res) => res?.tempPassword && prompt(`Temporary password for ${name}. Copy it now and send it privately. It is not shown again.`, res.tempPassword)
  const add = (e) => {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.target))
    run(owner.addUser(data)).then((res) => { setAdding(false); showPassword(data.displayName, res) })
  }
  const reset = (u) => { if (confirm(`Reset the password for ${u.displayName}? They will be signed out everywhere.`)) run(owner.resetPassword(u.uid)).then((res) => showPassword(u.displayName, res)) }
  const rename = (u) => { const name = prompt('New display name', u.displayName)?.trim(); if (name) run(owner.editUser(u.uid, { displayName: name })) }
  const remove = (u) => { if (prompt(`This permanently deletes ${u.displayName}. Type the name to confirm.`) === u.displayName) run(owner.removeUser(u.uid)) }
  return (
    <>
      <Title sub="Add, edit, promote, suspend or delete accounts" action={<button className="btn" onClick={() => setAdding(!adding)}><UserPlus size={16} />Add user</button>}>Users</Title>
      {adding && (
        <form onSubmit={add} className="card mb-4 grid gap-3 sm:grid-cols-4">
          <input name="displayName" className="input" placeholder="Display name" required maxLength={32} />
          <input name="email" type="email" className="input" placeholder="Email" required />
          <select name="role" className="input">{ASSIGNABLE.map((r) => <option key={r}>{r}</option>)}</select>
          <button className="btn">{owner.resetPassword ? 'Create account' : 'Create and send invite'}</button>
        </form>
      )}
      <input className="input mb-4 max-w-sm" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-muted"><tr>{['Member', 'Email', 'Role', ''].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {list.map((u) => (
              <tr key={u.uid} className="border-t border-line">
                <td className="flex items-center gap-3 px-4 py-2"><Avatar user={u} size="size-8" />{u.displayName}</td>
                <td className="px-4 py-2 text-muted">{u.email || 'Discord only'}</td>
                <td className="px-4 py-2">
                  {ASSIGNABLE.includes(u.role)
                    ? <select className="input w-36 capitalize" aria-label={`Role for ${u.displayName}`} value={u.role} onChange={(e) => run(owner.editUser(u.uid, { role: e.target.value }))}>{ASSIGNABLE.map((r) => <option key={r}>{r}</option>)}</select>
                    : <span className="badge">{u.role}</span>}
                </td>
                <td className="px-4 py-2">
                  <div className="flex justify-end gap-2">
                    <button className="btn-ghost" aria-label="Rename" onClick={() => rename(u)}><Pencil size={14} /></button>
                    {owner.resetPassword && u.email && <button className="btn-ghost" aria-label="Reset password" onClick={() => reset(u)}><KeyRound size={14} /></button>}
                    {u.role === 'suspended'
                      ? <button className="btn-ghost" aria-label="Restore" onClick={() => run(owner.suspendUser(u.uid, false))}><RotateCcw size={14} /></button>
                      : <button className="btn-ghost" aria-label="Suspend" onClick={() => run(owner.suspendUser(u.uid, true))}><Ban size={14} /></button>}
                    <button className="btn-ghost" aria-label="Delete" onClick={() => remove(u)}><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
