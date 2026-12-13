import { fireEvent, render, screen } from "@testing-library/react";
import FrPage, { metadata as frMetadata } from "@/app/alertes/confirmer/page";
import EnPage, { metadata as enMetadata } from "@/app/en/alertes/confirmer/page";

const token = "a".repeat(64);

it.each([
  [FrPage, frMetadata, "/alertes/confirmer", "Activer l’alerte", "Votre alerte est active."],
  [EnPage, enMetadata, "/en/alertes/confirmer", "Activate alert", "Your alert is active."],
] as const)("requires a button click and scrubs the URL (%p)", async (Page, metadata, path, button, active) => {
  jest.clearAllMocks();
  window.history.replaceState({}, "", `${path}#token=${token}`);
  (global.fetch as jest.Mock).mockResolvedValueOnce({ status: 201 });
  const { unmount } = render(<Page />);
  expect(metadata.robots).toEqual({ index: false, follow: false });
  expect(window.location.hash).toBe("");
  expect(global.fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: button }));
  expect(await screen.findByText(active)).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch).toHaveBeenCalledWith("/api/alerts/confirm", expect.objectContaining({
    method: "POST", body: JSON.stringify({ token }),
  }));
  unmount();
});

it("allows retrying a 503 without rereading the token from the URL", async () => {
  (global.fetch as jest.Mock).mockClear()
    .mockResolvedValueOnce({ status: 503 })
    .mockResolvedValueOnce({ status: 201 });
  window.history.replaceState({}, "", `/en/alertes/confirmer#token=${token}`);
  render(<EnPage />);
  fireEvent.click(screen.getByRole("button", { name: "Activate alert" }));
  expect(await screen.findByText(/temporarily unavailable/)).toBeInTheDocument();
  expect(window.location.hash).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Activate alert" }));
  expect(await screen.findByText("Your alert is active.")).toBeInTheDocument();
  expect(global.fetch).toHaveBeenCalledTimes(2);
});
