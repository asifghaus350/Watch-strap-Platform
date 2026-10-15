import { useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'

import { adminUserApi } from '../../api/endpoints'
import Icon from '../../components/common/Icon'
import { Badge, Button } from '../../components/common/ui'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { accountContact, formatPrice } from '../../utils/format'
import { formatDate } from '../../utils/orders'
import { ROLE_LABELS, isStaff } from '../../utils/permissions'
import DataTable from '../components/DataTable'
import DownloadCsvButton from '../components/DownloadCsvButton'
import { FilterSelect, SearchInput } from '../components/fields'
import { Modal } from '../components/Modal'
import PageHeader, { StatusPill } from '../components/PageHeader'
import UserForm from '../components/UserForm'
import { useListParams } from '../hooks/useListParams'

const COLUMNS = [
  {
    key: 'name',
    header: 'Name',
    render: (user) => (
      <>
        <Link to={`/admin/customers/${user._id}`} className="font-medium hover:underline">
          {user.name}
        </Link>
        <span className="block text-xs text-muted">{accountContact(user)}</span>
      </>
    ),
  },
  {
    key: 'role',
    header: 'Role',
    // A guest checkout (D44) has no account to sign in to.
    render: (user) =>
      isStaff(user) ? <Badge tone="info">{ROLE_LABELS[user.role]}</Badge> : user.isGuest ? <Badge tone="muted">Guest</Badge> : 'Customer',
  },
  { key: 'orderCount', header: 'Orders', align: 'right' },
  { key: 'totalSpent', header: 'Spent', align: 'right', render: (user) => formatPrice(user.totalSpent) },
  { key: 'lastOrderAt', header: 'Last order', render: (user) => (user.lastOrderAt ? formatDate(user.lastOrderAt) : '—') },
  { key: 'createdAt', header: 'Joined', render: (user) => formatDate(user.createdAt) },
  { key: 'isActive', header: 'Status', render: (user) => <StatusPill active={user.isActive} /> },
]

export default function CustomersPage() {
  useDocumentTitle('Customers · Admin')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const list = useListParams()
  const [adding, setAdding] = useState(false)
  // Support staff look customers up; only an admin adds accounts or exports them.
  const { isAdmin } = useAuth()

  const params = {
    search: list.get('search'),
    role: list.get('role'),
    isActive: list.get('status') || undefined,
    page: list.page,
    limit: 20,
  }
  const users = useQuery({
    queryKey: ['admin', 'users', params],
    queryFn: () => adminUserApi.list(params),
    placeholderData: keepPreviousData,
  })

  const created = (user) => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
    toast.show(`${user.name}'s account created`)
    setAdding(false)
  }

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Everyone with an account, with what they have ordered. Staff accounts can open this admin panel."
        actions={
          isAdmin ? (
            <>
              <DownloadCsvButton kind="customers" params={{ search: params.search, role: params.role, isActive: params.isActive }} />
              <Button size="sm" onClick={() => setAdding(true)}>
                <Icon name="plus" className="size-4" />
                Add account
              </Button>
            </>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={params.search} onChange={(value) => list.setFilter('search', value)} label="Search customers" placeholder="Name, email or mobile" />
        <FilterSelect
          label="Role"
          value={params.role}
          onChange={(value) => list.setFilter('role', value)}
          options={[
            { value: 'customer', label: 'Customers' },
            { value: 'staff', label: 'Staff' },
            { value: 'guest', label: 'Guest checkouts' },
          ]}
          allLabel="Everyone"
        />
        <FilterSelect
          label="Status"
          value={list.get('status')}
          onChange={(value) => list.setFilter('status', value)}
          options={[
            { value: 'true', label: 'Active' },
            { value: 'false', label: 'Deactivated' },
          ]}
        />
      </div>

      <DataTable
        caption="Customers"
        columns={COLUMNS}
        rows={users.data?.data}
        isLoading={users.isLoading}
        error={users.error}
        onRetry={users.refetch}
        meta={users.data?.meta}
        onPageChange={list.setPage}
        onRowClick={(user) => navigate(`/admin/customers/${user._id}`)}
        empty={{ title: 'No accounts match', text: 'Try another name, email, mobile or filter.' }}
      />

      <Modal open={adding} title="Add an account" onClose={() => setAdding(false)}>
        {adding ? <UserForm onSaved={created} onCancel={() => setAdding(false)} /> : null}
      </Modal>
    </div>
  )
}
