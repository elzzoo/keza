import { render, screen, waitFor } from "@testing-library/react";
import { CompteClient } from "@/app/compte/CompteClient";
import { readFileSync } from "fs";
import path from "path";

const mockUseSession = jest.fn();

jest.mock("next-auth/react", () => ({
  useSession: () => mockUseSession(),
  signOut: jest.fn(),
}));

jest.mock("@/components/Header", () => ({
  Header: ({ lang }: { lang: "fr" | "en" }) => <header data-testid="header">{lang}</header>,
}));

jest.mock("@/components/Footer", () => ({
  Footer: ({ lang }: { lang: "fr" | "en" }) => <footer data-testid="footer">{lang}</footer>,
}));

describe("CompteClient layout", () => {
  beforeEach(() => {
    mockUseSession.mockReset();
    jest.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ profile: null }),
    } as Response);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("uses the global layout when the user is signed out", () => {
    mockUseSession.mockReturnValue({ data: null, status: "unauthenticated" });

    render(<CompteClient />);

    expect(screen.getByTestId("header")).toHaveTextContent("fr");
    expect(screen.getByTestId("footer")).toHaveTextContent("fr");
    expect(screen.getByRole("heading", { level: 1, name: "Mon compte" })).toBeVisible();
    expect(screen.getByText("Vous n'avez pas ouvert de session.")).toBeInTheDocument();
  });

  it("uses the global layout when the user is signed in", async () => {
    mockUseSession.mockReturnValue({
      status: "authenticated",
      data: { user: { email: "test@example.com", name: "Test User" } },
    });

    render(<CompteClient />);

    expect(screen.getByTestId("header")).toHaveTextContent("fr");
    expect(screen.getByTestId("footer")).toHaveTextContent("fr");
    expect(screen.getByRole("heading", { name: /mon compte/i })).toBeInTheDocument();
    expect(screen.getByText("Test User")).toBeInTheDocument();
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith("/api/profile"));
  });

  it("keeps the account surface free of visible emoji-led UI", () => {
    const source = readFileSync(path.join(process.cwd(), "app/compte/CompteClient.tsx"), "utf8");
    expect(source).not.toMatch(/[✅⬆️🔒]/u);
  });
});
