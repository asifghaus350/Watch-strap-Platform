import { useState } from "react";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";

import { adminReturnsApi } from "../../api/endpoints";
import {
  Badge,
  Button,
  ErrorState,
  Skeleton,
} from "../../components/common/ui";
import { ConfirmDialog } from "../../components/common/Modal";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { formatPhone, formatPrice } from "../../utils/format";
import {
  PAYMENT_METHOD,
  PAYMENT_STATUS,
  formatDateTime,
} from "../../utils/orders";
import { RETURN_STATUS, reasonLabel } from "../../utils/returns";
import { can } from "../../utils/permissions";
import { thumbnail } from "../../utils/images";
import { saveBlob } from "../../utils/download";
import Icon from "../../components/common/Icon";
import DataTable from "../components/DataTable";
import { SearchInput, TextAreaField, TextField } from "../components/fields";
import PageHeader, { Panel } from "../components/PageHeader";
import { useListParams } from "../hooks/useListParams";

const TABS = ["requested", "approved", "completed", "rejected", "cancelled"];

const COLUMNS = [
  {
    key: "returnNumber",
    header: "Return",
    render: (row) => (
      <>
        <Link
          to={`/admin/returns/${row._id}`}
          className="font-medium hover:underline"
        >
          {row.returnNumber}
        </Link>
        <span className="block text-xs text-muted">
          Order {row.orderNumber} · {formatDateTime(row.createdAt)}
        </span>
      </>
    ),
  },
  {
    key: "customer",
    header: "Customer",
    render: (row) => (
      <>
        <span className="block">
          {row.customer?.name ?? "Deleted account"}
          {row.customer?.isGuest ? (
            <span className="text-xs text-muted"> (guest)</span>
          ) : null}
        </span>
        {row.customer?.email ? (
          <span className="block text-xs text-muted">{row.customer.email}</span>
        ) : null}
      </>
    ),
  },
  {
    key: "items",
    header: "Items",
    render: (row) => (
      <>
        <span className="block">
          {row.preview.map((item) => item.productName).join(", ")}
        </span>
        <span className="block text-xs text-muted">
          {row.units} unit{row.units === 1 ? "" : "s"} ·{" "}
          {reasonLabel(row.reason)}
        </span>
      </>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (row) => (
      <Badge tone={RETURN_STATUS[row.status].tone}>
        {RETURN_STATUS[row.status].staffLabel}
      </Badge>
    ),
  },
  {
    key: "refund",
    header: "Refund",
    align: "right",
    render: (row) =>
      row.refundAmount === null || row.refundAmount === undefined ? (
        <span className="text-muted">—</span>
      ) : (
        formatPrice(row.refundAmount)
      ),
  },
];

function StatusTabs({ active, counts, onChange }) {
  const all = counts
    ? Object.values(counts).reduce((sum, count) => sum + count, 0)
    : null;
  const tabs = [
    { value: "", label: "All", count: all },
    ...TABS.map((status) => ({
      value: status,
      label: RETURN_STATUS[status].staffLabel,
      count: counts?.[status] ?? null,
    })),
  ];
  return (
    <div
      role="tablist"
      aria-label="Return status"
      className="-mx-4 mb-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0"
    >
      {tabs.map((tab) => {
        const selected = active === tab.value;
        return (
          <button
            key={tab.value || "all"}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.value)}
            className={`flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm transition ${selected ? "bg-ink text-paper" : "text-ink-soft hover:bg-sand"}`}
          >
            {tab.label}{" "}
            {tab.count !== null ? (
              <span
                className={`rounded-full px-1.5 text-xs ${selected ? "bg-paper/20" : "bg-sand"}`}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Return requests (customer item 6): newest first, by status. */
export function ReturnsPage() {
  useDocumentTitle("Returns · Admin");
  const navigate = useNavigate();
  const list = useListParams();
  const params = {
    status: list.get("status"),
    search: list.get("search"),
    page: list.page,
    limit: 20,
  };
  const returns = useQuery({
    queryKey: ["admin", "returns", params],
    queryFn: () => adminReturnsApi.list(params),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <PageHeader
        title="Returns"
        description="Customers ask from their delivered orders. Approve or reject, then complete once the parcel is back: stock goes in and the refund goes out."
      />
      <StatusTabs
        active={params.status || ""}
        counts={returns.data?.meta.statusCounts}
        onChange={(status) => list.setFilter("status", status)}
      />
      <div className="mb-4">
        <SearchInput
          value={params.search}
          onChange={(value) => list.setFilter("search", value)}
          label="Search returns"
          placeholder="RR- or WS- number, name or email"
        />
      </div>
      <DataTable
        caption="Return requests"
        columns={COLUMNS}
        rows={returns.data?.data}
        isLoading={returns.isLoading}
        error={returns.error}
        onRetry={returns.refetch}
        meta={returns.data?.meta}
        onPageChange={list.setPage}
        onRowClick={(row) => navigate(`/admin/returns/${row._id}`)}
        empty={{
          title: "No return requests here",
          text: "Requests sent from delivered orders appear here.",
        }}
      />
    </div>
  );
}

const rupeesText = (paise) => (paise / 100).toFixed(2).replace(/\.00$/, "");

/** The team's next step on a request: decide it, or complete it once the parcel is back. */
function Decision({ request, onDone }) {
  const { user } = useAuth();
  const toast = useToast();
  const [message, setMessage] = useState("");
  const [refund, setRefund] = useState(
    request.completion ? rupeesText(request.completion.refund) : "0",
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const [confirming, setConfirming] = useState(false);

  const run = async (name, call) => {
    setBusy(name);
    setError("");
    try {
      const { data, message: done } = await call();
      toast.show(done);
      onDone(data);
    } catch (err) {
      setError(
        err.fieldErrors?.message ||
          err.fieldErrors?.refundAmount ||
          err.message,
      );
    } finally {
      setBusy(null);
    }
  };

  if (request.status === "requested") {
    return (
      <div className="space-y-4">
        <TextAreaField
          id="return-message"
          label="Message to the customer"
          hint="Approving: how to send it back (pickup day, address, what to pack). Rejecting: why not (needed)."
          rows={3}
          maxLength={1000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
        {error ? (
          <p role="alert" className="text-sm text-sale">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            loading={busy === "approve"}
            disabled={Boolean(busy)}
            onClick={() =>
              run("approve", () =>
                adminReturnsApi.approve(request._id, message.trim()),
              )
            }
          >
            Approve return
          </Button>
          <Button
            variant="outline"
            loading={busy === "reject"}
            disabled={Boolean(busy)}
            onClick={() =>
              run("reject", () =>
                adminReturnsApi.reject(request._id, message.trim()),
              )
            }
          >
            Reject
          </Button>
        </div>
      </div>
    );
  }

  if (request.status !== "approved")
    return <p className="text-sm text-muted">This request is closed.</p>;

  const completion = request.completion;
  const mayComplete = can(user, "fulfilment");
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-soft">
        {completion.wholeOrder
          ? `Every unit of the order comes back: completing marks order ${request.order.orderNumber} returned, puts all stock back and refunds ${formatPrice(completion.refund)}${completion.byRazorpay ? " through Razorpay" : ""}.`
          : `Completing puts these units back into stock and refunds the amount below${completion.byRazorpay ? " through Razorpay" : " (pay it back by UPI or bank transfer yourself)"}. Suggested: their share of what was paid, ${formatPrice(completion.refund)}.`}
      </p>
      {completion.wholeOrder ? null : (
        <TextField
          id="return-refund"
          label="Refund (₹)"
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          hint={`Up to ${formatPrice(completion.maxRefund)}`}
          value={refund}
          onChange={(event) => setRefund(event.target.value)}
        />
      )}
      <TextField
        id="return-note"
        label="Note (optional)"
        maxLength={300}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        hint="e.g. Refunded by UPI, reference 4512"
      />
      {error ? (
        <p role="alert" className="text-sm text-sale">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {mayComplete ? (
          <Button
            loading={busy === "complete"}
            disabled={Boolean(busy)}
            onClick={() => setConfirming(true)}
          >
            Parcel received: complete return
          </Button>
        ) : (
          <p className="text-sm text-muted">
            Operations staff complete a return once the parcel is back.
          </p>
        )}
        <Button
          variant="outline"
          loading={busy === "reject"}
          disabled={Boolean(busy) || !message.trim()}
          onClick={() =>
            run("reject", () =>
              adminReturnsApi.reject(request._id, message.trim()),
            )
          }
        >
          Stop this return
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        title="Has the parcel arrived?"
        tone="primary"
        confirmLabel="Yes, complete the return"
        cancelLabel="Not yet"
        message={`Complete only once the parcel is in your hands and checked. This puts the items back into stock${
          completion.wholeOrder
            ? `, marks order ${request.order.orderNumber} returned and refunds ${formatPrice(completion.refund)}${completion.byRazorpay ? " through Razorpay" : ""}`
            : ` and refunds ₹${refund || 0}${completion.byRazorpay ? " through Razorpay" : ""}`
        }. It cannot be undone.`}
        onConfirm={() =>
          run("complete", () =>
            adminReturnsApi.complete(request._id, {
              ...(completion.wholeOrder
                ? {}
                : { refundAmount: Math.round(Number(refund || 0) * 100) }),
              ...(note.trim() ? { note: note.trim() } : {}),
            }),
          )
        }
        onClose={() => setConfirming(false)}
      />
      <TextAreaField
        id="return-message"
        label="Reason to stop it (sent to the customer)"
        rows={2}
        maxLength={1000}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
      />
    </div>
  );
}

/** The return's GST credit note (E51); issued when the return completed, or on this first download. */
function CreditNoteButton({ request }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const { blob, filename } = await adminReturnsApi.creditNote(request._id);
      saveBlob(blob, filename);
    } catch (error) {
      toast.show(error.message, { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button
      size="sm"
      variant="outline"
      className="mt-2"
      onClick={download}
      loading={busy}
    >
      <Icon name="archive" className="size-4" />
      GST credit note
      {request.creditNote?.number ? ` (${request.creditNote.number})` : ""}
    </Button>
  );
}

export function ReturnDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const request = useQuery({
    queryKey: ["admin", "returns", id],
    queryFn: () => adminReturnsApi.get(id).then((envelope) => envelope.data),
  });
  useDocumentTitle(
    request.data ? `${request.data.returnNumber} · Admin` : "Return · Admin",
  );
  const back = { to: "/admin/returns", label: "All returns" };

  if (request.isError) {
    return (
      <div>
        <PageHeader title="Return" back={back} />
        <ErrorState error={request.error} onRetry={request.refetch} />
      </div>
    );
  }
  if (request.isLoading) return <Skeleton className="h-96 w-full" />;

  const data = request.data;
  const status = RETURN_STATUS[data.status];
  const done = (updated) => {
    queryClient.setQueryData(["admin", "returns", id], updated);
    queryClient.invalidateQueries({
      queryKey: ["admin", "returns"],
      exact: false,
      refetchType: "none",
    });
    queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
    queryClient.invalidateQueries({
      queryKey: ["admin", "order", data.order?._id],
    });
  };

  return (
    <div>
      <PageHeader
        back={back}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {data.returnNumber}
            <Badge tone={status.tone}>{status.staffLabel}</Badge>
          </span>
        }
        description={`Asked ${formatDateTime(data.createdAt)} · ${reasonLabel(data.reason)}`}
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="min-w-0 space-y-6">
          <Panel title="What comes back">
            <ul className="divide-y divide-line">
              {data.items.map((item) => (
                <li
                  key={item.index}
                  className="flex gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-sand">
                    {item.image ? (
                      <img
                        src={thumbnail(item.image)}
                        alt=""
                        className="size-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{item.productName}</p>
                    <p className="text-muted">
                      {[
                        item.variantName,
                        item.condition === "vintage" ? "Vintage watch" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="text-xs text-muted">SKU {item.sku}</p>
                  </div>
                  <p className="shrink-0 text-sm font-medium">
                    × {item.quantity}
                  </p>
                </li>
              ))}
            </ul>
            {data.details ? (
              <p className="mt-4 rounded-lg bg-sand px-3 py-2 text-sm">
                “{data.details}”
              </p>
            ) : null}
            {data.images?.length ? (
              <ul
                className="mt-4 flex flex-wrap gap-2"
                aria-label="Customer photos"
              >
                {data.images.map((src, index) => (
                  <li key={src}>
                    <a
                      href={src}
                      target="_blank"
                      rel="noreferrer"
                      className="block size-24 overflow-hidden rounded-lg bg-sand"
                    >
                      <img
                        src={thumbnail(src)}
                        alt={`Customer photo ${index + 1}`}
                        className="size-full object-cover"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </Panel>

          <Panel
            title={
              data.status === "requested"
                ? "Decide"
                : data.status === "approved"
                  ? "When the parcel is back"
                  : "Outcome"
            }
          >
            {["requested", "approved"].includes(data.status) ? (
              <Decision key={data.status} request={data} onDone={done} />
            ) : (
              <div className="space-y-2 text-sm">
                {data.staffMessage ? (
                  <p>Message to the customer: {data.staffMessage}</p>
                ) : null}
                {data.status === "completed" ? (
                  <p>
                    {data.wholeOrder ? "The whole order was returned. " : ""}
                    Refund {formatPrice(data.refundAmount ?? 0)}
                    {data.refundId
                      ? ` through Razorpay (${data.refundId})`
                      : ""}
                    {data.refundNote ? ` · ${data.refundNote}` : ""}
                  </p>
                ) : null}
                {data.status === "completed" && data.refundAmount > 0 ? (
                  <CreditNoteButton request={data} />
                ) : null}
              </div>
            )}
          </Panel>

          <Panel title="History">
            <ol className="space-y-2 text-sm">
              {data.history.map((event, index) => (
                <li
                  key={index}
                  className="flex flex-wrap justify-between gap-2"
                >
                  <span>
                    <span className="font-medium">
                      {RETURN_STATUS[event.status].staffLabel}
                    </span>
                    {event.by?.name ? (
                      <span className="text-muted"> · {event.by.name}</span>
                    ) : null}
                    {event.note ? (
                      <span className="block text-ink-soft">{event.note}</span>
                    ) : null}
                  </span>
                  <span className="text-xs text-muted">
                    {formatDateTime(event.at)}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Order">
            {data.order ? (
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Order</dt>
                  <dd>
                    <Link
                      to={`/admin/orders/${data.order._id}`}
                      className="font-medium underline-offset-2 hover:underline"
                    >
                      {data.order.orderNumber}
                    </Link>
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Payment</dt>
                  <dd className="text-right">
                    {PAYMENT_METHOD[data.order.paymentMethod]} ·{" "}
                    {PAYMENT_STATUS[data.order.paymentStatus]}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">Total</dt>
                  <dd>{formatPrice(data.order.total)}</dd>
                </div>
                {data.order.refundedAmount ? (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Refunded for returns</dt>
                    <dd>{formatPrice(data.order.refundedAmount)}</dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="text-sm text-muted">The order is missing.</p>
            )}
          </Panel>
          <Panel title="Customer">
            <p className="font-medium">
              {data.customer?.name ?? "Deleted account"}
            </p>
            {data.customer?.email ? (
              <a
                href={`mailto:${data.customer.email}`}
                className="text-sm text-ink-soft underline-offset-2 hover:underline"
              >
                {data.customer.email}
              </a>
            ) : null}
            {data.order?.shippingAddress?.phone ? (
              <p className="text-sm text-ink-soft">
                {formatPhone(data.order.shippingAddress.phone)}
              </p>
            ) : null}
            {data.order?.shippingAddress ? (
              <p className="mt-2 text-xs text-muted">
                Pickup from{" "}
                {[
                  data.order.shippingAddress.addressLine1,
                  data.order.shippingAddress.city,
                  data.order.shippingAddress.postalCode,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            ) : null}
          </Panel>
        </div>
      </div>
    </div>
  );
}
