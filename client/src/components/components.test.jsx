import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { ErrorNote, Loading, Notice } from "./Feedback.jsx";
import Field, { fieldErrors } from "./Field.jsx";
import StatusBadge from "./StatusBadge.jsx";

describe("StatusBadge", () => {
  test.each([
    ["up", "Up"],
    ["down", "Down"],
    ["paused", "Paused"],
    ["pending", "Pending"],
  ])("shows the %s state as text, not colour alone", (state, label) => {
    const { container } = render(<StatusBadge state={state} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("Field", () => {
  test("links the label, hint and error to the control", () => {
    render(<Field label="Email" hint="Work address" error="Enter a valid email">{(props) => <input {...props} />}</Field>);
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Work address Enter a valid email");
  });

  test("fieldErrors keeps the first message per field", () => {
    expect(fieldErrors({ details: [{ field: "a", message: "one" }, { field: "a", message: "two" }, { field: "b", message: "x" }] })).toEqual({ a: "one", b: "x" });
    expect(fieldErrors(null)).toEqual({});
  });
});

describe("Feedback", () => {
  test("ErrorNote announces the error and offers a retry", async () => {
    const retry = vi.fn();
    render(<ErrorNote error={new Error("Boom")} onRetry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Boom");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  test("renders nothing without an error or message", () => {
    const { container } = render(
      <>
        <ErrorNote error={null} />
        <Notice message="" />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  test("Loading is a labelled status", () => {
    render(<Loading label="Loading monitors" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading monitors");
  });
});
