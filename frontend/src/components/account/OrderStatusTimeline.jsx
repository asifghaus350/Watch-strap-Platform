import Icon from "../common/Icon";
import { ORDER_STATUS, ORDER_STEPS, formatDateTime } from "../../utils/orders";
import { formatPrice } from "../../utils/format";

/**
 * The order's progress. A normal order shows the five steps from placed to
 * delivered; a cancelled order shows what actually happened. A return
 * (customer item 6) continues the line after "Delivered": requested,
 * approved (send it back), parcel received and refunded, with the steps
 * still to come in grey, so an approved return never looks finished.
 */
const actorOf = (event) => {
  if (!event.by) return "System";
  if (typeof event.by === "object")
    return event.by.role === "admin"
      ? `${event.by.name} (staff)`
      : event.by.name;
  return null;
};

/** The steps of one return request, done ones first, then what is still to come. */
const returnSteps = (request) => {
  const tag = request.returnNumber ? ` (${request.returnNumber})` : "";
  const seen = new Map(
    (request.history || []).map((event) => [event.status, event]),
  );
  const done = (key, label, event, note) => ({
    key: `${request._id}-${key}`,
    label,
    event,
    note: note ?? event?.note,
    state: "done",
  });
  const todo = (key, label) => ({
    key: `${request._id}-${key}`,
    label,
    state: "todo",
  });

  const steps = [
    done(
      "requested",
      `Return requested${tag}`,
      seen.get("requested") || { at: request.createdAt },
      seen.get("requested")?.note,
    ),
  ];
  switch (request.status) {
    case "requested":
      steps[0].state = "current";
      return [
        ...steps,
        todo("approved", "Return approved"),
        todo("completed", "Parcel received and refunded"),
      ];
    case "approved":
      return [
        ...steps,
        {
          ...done(
            "approved",
            "Return approved: please send the parcel",
            seen.get("approved"),
            request.staffMessage || seen.get("approved")?.note,
          ),
          state: "current",
        },
        todo("completed", "Parcel received and refunded"),
      ];
    case "completed": {
      const approved = seen.get("approved");
      const refund =
        request.refundAmount > 0
          ? `Refund of ${formatPrice(request.refundAmount)}`
          : null;
      return [
        ...steps,
        ...(approved
          ? [
              done(
                "approved",
                "Return approved",
                approved,
                request.staffMessage || approved.note,
              ),
            ]
          : []),
        done(
          "completed",
          "Parcel received, return complete",
          seen.get("completed"),
          [refund, seen.get("completed")?.note].filter(Boolean).join(" · "),
        ),
      ];
    }
    case "rejected":
      return [
        ...steps,
        {
          ...done(
            "rejected",
            "Return not accepted",
            seen.get("rejected"),
            request.staffMessage || seen.get("rejected")?.note,
          ),
          state: "stopped",
        },
      ];
    case "cancelled":
      return [
        ...steps,
        {
          ...done("cancelled", "Return withdrawn", seen.get("cancelled")),
          state: "stopped",
        },
      ];
    default:
      return steps;
  }
};

const orderSteps = (status, history, hasReturns) => {
  const reached = new Map(history.map((event) => [event.status, event]));

  if (status === "cancelled") {
    return history.map((event, index) => ({
      key: event.status,
      label: ORDER_STATUS[event.status]?.label ?? event.status,
      event,
      note: event.note,
      state: index === history.length - 1 ? "stopped" : "done",
    }));
  }

  if (status === "returned") {
    // With its return request the return steps tell the story; without one
    // (an older order) the "Returned" entry closes the line, as a finished step.
    const shown = hasReturns
      ? history.filter((event) => event.status !== "returned")
      : history;
    return shown.map((event) => ({
      key: event.status,
      label: ORDER_STATUS[event.status]?.label ?? event.status,
      event,
      note: event.note,
      state: "done",
    }));
  }

  const currentIndex = ORDER_STEPS.indexOf(status);
  return ORDER_STEPS.map((step, index) => {
    const event = reached.get(step);
    const done = Boolean(event) && index <= currentIndex;
    return {
      key: step,
      label: ORDER_STATUS[step].label,
      event: done ? event : null,
      note: done ? event.note : null,
      state:
        index === currentIndex && step !== "delivered" && !hasReturns
          ? "current"
          : done
            ? "done"
            : "todo",
    };
  });
};

/** `showActor` adds who made each change (admin view); `returns` adds each return's steps. */
export default function OrderStatusTimeline({
  status,
  history,
  returns = [],
  showActor = false,
}) {
  const requests = [...(returns || [])].sort(
    (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
  );
  const steps = [
    ...orderSteps(status, history, requests.length > 0),
    ...requests.flatMap(returnSteps),
  ];

  return (
    <ol className="relative space-y-6">
      {steps.map((step, index) => {
        const reached = step.state !== "todo";
        const next = steps[index + 1];
        return (
          <li key={step.key} className="relative flex gap-4">
            {next ? (
              <span
                aria-hidden="true"
                className={`absolute left-3.5 top-8 h-[calc(100%-0.5rem)] w-px ${next.state !== "todo" ? "bg-brand" : "bg-line"}`}
              />
            ) : null}
            <span
              className={`relative flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${
                step.state === "stopped"
                  ? "border-sale bg-sale text-white"
                  : step.state === "done"
                    ? "border-forest bg-brand text-white"
                    : step.state === "current"
                      ? "border-cognac bg-surface text-cognac"
                      : "border-line bg-surface text-muted"
              }`}
            >
              {step.state === "stopped" ? (
                <Icon name="close" className="size-3.5" strokeWidth={2.5} />
              ) : step.state === "done" ? (
                <Icon name="check" className="size-3.5" strokeWidth={2.5} />
              ) : (
                <span className="size-1.5 rounded-full bg-current" />
              )}
            </span>
            <div className="min-w-0 pb-1">
              <p
                className={`text-sm font-medium [overflow-wrap:anywhere] ${reached ? "text-ink" : "text-muted"}`}
              >
                {step.label}
                {step.state === "current" ? (
                  <span className="ml-2 text-xs font-normal text-cognac">
                    Current
                  </span>
                ) : null}
              </p>
              {step.event?.at ? (
                <p className="text-xs text-muted">
                  {formatDateTime(step.event.at)}
                  {showActor &&
                  step.event.by !== undefined &&
                  actorOf(step.event)
                    ? ` · ${actorOf(step.event)}`
                    : ""}
                </p>
              ) : null}
              {step.note && step.note !== "Order placed" ? (
                <p className="mt-0.5 text-sm text-ink-soft [overflow-wrap:anywhere]">
                  {step.note}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
