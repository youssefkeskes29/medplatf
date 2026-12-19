import { UserRound } from 'lucide-react'
import { useCallback, useState, type FormEvent } from 'react'
import { ResourceList } from '../components/ResourceList'
import { ConfirmDialog, Dialog, Field, FormActions } from '../components/ui'
import { getApi } from '../lib/api'
import { useAccounts, useAction } from '../lib/queries'
import type { Account, AccountInput } from '../lib/types'

type Editing = Account | 'new' | null

export default function Accounts() {
  const accounts = useAccounts()
  const [editing, setEditing] = useState<Editing>(null)
  const [deleting, setDeleting] = useState<Account | null>(null)

  const remove = useAction((id: number) => getApi().accounts.remove(id), {
    success: 'Account deleted.',
    invalidate: ['accounts'],
    onDone: () => setDeleting(null),
  })

  const searchText = useCallback((a: Account) => `${a.fullName} ${a.username} ${a.email}`, [])

  return (
    <>
      <ResourceList<Account>
        title="Accounts"
        intro="A Keycloak login with the same email or username links to its account on first sign-in."
        noun="account"
        icon={UserRound}
        query={accounts}
        searchText={searchText}
        rowName={(a) => a.fullName}
        renderDetail={(a) => `${a.username} · ${a.email}`}
        onCreate={() => setEditing('new')}
        onEdit={setEditing}
        onDelete={setDeleting}
      />
      {editing && <AccountDialog key={editing === 'new' ? 'new' : editing.id} editing={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        title={`Delete ${deleting?.fullName ?? 'this account'}?`}
        description="An account with a doctor or patient profile cannot be deleted until that profile is removed."
        confirm="Delete"
        busy={remove.isPending}
      />
    </>
  )
}

function AccountDialog({ editing, onClose }: { editing: Exclude<Editing, null>; onClose(): void }) {
  const isNew = editing === 'new'
  const [username, setUsername] = useState(isNew ? '' : editing.username)
  const [email, setEmail] = useState(isNew ? '' : editing.email)
  const [firstName, setFirstName] = useState(isNew ? '' : editing.firstName ?? '')
  const [lastName, setLastName] = useState(isNew ? '' : editing.lastName ?? '')

  const save = useAction(
    (input: AccountInput) => (isNew ? getApi().accounts.create(input) : getApi().accounts.update(editing.id, input)),
    { success: isNew ? 'Account added.' : 'Account updated.', invalidate: ['accounts'], onDone: onClose },
  )

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate({
      username: username.trim(),
      email: email.trim(),
      firstName: firstName.trim() || undefined,
      lastName: lastName.trim() || undefined,
    })
  }

  return (
    <Dialog open onClose={onClose} title={isNew ? 'Add an account' : `Edit ${editing.fullName}`}>
      <form onSubmit={submit}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name">
            {(props) => <input {...props} maxLength={60} value={firstName} onChange={(event) => setFirstName(event.target.value)} />}
          </Field>
          <Field label="Last name">
            {(props) => <input {...props} maxLength={60} value={lastName} onChange={(event) => setLastName(event.target.value)} />}
          </Field>
        </div>
        <Field label="Username">
          {(props) => <input {...props} required minLength={3} maxLength={50} value={username} onChange={(event) => setUsername(event.target.value)} />}
        </Field>
        <Field label="Email">
          {(props) => <input {...props} type="email" required maxLength={100} value={email} onChange={(event) => setEmail(event.target.value)} />}
        </Field>
        <FormActions onCancel={onClose} submit="Save" busy={save.isPending} />
      </form>
    </Dialog>
  )
}
