import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import OrderStatusTimeline from "./OrderStatusTimeline";

const at = (hour) => `2026-11-11T${String(hour).padStart(2, "0")}:00:00Z`;
const delivered = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
].map((status, hour) => ({ status, at: at(hour + 1) }));
const steps = () =>
  screen.getAllByRole("listitem").map((item) => item.textContent);

describe("order timeline with a return", () => {
  it("shows an approved return as waiting for the parcel, not as returned", () => {
    const request = {
      _id: "r1",
      returnNumber: "RR-261111-0001",
      status: "approved",
      createdAt: at(8),
      staffMessage: "Post it to our Bengaluru address",
      history: [
        { status: "requested", at: at(8) },
        { status: "approved", at: at(9) },
      ],
    };
    render(
      <OrderStatusTimeline
        status="delivered"
        history={delivered}
        returns={[request]}
      />,
    );

    const list = steps();
    expect(list).toHaveLength(8);
    expect(list[5]).toContain("Return requested (RR-261111-0001)");
    expect(list[6]).toContain("Return approved: please send the parcel");
    expect(list[6]).toContain("Current");
    expect(list[6]).toContain("Post it to our Bengaluru address");
    expect(list[7]).toContain("Parcel received and refunded");
    expect(screen.queryByText("Returned")).not.toBeInTheDocument();
  });

  it("ends a completed return with the refund, without a red cross", () => {
    const request = {
      _id: "r1",
      returnNumber: "RR-261111-0001",
      status: "completed",
      refundAmount: 289900,
      createdAt: at(8),
      history: [
        { status: "requested", at: at(8) },
        { status: "approved", at: at(9) },
        { status: "completed", at: at(10) },
      ],
    };
    render(
      <OrderStatusTimeline
        status="returned"
        history={[
          ...delivered,
          { status: "returned", at: at(10), note: "Return RR-261111-0001" },
        ]}
        returns={[request]}
      />,
    );

    const list = steps();
    expect(list).toHaveLength(8);
    expect(list[7]).toContain("Parcel received, return complete");
    expect(list[7]).toContain("Refund of ₹2,899");
    expect(list.some((text) => text.startsWith("Returned"))).toBe(false);
    expect(screen.queryByText("Current")).not.toBeInTheDocument();
  });

  it("still marks a cancelled order with its last step", () => {
    render(
      <OrderStatusTimeline
        status="cancelled"
        history={[
          { status: "pending", at: at(1) },
          { status: "cancelled", at: at(2), note: "Ordered by mistake" },
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(
      within(items[1]).getByText("Ordered by mistake"),
    ).toBeInTheDocument();
  });
});
