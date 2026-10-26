import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'

import { adminUserApi, orderApi } from '../../api/endpoints'
import { Badge, Button, ErrorState, Skeleton } from '../../components/common/ui'
import { useAuth } from '../../context/AuthContext'
import { ROLE_LABELS, isStaff } from '../../utils/permissions'
import { useToast } from '../../context/ToastContext'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatPhone, formatPrice } from '../../utils/format'
import { ORDER_STATUS, PAYMENT_METHOD, formatDate, formatDateTime } from '../../utils/orders'
import DataTable from '../components/DataTable'
import { ConfirmDialog, Modal } from '../components/Modal'
import PageHeader, { Panel, StatusPill } from '../components/PageHeader'
import StatCard from '../components/StatCard'
import UserForm from '../components/UserForm'

const ORDER_COLUMNS = [
  {
    key: 'orderNumber',
    header: 'Order',
    render: (order) => (
      <>
        <Link to={`/admin/orders/${order._id}`} className="font-medium hover:underline">
          {order.orderNumber}
        </Link>
        <span className="block text-xs text-muted">{formatDateTime(order.createdAt)}</span>
      </>
    ),
  },
  { key: 'itemCount', header: 'Items', align: 'right' },
  { key: 'paymentMethod', header: 'Payment', render: (order) => PAYMENT_METHOD[order.paymentMethod] },
  {
    key: 'orderStatus',
    header: 'Status',
    render: (order) => <Badge tone={ORDER_STATUS[order.orderStatus].tone}>{ORDER_STATUS[order.orderStatus].label}</Badge>,
  },
  { key: 'total', header: 'Total', align: 'right', render: (order) => formatPrice(order.total) },
]

export default function CustomerDetailPage() {
  const { id } = useParams()
  const { user: me } = useAuth()
  const queryClient = useQueryClient()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [closing, setClosing] = useState(false)
  const [page, setPage] = useState(1)

  const account = useQuery({
    queryKey: ['admin', 'user', id],
    queryFn: () => adminUserApi.get(id).then((envelope) => envelope.data.user),
  })
  const orders = useQuery({
    queryKey: ['admin', 'orders', { userId: id, page }],
    queryFn: () => orderApi.list({ userId: id, page, limit: 10 }),
  })
  useDocumentTitle(`${account.data?.name ?? 'Customer'} · Admin`)

  const back = { to: '/admin/customers', label: 'All customers' }

  if (account.isError) {
    return (
      <div>
        <PageHeader title="Customer" back={back} />
        <ErrorState error={account.error} onRetry={account.error?.status === 404 ? undefined : account.refetch} />
      </div>
    )
  }

  if (account.isLoading) {
    return (
      <div>
        <PageHeader title="Customer" back={back} />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  const user = account.data
  const isSelf = me?._id === user._id

  const refresh = (next) => {
    queryClient.setQueryData(['admin', 'user', id], next)
    queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
  }

  // A customer asked (by phone or email) for their account to be deleted.
  const closeAccount = async () => {
    const { message } = await adminUserApi.close(user._id)
    toast.show(message)
    await account.refetch()
    queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
  }

  const toggle = async () => {
    const { data } = await adminUserApi.setStatus(user._id, !user.isActive)
    refresh(data.user)
    toast.show(`${user.name} ${user.isActive ? 'deactivated' : 'activated'}`)
  }

  return (
    <div>
      <PageHeader
        back={back}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {user.name}
            {isStaff(user) ? <Badge tone="info">{ROLE_LABELS[user.role]}</Badge> : null}
            {user.isGuest ? <Badge tone="muted">Guest checkout</Badge> : null}
            {user.deletedAt ? <Badge tone="muted">Closed {formatDate(user.deletedAt)}</Badge> : <StatusPill active={user.isActive} />}
          </span>
        }
        description={
          <>
            {user.email ? (
              <>
                <a href={`mailto:${user.email}`} className="underline-offset-2 hover:underline">
                  {user.email}
                </a>
                {user.emailVerifiedAt ? '' : ' (not verified)'} ·{' '}
              </>
            ) : null}
            {user.phone ? (
              <>
                <a href={`tel:+91${user.phone}`} className="underline-offset-2 hover:underline">
                  {formatPhone(user.phone)}
                </a>{' '}
                ·{' '}
              </>
            ) : null}
            Joined {formatDate(user.createdAt)}
            {user.lastLoginAt ? ` · Last signed in ${formatDateTime(user.lastLoginAt)}` : ''}
          </>
        }
        actions={
          // Only an admin edits accounts and roles (D45).
          me?.role !== 'admin' || user.isGuest || user.deletedAt ? null : (
          <>
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              Edit
            </Button>
            {isSelf ? null : (
              <Button variant="outline" size="sm" onClick={() => setToggling(true)} className={user.isActive ? 'text-sale' : ''}>
                {user.isActive ? 'Deactivate account' : 'Activate account'}
              </Button>
            )}
            {isSelf || isStaff(user) ? null : (
              <Button variant="outline" size="sm" onClick={() => setClosing(true)} className="text-sale">
                Close account
              </Button>
            )}
          </>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Orders" value={user.orderCount} />
        <StatCard label="Spent" value={formatPrice(user.totalSpent)} hint="Cancelled, returned and unpaid online orders are left out" />
        <StatCard label="Last order" value={user.lastOrderAt ? formatDate(user.lastOrderAt) : '—'} />
      </div>

      <Panel className="mt-6" title="Orders">
        <div className="-mx-5 sm:-mx-6">
          <DataTable
            caption={`Orders by ${user.name}`}
            columns={ORDER_COLUMNS}
            rows={orders.data?.data}
            isLoading={orders.isLoading}
            error={orders.error}
            onRetry={orders.refetch}
            meta={orders.data?.meta}
            onPageChange={setPage}
            empty={{ title: 'No orders yet' }}
          />
        </div>
      </Panel>

      <Modal open={editing} title={`Edit ${user.name}`} onClose={() => setEditing(false)}>
        {editing ? (
          <UserForm
            user={user}
            isSelf={isSelf}
            onCancel={() => setEditing(false)}
            onSaved={(next) => {
              refresh(next)
              toast.show('Account saved')
              setEditing(false)
            }}
          />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={toggling}
        title={user.isActive ? `Deactivate ${user.name}?` : `Activate ${user.name}?`}
        message={
          user.isActive
            ? 'They are signed out on every device and cannot sign in again until you activate the account. Their orders are kept.'
            : 'They can sign in again with their existing password.'
        }
        confirmLabel={user.isActive ? 'Deactivate' : 'Activate'}
        tone={user.isActive ? 'danger' : 'primary'}
        onConfirm={toggle}
        onClose={() => setToggling(false)}
      />

      <ConfirmDialog
        open={closing}
        title={`Close the account of ${user.name}?`}
        message="Only when the customer asked for it. Their name, email, mobile number, addresses, cart, wishlist and saved watches are deleted and they are signed out everywhere; their orders and invoices are kept, and reviews stay as a verified buyer. They get an email saying so. This cannot be undone."
        confirmLabel="Close account"
        onConfirm={closeAccount}
        onClose={() => setClosing(false)}
      />
    </div>
  )
}
