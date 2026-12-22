import { describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RouteStatusPage } from "@/components/errors/route-status-page";
import NotFound from "@/app/not-found";
import GlobalError from "@/app/global-error";
import RouteError from "@/app/error";
import { EmptyState } from "@/components/ui/empty-state";

function findRetryButton(node: ReactNode): ReactElement<{ onClick: () => void }> | null {
  if (!isValidElement(node)) return Array.isArray(node) ? node.map(findRetryButton).find(Boolean) ?? null : null;
  const props = node.props as { children?: ReactNode; action?: ReactNode; onClick?: () => void };
  if (node.type === "button" && props.onClick) return node as ReactElement<{ onClick: () => void }>;
  return findRetryButton(props.action) ?? findRetryButton(props.children);
}

describe("RouteStatusPage", () => {
  it("renders an h1 title, description and a link home, without Try again by default", () => {
    const html = renderToStaticMarkup(<RouteStatusPage title="Page not found" description="Gone." />);
    expect(html).toContain("<h1");
    expect(html).toContain("Page not found");
    expect(html).toContain("Gone.");
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Go home<\/a>/);
    expect(html).not.toContain("Try again");
    expect(html).not.toContain("Reference:");
  });

  it("offers Try again and shows the error reference when given", () => {
    const onRetry = vi.fn();
    const html = renderToStaticMarkup(
      <RouteStatusPage title="Something went wrong" description="x" onRetry={onRetry} reference="abc123" />,
    );
    expect(html).toContain("Try again");
    expect(html).toContain("Reference: abc123");

    const button = findRetryButton(RouteStatusPage({ title: "t", description: "d", onRetry }));
    expect(button).not.toBeNull();
    button!.props.onClick();
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe("route boundary files", () => {
  it("not-found renders the not-found state", () => {
    const html = renderToStaticMarkup(<NotFound />);
    expect(html).toContain("Page not found");
    expect(html).not.toContain("Try again");
  });

  it("error renders Try again and the digest, never the raw error message", () => {
    const error = Object.assign(new Error("relation player_accounts does not exist"), { digest: "d1g3st" });
    const html = renderToStaticMarkup(<RouteError error={error} retry={vi.fn()} />);
    expect(html).toContain("Something went wrong");
    expect(html).toContain("Try again");
    expect(html).toContain("Reference: d1g3st");
    expect(html).not.toContain("player_accounts");
  });

  it("global-error renders its own html and body", () => {
    const html = renderToStaticMarkup(<GlobalError error={new Error("boom")} retry={vi.fn()} />);
    expect(html).toContain(`<html lang="en">`);
    expect(html).toContain("<body");
    expect(html).toContain("Something went wrong");
    expect(html).not.toContain("boom");
  });
});

describe("EmptyState titleAs", () => {
  it("keeps h4 as the default heading level", () => {
    expect(renderToStaticMarkup(<EmptyState title="Empty" />)).toContain("<h4");
    expect(renderToStaticMarkup(<EmptyState title="Empty" titleAs="h1" />)).toContain("<h1");
  });
});
