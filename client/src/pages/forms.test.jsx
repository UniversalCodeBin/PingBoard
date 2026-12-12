import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ApiError } from "../api/client.js";
import AuthPage from "./AuthPage.jsx";
import MonitorForm from "./MonitorForm.jsx";

const auth = vi.hoisted(() => ({ signIn: vi.fn(), signUp: vi.fn() }));
const monitors = vi.hoisted(() => ({ createMonitor: vi.fn(), getMonitor: vi.fn(), updateMonitor: vi.fn() }));

vi.mock("../hooks/useAuth.jsx", () => ({ useAuth: () => auth }));
vi.mock("../components/Orbit.jsx", () => ({ default: () => null }));
vi.mock("../api/monitors.js", () => monitors);

beforeEach(() => vi.clearAllMocks());

function renderAt(path, element, routePath = path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={routePath} element={element} />
        <Route path="*" element={<p>navigated</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("sign-in form", () => {
  test("submits the entered credentials and navigates on success", async () => {
    auth.signIn.mockResolvedValue();
    renderAt("/login", <AuthPage mode="login" />);
    await userEvent.type(screen.getByLabelText("Email"), "a@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "password123");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(auth.signIn).toHaveBeenCalledWith("a@example.com", "password123");
    expect(await screen.findByText("navigated")).toBeInTheDocument();
  });

  test("shows a server error and re-enables the button", async () => {
    auth.signIn.mockRejectedValue(new ApiError(401, "Invalid email or password"));
    renderAt("/login", <AuthPage mode="login" />);
    await userEvent.type(screen.getByLabelText("Email"), "a@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  test("disables the button while the request is in flight", async () => {
    auth.signIn.mockReturnValue(new Promise(() => {}));
    renderAt("/login", <AuthPage mode="login" />);
    await userEvent.type(screen.getByLabelText("Email"), "a@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "password123");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("button", { name: "Signing in" })).toBeDisabled();
  });
});

describe("registration form", () => {
  test("shows per-field validation errors from the API", async () => {
    auth.signUp.mockRejectedValue(
      new ApiError(400, "Validation failed", [
        { field: "email", message: "Enter a valid email" },
        { field: "password", message: "Password must be at least 8 characters" },
      ]),
    );
    renderAt("/register", <AuthPage mode="register" />);
    await userEvent.type(screen.getByLabelText("Name"), "Ann");
    await userEvent.type(screen.getByLabelText("Email"), "nope");
    await userEvent.type(screen.getByLabelText("Password"), "short");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Enter a valid email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(/at least 8 characters/i);
    expect(auth.signUp).toHaveBeenCalledWith("Ann", "nope", "short");
  });
});

describe("monitor form", () => {
  test("creates a monitor with numeric fields converted", async () => {
    monitors.createMonitor.mockResolvedValue({ monitor: { id: "m1" } });
    renderAt("/monitors/new", <MonitorForm />);
    await userEvent.type(screen.getByLabelText("Name"), "Orders");
    await userEvent.type(screen.getByLabelText("URL"), "https://api.example.com/health");
    await userEvent.click(screen.getByRole("button", { name: "Add monitor" }));
    await waitFor(() =>
      expect(monitors.createMonitor).toHaveBeenCalledWith({
        name: "Orders",
        url: "https://api.example.com/health",
        method: "GET",
        expectedStatus: 200,
        intervalSeconds: 60,
        timeoutMs: 10000,
      }),
    );
    expect(await screen.findByText("navigated")).toBeInTheDocument();
  });

  test("shows API validation errors next to the field", async () => {
    monitors.createMonitor.mockRejectedValue(new ApiError(400, "Validation failed", [{ field: "url", message: "That address is not allowed" }]));
    renderAt("/monitors/new", <MonitorForm />);
    await userEvent.type(screen.getByLabelText("Name"), "Local");
    await userEvent.type(screen.getByLabelText("URL"), "http://localhost");
    await userEvent.click(screen.getByRole("button", { name: "Add monitor" }));
    expect(await screen.findByText("That address is not allowed")).toBeInTheDocument();
    expect(screen.getByLabelText("URL")).toHaveAttribute("aria-invalid", "true");
  });

  test("editing loads the existing values and shows a load failure", async () => {
    monitors.getMonitor.mockResolvedValue({ monitor: { id: "m1", name: "Orders", url: "https://x.example.com", method: "GET", expectedStatus: 200, intervalSeconds: 300, timeoutMs: 5000 } });
    renderAt("/monitors/m1/edit", <MonitorForm />, "/monitors/:id/edit");
    expect(await screen.findByDisplayValue("Orders")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
  });

  test("a failed load shows an error instead of an empty form", async () => {
    monitors.getMonitor.mockRejectedValue(new ApiError(404, "Monitor not found"));
    renderAt("/monitors/zzz/edit", <MonitorForm />, "/monitors/:id/edit");
    expect(await screen.findByRole("alert")).toHaveTextContent("Monitor not found");
  });
});
